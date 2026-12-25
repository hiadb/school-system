// /api/admin/* 路由：全部要求管理员角色

import { ApiError, json, readJson, str, strArray, decodeSegment } from '../http.js';
import { requireAdmin, parseJsonArray } from '../auth.js';

function inviteCodeView(c) {
  let usedList = [];
  try {
    usedList = JSON.parse(c.used_by_list || '[]');
    if (!Array.isArray(usedList)) usedList = [];
  } catch {
    usedList = [];
  }
  return {
    code: c.code,
    role: c.role,
    target: c.target || '',
    gradeId: c.grade_id || '',
    grade_id: c.grade_id || '',
    status: c.status || 'unused',
    usedCount: c.used_count || 0,
    used_count: c.used_count || 0,
    usedByList: usedList,
    createdBy: c.created_by || '',
    createdAt: c.created_at,
    expiresAt: c.expires_at || null,
  };
}

export async function handleAdmin(request, env, url, path) {
  if (!path.startsWith('/api/admin/')) return null;

  const method = request.method;
  const admin = await requireAdmin(request, env);

  // ============ 统计 ============
  if (path === '/api/admin/stats' && method === 'GET') {
    const [usersRes, studentsRes, teachersRes, parentsRes, gradesRes, classesRes, scoresRes] =
      await Promise.all([
        env.DB.prepare('SELECT COUNT(*) AS count FROM users').all(),
        env.DB.prepare('SELECT COUNT(*) AS count FROM students').all(),
        env.DB.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'teacher'").all(),
        env.DB.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'parent'").all(),
        env.DB.prepare('SELECT COUNT(*) AS count FROM grades').all(),
        env.DB.prepare('SELECT COUNT(*) AS count FROM classes').all(),
        env.DB.prepare('SELECT COUNT(*) AS count FROM scores').all(),
      ]);
    return json({
      totalUsers: usersRes.results[0].count,
      totalStudents: studentsRes.results[0].count,
      totalTeachers: teachersRes.results[0].count,
      totalParents: parentsRes.results[0].count,
      totalGrades: gradesRes.results[0].count,
      totalClasses: classesRes.results[0].count,
      totalScores: scoresRes.results[0].count,
    });
  }

  // ============ 用户列表 ============
  if (path === '/api/admin/users' && method === 'GET') {
    const { results } = await env.DB.prepare(
      `SELECT u.*, s.class AS student_class
         FROM users u LEFT JOIN students s ON s.student_id = u.user_id`
    ).all();
    return json(
      (results || []).map((u) => ({
        userId: u.user_id,
        username: u.username,
        realName: u.real_name,
        role: u.role,
        email: u.email || '',
        phone: u.phone || '',
        status: u.status,
        teacherType: u.teacher_type || '',
        gradeName: u.grade_name || '',
        className: u.class_name || '',
        subject: u.subject || '',
        class: u.role === 'student' ? u.student_class || '' : u.class_name || '',
        classTeacherOf: parseJsonArray(u.class_teacher_of),
        subjectTeacherOf: parseJsonArray(u.subject_teacher_of),
        createdAt: u.created_at,
      }))
    );
  }

  // ============ 启用 / 禁用用户 ============
  const mToggle = path.match(/^\/api\/admin\/users\/([^/]+)\/toggle$/);
  if (mToggle && method === 'PUT') {
    const userId = decodeSegment(mToggle[1]);
    if (userId === admin.userId) throw new ApiError(400, '不能禁用自己的账户', 'SELF_ACTION');

    const target = await env.DB.prepare('SELECT user_id, status FROM users WHERE user_id = ?')
      .bind(userId)
      .first();
    if (!target) throw new ApiError(404, '用户不存在', 'USER_NOT_FOUND');

    const newStatus = target.status === 'active' ? 'disabled' : 'active';
    const statements = [
      env.DB.prepare('UPDATE users SET status = ? WHERE user_id = ?').bind(newStatus, userId),
    ];
    if (newStatus === 'disabled') {
      // 禁用后立即撤销该用户全部会话
      statements.push(env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(userId));
    }
    await env.DB.batch(statements);
    return json({
      success: true,
      status: newStatus,
      message: newStatus === 'active' ? '用户已启用' : '用户已禁用',
    });
  }

  // ============ 删除用户 ============
  const mUser = path.match(/^\/api\/admin\/users\/([^/]+)$/);
  if (mUser && method === 'DELETE') {
    const userId = decodeSegment(mUser[1]);
    if (userId === admin.userId) throw new ApiError(400, '不能删除自己的账户', 'SELF_ACTION');

    const target = await env.DB.prepare('SELECT user_id FROM users WHERE user_id = ?')
      .bind(userId)
      .first();
    if (!target) throw new ApiError(404, '用户不存在', 'USER_NOT_FOUND');

    await env.DB.batch([
      env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(userId),
      env.DB.prepare('DELETE FROM parent_students WHERE parent_id = ? OR student_id = ?').bind(
        userId,
        userId
      ),
      env.DB.prepare('DELETE FROM students WHERE student_id = ?').bind(userId),
      env.DB.prepare('DELETE FROM users WHERE user_id = ?').bind(userId),
    ]);
    return json({ success: true, message: '用户已删除' });
  }

  // ============ 年级列表 ============
  if (path === '/api/admin/grades' && method === 'GET') {
    const [{ results: grades }, { results: classes }, { results: students }] = await Promise.all([
      env.DB.prepare('SELECT * FROM grades ORDER BY created_at').all(),
      env.DB.prepare('SELECT * FROM classes ORDER BY created_at').all(),
      env.DB.prepare('SELECT class, grade_id FROM students').all(),
    ]);

    return json(
      (grades || []).map((g) => ({
        gradeId: g.grade_id,
        gradeName: g.grade_name,
        classes: (classes || [])
          .filter((c) => c.grade_id === g.grade_id)
          .map((c) => {
            const fullName = `${g.grade_name}${c.class_name}`;
            const count = (students || []).filter(
              (s) =>
                s.class === fullName || (s.grade_id === g.grade_id && s.class === c.class_name)
            ).length;
            return { className: c.class_name, studentCount: count };
          }),
      }))
    );
  }

  // ============ 新增年级 ============
  if (path === '/api/admin/grades' && method === 'POST') {
    const body = await readJson(request);
    const gradeName = str(body.gradeName, 32);
    if (!gradeName) throw new ApiError(400, '请输入年级名称', 'MISSING_FIELD');

    const dup = await env.DB.prepare('SELECT grade_id FROM grades WHERE grade_name = ?')
      .bind(gradeName)
      .first();
    if (dup) throw new ApiError(409, '该年级已存在', 'GRADE_EXISTS');

    const gradeId = `grade_${crypto.randomUUID()}`;
    await env.DB.prepare('INSERT INTO grades (grade_id, grade_name, created_at) VALUES (?, ?, ?)')
      .bind(gradeId, gradeName, new Date().toISOString())
      .run();
    return json({ success: true, grade: { gradeId, gradeName, classes: [] } });
  }

  // ============ 删除年级 ============
  const mGrade = path.match(/^\/api\/admin\/grades\/([^/]+)$/);
  if (mGrade && method === 'DELETE') {
    const gradeId = decodeSegment(mGrade[1]);
    const grade = await env.DB.prepare('SELECT grade_id FROM grades WHERE grade_id = ?')
      .bind(gradeId)
      .first();
    if (!grade) throw new ApiError(404, '年级不存在', 'GRADE_NOT_FOUND');

    await env.DB.batch([
      env.DB.prepare('DELETE FROM classes WHERE grade_id = ?').bind(gradeId),
      env.DB.prepare('DELETE FROM grades WHERE grade_id = ?').bind(gradeId),
    ]);
    return json({ success: true });
  }

  // ============ 新增班级 ============
  if (path === '/api/admin/classes' && method === 'POST') {
    const body = await readJson(request);
    const gradeId = str(body.gradeId, 64);
    const className = str(body.className, 64);
    if (!gradeId || !className) throw new ApiError(400, '缺少必填字段', 'MISSING_FIELD');

    const grade = await env.DB.prepare('SELECT grade_id FROM grades WHERE grade_id = ?')
      .bind(gradeId)
      .first();
    if (!grade) throw new ApiError(404, '年级不存在', 'GRADE_NOT_FOUND');

    const existing = await env.DB.prepare(
      'SELECT class_id FROM classes WHERE grade_id = ? AND class_name = ?'
    )
      .bind(gradeId, className)
      .first();
    if (existing) throw new ApiError(409, '该班级已存在', 'CLASS_EXISTS');

    const classId = `${gradeId}_${className}`;
    await env.DB.prepare(
      'INSERT INTO classes (class_id, grade_id, class_name, student_count, created_at) VALUES (?, ?, ?, 0, ?)'
    )
      .bind(classId, gradeId, className, new Date().toISOString())
      .run();
    return json({ success: true });
  }

  // ============ 删除班级 ============
  if (path === '/api/admin/classes' && method === 'DELETE') {
    const body = await readJson(request);
    const gradeId = str(body.gradeId, 64);
    const className = str(body.className, 64);
    if (!gradeId || !className) throw new ApiError(400, '缺少必填字段', 'MISSING_FIELD');

    await env.DB.prepare('DELETE FROM classes WHERE grade_id = ? AND class_name = ?')
      .bind(gradeId, className)
      .run();
    return json({ success: true });
  }

  // ============ 教师身份：班主任 / 任课班级 ============
  const mIdentities = path.match(/^\/api\/admin\/teachers\/([^/]+)\/identities$/);
  if (mIdentities && method === 'PUT') {
    const teacherId = decodeSegment(mIdentities[1]);
    const body = await readJson(request);
    const classTeacherOf = strArray(body.classTeacherOf, 50, 64);
    const subjectTeacherOf = strArray(body.subjectTeacherOf, 100, 80);

    const target = await env.DB.prepare('SELECT user_id, role FROM users WHERE user_id = ?')
      .bind(teacherId)
      .first();
    if (!target || target.role !== 'teacher') {
      throw new ApiError(404, '教师不存在', 'TEACHER_NOT_FOUND');
    }

    await env.DB.prepare(
      'UPDATE users SET class_teacher_of = ?, subject_teacher_of = ? WHERE user_id = ?'
    )
      .bind(JSON.stringify(classTeacherOf), JSON.stringify(subjectTeacherOf), teacherId)
      .run();
    return json({ success: true, message: '教师身份设置成功' });
  }

  // ============ 教师类型设置 ============
  const mType = path.match(/^\/api\/admin\/teachers\/([^/]+)\/type$/);
  if (mType && method === 'PUT') {
    const teacherId = decodeSegment(mType[1]);
    const body = await readJson(request);
    const teacherType = str(body.teacherType, 16);
    const gradeName = str(body.gradeName, 32);
    const className = str(body.className, 64);
    const subject = str(body.subject, 32);
    if (!['class', 'subject', ''].includes(teacherType)) {
      throw new ApiError(400, '无效的教师类型', 'INVALID_TYPE');
    }

    const target = await env.DB.prepare('SELECT user_id, role FROM users WHERE user_id = ?')
      .bind(teacherId)
      .first();
    if (!target || target.role !== 'teacher') {
      throw new ApiError(404, '教师不存在', 'TEACHER_NOT_FOUND');
    }

    await env.DB.prepare(
      'UPDATE users SET teacher_type = ?, grade_name = ?, class_name = ?, subject = ? WHERE user_id = ?'
    )
      .bind(
        teacherType,
        gradeName,
        teacherType === 'class' ? className : '',
        teacherType === 'subject' ? subject : '',
        teacherId
      )
      .run();
    return json({ success: true });
  }

  // ============ 邀请码：列表 ============
  if (path === '/api/admin/invite-codes' && method === 'GET') {
    const type = url.searchParams.get('type');
    let query = 'SELECT * FROM invite_codes';
    if (type === 'class') query += " WHERE role IN ('student', 'parent')";
    else if (type === 'teacher') query += " WHERE role = 'teacher'";
    query += ' ORDER BY created_at DESC';

    const { results } = await env.DB.prepare(query).all();
    return json((results || []).map(inviteCodeView));
  }

  // ============ 邀请码：生成 ============
  if (path === '/api/admin/invite-codes' && method === 'POST') {
    const body = await readJson(request);
    const role = str(body.role, 16);
    const target = str(body.target, 64);
    const gradeId = str(body.gradeId, 64);
    const type = str(body.type, 16) || 'class';
    const codes = strArray(body.codes, 50, 32);

    if (!['student', 'parent', 'teacher'].includes(role)) {
      throw new ApiError(400, '无效的邀请码角色', 'INVALID_ROLE');
    }
    if (!target || codes.length === 0) {
      throw new ApiError(400, '缺少必填字段', 'MISSING_FIELD');
    }
    for (const code of codes) {
      if (!/^[A-Za-z0-9_-]{4,32}$/.test(code)) {
        throw new ApiError(400, '邀请码格式不正确', 'INVALID_CODE');
      }
    }

    const created = [];
    const now = new Date().toISOString();
    for (const code of codes) {
      const exists = await env.DB.prepare('SELECT code FROM invite_codes WHERE code = ?')
        .bind(code)
        .first();
      if (exists) continue;
      await env.DB.prepare(
        `INSERT INTO invite_codes (code, role, target, grade_id, status, used_count, used_by_list, created_by, created_at)
         VALUES (?, ?, ?, ?, 'unused', 0, '[]', ?, ?)`
      )
        .bind(code, role, target, gradeId, admin.userId, now)
        .run();
      created.push({ code, type, target, gradeId, role, status: 'unused' });
    }
    if (created.length === 0) throw new ApiError(409, '邀请码已存在', 'CODE_EXISTS');
    return json({ success: true, codes: created });
  }

  // ============ 邀请码：删除 / 刷新 ============
  if (path.startsWith('/api/admin/invite-codes/') && method === 'DELETE') {
    if (path.includes('/class/')) {
      const parts = path.split('/');
      const gradeId = decodeSegment(parts[5] || '');
      const className = decodeSegment(parts[6] || '');
      const role = url.searchParams.get('role') || 'student';
      await env.DB.prepare('DELETE FROM invite_codes WHERE grade_id = ? AND target = ? AND role = ?')
        .bind(gradeId, className, role)
        .run();
    } else if (path.endsWith('/teacher')) {
      await env.DB.prepare("DELETE FROM invite_codes WHERE role = 'teacher'").run();
    } else {
      const code = decodeSegment(path.split('/').pop() || '');
      if (code) {
        await env.DB.prepare('DELETE FROM invite_codes WHERE code = ?').bind(code).run();
      }
    }
    return json({ success: true });
  }

  return null;
}
