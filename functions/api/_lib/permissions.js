// 班级与学生范围校验（服务端唯一的权限判定来源）
//
// 教师可访问的班级 = users.class_teacher_of（班主任，完整班名如「高一1班」）
//                   + users.subject_teacher_of（任课，形如「高一1班语文」，截出班名）
// 学生表 students.class 来自邀请码 target，历史上可能只存了不带年级的班名（如「1班」），
// 因此用 grade_id 还原成完整班名后再比对，避免跨年级同名班误判。

import { ApiError } from './http.js';

const SUBJECT_PATTERN =
  /^(.+?)(道德与法治|信息技术|语文|数学|英语|物理|化学|生物|历史|地理|政治|体育|音乐|美术|科学|劳动)/;

export function teacherClassSet(user) {
  const set = new Set();
  for (const raw of user.classTeacherOf || []) {
    const name = String(raw || '').trim();
    if (name) set.add(name);
  }
  for (const raw of user.subjectTeacherOf || []) {
    const value = String(raw || '').trim();
    if (!value) continue;
    const m = value.match(SUBJECT_PATTERN);
    if (m && m[1]) set.add(m[1].trim());
  }
  if (set.size === 0 && user.className) set.add(String(user.className).trim());
  return set;
}

export async function loadGradeNames(env) {
  const { results } = await env.DB.prepare('SELECT grade_id, grade_name FROM grades').all();
  const map = new Map();
  for (const g of results || []) map.set(g.grade_id, g.grade_name);
  return map;
}

export function resolveFullClass(student, gradeNames) {
  const cls = String((student && student.class) || '').trim();
  if (!cls) return '';
  const gradeName = (student.grade_id && gradeNames && gradeNames.get(student.grade_id)) || '';
  if (gradeName && !cls.startsWith(gradeName)) return gradeName + cls;
  return cls;
}

export function canAccessClass(user, className) {
  const name = String(className || '').trim();
  if (!name) return false;
  if (user.role === 'admin') return true;
  if (user.role === 'teacher') return teacherClassSet(user).has(name);
  return false;
}

export function assertClassAccess(user, className) {
  if (!canAccessClass(user, className)) {
    throw new ApiError(403, '无权访问该班级', 'CLASS_FORBIDDEN');
  }
}

export async function studentInTeacherScope(env, user, student, gradeNames) {
  if (!student) return false;
  const set = teacherClassSet(user);
  if (set.size === 0) return false;
  const names = gradeNames || (await loadGradeNames(env));
  const full = resolveFullClass(student, names);
  const raw = String(student.class || '').trim();
  return Boolean((full && set.has(full)) || (raw && set.has(raw)));
}

export async function isParentOf(env, parentId, studentId) {
  const row = await env.DB.prepare(
    "SELECT 1 AS ok FROM parent_students WHERE parent_id = ? AND student_id = ? AND status = 'approved'"
  )
    .bind(parentId, studentId)
    .first();
  return Boolean(row && row.ok);
}

// 校验 user 能否访问 student（student 为 students 表原始行）
export async function assertStudentAccess(env, user, student, gradeNames) {
  if (!student) throw new ApiError(404, '学生不存在', 'STUDENT_NOT_FOUND');

  if (user.role === 'admin') return;

  if (user.role === 'student') {
    if (student.student_id === user.userId) return;
  } else if (user.role === 'parent') {
    if (await isParentOf(env, user.userId, student.student_id)) return;
  } else if (user.role === 'teacher') {
    if (await studentInTeacherScope(env, user, student, gradeNames)) return;
  }

  throw new ApiError(403, '无权访问该学生', 'STUDENT_FORBIDDEN');
}
