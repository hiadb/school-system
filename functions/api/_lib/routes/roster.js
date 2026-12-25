// 教师端：花名册账号绑定状态 / 待认领注册学生 / 手动绑定与解绑

import { ApiError, json, readJson, str } from '../http.js';
import { requireAuth } from '../auth.js';
import { assertClassAccess, teacherClassSet } from '../permissions.js';
import { safeParse } from '../studentdata.js';

function requireTeacherOrAdmin(user) {
  if (user.role !== 'teacher' && user.role !== 'admin') {
    throw new ApiError(403, '无权限', 'FORBIDDEN');
  }
}

export async function handleRoster(request, env, url, path) {
  if (!path.startsWith('/api/teacher/roster-')) return null;
  const method = request.method;

  // ============ 花名册绑定状态 + 待认领学生 ============
  if (path === '/api/teacher/roster-status' && method === 'GET') {
    const user = await requireAuth(request, env);
    requireTeacherOrAdmin(user);

    const className = str(url.searchParams.get('className') || '', 100);
    if (!className) throw new ApiError(400, '缺少班级', 'MISSING_CLASS');
    assertClassAccess(user, className);

    const rosterRow = await env.DB.prepare(
      "SELECT value_json FROM class_data WHERE class_name = ? AND data_key = 'roster'"
    )
      .bind(className)
      .first();
    let roster = rosterRow ? safeParse(rosterRow.value_json) : [];
    if (!Array.isArray(roster)) roster = [];

    const { results: profiles } = await env.DB.prepare(
      'SELECT student_no, name, user_id FROM student_profiles WHERE class_name = ?'
    )
      .bind(className)
      .all();
    const byNo = new Map((profiles || []).map((p) => [p.student_no, p]));

    // 绑定账号的用户名 / 状态
    const userIds = [...new Set((profiles || []).map((p) => p.user_id).filter(Boolean))];
    const users = new Map();
    for (const uid of userIds) {
      const u = await env.DB.prepare('SELECT user_id, username, status FROM users WHERE user_id = ?')
        .bind(uid)
        .first();
      if (u) users.set(uid, u);
    }

    const list = roster.map((s) => {
      const no = String((s && s.studentId) || '').trim();
      const p = byNo.get(no);
      const uid = p ? p.user_id : null;
      const u = uid ? users.get(uid) : null;
      return {
        studentNo: no,
        studentId: no,
        name: (s && s.name) || (p && p.name) || '',
        bound: !!uid,
        userId: uid || '',
        username: u ? u.username : '',
        accountStatus: u ? u.status : '',
      };
    });

    // 待认领：已注册但未绑定任何 profile 的学生账号（legacy students 行）
    const { results: pendingRows } = await env.DB.prepare(
      `SELECT s.student_id, s.name, s.username, s.class
         FROM students s
        WHERE NOT EXISTS (SELECT 1 FROM student_profiles p WHERE p.user_id = s.student_id)
          AND (s.class = ? OR (s.class <> '' AND ? LIKE '%' || s.class))`
    )
      .bind(className, className)
      .all();

    const pending = (pendingRows || []).map((s) => ({
      userId: s.student_id,
      name: s.name || '',
      username: s.username || '',
      class: s.class || '',
    }));

    return json({ success: true, className, roster: list, pending });
  }

  // ============ 手动绑定：学号 ← 账号 ============
  if (path === '/api/teacher/roster-bind' && method === 'POST') {
    const user = await requireAuth(request, env);
    requireTeacherOrAdmin(user);
    const body = await readJson(request);
    const className = str(body.className, 100);
    const studentNo = str(body.studentNo, 64);
    const userId = str(body.userId, 64);
    if (!className || !studentNo || !userId) {
      throw new ApiError(400, '缺少必填字段', 'MISSING_FIELD');
    }
    assertClassAccess(user, className);

    const profile = await env.DB.prepare('SELECT * FROM student_profiles WHERE student_no = ?')
      .bind(studentNo)
      .first();
    if (!profile) throw new ApiError(404, '学号不在花名册中', 'STUDENT_NOT_FOUND');
    if (profile.class_name && profile.class_name !== className) {
      throw new ApiError(400, '学号不属于该班级', 'CLASS_MISMATCH');
    }

    const target = await env.DB.prepare('SELECT user_id, role, username FROM users WHERE user_id = ?')
      .bind(userId)
      .first();
    if (!target || target.role !== 'student') {
      throw new ApiError(404, '学生账号不存在', 'ACCOUNT_NOT_FOUND');
    }
    if (profile.user_id && profile.user_id !== userId) {
      throw new ApiError(409, '该学号已绑定其他账号，请先解绑', 'ALREADY_BOUND');
    }
    const other = await env.DB.prepare(
      'SELECT student_no FROM student_profiles WHERE user_id = ? AND student_no <> ?'
    )
      .bind(userId, studentNo)
      .first();
    if (other) throw new ApiError(409, '该账号已绑定其他学号，请先解绑', 'ACCOUNT_BOUND');

    await env.DB.prepare(
      "UPDATE student_profiles SET user_id = ?, bound_at = ?, source = 'manual' WHERE student_no = ?"
    )
      .bind(userId, new Date().toISOString(), studentNo)
      .run();

    // 兼容：同步旧 students 行的 parent_id 等不动；只清理可能遗留的 pending 归属展示
    return json({ success: true, message: '绑定成功' });
  }

  // ============ 解绑 ============
  if (path === '/api/teacher/roster-unbind' && method === 'POST') {
    const user = await requireAuth(request, env);
    requireTeacherOrAdmin(user);
    const body = await readJson(request);
    const className = str(body.className, 100);
    const studentNo = str(body.studentNo, 64);
    if (!className || !studentNo) throw new ApiError(400, '缺少必填字段', 'MISSING_FIELD');
    assertClassAccess(user, className);

    const profile = await env.DB.prepare('SELECT * FROM student_profiles WHERE student_no = ?')
      .bind(studentNo)
      .first();
    if (!profile) throw new ApiError(404, '学号不存在', 'STUDENT_NOT_FOUND');
    await env.DB.prepare(
      'UPDATE student_profiles SET user_id = NULL, bound_at = NULL WHERE student_no = ?'
    )
      .bind(studentNo)
      .run();
    return json({ success: true, message: '已解绑' });
  }

  return null;
}
