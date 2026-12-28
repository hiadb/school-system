// /api/auth/* 路由：注册、登录、当前用户、登出、修改密码

import { ApiError, json, readJson, str, clientIp } from '../http.js';
import { hashPassword, verifyPassword, passwordNeedsUpgrade, safeEqualString, resolveIterations } from '../crypto.js';
import {
  createSession,
  revokeSession,
  revokeAllSessions,
  requireAuth,
  bearerToken,
  publicUser,
} from '../auth.js';
import { enforceRateLimit } from '../rate-limit.js';
import { planStudentLink } from '../studentdata.js';

const ROLES = ['admin', 'teacher', 'student', 'parent'];
const USERNAME_RE = /^[^\s]{2,32}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function readPassword(body) {
  return typeof body.password === 'string' ? body.password : '';
}

function checkPasswordPolicy(password) {
  if (password.length < 8 || password.length > 128) {
    throw new ApiError(400, '密码长度需为 8-128 位', 'WEAK_PASSWORD');
  }
}

// 校验账号密码（/api/auth/login 与 /api/auth/qr/confirm 共用）
// 限流 → 查用户 → 校验哈希 → 禁用检查 → 旧 SHA-256 哈希（或迭代次数偏低）自动升级为 PBKDF2
export async function verifyCredentials(env, username, password, rateKey) {
  await enforceRateLimit(env, rateKey, 20, 900);

  const user = await env.DB.prepare('SELECT * FROM users WHERE username = ?').bind(username).first();
  const passwordOk = user ? await verifyPassword(password, user.password_hash) : false;
  if (!user || !passwordOk) {
    throw new ApiError(401, '用户名或密码错误', 'INVALID_CREDENTIALS');
  }
  if (user.status !== 'active') {
    throw new ApiError(403, '账号已被禁用', 'ACCOUNT_DISABLED');
  }

  const targetIterations = resolveIterations(env);
  if (passwordNeedsUpgrade(user.password_hash, targetIterations)) {
    const upgraded = await hashPassword(password, targetIterations);
    await env.DB.prepare('UPDATE users SET password_hash = ? WHERE user_id = ?')
      .bind(upgraded, user.user_id)
      .run();
  }
  return user;
}

export async function handleAuth(request, env, url, path) {
  const method = request.method;

  // ============ 注册 ============
  if (path === '/api/auth/register' && method === 'POST') {
    await enforceRateLimit(env, `register:${clientIp(request)}`, 30, 3600);

    const body = await readJson(request);
    const username = str(body.username, 64);
    const password = readPassword(body);
    const realName = str(body.realName, 64);
    const role = str(body.role, 16);
    const email = str(body.email, 128);
    const phone = str(body.phone, 32);
    const adminKey = typeof body.adminKey === 'string' ? body.adminKey : '';
    const inviteCode = str(body.inviteCode, 64);

    if (!username || !password || !realName || !role) {
      throw new ApiError(400, '缺少必填字段', 'MISSING_FIELD');
    }
    if (!ROLES.includes(role)) {
      throw new ApiError(400, '无效的用户角色', 'INVALID_ROLE');
    }
    if (!USERNAME_RE.test(username)) {
      throw new ApiError(400, '用户名需为 2-32 位且不能包含空白字符', 'INVALID_USERNAME');
    }
    checkPasswordPolicy(password);
    if (email && !EMAIL_RE.test(email)) {
      throw new ApiError(400, '邮箱格式不正确', 'INVALID_EMAIL');
    }

    // 管理员注册：密钥来自环境变量、常数时间比较、失败限流，且仅允许存在一个管理员
    if (role === 'admin') {
      const expectedKey = env.ADMIN_REGISTRATION_KEY;
      if (!expectedKey) {
        throw new ApiError(500, '系统未配置管理员注册密钥', 'ADMIN_KEY_NOT_CONFIGURED');
      }
      await enforceRateLimit(env, `admin-register:${clientIp(request)}`, 5, 900);
      const keyOk = await safeEqualString(adminKey, expectedKey);
      if (!keyOk) {
        throw new ApiError(403, '管理员注册密钥错误', 'ADMIN_KEY_INVALID');
      }
      const existingAdmin = await env.DB.prepare(
        "SELECT user_id FROM users WHERE role = 'admin' LIMIT 1"
      ).first();
      if (existingAdmin) {
        throw new ApiError(409, '管理员账户已存在', 'ADMIN_EXISTS');
      }
    }

    // 学生 / 教师 / 家长都需要邀请码
    let invite = null;
    if (role !== 'admin') {
      if (!inviteCode) {
        throw new ApiError(400, '请输入邀请码', 'INVITE_REQUIRED');
      }
      invite = await env.DB.prepare('SELECT * FROM invite_codes WHERE code = ? AND role = ?')
        .bind(inviteCode, role)
        .first();
      if (!invite) {
        throw new ApiError(404, '邀请码不存在或角色不匹配', 'INVITE_NOT_FOUND');
      }
      if (invite.expires_at && Date.parse(invite.expires_at) < Date.now()) {
        throw new ApiError(400, '邀请码已过期', 'INVITE_EXPIRED');
      }
      if (role === 'student' && invite.status === 'used') {
        throw new ApiError(409, '邀请码已被使用', 'INVITE_USED');
      }
    }

    // 先查重名，再消耗邀请码（避免重名注册把邀请码烧掉）
    const existingUser = await env.DB.prepare('SELECT user_id FROM users WHERE username = ?')
      .bind(username)
      .first();
    if (existingUser) {
      throw new ApiError(409, '用户名已存在', 'USERNAME_TAKEN');
    }

    const userId = role === 'admin' ? 'admin_001' : `user_${crypto.randomUUID()}`;
    const hashedPassword = await hashPassword(password, resolveIterations(env));
    const now = new Date().toISOString();

    // 学生邀请码一次性：条件更新占位，成功后才写入用户
    if (role === 'student') {
      const claim = await env.DB.prepare(
        "UPDATE invite_codes SET status = 'used', used_count = COALESCE(used_count, 0) + 1, used_by_list = ? WHERE code = ? AND role = 'student' AND status = 'unused'"
      )
        .bind(JSON.stringify([username]), invite.code)
        .run();
      if (!claim.meta || claim.meta.changes !== 1) {
        throw new ApiError(409, '邀请码已被使用', 'INVITE_USED');
      }
    }

    let studentNo = '';
    try {
      const nowMs = Date.now();
      const statements = [
        env.DB.prepare(
          `INSERT INTO users (user_id, username, password_hash, real_name, role, email, phone, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?)`
        ).bind(userId, username, hashedPassword, realName, role, email, phone, now),
      ];

      if (role === 'student') {
        statements.push(
          env.DB.prepare(
            `INSERT INTO students (student_id, name, username, class, grade_id, enrollment_date, status)
             VALUES (?, ?, ?, ?, ?, ?, 'active')`
          ).bind(
            userId,
            realName,
            username,
            invite.target || '',
            invite.grade_id || '',
            now
          )
        );
        // 按姓名认领花名册学号；没有则自动补录花名册并绑定（同名多个则留待教师认领）
        const link = await planStudentLink(env, { userId, realName, invite });
        studentNo = link.studentNo || '';
        for (const st of link.statements) statements.push(st);
      } else if (role === 'teacher' || role === 'parent') {
        // 教师 / 家长邀请码可复用：记录使用次数与使用者列表
        let usedList = [];
        try {
          usedList = JSON.parse(invite.used_by_list || '[]');
          if (!Array.isArray(usedList)) usedList = [];
        } catch {
          usedList = [];
        }
        usedList.push(username);
        if (usedList.length > 500) usedList = usedList.slice(-500);
        statements.push(
          env.DB.prepare(
            'UPDATE invite_codes SET used_count = COALESCE(used_count, 0) + 1, used_by_list = ? WHERE code = ?'
          ).bind(JSON.stringify(usedList), invite.code)
        );
      }

      await env.DB.batch(statements);
      void nowMs;
    } catch (err) {
      // 学生邀请码占位后写入失败：尽力回滚邀请码状态
      if (role === 'student' && invite) {
        try {
          await env.DB.prepare(
            "UPDATE invite_codes SET status = 'unused', used_count = CASE WHEN used_count > 0 THEN used_count - 1 ELSE 0 END WHERE code = ?"
          )
            .bind(invite.code)
            .run();
        } catch {
          /* ignore */
        }
      }
      throw err;
    }

    const session = await createSession(env, userId);
    return json({
      success: true,
      token: session.token,
      user: { userId, username, realName, role, email, phone, studentNo },
    });
  }

  // ============ 登录 ============
  if (path === '/api/auth/login' && method === 'POST') {
    const body = await readJson(request);
    const username = str(body.username, 64);
    const password = readPassword(body);
    if (!username || !password) {
      throw new ApiError(400, '请输入用户名和密码', 'MISSING_FIELD');
    }

    const ip = clientIp(request);
    const user = await verifyCredentials(env, username, password, `login:${ip}:${username}`);

    const session = await createSession(env, user.user_id);
    return json({ success: true, token: session.token, user: publicUser(user) });
  }

  // ============ 当前用户 ============
  if (path === '/api/auth/me' && method === 'GET') {
    const user = await requireAuth(request, env);
    return json(user);
  }

  // ============ 登出 ============
  if (path === '/api/auth/logout' && method === 'POST') {
    const token = bearerToken(request);
    if (token) await revokeSession(env, token);
    return json({ success: true });
  }

  // ============ 修改密码 ============
  if (path === '/api/auth/change-password' && method === 'POST') {
    const user = await requireAuth(request, env);
    const body = await readJson(request);
    const oldPassword = typeof body.oldPassword === 'string' ? body.oldPassword : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
    if (!oldPassword || !newPassword) {
      throw new ApiError(400, '缺少必填字段', 'MISSING_FIELD');
    }
    checkPasswordPolicy(newPassword);

    const row = await env.DB.prepare('SELECT password_hash FROM users WHERE user_id = ?')
      .bind(user.userId)
      .first();
    const ok = row ? await verifyPassword(oldPassword, row.password_hash) : false;
    if (!ok) {
      throw new ApiError(403, '原密码不正确', 'WRONG_PASSWORD');
    }

    const hashed = await hashPassword(newPassword, resolveIterations(env));
    await env.DB.prepare('UPDATE users SET password_hash = ? WHERE user_id = ?')
      .bind(hashed, user.userId)
      .run();
    await revokeAllSessions(env, user.userId);
    const session = await createSession(env, user.userId);
    return json({ success: true, token: session.token });
  }

  return null;
}
