// /api/students*、/api/parents/* 路由

import { ApiError, json, readJson, str, clientIp } from '../http.js';
import { requireAuth } from '../auth.js';
import { enforceRateLimit } from '../rate-limit.js';
import {
  assertStudentAccess,
  loadGradeNames,
  resolveFullClass,
  teacherClassSet,
} from '../permissions.js';

function studentView(s) {
  return {
    studentId: s.student_id,
    student_id: s.student_id,
    name: s.name || '',
    username: s.username || '',
    class: s.class || '',
    gradeId: s.grade_id || '',
    grade_id: s.grade_id || '',
    parentId: s.parent_id || '',
    parent_id: s.parent_id || '',
    enrollmentDate: s.enrollment_date || '',
    enrollment_date: s.enrollment_date || '',
    status: s.status || 'active',
  };
}

async function listParentChildren(env, parentId) {
  // S3 之后 parent_students.student_id 存的是花名册学号（student_profiles.student_no）
  const { results } = await env.DB.prepare(
    `SELECT sp.student_no, sp.class_name, sp.name, sp.user_id
       FROM parent_students ps JOIN student_profiles sp ON sp.student_no = ps.student_id
      WHERE ps.parent_id = ? AND ps.status = 'approved'
      ORDER BY sp.name`
  )
    .bind(parentId)
    .all();
  const mapped = (results || []).map((p) => ({
    studentId: p.student_no,
    studentNo: p.student_no,
    name: p.name || '',
    class: p.class_name || '',
    className: p.class_name || '',
    userId: p.user_id || '',
    bound: true,
  }));
  if (mapped.length) return mapped;
  // 兼容尚未迁移的旧绑定（student_id = 旧账号 id）
  const { results: legacy } = await env.DB.prepare(
    `SELECT s.* FROM students s JOIN parent_students ps ON ps.student_id = s.student_id
      WHERE ps.parent_id = ? AND ps.status = 'approved' ORDER BY s.name`
  )
    .bind(parentId)
    .all();
  return (legacy || []).map((s) => ({ ...studentView(s), studentNo: s.student_id }));
}

export async function handleStudents(request, env, url, path) {
  const method = request.method;

  // ============ 家长：我的孩子 ============
  if (path === '/api/parents/children' && method === 'GET') {
    const user = await requireAuth(request, env);
    if (user.role !== 'parent') throw new ApiError(403, '无权限', 'FORBIDDEN');
    return json(await listParentChildren(env, user.userId));
  }

  // ============ 家长：绑定学生 ============
  // 凭据：学号(studentNo) + 姓名；兼容旧字段 studentId（可传旧账号 id 或学号）
  // 学生已有其他家长绑定则拒绝，需管理员处理
  if (path === '/api/parents/bind-student' && method === 'POST') {
    const user = await requireAuth(request, env);
    if (user.role !== 'parent') throw new ApiError(403, '无权限', 'FORBIDDEN');

    await enforceRateLimit(env, `bind:${clientIp(request)}:${user.userId}`, 10, 3600);

    const body = await readJson(request);
    const rawNo = str(body.studentNo || body.studentId, 64);
    const studentName = str(body.studentName, 64);
    if (!rawNo) throw new ApiError(400, '缺少学生学号', 'MISSING_FIELD');
    if (!studentName) throw new ApiError(400, '请输入学生姓名以完成核验', 'MISSING_FIELD');

    // 优先按学号找 profile；兼容旧客户端传账号 id；再兜底旧 students 表
    let profile = await env.DB.prepare('SELECT * FROM student_profiles WHERE student_no = ?')
      .bind(rawNo)
      .first();
    if (!profile) {
      profile = await env.DB.prepare('SELECT * FROM student_profiles WHERE user_id = ?')
        .bind(rawNo)
        .first();
    }
    let studentNo;
    let personName;
    if (profile) {
      studentNo = profile.student_no;
      personName = profile.name;
    } else {
      const legacy = await env.DB.prepare('SELECT * FROM students WHERE student_id = ?')
        .bind(rawNo)
        .first();
      if (!legacy) throw new ApiError(404, '学生不存在', 'STUDENT_NOT_FOUND');
      studentNo = legacy.student_id;
      personName = legacy.name;
    }

    if (String(personName || '').trim() !== studentName) {
      throw new ApiError(403, '学生信息核验失败，请检查学号与姓名', 'VERIFY_FAILED');
    }

    const { results: bindings } = await env.DB.prepare(
      "SELECT * FROM parent_students WHERE student_id = ? AND status = 'approved'"
    )
      .bind(studentNo)
      .all();
    const approved = (bindings || [])[0];
    if (approved) {
      if (approved.parent_id === user.userId) {
        return json({ success: true, message: '已绑定该学生' });
      }
      throw new ApiError(409, '该学生已被其他家长绑定，请联系管理员处理', 'ALREADY_BOUND');
    }

    const now = new Date().toISOString();
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO parent_students (parent_id, student_id, status, created_at, approved_at, approved_by)
         VALUES (?, ?, 'approved', ?, ?, 'name-verified')
         ON CONFLICT(parent_id, student_id) DO UPDATE SET
           status = 'approved', approved_at = excluded.approved_at, approved_by = excluded.approved_by`
      ).bind(user.userId, studentNo, now, now),
      env.DB.prepare('UPDATE students SET parent_id = ? WHERE student_id = ?').bind(
        user.userId,
        studentNo
      ),
    ]);
    return json({ success: true, message: '绑定成功', studentNo });
  }

  // ============ 学生列表（按角色裁剪） ============
  if (path === '/api/students' && method === 'GET') {
    const user = await requireAuth(request, env);

    if (user.role === 'student') throw new ApiError(403, '无权限', 'FORBIDDEN');

    if (user.role === 'parent') {
      return json(await listParentChildren(env, user.userId));
    }

    if (user.role === 'admin') {
      const { results } = await env.DB.prepare('SELECT * FROM students ORDER BY class, student_id').all();
      return json((results || []).map(studentView));
    }

    // 教师：只返回任教班级的学生
    const gradeNames = await loadGradeNames(env);
    const set = teacherClassSet(user);
    if (set.size === 0) return json([]);
    const { results } = await env.DB.prepare('SELECT * FROM students ORDER BY class, student_id').all();
    const scoped = (results || []).filter((s) => {
      const full = resolveFullClass(s, gradeNames);
      const raw = String(s.class || '').trim();
      return Boolean((full && set.has(full)) || (raw && set.has(raw)));
    });
    return json(scoped.map(studentView));
  }

  // ============ 学生详情 ============
  const mStudent = path.match(/^\/api\/students\/([^/]+)$/);
  if (mStudent && method === 'GET') {
    const user = await requireAuth(request, env);
    const studentId = decodeURIComponent(mStudent[1]);
    const student = await env.DB.prepare('SELECT * FROM students WHERE student_id = ?')
      .bind(studentId)
      .first();
    if (!student) throw new ApiError(404, '学生不存在', 'STUDENT_NOT_FOUND');
    const gradeNames = await loadGradeNames(env);
    await assertStudentAccess(env, user, student, gradeNames);
    return json(studentView(student));
  }

  return null;
}
