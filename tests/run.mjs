// 本地回归测试：用旧库结构 + 迁移脚本建库，直接调用 Pages Functions 的 onRequest
// 运行：node tests/run.mjs

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { LocalD1 } from './local-d1.mjs';
import { onRequest } from '../functions/api/[[path]].js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const baseSchema = readFileSync(path.join(here, 'schema-base.sql'), 'utf8');
const migration = readFileSync(path.join(root, 'migrations', '0001_s1_sessions_and_fixes.sql'), 'utf8');
const migration0002 = readFileSync(path.join(root, 'migrations', '0002_class_data_versions.sql'), 'utf8');
const migration0003 = readFileSync(path.join(root, 'migrations', '0003_student_profiles.sql'), 'utf8');
const migration0004 = readFileSync(path.join(root, 'migrations', '0004_notices.sql'), 'utf8');
const migration0005 = readFileSync(path.join(root, 'migrations', '0005_qr_login.sql'), 'utf8');

const tests = [];
function test(name, fn) {
  tests.push({ name, fn });
}

function makeEnv() {
  const DB = new LocalD1();
  DB.db.exec(baseSchema);
  DB.db.exec(migration);
  DB.db.exec(migration0002);
  DB.db.exec(migration0003);
  DB.db.exec(migration0004);
  DB.db.exec(migration0005);
  return { DB, ADMIN_REGISTRATION_KEY: 'test-admin-key-123' };
}

async function call(env, method, urlPath, opts = {}) {
  const headers = { 'CF-Connecting-IP': opts.ip || '10.0.0.1' };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  const request = new Request(`https://site.test${urlPath}`, {
    method,
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const response = await onRequest({ request, env });
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: response.status, data };
}

function seed(env) {
  const sql = `
    INSERT INTO grades (grade_id, grade_name) VALUES ('g1', '高一');
    INSERT INTO classes (class_id, grade_id, class_name) VALUES ('g1_1', 'g1', '1班'), ('g1_2', 'g1', '2班');
    INSERT INTO invite_codes (code, role, target, grade_id) VALUES
      ('S1CODE0001', 'student', '1班', 'g1'),
      ('S2CODE0002', 'student', '2班', 'g1'),
      ('S3CODE0003', 'student', '1班', 'g1'),
      ('TCODE0001', 'teacher', '', ''),
      ('TCODE0002', 'teacher', '', ''),
      ('P1CODE0001', 'parent', '1班', 'g1'),
      ('P2CODE0002', 'parent', '1班', 'g1');
  `;
  env.DB.db.exec(sql);
}

async function registerAdmin(env, ip = '10.0.0.1') {
  const res = await call(env, 'POST', '/api/auth/register', {
    ip,
    body: {
      username: 'admin1',
      password: 'admin-pass-123',
      realName: '管理员',
      role: 'admin',
      adminKey: env.ADMIN_REGISTRATION_KEY,
    },
  });
  assert.equal(res.status, 200, JSON.stringify(res.data));
  return res.data.token;
}

async function registerUser(env, body, ip = '10.0.0.1') {
  const res = await call(env, 'POST', '/api/auth/register', { ip, body });
  return res;
}

// ---------------------------------------------------------------------------
// 认证与会话
// ---------------------------------------------------------------------------

test('管理员注册：错误密钥 403，正确密钥 200，重复注册 409', async () => {
  const env = makeEnv();
  seed(env);
  const bad = await registerUser(env, {
    username: 'admin1', password: 'admin-pass-123', realName: '管理员', role: 'admin', adminKey: 'wrong',
  });
  assert.equal(bad.status, 403);
  assert.equal(bad.data.code, 'ADMIN_KEY_INVALID');

  const ok = await registerUser(env, {
    username: 'admin1', password: 'admin-pass-123', realName: '管理员', role: 'admin', adminKey: env.ADMIN_REGISTRATION_KEY,
  });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.user.role, 'admin');

  const again = await registerUser(env, {
    username: 'admin2', password: 'admin-pass-123', realName: '管理员2', role: 'admin', adminKey: env.ADMIN_REGISTRATION_KEY,
  }, '10.0.0.2');
  assert.equal(again.status, 409);
  assert.equal(again.data.code, 'ADMIN_EXISTS');
});

test('旧版 base64 token 伪造已失效（401）', async () => {
  const env = makeEnv();
  seed(env);
  await registerAdmin(env);
  const forged = Buffer.from(JSON.stringify({ userId: 'admin_001', role: 'admin', exp: Date.now() + 3600000 })).toString('base64');
  const res = await call(env, 'GET', '/api/admin/users', { token: forged });
  assert.equal(res.status, 401);

  const forgedStudent = Buffer.from(JSON.stringify({ userId: 'probe', role: 'student', exp: Date.now() + 3600000 })).toString('base64');
  const res2 = await call(env, 'GET', '/api/admin/grades', { token: forgedStudent });
  assert.equal(res2.status, 401);

  const noAuth = await call(env, 'GET', '/api/admin/grades');
  assert.equal(noAuth.status, 401);
});

test('登出后会话失效；禁用用户后旧会话立即失效', async () => {
  const env = makeEnv();
  seed(env);
  const adminToken = await registerAdmin(env);
  const t = await registerUser(env, {
    username: 'teacher1', password: 'password123', realName: '王老师', role: 'teacher', inviteCode: 'TCODE0001',
  });
  assert.equal(t.status, 200);
  const teacherToken = t.data.token;

  assert.equal((await call(env, 'GET', '/api/auth/me', { token: teacherToken })).status, 200);

  const out = await call(env, 'POST', '/api/auth/logout', { token: teacherToken });
  assert.equal(out.status, 200);
  assert.equal((await call(env, 'GET', '/api/auth/me', { token: teacherToken })).status, 401);

  // 重新登录后由管理员禁用
  const login = await call(env, 'POST', '/api/auth/login', {
    body: { username: 'teacher1', password: 'password123' },
  });
  assert.equal(login.status, 200);
  const token2 = login.data.token;
  const teacherId = login.data.user.userId;

  const toggle = await call(env, 'PUT', `/api/admin/users/${teacherId}/toggle`, { token: adminToken });
  assert.equal(toggle.status, 200);
  assert.equal(toggle.data.status, 'disabled');

  // 禁用时已撤销全部会话：旧 token 直接失效（401）
  const me = await call(env, 'GET', '/api/auth/me', { token: token2 });
  assert.equal(me.status, 401);

  // 即使会话未被删除，只要 users.status 不是 active 也拒绝（403）
  env.DB.db.prepare("UPDATE users SET status = 'active' WHERE user_id = ?").run(teacherId);
  const login3 = await call(env, 'POST', '/api/auth/login', {
    body: { username: 'teacher1', password: 'password123' },
  });
  assert.equal(login3.status, 200);
  env.DB.db.prepare("UPDATE users SET status = 'disabled' WHERE user_id = ?").run(teacherId);
  const blocked = await call(env, 'GET', '/api/auth/me', { token: login3.data.token });
  assert.equal(blocked.status, 403);
  assert.equal(blocked.data.code, 'ACCOUNT_DISABLED');
});

test('旧 SHA-256 密码可登录并自动升级为 PBKDF2', async () => {
  const env = makeEnv();
  seed(env);
  const legacyHash = createHash('sha256').update('legacy-pass-1' + 'school-system-salt').digest('hex');
  env.DB.db
    .prepare(
      `INSERT INTO users (user_id, username, password_hash, real_name, role) VALUES ('user_legacy', 'legacy', ?, '旧用户', 'teacher')`
    )
    .run(legacyHash);

  const login = await call(env, 'POST', '/api/auth/login', {
    body: { username: 'legacy', password: 'legacy-pass-1' },
  });
  assert.equal(login.status, 200);

  const row = env.DB.db.prepare("SELECT password_hash FROM users WHERE user_id = 'user_legacy'").get();
  assert.match(row.password_hash, /^pbkdf2\$3000\$/);

  const again = await call(env, 'POST', '/api/auth/login', {
    body: { username: 'legacy', password: 'legacy-pass-1' },
  });
  assert.equal(again.status, 200);

  const wrong = await call(env, 'POST', '/api/auth/login', {
    body: { username: 'legacy', password: 'wrong-password' },
  });
  assert.equal(wrong.status, 401);
});

test('登录失败限流：第 21 次起返回 429', async () => {
  const env = makeEnv();
  seed(env);
  await registerAdmin(env);
  let last;
  for (let i = 0; i < 21; i++) {
    last = await call(env, 'POST', '/api/auth/login', {
      ip: '10.9.9.9',
      body: { username: 'admin1', password: 'wrong-password' },
    });
  }
  assert.equal(last.status, 429);
  assert.equal(last.data.code, 'RATE_LIMITED');
});

// ---------------------------------------------------------------------------
// 扫码登录（0005）
// ---------------------------------------------------------------------------

test('扫码登录：创建票据→手机确认→电脑端轮询领取会话（一次性、pollSecret 隔离）', async () => {
  const env = makeEnv();
  seed(env);
  await registerAdmin(env);

  const start = await call(env, 'POST', '/api/auth/qr/start', { ip: '10.2.0.1' });
  assert.equal(start.status, 200, JSON.stringify(start.data));
  const { ticket, pollSecret } = start.data;
  assert.match(ticket, /^[0-9a-f]{64}$/);
  assert.match(pollSecret, /^[0-9a-f]{64}$/);
  assert.ok(start.data.expiresAt > Date.now());

  // 库里只存摘要，不存明文
  const stored = env.DB.db.prepare('SELECT ticket_hash, poll_hash FROM qr_login_tickets').get();
  assert.ok(stored);
  assert.notEqual(stored.ticket_hash, ticket);
  assert.notEqual(stored.poll_hash, pollSecret);
  assert.notEqual(stored.ticket_hash, pollSecret);

  // 初始 pending
  let poll = await call(env, 'POST', '/api/auth/qr/poll', { ip: '10.2.0.1', body: { ticket, pollSecret } });
  assert.equal(poll.status, 200);
  assert.equal(poll.data.status, 'pending');

  // 只有 ticket（没有 pollSecret）或 pollSecret 错误 → invalid，且不消耗票据
  assert.equal((await call(env, 'POST', '/api/auth/qr/poll', { body: { ticket, pollSecret: 'f'.repeat(64) } })).data.status, 'invalid');
  assert.equal((await call(env, 'POST', '/api/auth/qr/poll', { body: { ticket } })).status, 400);

  // 手机端打开页面：pending
  const info = await call(env, 'GET', `/api/auth/qr/info?ticket=${ticket}`, { ip: '10.2.0.2' });
  assert.equal(info.status, 200);
  assert.equal(info.data.status, 'pending');

  // 密码错误：401，票据保持 pending，不消耗
  const bad = await call(env, 'POST', '/api/auth/qr/confirm', {
    ip: '10.2.0.2',
    body: { ticket, username: 'admin1', password: 'wrong-pass-1' },
  });
  assert.equal(bad.status, 401);
  assert.equal(bad.data.code, 'INVALID_CREDENTIALS');
  assert.equal((await call(env, 'GET', `/api/auth/qr/info?ticket=${ticket}`)).data.status, 'pending');

  // 正确密码：200，但响应里没有 token（手机端只确认，不能直接拿到会话）
  const ok = await call(env, 'POST', '/api/auth/qr/confirm', {
    ip: '10.2.0.2',
    body: { ticket, username: 'admin1', password: 'admin-pass-123' },
  });
  assert.equal(ok.status, 200, JSON.stringify(ok.data));
  assert.equal(ok.data.user.username, 'admin1');
  assert.equal(ok.data.user.role, 'admin');
  assert.equal(ok.data.token, undefined);

  // 已确认的票据不能再次确认（换 IP 也不行）
  const again = await call(env, 'POST', '/api/auth/qr/confirm', {
    ip: '10.2.0.3',
    body: { ticket, username: 'admin1', password: 'admin-pass-123' },
  });
  assert.equal(again.status, 409);
  assert.equal(again.data.code, 'QR_USED');
  assert.equal((await call(env, 'GET', `/api/auth/qr/info?ticket=${ticket}`)).data.status, 'confirmed');

  // 电脑端凭 pollSecret 领取会话：一次性，token 可用
  poll = await call(env, 'POST', '/api/auth/qr/poll', { ip: '10.2.0.1', body: { ticket, pollSecret } });
  assert.equal(poll.status, 200);
  assert.equal(poll.data.status, 'confirmed');
  assert.equal(poll.data.user.role, 'admin');
  assert.ok(poll.data.token);
  const me = await call(env, 'GET', '/api/auth/me', { token: poll.data.token });
  assert.equal(me.status, 200);
  assert.equal(me.data.username, 'admin1');

  // 领取后票据即删除：再次轮询 invalid；不能再确认
  assert.equal((await call(env, 'POST', '/api/auth/qr/poll', { body: { ticket, pollSecret } })).data.status, 'invalid');
  assert.equal((await call(env, 'POST', '/api/auth/qr/confirm', {
    body: { ticket, username: 'admin1', password: 'admin-pass-123' },
  })).status, 410);
});

test('扫码登录：票据过期失效；禁用账号无法确认/领取', async () => {
  const env = makeEnv();
  seed(env);
  const adminToken = await registerAdmin(env);
  const t = await registerUser(env, {
    username: 'teacher1', password: 'password123', realName: '王老师', role: 'teacher', inviteCode: 'TCODE0001',
  });
  assert.equal(t.status, 200);
  const teacherId = t.data.user.userId;

  // 过期票据：info → expired；confirm → 410 QR_EXPIRED；poll → expired
  let start = await call(env, 'POST', '/api/auth/qr/start', { ip: '10.3.0.1' });
  env.DB.db.prepare('UPDATE qr_login_tickets SET expires_at = ?').run(Date.now() - 1000);
  assert.equal((await call(env, 'GET', `/api/auth/qr/info?ticket=${start.data.ticket}`)).data.status, 'expired');
  const confirmExpired = await call(env, 'POST', '/api/auth/qr/confirm', {
    body: { ticket: start.data.ticket, username: 'teacher1', password: 'password123' },
  });
  assert.equal(confirmExpired.status, 410);
  assert.equal(confirmExpired.data.code, 'QR_EXPIRED');
  const pollExpired = await call(env, 'POST', '/api/auth/qr/poll', {
    body: { ticket: start.data.ticket, pollSecret: start.data.pollSecret },
  });
  assert.equal(pollExpired.data.status, 'expired');

  // 不存在的票据
  assert.equal((await call(env, 'GET', '/api/auth/qr/info?ticket=deadbeef')).data.status, 'invalid');
  assert.equal((await call(env, 'POST', '/api/auth/qr/confirm', {
    body: { ticket: 'deadbeef', username: 'teacher1', password: 'password123' },
  })).status, 410);

  // 确认前账号已被禁用 → 403 ACCOUNT_DISABLED
  start = await call(env, 'POST', '/api/auth/qr/start', { ip: '10.3.0.1' });
  assert.equal((await call(env, 'PUT', `/api/admin/users/${teacherId}/toggle`, { token: adminToken })).data.status, 'disabled');
  const blocked = await call(env, 'POST', '/api/auth/qr/confirm', {
    body: { ticket: start.data.ticket, username: 'teacher1', password: 'password123' },
  });
  assert.equal(blocked.status, 403);
  assert.equal(blocked.data.code, 'ACCOUNT_DISABLED');

  // 恢复账号 → 确认成功；领取前再被禁用 → 轮询领取 403，且票据已消耗
  assert.equal((await call(env, 'PUT', `/api/admin/users/${teacherId}/toggle`, { token: adminToken })).data.status, 'active');
  const ok = await call(env, 'POST', '/api/auth/qr/confirm', {
    body: { ticket: start.data.ticket, username: 'teacher1', password: 'password123' },
  });
  assert.equal(ok.status, 200, JSON.stringify(ok.data));
  await call(env, 'PUT', `/api/admin/users/${teacherId}/toggle`, { token: adminToken });
  const late = await call(env, 'POST', '/api/auth/qr/poll', {
    body: { ticket: start.data.ticket, pollSecret: start.data.pollSecret },
  });
  assert.equal(late.status, 403);
  assert.equal(late.data.code, 'ACCOUNT_DISABLED');
  assert.equal((await call(env, 'POST', '/api/auth/qr/poll', {
    body: { ticket: start.data.ticket, pollSecret: start.data.pollSecret },
  })).data.status, 'invalid');
});

test('扫码登录：确认接口与登录共用限流（错误密码 20 次后 429）', async () => {
  const env = makeEnv();
  seed(env);
  await registerAdmin(env);
  const start = await call(env, 'POST', '/api/auth/qr/start', { ip: '10.4.0.1' });
  let last;
  for (let i = 0; i < 21; i++) {
    last = await call(env, 'POST', '/api/auth/qr/confirm', {
      ip: '10.4.0.1',
      body: { ticket: start.data.ticket, username: 'admin1', password: 'wrong-password' },
    });
  }
  assert.equal(last.status, 429);
  assert.equal(last.data.code, 'RATE_LIMITED');

  // 同一 IP+用户名 走普通登录同样被限流（共用限流键，无法绕过）
  const login = await call(env, 'POST', '/api/auth/login', {
    ip: '10.4.0.1',
    body: { username: 'admin1', password: 'admin-pass-123' },
  });
  assert.equal(login.status, 429);
});

// ---------------------------------------------------------------------------
// 邀请码与注册
// ---------------------------------------------------------------------------

test('学生邀请码一次性；重名不烧邀请码；家长注册必须带正确邀请码', async () => {
  const env = makeEnv();
  seed(env);

  const ok = await registerUser(env, {
    username: 'stu1', password: 'password123', realName: '张三', role: 'student', inviteCode: 'S1CODE0001',
  });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.user.role, 'student');

  const reused = await registerUser(env, {
    username: 'stu1b', password: 'password123', realName: '张三', role: 'student', inviteCode: 'S1CODE0001',
  });
  assert.equal(reused.status, 409);
  assert.equal(reused.data.code, 'INVITE_USED');

  // 重名注册不应消耗新邀请码
  const dupName = await registerUser(env, {
    username: 'stu1', password: 'password123', realName: '李四', role: 'student', inviteCode: 'S3CODE0003',
  });
  assert.equal(dupName.status, 409);
  assert.equal(dupName.data.code, 'USERNAME_TAKEN');

  const stillUsable = await registerUser(env, {
    username: 'stu2', password: 'password123', realName: '李四', role: 'student', inviteCode: 'S3CODE0003',
  });
  assert.equal(stillUsable.status, 200);

  // 家长注册
  const noCode = await registerUser(env, {
    username: 'par1', password: 'password123', realName: '张父', role: 'parent',
  });
  assert.equal(noCode.status, 400);
  assert.equal(noCode.data.code, 'INVITE_REQUIRED');

  const wrongCode = await registerUser(env, {
    username: 'par1', password: 'password123', realName: '张父', role: 'parent', inviteCode: 'S2CODE0002',
  });
  assert.equal(wrongCode.status, 404);

  const parentOk = await registerUser(env, {
    username: 'par1', password: 'password123', realName: '张父', role: 'parent', inviteCode: 'P1CODE0001',
  });
  assert.equal(parentOk.status, 200);

  // 密码强度
  const weak = await registerUser(env, {
    username: 'weak1', password: '123456', realName: '弱密码', role: 'student', inviteCode: 'S2CODE0002',
  });
  assert.equal(weak.status, 400);
  assert.equal(weak.data.code, 'WEAK_PASSWORD');
});

test('邀请码列表返回 gradeId / usedCount，含家长码', async () => {
  const env = makeEnv();
  seed(env);
  const adminToken = await registerAdmin(env);
  await registerUser(env, {
    username: 'teacher1', password: 'password123', realName: '王老师', role: 'teacher', inviteCode: 'TCODE0001',
  });

  const classCodes = await call(env, 'GET', '/api/admin/invite-codes?type=class', { token: adminToken });
  assert.equal(classCodes.status, 200);
  const roles = new Set(classCodes.data.map((c) => c.role));
  assert.ok(roles.has('student') && roles.has('parent'));
  const parentCode = classCodes.data.find((c) => c.code === 'P1CODE0001');
  assert.equal(parentCode.gradeId, 'g1');
  assert.equal(parentCode.target, '1班');

  const teacherCodes = await call(env, 'GET', '/api/admin/invite-codes?type=teacher', { token: adminToken });
  const used = teacherCodes.data.find((c) => c.code === 'TCODE0001');
  assert.equal(used.usedCount, 1);

  // 生成新邀请码（带过期时间字段回显为 null）
  const created = await call(env, 'POST', '/api/admin/invite-codes', {
    token: adminToken,
    body: { type: 'class', target: '1班', gradeId: 'g1', role: 'student', codes: ['NEWCODE001'] },
  });
  assert.equal(created.status, 200);
  assert.equal(created.data.codes[0].code, 'NEWCODE001');
});

// ---------------------------------------------------------------------------
// 权限边界
// ---------------------------------------------------------------------------

async function setupSchool() {
  const env = makeEnv();
  seed(env);
  const adminToken = await registerAdmin(env);

  const teacher = await registerUser(env, {
    username: 'teacher1', password: 'password123', realName: '王老师', role: 'teacher', inviteCode: 'TCODE0001',
  });
  assert.equal(teacher.status, 200);
  const teacherToken = teacher.data.token;
  const teacherId = teacher.data.user.userId;

  const setIdent = await call(env, 'PUT', `/api/admin/teachers/${teacherId}/identities`, {
    token: adminToken,
    body: { classTeacherOf: ['高一1班'], subjectTeacherOf: [] },
  });
  assert.equal(setIdent.status, 200);

  // 重新登录以拿到带教师身份的 user 对象（requireAuth 每次查库，其实无需重登；保险起见）
  const teacherLogin = await call(env, 'POST', '/api/auth/login', {
    body: { username: 'teacher1', password: 'password123' },
  });
  const teacherToken2 = teacherLogin.data.token;

  const stu1 = await registerUser(env, {
    username: 'stu1', password: 'password123', realName: '张三', role: 'student', inviteCode: 'S1CODE0001',
  });
  const stu2 = await registerUser(env, {
    username: 'stu2', password: 'password123', realName: '李四', role: 'student', inviteCode: 'S3CODE0003',
  });
  const stu3 = await registerUser(env, {
    username: 'stu3', password: 'password123', realName: '王五', role: 'student', inviteCode: 'S2CODE0002',
  });
  assert.equal(stu1.status, 200);
  assert.equal(stu2.status, 200);
  assert.equal(stu3.status, 200);
  assert.ok(stu1.data.user.studentNo && stu2.data.user.studentNo && stu3.data.user.studentNo, '注册返回花名册学号');
  assert.equal(new Set([stu1.data.user.studentNo, stu2.data.user.studentNo, stu3.data.user.studentNo]).size, 3);

  const par1 = await registerUser(env, {
    username: 'par1', password: 'password123', realName: '张父', role: 'parent', inviteCode: 'P1CODE0001',
  });
  const par2 = await registerUser(env, {
    username: 'par2', password: 'password123', realName: '李母', role: 'parent', inviteCode: 'P2CODE0002',
  });

  return {
    env, adminToken, teacherToken: teacherToken2, teacherId,
    stu1: { token: stu1.data.token, id: stu1.data.user.userId, studentNo: stu1.data.user.studentNo, name: '张三' },
    stu2: { token: stu2.data.token, id: stu2.data.user.userId, studentNo: stu2.data.user.studentNo, name: '李四' },
    stu3: { token: stu3.data.token, id: stu3.data.user.userId, studentNo: stu3.data.user.studentNo, name: '王五' },
    par1: { token: par1.data.token, id: par1.data.user.userId },
    par2: { token: par2.data.token, id: par2.data.user.userId },
  };
}

test('学生无法访问管理/数据/他人信息', async () => {
  const s = await setupSchool();
  const { env, stu1, stu3 } = s;

  assert.equal((await call(env, 'GET', '/api/admin/grades', { token: stu1.token })).status, 403);
  assert.equal((await call(env, 'GET', '/api/admin/users', { token: stu1.token })).status, 403);
  assert.equal((await call(env, 'GET', '/api/students', { token: stu1.token })).status, 403);
  assert.equal((await call(env, 'GET', '/api/data/roster?className=高一1班', { token: stu1.token })).status, 403);
  assert.equal((await call(env, 'GET', '/api/data/points?className=__sys_class_store__', { token: stu1.token })).status, 403);
  assert.equal((await call(env, 'GET', '/api/exams?className=高一1班', { token: stu1.token })).status, 403);
  assert.equal((await call(env, 'GET', '/api/scores/exam/whatever', { token: stu1.token })).status, 403);
  assert.equal((await call(env, 'GET', '/api/scores/student/R001?className=高一1班', { token: stu1.token })).status, 403);
  assert.equal((await call(env, 'GET', `/api/scores/${stu3.id}`, { token: stu1.token })).status, 403);
  assert.equal((await call(env, 'GET', `/api/students/${stu3.id}`, { token: stu1.token })).status, 403);

  const own = await call(env, 'GET', `/api/students/${stu1.id}`, { token: stu1.token });
  assert.equal(own.status, 200);
  assert.equal(own.data.name, '张三');
  assert.equal(own.data.class, '1班');
  assert.equal(own.data.enrollmentDate.length > 0, true);

  const ownScores = await call(env, 'GET', `/api/scores/${stu1.id}`, { token: stu1.token });
  assert.equal(ownScores.status, 200);
  assert.ok(Array.isArray(ownScores.data));
});

test('教师只能读写任教班级的数据，且不能进管理接口', async () => {
  const s = await setupSchool();
  const { env, teacherToken, stu1, stu2, stu3 } = s;

  // 学生列表按班级裁剪：只有高一1班的 stu1/stu2
  const list = await call(env, 'GET', '/api/students', { token: teacherToken });
  assert.equal(list.status, 200);
  const names = list.data.map((x) => x.name).sort();
  assert.deepEqual(names, ['张三', '李四'].sort());

  // 花名册 / 积分：本班可读写，别班 403，系统数据区可访问（S3 前）
  assert.equal((await call(env, 'GET', '/api/data/roster?className=高一1班', { token: teacherToken })).status, 200);
  assert.equal((await call(env, 'GET', '/api/data/roster?className=高一2班', { token: teacherToken })).status, 403);
  assert.equal((await call(env, 'GET', '/api/data/points?className=__sys_class_store__', { token: teacherToken })).status, 200);

  const saveRoster = await call(env, 'POST', '/api/data/roster', {
    token: teacherToken,
    body: { className: '高一1班', data: [{ studentId: 'R001', name: '张三' }] },
  });
  assert.equal(saveRoster.status, 200);
  const readRoster = await call(env, 'GET', '/api/data/roster?className=高一1班', { token: teacherToken });
  assert.deepEqual(readRoster.data, [{ studentId: 'R001', name: '张三' }]);

  const saveOther = await call(env, 'POST', '/api/data/roster', {
    token: teacherToken,
    body: { className: '高一2班', data: [] },
  });
  assert.equal(saveOther.status, 403);

  // 考试：本班可，别班 403
  assert.equal((await call(env, 'GET', '/api/exams?className=高一1班', { token: teacherToken })).status, 200);
  assert.equal((await call(env, 'GET', '/api/exams?className=高一2班', { token: teacherToken })).status, 403);

  // 别班学生的详情/成绩 403
  assert.equal((await call(env, 'GET', `/api/students/${stu3.id}`, { token: teacherToken })).status, 403);
  assert.equal((await call(env, 'GET', `/api/scores/${stu3.id}`, { token: teacherToken })).status, 403);
  assert.equal((await call(env, 'GET', `/api/scores/${stu1.id}`, { token: teacherToken })).status, 200);

  // 管理接口 403
  assert.equal((await call(env, 'GET', '/api/admin/users', { token: teacherToken })).status, 403);
  assert.equal((await call(env, 'GET', '/api/admin/grades', { token: teacherToken })).status, 403);
  assert.equal((await call(env, 'POST', '/api/admin/invite-codes', { token: teacherToken, body: {} })).status, 403);
});

test('家长绑定需要 ID+姓名核验，不可覆盖他人绑定；家长只见已绑定孩子', async () => {
  const s = await setupSchool();
  const { env, stu1, stu2, par1, par2 } = s;

  const wrongName = await call(env, 'POST', '/api/parents/bind-student', {
    token: par1.token,
    body: { studentNo: stu1.studentNo, studentName: '错误姓名' },
  });
  assert.equal(wrongName.status, 403);
  assert.equal(wrongName.data.code, 'VERIFY_FAILED');

  const ok = await call(env, 'POST', '/api/parents/bind-student', {
    token: par1.token,
    body: { studentNo: stu1.studentNo, studentName: stu1.name },
  });
  assert.equal(ok.status, 200);

  const children = await call(env, 'GET', '/api/parents/children', { token: par1.token });
  assert.equal(children.status, 200);
  assert.equal(children.data.length, 1);
  assert.equal(children.data[0].studentId, stu1.studentNo);
  assert.equal(children.data[0].studentNo, stu1.studentNo);
  assert.equal(children.data[0].name, '张三');
  assert.equal(children.data[0].class, '高一1班');

  // 家长读自己孩子 OK，别人孩子 403（按学号；旧的按账号 id 的 /api/students 不再放行）
  assert.equal((await call(env, 'GET', `/api/scores/${stu1.studentNo}`, { token: par1.token })).status, 200);
  assert.equal((await call(env, 'GET', `/api/parents/children/${stu1.studentNo}/scores`, { token: par1.token })).status, 200);
  assert.equal((await call(env, 'GET', `/api/parents/children/${stu1.studentNo}/schedule`, { token: par1.token })).status, 200);
  assert.equal((await call(env, 'GET', `/api/parents/children/${stu2.studentNo}/scores`, { token: par1.token })).status, 403);
  assert.equal((await call(env, 'GET', `/api/scores/${stu2.studentNo}`, { token: par1.token })).status, 403);
  assert.equal((await call(env, 'GET', `/api/students/${stu1.id}`, { token: par1.token })).status, 403);
  assert.equal((await call(env, 'GET', '/api/data/roster?className=高一1班', { token: par1.token })).status, 403);
  assert.equal((await call(env, 'GET', '/api/admin/users', { token: par1.token })).status, 403);

  // 其他家长尝试绑定同一个学生 → 409
  const hijack = await call(env, 'POST', '/api/parents/bind-student', {
    token: par2.token,
    body: { studentNo: stu1.studentNo, studentName: stu1.name },
  });
  assert.equal(hijack.status, 409);
  assert.equal(hijack.data.code, 'ALREADY_BOUND');

  // 同一家长重复绑定幂等
  const again = await call(env, 'POST', '/api/parents/bind-student', {
    token: par1.token,
    body: { studentNo: stu1.studentNo, studentName: stu1.name },
  });
  assert.equal(again.status, 200);

  // 家长的 /api/students 也只返回已绑定孩子（学号）
  const list = await call(env, 'GET', '/api/students', { token: par1.token });
  assert.equal(list.status, 200);
  assert.deepEqual(list.data.map((x) => x.studentId), [stu1.studentNo]);
});

// ---------------------------------------------------------------------------
// 成绩链路
// ---------------------------------------------------------------------------

test('成绩链路：批量录入、统计、单次详情、趋势、按学生查询（含 0 分）', async () => {
  const s = await setupSchool();
  const { env, adminToken, teacherToken, stu1, par1 } = s;

  // 录入（含 0 分，验证不再把 0 当缺字段）
  const batch = await call(env, 'POST', '/api/scores/batch', {
    token: teacherToken,
    body: {
      className: '高一1班',
      examName: '期中考试',
      scoresData: [
        { studentId: 'R001', studentName: '张三', subject: '语文', score: 90 },
        { studentId: 'R002', studentName: '李四', subject: '语文', score: 59 },
        { studentId: 'R003', studentName: '陈五', subject: '语文', score: 0 },
      ],
    },
  });
  assert.equal(batch.status, 200, JSON.stringify(batch.data));
  const examId = batch.data.examId;

  // 别班写成绩 403
  const otherBatch = await call(env, 'POST', '/api/scores/batch', {
    token: teacherToken,
    body: { className: '高一2班', examName: '期中考试', scoresData: [{ studentId: 'X', studentName: 'X', subject: '语文', score: 1 }] },
  });
  assert.equal(otherBatch.status, 403);

  // 考试统计
  const exams = await call(env, 'GET', '/api/exams?className=高一1班', { token: teacherToken });
  assert.equal(exams.status, 200);
  assert.equal(exams.data.length, 1);
  assert.equal(exams.data[0].examName, '期中考试');
  assert.equal(exams.data[0].totalStudents, 3);
  const stat = exams.data[0].subjectStats[0];
  assert.equal(stat.subject, '语文');
  assert.equal(stat.count, 3);
  assert.equal(stat.max, 90);
  assert.equal(stat.min, 0);
  assert.equal(stat.passRate, (1 / 3 * 100).toFixed(1));

  // 单次考试详情（旧版因路由被抢占 + 缺列 500，现在必须通）
  const detail = await call(env, 'GET', `/api/scores/exam/${examId}`, { token: teacherToken });
  assert.equal(detail.status, 200, JSON.stringify(detail.data));
  assert.equal(detail.data.length, 3);
  assert.equal(detail.data[0].student_id, 'R001');
  assert.equal(typeof detail.data[0].created_at, 'string');

  // 别班考试详情 403
  const otherExam = await call(env, 'POST', '/api/scores/batch', {
    token: adminToken,
    body: { className: '高一2班', examName: '期末', scoresData: [{ studentId: 'Q1', studentName: '王五', subject: '数学', score: 100 }] },
  });
  assert.equal(otherExam.status, 200);
  const forbiddenDetail = await call(env, 'GET', `/api/scores/exam/${otherExam.data.examId}`, { token: teacherToken });
  assert.equal(forbiddenDetail.status, 403);

  // 个人趋势
  const trend = await call(env, 'GET', '/api/scores/student/R001?className=高一1班', { token: teacherToken });
  assert.equal(trend.status, 200);
  assert.deepEqual(trend.data, [{ exam_name: '期中考试', subject: '语文', score: 90 }]);
  const trendOther = await call(env, 'GET', '/api/scores/student/R001?className=高一2班', { token: teacherToken });
  assert.equal(trendOther.status, 403);

  // 同一考试重复保存：先删后插，不产生重复
  const resave = await call(env, 'POST', '/api/scores/batch', {
    token: teacherToken,
    body: { className: '高一1班', examName: '期中考试', scoresData: [{ studentId: 'R001', studentName: '张三', subject: '语文', score: 91 }] },
  });
  assert.equal(resave.status, 200);
  assert.equal(resave.data.examId, examId);
  const detail2 = await call(env, 'GET', `/api/scores/exam/${examId}`, { token: teacherToken });
  assert.equal(detail2.data.length, 1);
  assert.equal(detail2.data[0].score, 91);

  // 学生本人按学号（花名册 studentNo）查成绩
  const ownBatch = await call(env, 'POST', '/api/scores/batch', {
    token: teacherToken,
    body: { className: '高一1班', examName: '月考', scoresData: [{ studentId: stu1.studentNo, studentName: '张三', subject: '英语', score: 88 }] },
  });
  assert.equal(ownBatch.status, 200);
  const own = await call(env, 'GET', `/api/scores/${stu1.studentNo}`, { token: stu1.token });
  assert.equal(own.status, 200);
  assert.equal(own.data.length, 1);
  assert.equal(own.data[0].examType, '月考');
  assert.equal(own.data[0].score, 88);
  assert.ok(own.data[0].createdAt);

  // /api/me/scores 同一条数据
  const meScores = await call(env, 'GET', '/api/me/scores', { token: stu1.token });
  assert.equal(meScores.status, 200);
  assert.equal(meScores.data.length, 1);
  assert.equal(meScores.data[0].score, 88);

  // 家长读已绑定孩子的成绩
  const bind = await call(env, 'POST', '/api/parents/bind-student', {
    token: par1.token, body: { studentNo: stu1.studentNo, studentName: stu1.name },
  });
  assert.equal(bind.status, 200);
  const parScores = await call(env, 'GET', `/api/scores/${stu1.studentNo}`, { token: par1.token });
  assert.equal(parScores.status, 200);
  assert.equal(parScores.data.length, 1);

  // 非法数据被拒
  const bad = await call(env, 'POST', '/api/scores/batch', {
    token: teacherToken,
    body: { className: '高一1班', examName: '坏数据', scoresData: [{ studentId: 'R001', studentName: '张三', subject: '语文', score: 'abc' }] },
  });
  assert.equal(bad.status, 400);
});

// ---------------------------------------------------------------------------
// 管理接口与兼容性
// ---------------------------------------------------------------------------

test('管理员接口：年级/班级/用户/统计；响应不再泄漏 stack', async () => {
  const s = await setupSchool();
  const { env, adminToken, stu1 } = s;

  const grades = await call(env, 'GET', '/api/admin/grades', { token: adminToken });
  assert.equal(grades.status, 200);
  assert.equal(grades.data[0].gradeId, 'g1');
  assert.equal(grades.data[0].gradeName, '高一');
  const c1 = grades.data[0].classes.find((c) => c.className === '1班');
  assert.equal(c1.studentCount, 2);

  const addGrade = await call(env, 'POST', '/api/admin/grades', { token: adminToken, body: { gradeName: '高二' } });
  assert.equal(addGrade.status, 200);
  const addClass = await call(env, 'POST', '/api/admin/classes', {
    token: adminToken, body: { gradeId: addGrade.data.grade.gradeId, className: '1班' },
  });
  assert.equal(addClass.status, 200);

  const users = await call(env, 'GET', '/api/admin/users', { token: adminToken });
  assert.equal(users.status, 200);
  const studentUser = users.data.find((u) => u.userId === stu1.id);
  assert.equal(studentUser.class, '1班');
  assert.equal(users.data.some((u) => 'password_hash' in u), false);

  const stats = await call(env, 'GET', '/api/admin/stats', { token: adminToken });
  assert.equal(stats.status, 200);
  assert.equal(stats.data.totalStudents, 3);
  assert.equal(stats.data.totalTeachers, 1);

  const missing = await call(env, 'GET', '/api/admin/nope', { token: adminToken });
  assert.equal(missing.status, 404);
  assert.equal('stack' in missing.data, false);
});

test('不存在的接口返回统一 404 JSON；未登录 401', async () => {
  const env = makeEnv();
  const r = await call(env, 'GET', '/api/whatever');
  assert.equal(r.status, 404);
  assert.equal(r.data.code, 'NOT_FOUND');
  assert.equal(typeof r.data.error, 'string');
});

// ---------------------------------------------------------------------------
// S3：class_data 版本化 + 兼容层
// ---------------------------------------------------------------------------

test('S3 class-data：创建/版本递增/过期写入 409 带 current/不同 key 互不影响', async () => {
  const s = await setupSchool();
  const { env, teacherToken, adminToken, stu1, par1 } = s;
  const base = '/api/class-data';

  let r = await call(env, 'GET', `${base}?className=高一1班`, { token: teacherToken });
  assert.equal(r.status, 200);
  assert.ok(r.data.items.roster, '注册自动补录花名册后已有 roster 行');

  // 新建 schedule (baseVersion 0) → v1
  r = await call(env, 'PUT', base, { token: teacherToken, body: { className: '高一1班', key: 'schedule', baseVersion: 0, value: { a: 1 } } });
  assert.equal(r.status, 200);
  assert.equal(r.data.version, 1);

  // 另一个 key 同时新建 → 不受影响
  r = await call(env, 'PUT', base, { token: teacherToken, body: { className: '高一1班', key: 'finance', baseVersion: 0, value: [{ x: 1 }] } });
  assert.equal(r.status, 200);
  assert.equal(r.data.version, 1);

  // 同 key 再次 baseVersion 0 → 409 + current
  r = await call(env, 'PUT', base, { token: teacherToken, body: { className: '高一1班', key: 'schedule', baseVersion: 0, value: { a: 2 } } });
  assert.equal(r.status, 409);
  assert.equal(r.data.code, 'VERSION_CONFLICT');
  assert.deepEqual(r.data.current.value, { a: 1 });
  assert.equal(r.data.current.version, 1);

  // 正常更新 baseVersion 1 → v2
  r = await call(env, 'PUT', base, { token: teacherToken, body: { className: '高一1班', key: 'schedule', baseVersion: 1, value: { a: 2 } } });
  assert.equal(r.status, 200);
  assert.equal(r.data.version, 2);

  // 过期 baseVersion（另一台设备的旧副本）→ 409 + current 为最新
  r = await call(env, 'PUT', base, { token: teacherToken, body: { className: '高一1班', key: 'schedule', baseVersion: 1, value: { a: 3 } } });
  assert.equal(r.status, 409);
  assert.equal(r.data.code, 'VERSION_CONFLICT');
  assert.equal(r.data.current.version, 2);
  assert.deepEqual(r.data.current.value, { a: 2 });

  // GET 全部 / keys 过滤
  r = await call(env, 'GET', `${base}?className=高一1班`, { token: teacherToken });
  assert.equal(r.status, 200);
  assert.equal(r.data.items.schedule.version, 2);
  assert.deepEqual(r.data.items.finance.value, [{ x: 1 }]);
  r = await call(env, 'GET', `${base}?className=高一1班&keys=schedule`, { token: teacherToken });
  assert.deepEqual(Object.keys(r.data.items), ['schedule']);

  // 权限：别班 403；学生/家长 403；admin 可写任意班
  assert.equal((await call(env, 'PUT', base, { token: teacherToken, body: { className: '高一2班', key: 'schedule', baseVersion: 0, value: 1 } })).status, 403);
  assert.equal((await call(env, 'GET', `${base}?className=高一1班`, { token: stu1.token })).status, 403);
  assert.equal((await call(env, 'GET', `${base}?className=高一1班`, { token: par1.token })).status, 403);
  assert.equal((await call(env, 'PUT', base, { token: adminToken, body: { className: '高一2班', key: 'schedule', baseVersion: 0, value: 1 } })).status, 200);

  // 校验：非法 key / 缺 baseVersion
  assert.equal((await call(env, 'PUT', base, { token: teacherToken, body: { className: '高一1班', key: 'bad key!', baseVersion: 1, value: 1 } })).status, 400);
  assert.equal((await call(env, 'PUT', base, { token: teacherToken, body: { className: '高一1班', key: 'schedule', value: 1 } })).status, 400);
  assert.equal((await call(env, 'PUT', base, { token: teacherToken, body: { className: '高一1班', key: 'schedule', baseVersion: 1 } })).status, 400);
});

test('S3 兼容层：共享 blob 写入 410；legacy roster 与 class-data 共用同一行并递增版本', async () => {
  const s = await setupSchool();
  const { env, teacherToken } = s;

  let r = await call(env, 'POST', '/api/data/points', { token: teacherToken, body: { className: '__sys_class_store__', data: [] } });
  assert.equal(r.status, 410);
  assert.equal(r.data.code, 'CLIENT_OUTDATED');

  let g0 = await call(env, 'GET', '/api/class-data?className=高一1班&keys=roster', { token: teacherToken });
  const baseV = g0.data.items.roster.version;

  r = await call(env, 'POST', '/api/data/roster', { token: teacherToken, body: { className: '高一1班', data: [{ studentId: 'R1', name: '张三' }] } });
  assert.equal(r.status, 200);
  let g = await call(env, 'GET', '/api/class-data?className=高一1班&keys=roster', { token: teacherToken });
  assert.equal(g.data.items.roster.version, baseV + 1);
  assert.deepEqual(g.data.items.roster.value, [{ studentId: 'R1', name: '张三' }]);

  r = await call(env, 'PUT', '/api/class-data', { token: teacherToken, body: { className: '高一1班', key: 'roster', baseVersion: baseV + 1, value: [{ studentId: 'R2', name: '李四' }] } });
  assert.equal(r.status, 200);
  assert.equal(r.data.version, baseV + 2);

  const legacy = await call(env, 'GET', '/api/data/roster?className=高一1班', { token: teacherToken });
  assert.equal(legacy.status, 200);
  assert.deepEqual(legacy.data, [{ studentId: 'R2', name: '李四' }]);

  r = await call(env, 'POST', '/api/data/roster', { token: teacherToken, body: { className: '高一1班', data: [{ studentId: 'R3', name: '王五' }] } });
  assert.equal(r.status, 200);
  g = await call(env, 'GET', '/api/class-data?className=高一1班&keys=roster', { token: teacherToken });
  assert.equal(g.data.items.roster.version, baseV + 3);

  // 旧客户端 GET __sys_class_store__：从 class_data 重建
  await env.DB.prepare("INSERT INTO class_data (class_name, data_key, value_json, version, updated_by) VALUES ('高一1班', 'schedule', '{\"a\":1}', 1, 'x')").run();
  const legacyStore = await call(env, 'GET', '/api/data/points?className=__sys_class_store__', { token: teacherToken });
  assert.equal(legacyStore.status, 200);
  const rec = legacyStore.data.find((x) => x.recKey === 'schedule::高一1班');
  assert.ok(rec && rec.recValue.a === 1);
  // 别的班的 key 不出现在本教师的旧格式重建结果里
  await env.DB.prepare("INSERT INTO class_data (class_name, data_key, value_json, version, updated_by) VALUES ('高一2班', 'schedule', '{\"b\":2}', 1, 'x')").run();
  const legacyStore2 = await call(env, 'GET', '/api/data/points?className=__sys_class_store__', { token: teacherToken });
  assert.equal(legacyStore2.data.some((x) => x.recKey === 'schedule::高一2班'), false);
});

// ---------------------------------------------------------------------------
// 连通性 Phase A：学生身份桥 + /api/me/* + 家长按学号查看 + 教师花名册绑定
// ---------------------------------------------------------------------------

test('连通性：学生注册自动补录花名册并绑定；/api/me/* 与家长端读到同一份成绩/课表/积分/座位/班委', async () => {
  const s = await setupSchool();
  const { env, teacherToken, stu1, stu2, stu3, par1 } = s;

  let r = await call(env, 'GET', '/api/me/student', { token: stu1.token });
  assert.equal(r.status, 200);
  assert.equal(r.data.student.studentNo, stu1.studentNo);
  assert.equal(r.data.student.class, '高一1班');
  assert.equal(r.data.student.name, '张三');

  // 教师花名册已被注册自动补录
  const cd = await call(env, 'GET', '/api/class-data?className=高一1班&keys=roster', { token: teacherToken });
  const roster = cd.data.items.roster.value;
  assert.ok(roster.some((x) => x.studentId === stu1.studentNo && x.name === '张三'));

  // 教师端保存课表 / 积分 / 座位 / 班委（class_data）
  assert.equal((await call(env, 'PUT', '/api/class-data', { token: teacherToken, body: { className: '高一1班', key: 'schedule', baseVersion: 0, value: { 我的课表: { periodTimes: [{ period: 1, startTime: '08:00', endTime: '08:45', timeSlot: '早上' }], courses: [{ day: 1, period: 1, courseName: '语文', className: '王老师' }] } } } })).status, 200);
  assert.equal((await call(env, 'PUT', '/api/class-data', { token: teacherToken, body: { className: '高一1班', key: 'points', baseVersion: 0, value: [{ studentId: stu1.studentNo, studentName: '张三', date: '2026-12-01', points: 3, reason: '值日' }, { studentId: stu1.studentNo, studentName: '张三', date: '2026-12-02', points: -1, reason: '迟到' }, { studentId: stu2.studentNo, studentName: '李四', date: '2026-12-02', points: 5, reason: 'x' }] } })).status, 200);
  assert.equal((await call(env, 'PUT', '/api/class-data', { token: teacherToken, body: { className: '高一1班', key: 'seating', baseVersion: 0, value: { rows: 6, cols: 7, seats: { '2-3': stu1.studentNo } } } })).status, 200);
  assert.equal((await call(env, 'PUT', '/api/class-data', { token: teacherToken, body: { className: '高一1班', key: 'committee', baseVersion: 0, value: [{ studentId: stu1.studentNo, studentName: '张三', position: '班长' }] } })).status, 200);
  assert.equal((await call(env, 'POST', '/api/scores/batch', { token: teacherToken, body: { className: '高一1班', examName: '期中考试', scoresData: [{ studentId: stu1.studentNo, studentName: '张三', subject: '语文', score: 91 }, { studentId: stu1.studentNo, studentName: '张三', subject: '数学', score: 80 }] } })).status, 200);

  // 学生端
  const meScores = await call(env, 'GET', '/api/me/scores', { token: stu1.token });
  assert.equal(meScores.status, 200);
  assert.equal(meScores.data.length, 2);
  const meSched = await call(env, 'GET', '/api/me/schedule', { token: stu1.token });
  assert.equal(meSched.data.schedule['我的课表'].courses[0].courseName, '语文');
  const mePoints = await call(env, 'GET', '/api/me/points', { token: stu1.token });
  assert.equal(mePoints.data.total, 2);
  assert.equal(mePoints.data.count, 2);
  const meSeat = await call(env, 'GET', '/api/me/seat', { token: stu1.token });
  assert.equal(meSeat.data.seat.seatKey, '2-3');
  assert.equal(meSeat.data.seat.row, 2);
  const meCom = await call(env, 'GET', '/api/me/committee', { token: stu1.token });
  assert.equal(meCom.data.items[0].position, '班长');

  const ov = await call(env, 'GET', '/api/me/overview', { token: stu1.token });
  assert.equal(ov.status, 200);
  assert.equal(ov.data.scoreCount, 2);
  assert.equal(ov.data.pointsTotal, 2);
  assert.equal(ov.data.seat.seatKey, '2-3');

  // 同班 stu2 只看自己的积分；别班 stu3 看不到本班课表
  const p2 = await call(env, 'GET', '/api/me/points', { token: stu2.token });
  assert.equal(p2.data.total, 5);
  assert.equal(p2.data.count, 1);
  const sched3 = await call(env, 'GET', '/api/me/schedule', { token: stu3.token });
  assert.equal(sched3.status, 200);
  assert.equal(sched3.data.schedule, null);
  // 未登录 401
  assert.equal((await call(env, 'GET', '/api/me/student')).status, 401);

  // 家长按学号+姓名绑定后读同一份数据
  assert.equal((await call(env, 'POST', '/api/parents/bind-student', { token: par1.token, body: { studentNo: stu1.studentNo, studentName: '张三' } })).status, 200);
  const pc = await call(env, 'GET', '/api/parents/children', { token: par1.token });
  assert.equal(pc.data[0].studentNo, stu1.studentNo);
  assert.equal((await call(env, 'GET', `/api/parents/children/${stu1.studentNo}/scores`, { token: par1.token })).data.length, 2);
  const pSched = await call(env, 'GET', `/api/parents/children/${stu1.studentNo}/schedule`, { token: par1.token });
  assert.equal(pSched.data.schedule['我的课表'].courses[0].courseName, '语文');
  assert.equal((await call(env, 'GET', `/api/parents/children/${stu1.studentNo}/points`, { token: par1.token })).data.total, 2);
  assert.equal((await call(env, 'GET', `/api/parents/children/${stu1.studentNo}/seat`, { token: par1.token })).data.seat.seatKey, '2-3');
  assert.equal((await call(env, 'GET', `/api/parents/children/${stu1.studentNo}/committee`, { token: par1.token })).data.items[0].position, '班长');
  const pOv = await call(env, 'GET', '/api/me/overview', { token: par1.token });
  assert.equal(pOv.data.role, 'parent');
  assert.equal(pOv.data.children.length, 1);
  // 未绑定孩子 403
  assert.equal((await call(env, 'GET', `/api/parents/children/${stu2.studentNo}/scores`, { token: par1.token })).status, 403);
});

test('连通性：注册按姓名认领已有学号；同名多个→待认领→教师手动绑定/解绑；花名册同步 profiles', async () => {
  const s = await setupSchool();
  const { env, adminToken, teacherToken } = s;

  // 教师端花名册追加：李雷（唯一）+ 两个韩梅梅（同名）
  let cd = await call(env, 'GET', '/api/class-data?className=高一1班&keys=roster', { token: teacherToken });
  const roster = cd.data.items.roster.value;
  const baseV = cd.data.items.roster.version;
  roster.push({ studentId: '9901', name: '李雷' }, { studentId: '9902', name: '韩梅梅' }, { studentId: '9903', name: '韩梅梅' });
  const put = await call(env, 'PUT', '/api/class-data', { token: teacherToken, body: { className: '高一1班', key: 'roster', baseVersion: baseV, value: roster } });
  assert.equal(put.status, 200);

  // 管理员生成两个新学生邀请码
  assert.equal((await call(env, 'POST', '/api/admin/invite-codes', { token: adminToken, body: { type: 'class', target: '1班', gradeId: 'g1', role: 'student', codes: ['LLCODE001', 'HMCODE001'] } })).status, 200);

  // 李雷注册 → 认领 9901，不新增花名册
  const ll = await registerUser(env, { username: 'lilei', password: 'password123', realName: '李雷', role: 'student', inviteCode: 'LLCODE001' });
  assert.equal(ll.status, 200);
  assert.equal(ll.data.user.studentNo, '9901');
  const meLl = await call(env, 'GET', '/api/me/student', { token: ll.data.token });
  assert.equal(meLl.status, 200);
  assert.equal(meLl.data.student.studentNo, '9901');
  cd = await call(env, 'GET', '/api/class-data?className=高一1班&keys=roster', { token: teacherToken });
  assert.equal(cd.data.items.roster.value.filter((x) => x.name === '李雷').length, 1);

  // 韩梅梅注册 → 同名多个，不自动认领：studentNo 为空，/api/me/student 404 NOT_LINKED
  const hm = await registerUser(env, { username: 'hanmm', password: 'password123', realName: '韩梅梅', role: 'student', inviteCode: 'HMCODE001' });
  assert.equal(hm.status, 200);
  assert.equal(hm.data.user.studentNo, '');
  const hmId = hm.data.user.userId;
  const meHm = await call(env, 'GET', '/api/me/student', { token: hm.data.token });
  assert.equal(meHm.status, 404);
  assert.equal(meHm.data.code, 'NOT_LINKED');

  // 教师看绑定状态：9901 已绑定，9902/9903 未绑定；pending 里有韩梅梅
  const status = await call(env, 'GET', `/api/teacher/roster-status?className=${encodeURIComponent('高一1班')}`, { token: teacherToken });
  assert.equal(status.status, 200);
  const row9901 = status.data.roster.find((x) => x.studentNo === '9901');
  assert.equal(row9901.bound, true);
  assert.equal(row9901.username, 'lilei');
  assert.equal(status.data.roster.find((x) => x.studentNo === '9902').bound, false);
  assert.ok(status.data.pending.some((x) => x.userId === hmId && x.name === '韩梅梅'));

  // 学生不能调教师绑定接口
  assert.equal((await call(env, 'GET', `/api/teacher/roster-status?className=${encodeURIComponent('高一1班')}`, { token: hm.data.token })).status, 403);

  // 手动绑定到 9902
  const bind = await call(env, 'POST', '/api/teacher/roster-bind', { token: teacherToken, body: { className: '高一1班', studentNo: '9902', userId: hmId } });
  assert.equal(bind.status, 200);
  const meHm2 = await call(env, 'GET', '/api/me/student', { token: hm.data.token });
  assert.equal(meHm2.status, 200);
  assert.equal(meHm2.data.student.studentNo, '9902');
  // 同一账号再绑 9903 → 409
  assert.equal((await call(env, 'POST', '/api/teacher/roster-bind', { token: teacherToken, body: { className: '高一1班', studentNo: '9903', userId: hmId } })).status, 409);
  // 已绑定状态 pending 里不再有
  const status2 = await call(env, 'GET', `/api/teacher/roster-status?className=${encodeURIComponent('高一1班')}`, { token: teacherToken });
  assert.ok(!status2.data.pending.some((x) => x.userId === hmId));

  // 解绑 → /api/me/student 404
  assert.equal((await call(env, 'POST', '/api/teacher/roster-unbind', { token: teacherToken, body: { className: '高一1班', studentNo: '9902' } })).status, 200);
  assert.equal((await call(env, 'GET', '/api/me/student', { token: hm.data.token })).status, 404);

  // 花名册保存同步：新增 9905 → profiles 有；删除未绑定的 9905 → profile 删除；已绑定的 9901 删花名册仍保留 profile
  cd = await call(env, 'GET', '/api/class-data?className=高一1班&keys=roster', { token: teacherToken });
  let v = cd.data.items.roster.version;
  let list = cd.data.items.roster.value.concat([{ studentId: '9905', name: '新同学' }]);
  assert.equal((await call(env, 'PUT', '/api/class-data', { token: teacherToken, body: { className: '高一1班', key: 'roster', baseVersion: v, value: list } })).status, 200);
  assert.ok(await env.DB.prepare("SELECT 1 AS ok FROM student_profiles WHERE student_no = '9905'").first());
  cd = await call(env, 'GET', '/api/class-data?className=高一1班&keys=roster', { token: teacherToken });
  v = cd.data.items.roster.version;
  list = cd.data.items.roster.value.filter((x) => x.studentId !== '9905' && x.studentId !== '9901');
  assert.equal((await call(env, 'PUT', '/api/class-data', { token: teacherToken, body: { className: '高一1班', key: 'roster', baseVersion: v, value: list } })).status, 200);
  assert.equal(await env.DB.prepare("SELECT 1 AS ok FROM student_profiles WHERE student_no = '9905'").first(), null);
  const kept = await env.DB.prepare("SELECT user_id FROM student_profiles WHERE student_no = '9901'").first();
  assert.ok(kept && kept.user_id, '已绑定账号的 profile 保留');
});

test('通知公告：管理员全校、教师本班、学生/家长可见范围与已读回执', async () => {
  const s = await setupSchool();
  const { env, adminToken, teacherToken, stu1, stu2, stu3, par1, par2 } = s;

  // par1→stu1(高一1班)，par2→stu3(高一2班)
  assert.equal((await call(env, 'POST', '/api/parents/bind-student', { token: par1.token, body: { studentNo: stu1.studentNo, studentName: stu1.name } })).status, 200);
  assert.equal((await call(env, 'POST', '/api/parents/bind-student', { token: par2.token, body: { studentNo: stu3.studentNo, studentName: stu3.name } })).status, 200);

  let r = await call(env, 'POST', '/api/notices', { token: adminToken, body: { title: '全校通知', body: '明天放假', audienceType: 'all', pinned: true } });
  assert.equal(r.status, 200);
  const allId = r.data.noticeId;

  r = await call(env, 'POST', '/api/notices', { token: teacherToken, body: { title: '本班通知', body: '周五家长会', audienceType: 'class', audienceValue: '高一1班' } });
  assert.equal(r.status, 200);
  const classId = r.data.noticeId;

  // 权限：教师不能发全校/别班；学生不能发
  assert.equal((await call(env, 'POST', '/api/notices', { token: teacherToken, body: { title: 'x', body: 'y', audienceType: 'all' } })).status, 403);
  assert.equal((await call(env, 'POST', '/api/notices', { token: teacherToken, body: { title: 'x', body: 'y', audienceType: 'class', audienceValue: '高一2班' } })).status, 403);
  assert.equal((await call(env, 'POST', '/api/notices', { token: stu1.token, body: { title: 'x', body: 'y', audienceType: 'all' } })).status, 403);
  assert.equal((await call(env, 'POST', '/api/notices', { token: teacherToken, body: { title: '', body: 'y', audienceType: 'class', audienceValue: '高一1班' } })).status, 400);

  // 可见范围
  const list1 = await call(env, 'GET', '/api/notices', { token: stu1.token });
  assert.equal(list1.status, 200);
  assert.equal(list1.data.length, 2);
  assert.equal(list1.data[0].noticeId, allId); // pinned 在前
  assert.equal(list1.data.find((n) => n.noticeId === allId).read, false);
  const list3 = await call(env, 'GET', '/api/notices', { token: stu3.token });
  assert.deepEqual(list3.data.map((n) => n.noticeId), [allId]);

  const pList1 = await call(env, 'GET', '/api/notices', { token: par1.token });
  assert.equal(pList1.data.length, 2);
  const pList2 = await call(env, 'GET', '/api/notices', { token: par2.token });
  assert.equal(pList2.data.length, 1);

  // 已读回执（幂等）
  assert.equal((await call(env, 'POST', `/api/notices/${classId}/read`, { token: stu1.token })).status, 200);
  assert.equal((await call(env, 'POST', `/api/notices/${classId}/read`, { token: stu1.token })).status, 200);
  const listAfter = await call(env, 'GET', '/api/notices', { token: stu1.token });
  assert.equal(listAfter.data.find((n) => n.noticeId === classId).read, true);
  assert.equal(listAfter.data.find((n) => n.noticeId === allId).read, false);

  // overview 未读数：还剩 allId 未读
  const ov = await call(env, 'GET', '/api/me/overview', { token: stu1.token });
  assert.equal(ov.data.unreadNotices, 1);
  // 别班学生不能把本班通知标已读
  assert.equal((await call(env, 'POST', `/api/notices/${classId}/read`, { token: stu3.token })).status, 403);

  // 教师 sent 列表带已读人数
  const sent = await call(env, 'GET', '/api/notices?scope=sent', { token: teacherToken });
  assert.equal(sent.status, 200);
  assert.equal(sent.data.find((n) => n.noticeId === classId).readCount, 1);

  // 删除：教师不能删管理员的全校通知；管理员可删
  assert.equal((await call(env, 'DELETE', `/api/notices/${allId}`, { token: teacherToken })).status, 403);
  assert.equal((await call(env, 'DELETE', `/api/notices/${allId}`, { token: adminToken })).status, 200);
  const listEnd = await call(env, 'GET', '/api/notices', { token: stu1.token });
  assert.equal(listEnd.data.some((n) => n.noticeId === allId), false);

  // 管理员新闻：按角色（只发给家长）
  r = await call(env, 'POST', '/api/notices', { token: adminToken, body: { title: '家长会', body: '全体家长', audienceType: 'role', audienceValue: 'parent' } });
  assert.equal(r.status, 200);
  assert.ok((await call(env, 'GET', '/api/notices', { token: par1.token })).data.some((n) => n.title === '家长会'));
  assert.ok(!(await call(env, 'GET', '/api/notices', { token: stu1.token })).data.some((n) => n.title === '家长会'));
});

// ---------------------------------------------------------------------------

let passed = 0;
let failed = 0;
for (const t of tests) {
  try {
    await t.fn();
    passed++;
    console.log(`  PASS  ${t.name}`);
  } catch (err) {
    failed++;
    console.error(`  FAIL  ${t.name}`);
    console.error(String(err && err.stack ? err.stack : err).split('\n').slice(0, 6).join('\n'));
  }
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
