// 学生身份桥（student_profiles）与跨端数据读取
//   student_no = 花名册学号（= scores.student_id、points/seating/committee 里的 studentId）
//   user_id    = 绑定的登录账号（users.user_id, role=student），可空

import { ApiError } from './http.js';
import { teacherClassSet } from './permissions.js';

export function safeParse(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export function combineClassName(gradeName, rawClass) {
  const raw = String(rawClass || '').trim();
  const g = String(gradeName || '').trim();
  if (!raw) return '';
  if (g && !raw.startsWith(g)) return g + raw;
  return raw;
}

export async function fullClassFromInvite(env, invite) {
  let gradeName = '';
  if (invite && invite.grade_id) {
    const g = await env.DB.prepare('SELECT grade_name FROM grades WHERE grade_id = ?')
      .bind(invite.grade_id)
      .first();
    if (g) gradeName = g.grade_name || '';
  }
  return combineClassName(gradeName, invite && invite.target);
}

// 学生角色必需：返回 student_profiles 行；未绑定/未匹配则 404 NOT_LINKED
export async function requireStudentProfile(env, user) {
  if (user.role !== 'student') throw new ApiError(403, '无权限', 'FORBIDDEN');
  const row = await env.DB.prepare('SELECT * FROM student_profiles WHERE user_id = ?')
    .bind(user.userId)
    .first();
  if (!row) {
    throw new ApiError(404, '尚未匹配到班级花名册，请联系班主任或管理员完成绑定', 'NOT_LINKED');
  }
  return row;
}

export function profileView(p) {
  return {
    studentNo: p.student_no,
    studentId: p.student_no,
    name: p.name || '',
    class: p.class_name || '',
    className: p.class_name || '',
    userId: p.user_id || '',
  };
}

export async function readClassData(env, className, dataKey) {
  const row = await env.DB.prepare(
    'SELECT value_json, version FROM class_data WHERE class_name = ? AND data_key = ?'
  )
    .bind(className, dataKey)
    .first();
  if (!row) return null;
  return { value: safeParse(row.value_json), version: row.version };
}

// ---------- 花名册 → student_profiles 同步 ----------
export async function syncRosterProfiles(env, className, roster) {
  if (!Array.isArray(roster) || !className) return;
  const now = new Date().toISOString();
  const keep = new Set();
  const statements = [];
  for (const s of roster) {
    if (!s || typeof s !== 'object') continue;
    const no = String(s.studentId == null ? '' : s.studentId).trim();
    if (!no) continue;
    keep.add(no);
    statements.push(
      env.DB.prepare(
        `INSERT INTO student_profiles (student_no, class_name, name, source, created_at)
         VALUES (?, ?, ?, 'roster', ?)
         ON CONFLICT(student_no) DO UPDATE SET name = excluded.name, class_name = excluded.class_name`
      ).bind(no, className, String(s.name || ''), now)
    );
  }
  // 花名册里被移除且未绑定账号的学号 → 删除 profile；已绑定的保留（账号仍可登录）
  const { results } = await env.DB.prepare(
    'SELECT student_no FROM student_profiles WHERE class_name = ? AND user_id IS NULL'
  )
    .bind(className)
    .all();
  for (const r of results || []) {
    if (!keep.has(r.student_no)) {
      statements.push(
        env.DB.prepare('DELETE FROM student_profiles WHERE student_no = ? AND user_id IS NULL').bind(
          r.student_no
        )
      );
    }
  }
  if (statements.length) await env.DB.batch(statements);
}

// 生成下一个学号：按班级名里的数字做前缀（高一1班 → 01，八年级803 → 803），后两位为序号
export async function nextStudentNo(env, roster, className) {
  const ids = (roster || [])
    .map((s) => (s && s.studentId != null ? String(s.studentId) : ''))
    .filter((x) => x);
  const numeric = ids.filter((x) => /^\d+$/.test(x));
  const m = String(className || '').match(/(\d+)\D*$/);
  let prefix = m ? m[1].padStart(2, '0') : '01';
  // 若已有同前缀学号，沿用它的前缀宽度习惯；否则用 前缀 + 两位序号
  const width = 2;
  let max = 0;
  for (const id of numeric) {
    if (!id.startsWith(prefix)) continue;
    const n = parseInt(id.slice(prefix.length), 10);
    if (Number.isFinite(n) && n > max) max = n;
  }
  let n = max + 1;
  for (let guard = 0; guard < 10000; guard++) {
    const no = prefix + String(n).padStart(width, '0');
    if (!ids.includes(no)) {
      const exists = await env.DB.prepare('SELECT student_no FROM student_profiles WHERE student_no = ?')
        .bind(no)
        .first();
      if (!exists) return no;
    }
    n++;
  }
  return `${prefix}${Date.now()}`.slice(0, 20);
}

// 学生注册时：尝试按姓名认领花名册学号；没有则自动补录进花名册
// 返回 { statements, studentNo }（statements 需放进注册的同一个 batch）
export async function planStudentLink(env, { userId, realName, invite }) {
  const className = await fullClassFromInvite(env, invite);
  if (!className) return { statements: [], studentNo: '' };

  const row = await env.DB.prepare(
    "SELECT value_json FROM class_data WHERE class_name = ? AND data_key = 'roster'"
  )
    .bind(className)
    .first();
  let roster = row ? safeParse(row.value_json) : [];
  if (!Array.isArray(roster)) roster = [];

  // 已被绑定的学号
  const { results: boundRows } = await env.DB.prepare(
    'SELECT student_no FROM student_profiles WHERE class_name = ? AND user_id IS NOT NULL'
  )
    .bind(className)
    .all();
  const boundSet = new Set((boundRows || []).map((r) => r.student_no));

  const candidates = roster.filter(
    (s) =>
      s &&
      String(s.name || '').trim() === realName &&
      s.studentId != null &&
      String(s.studentId).trim() !== '' &&
      !boundSet.has(String(s.studentId))
  );

  const now = new Date().toISOString();
  const bindProfile = (studentNo) =>
    env.DB.prepare(
      `INSERT INTO student_profiles (student_no, class_name, name, user_id, bound_at, source)
       VALUES (?, ?, ?, ?, ?, 'register')
       ON CONFLICT(student_no) DO UPDATE SET
         user_id = excluded.user_id, bound_at = excluded.bound_at, source = excluded.source,
         name = excluded.name, class_name = excluded.class_name
       WHERE student_profiles.user_id IS NULL`
    ).bind(studentNo, className, realName, userId, now);

  if (candidates.length === 1) {
    const studentNo = String(candidates[0].studentId).trim();
    return { statements: [bindProfile(studentNo)], studentNo };
  }

  // 同名多个：不自动认领，等教师在「花名册绑定」里处理
  if (candidates.length > 1) return { statements: [], studentNo: '' };

  // 花名册里没有同名：自动补录一条
  const studentNo = await nextStudentNo(env, roster, className);
  roster.push({ studentId: studentNo, name: realName });
  const statements = [
    env.DB.prepare(
      `INSERT INTO class_data (class_name, data_key, value_json, version, updated_by, updated_at)
       VALUES (?, 'roster', ?, 1, ?, ?)
       ON CONFLICT(class_name, data_key) DO UPDATE SET
         value_json = excluded.value_json, version = class_data.version + 1,
         updated_by = excluded.updated_by, updated_at = excluded.updated_at`
    ).bind(className, JSON.stringify(roster), userId, now),
    bindProfile(studentNo),
  ];
  return { statements, studentNo };
}

// ---------- 学生/家长读取用数据 ----------
export async function studentScores(env, studentNo) {
  const { results } = await env.DB.prepare(
    `SELECT s.score_id, s.exam_id, s.student_id, s.student_name, s.subject, s.score, s.created_at,
            e.exam_name, e.exam_date
       FROM scores s LEFT JOIN exams e ON e.exam_id = s.exam_id
      WHERE s.student_id = ?
      ORDER BY COALESCE(s.created_at, e.created_at) DESC`
  )
    .bind(studentNo)
    .all();
  return (results || []).map((r) => ({
    scoreId: r.score_id,
    examId: r.exam_id,
    studentId: r.student_id,
    studentName: r.student_name || '',
    subject: r.subject,
    score: r.score,
    examName: r.exam_name || '',
    examType: r.exam_name || '未分类',
    examDate: r.exam_date || '',
    createdAt: r.created_at || r.exam_date || null,
  }));
}

export async function studentPoints(env, profile) {
  const data = await readClassData(env, profile.class_name, 'points');
  const all = data && Array.isArray(data.value) ? data.value : [];
  const no = String(profile.student_no);
  const items = all
    .filter((p) => p && String(p.studentId) === no)
    .map((p) => ({
      studentId: p.studentId,
      studentName: p.studentName || '',
      date: p.date || '',
      points: Number(p.points) || 0,
      reason: p.reason || '',
      createdAt: p.createdAt || '',
    }))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const total = items.reduce((s, p) => s + p.points, 0);
  return { items, total: Math.round(total * 100) / 100, count: items.length };
}

export async function studentSeat(env, profile) {
  const data = await readClassData(env, profile.class_name, 'seating');
  const st = data && data.value && typeof data.value === 'object' ? data.value : null;
  if (!st || !st.seats) return null;
  const no = String(profile.student_no);
  const key = Object.keys(st.seats).find((k) => String(st.seats[k]) === no);
  if (!key) return null;
  const parts = key.split('-').map((x) => parseInt(x, 10));
  return {
    seatKey: key,
    row: parts[0] || 0,
    col: parts[1] || 0,
    rows: st.rows || 0,
    cols: st.cols || 0,
  };
}

export async function studentCommittee(env, profile) {
  const data = await readClassData(env, profile.class_name, 'committee');
  const arr = data && Array.isArray(data.value) ? data.value : [];
  const no = String(profile.student_no);
  return arr
    .filter((m) => m && String(m.studentId) === no)
    .map((m) => ({
      studentId: m.studentId,
      studentName: m.studentName || '',
      position: m.position || '',
      alias: m.alias || '',
      duty: m.duty || '',
    }));
}

export async function studentSchedule(env, profile) {
  const data = await readClassData(env, profile.class_name, 'schedule');
  return data ? data.value : null;
}

export async function listChildrenProfiles(env, parentId) {
  const { results } = await env.DB.prepare(
    `SELECT sp.student_no, sp.class_name, sp.name, sp.user_id
       FROM parent_students ps JOIN student_profiles sp ON sp.student_no = ps.student_id
      WHERE ps.parent_id = ? AND ps.status = 'approved'
      ORDER BY sp.name`
  )
    .bind(parentId)
    .all();
  return (results || []).map(profileView);
}

// 兼容旧引用
export { teacherClassSet };
