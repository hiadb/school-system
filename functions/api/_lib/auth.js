// 会话与鉴权：不透明随机令牌，D1 sessions 表存 SHA-256 摘要
// 相比旧版 base64 JSON token：不可伪造、可撤销、禁用即时生效

import { ApiError } from './http.js';
import { randomToken, sha256Hex } from './crypto.js';

export const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

export function parseJsonArray(value) {
  try {
    const arr = JSON.parse(value || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

// 对外输出的用户信息（不含 password_hash）
export function publicUser(row) {
  return {
    userId: row.user_id,
    username: row.username,
    realName: row.real_name,
    role: row.role,
    email: row.email || '',
    phone: row.phone || '',
    teacherType: row.teacher_type || '',
    gradeName: row.grade_name || '',
    className: row.class_name || '',
    subject: row.subject || '',
    classTeacherOf: parseJsonArray(row.class_teacher_of),
    subjectTeacherOf: parseJsonArray(row.subject_teacher_of),
  };
}

export function bearerToken(request) {
  const header = request.headers.get('Authorization') || '';
  if (!header.startsWith('Bearer ')) return '';
  return header.slice(7).trim();
}

export async function createSession(env, userId) {
  const token = randomToken(32);
  const tokenHash = await sha256Hex(token);
  const now = Date.now();
  await env.DB.prepare(
    'INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)'
  )
    .bind(tokenHash, userId, now, now + SESSION_TTL_MS)
    .run();
  return { token, expiresAt: now + SESSION_TTL_MS };
}

export async function revokeSession(env, token) {
  if (!token) return;
  const tokenHash = await sha256Hex(token);
  await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
}

export async function revokeAllSessions(env, userId) {
  await env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(userId).run();
}

// 校验请求的 Bearer 会话；返回 publicUser 形状的用户对象
export async function requireAuth(request, env) {
  const token = bearerToken(request);
  if (!token) throw new ApiError(401, '未登录', 'UNAUTHENTICATED');

  const tokenHash = await sha256Hex(token);
  const row = await env.DB.prepare(
    `SELECT u.*, s.expires_at AS session_expires_at
       FROM sessions s JOIN users u ON u.user_id = s.user_id
      WHERE s.token_hash = ?`
  )
    .bind(tokenHash)
    .first();

  if (!row) throw new ApiError(401, '登录已过期，请重新登录', 'SESSION_INVALID');

  if (row.session_expires_at <= Date.now()) {
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
    throw new ApiError(401, '登录已过期，请重新登录', 'SESSION_EXPIRED');
  }

  if (row.status !== 'active') {
    throw new ApiError(403, '账号已被禁用', 'ACCOUNT_DISABLED');
  }

  return publicUser(row);
}

export async function requireAdmin(request, env) {
  const user = await requireAuth(request, env);
  if (user.role !== 'admin') throw new ApiError(403, '无权限', 'FORBIDDEN');
  return user;
}
