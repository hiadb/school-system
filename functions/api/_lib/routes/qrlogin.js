// /api/auth/qr/* 路由：扫码登录
//
// 流程：
//   1. 电脑端 POST /api/auth/qr/start              → { ticket, pollSecret, expiresAt, ttlSeconds }
//      二维码内容 = <同源>/qr-login.html?t=<ticket>
//   2. 手机端扫码打开 qr-login.html，GET /api/auth/qr/info?ticket=... 检查票据状态
//   3. 手机端 POST /api/auth/qr/confirm { ticket, username, password } → 校验账号密码，票据置为 confirmed
//   4. 电脑端 POST /api/auth/qr/poll { ticket, pollSecret } → pending / confirmed(带 token + user) / expired / invalid
//
// 安全要点：
//   - ticket 与 pollSecret 均为 256 位随机数，库里只存 SHA-256 摘要；pollSecret 不进二维码，
//     手机端（只知道 ticket）无法冒领电脑端的会话 token；
//   - 票据一次性：电脑端领取时先原子删除再建会话；确认用 status='pending' 条件更新防并发重复确认；
//   - 有效期 3 分钟，过期即失效；确认与领取时都校验账号状态（禁用账号无法登录）；
//   - 确认接口复用登录限流键（login:ip:username），无法借扫码接口绕过登录限流爆破密码。

import { ApiError, json, readJson, str, clientIp } from '../http.js';
import { randomToken, sha256Hex } from '../crypto.js';
import { createSession, publicUser } from '../auth.js';
import { enforceRateLimit } from '../rate-limit.js';
import { verifyCredentials } from './auth.js';

export const QR_TTL_MS = 3 * 60 * 1000;
const QR_EXPIRED_GRACE_MS = 60 * 1000; // 过期 1 分钟内的票据保留，便于轮询返回“已过期”而不是“无效”

async function ticketRow(env, ticketHash) {
  return env.DB.prepare('SELECT status, user_id, expires_at FROM qr_login_tickets WHERE ticket_hash = ?')
    .bind(ticketHash)
    .first();
}

export async function handleQrLogin(request, env, url, path) {
  const method = request.method;

  // ============ 生成二维码票据（电脑端） ============
  if (path === '/api/auth/qr/start' && method === 'POST') {
    await enforceRateLimit(env, `qr-start:${clientIp(request)}`, 300, 600);

    const now = Date.now();
    // 顺手清理已过期超过宽限期的票据，避免表膨胀
    await env.DB.prepare('DELETE FROM qr_login_tickets WHERE expires_at < ?')
      .bind(now - QR_EXPIRED_GRACE_MS)
      .run();

    const ticket = randomToken(32);
    const pollSecret = randomToken(32);
    const [ticketHash, pollHash] = await Promise.all([sha256Hex(ticket), sha256Hex(pollSecret)]);
    const expiresAt = now + QR_TTL_MS;

    await env.DB.prepare(
      "INSERT INTO qr_login_tickets (ticket_hash, poll_hash, status, created_at, expires_at) VALUES (?, ?, 'pending', ?, ?)"
    )
      .bind(ticketHash, pollHash, now, expiresAt)
      .run();

    return json({ success: true, ticket, pollSecret, expiresAt, ttlSeconds: QR_TTL_MS / 1000 });
  }

  // ============ 查询票据状态（手机端打开页面时） ============
  if (path === '/api/auth/qr/info' && method === 'GET') {
    await enforceRateLimit(env, `qr-info:${clientIp(request)}`, 600, 600);

    const ticket = str(url.searchParams.get('ticket'), 128);
    if (!ticket) throw new ApiError(400, '缺少票据参数', 'MISSING_TICKET');

    const ticketHash = await sha256Hex(ticket);
    const row = await ticketRow(env, ticketHash);
    const now = Date.now();
    if (!row) return json({ success: true, status: 'invalid' });
    if (row.expires_at <= now) return json({ success: true, status: 'expired' });
    return json({ success: true, status: row.status, expiresAt: row.expires_at });
  }

  // ============ 手机端确认：输入账号密码 ============
  if (path === '/api/auth/qr/confirm' && method === 'POST') {
    const ip = clientIp(request);
    await enforceRateLimit(env, `qr-confirm:${ip}`, 200, 900);

    const body = await readJson(request);
    const ticket = str(body.ticket, 128);
    const username = str(body.username, 64);
    const password = typeof body.password === 'string' ? body.password : '';
    if (!ticket) throw new ApiError(400, '缺少票据参数', 'MISSING_TICKET');
    if (!username || !password) throw new ApiError(400, '请输入用户名和密码', 'MISSING_FIELD');

    const ticketHash = await sha256Hex(ticket);
    const now = Date.now();
    const row = await ticketRow(env, ticketHash);
    if (!row || row.expires_at <= now) {
      throw new ApiError(410, '二维码已过期，请在电脑上刷新二维码后重新扫描', 'QR_EXPIRED');
    }
    if (row.status !== 'pending') {
      throw new ApiError(409, '二维码已使用，请在电脑上刷新二维码后重新扫描', 'QR_USED');
    }

    // 与 /api/auth/login 共用限流键与校验逻辑（含旧哈希自动升级）
    const user = await verifyCredentials(env, username, password, `login:${ip}:${username}`);

    const claim = await env.DB.prepare(
      "UPDATE qr_login_tickets SET status = 'confirmed', user_id = ?, confirmed_at = ? WHERE ticket_hash = ? AND status = 'pending' AND expires_at > ?"
    )
      .bind(user.user_id, Date.now(), ticketHash, Date.now())
      .run();
    if (!claim.meta || claim.meta.changes !== 1) {
      throw new ApiError(409, '二维码已使用或已过期，请在电脑上刷新二维码后重新扫描', 'QR_USED');
    }

    // 注意：不返回会话 token —— 手机端只负责确认，会话由电脑端凭 pollSecret 领取
    const u = publicUser(user);
    return json({ success: true, user: { username: u.username, realName: u.realName, role: u.role } });
  }

  // ============ 电脑端轮询 ============
  if (path === '/api/auth/qr/poll' && method === 'POST') {
    await enforceRateLimit(env, `qr-poll:${clientIp(request)}`, 3000, 300);

    const body = await readJson(request);
    const ticket = str(body.ticket, 128);
    const pollSecret = str(body.pollSecret, 128);
    if (!ticket || !pollSecret) throw new ApiError(400, '缺少参数', 'MISSING_FIELD');

    const [ticketHash, pollHash] = await Promise.all([sha256Hex(ticket), sha256Hex(pollSecret)]);
    const row = await env.DB.prepare(
      'SELECT status, user_id, expires_at FROM qr_login_tickets WHERE ticket_hash = ? AND poll_hash = ?'
    )
      .bind(ticketHash, pollHash)
      .first();

    const now = Date.now();
    if (!row) return json({ success: true, status: 'invalid' });
    if (row.expires_at <= now) {
      await env.DB.prepare('DELETE FROM qr_login_tickets WHERE ticket_hash = ?').bind(ticketHash).run();
      return json({ success: true, status: 'expired' });
    }
    if (row.status === 'pending') {
      return json({ success: true, status: 'pending', expiresAt: row.expires_at });
    }

    // confirmed：一次性领取 —— 先原子删除，再建会话（并发轮询只有一个能领到）
    const claim = await env.DB.prepare(
      "DELETE FROM qr_login_tickets WHERE ticket_hash = ? AND poll_hash = ? AND status = 'confirmed'"
    )
      .bind(ticketHash, pollHash)
      .run();
    if (!claim.meta || claim.meta.changes !== 1) {
      return json({ success: true, status: 'invalid' });
    }

    const user = await env.DB.prepare('SELECT * FROM users WHERE user_id = ?').bind(row.user_id).first();
    if (!user) throw new ApiError(401, '账号不存在', 'INVALID_CREDENTIALS');
    if (user.status !== 'active') throw new ApiError(403, '账号已被禁用', 'ACCOUNT_DISABLED');

    const session = await createSession(env, user.user_id);
    return json({ success: true, status: 'confirmed', token: session.token, user: publicUser(user) });
  }

  return null;
}
