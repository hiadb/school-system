// /api/me/*（学生本人视图）+ /api/parents/children/:studentNo/:section（家长查看已绑定孩子）
// 数据全部来自同一份班级空间（class_data）与成绩表，不复制数据

import { ApiError, json, decodeSegment } from '../http.js';
import { requireAuth } from '../auth.js';
import { isParentOf } from '../permissions.js';
import {
  requireStudentProfile,
  profileView,
  studentScores,
  studentPoints,
  studentSeat,
  studentCommittee,
  studentSchedule,
  listChildrenProfiles,
} from '../studentdata.js';
import { listVisibleNotices } from '../notices.js';

const CHILD_SECTIONS = ['scores', 'schedule', 'points', 'seat', 'committee'];

async function childSection(env, profile, section) {
  if (section === 'scores') return json(await studentScores(env, profile.student_no));
  if (section === 'schedule') {
    return json({ success: true, className: profile.class_name, schedule: await studentSchedule(env, profile) });
  }
  if (section === 'points') {
    return json({ success: true, ...(await studentPoints(env, profile)) });
  }
  if (section === 'seat') return json({ success: true, seat: await studentSeat(env, profile) });
  if (section === 'committee') return json({ success: true, items: await studentCommittee(env, profile) });
  throw new ApiError(404, '接口不存在', 'NOT_FOUND');
}

export async function handleMe(request, env, url, path) {
  const method = request.method;
  const isMe = path.startsWith('/api/me/');
  const mChild = path.match(/^\/api\/parents\/children\/([^/]+)\/(scores|schedule|points|seat|committee)$/);
  if (!isMe && !mChild) return null;
  if (method !== 'GET') return null;

  const user = await requireAuth(request, env);

  // ============ 家长：查看已绑定孩子的数据 ============
  if (mChild) {
    if (user.role !== 'parent') throw new ApiError(403, '无权限', 'FORBIDDEN');
    const studentNo = decodeSegment(mChild[1]);
    const section = mChild[2];
    if (!CHILD_SECTIONS.includes(section)) throw new ApiError(404, '接口不存在', 'NOT_FOUND');
    const ok = await isParentOf(env, user.userId, studentNo);
    if (!ok) throw new ApiError(403, '未绑定该学生', 'FORBIDDEN');
    const profile = await env.DB.prepare('SELECT * FROM student_profiles WHERE student_no = ?')
      .bind(studentNo)
      .first();
    if (!profile) throw new ApiError(404, '学生不存在', 'STUDENT_NOT_FOUND');
    return childSection(env, profile, section);
  }

  // ============ /api/me/* ============
  if (path === '/api/me/student') {
    const p = await requireStudentProfile(env, user);
    return json({ success: true, student: profileView(p) });
  }

  if (path === '/api/me/scores') {
    const p = await requireStudentProfile(env, user);
    return json(await studentScores(env, p.student_no));
  }

  if (path === '/api/me/schedule') {
    const p = await requireStudentProfile(env, user);
    return json({
      success: true,
      className: p.class_name,
      schedule: await studentSchedule(env, p),
    });
  }

  if (path === '/api/me/points') {
    const p = await requireStudentProfile(env, user);
    return json({ success: true, ...(await studentPoints(env, p)) });
  }

  if (path === '/api/me/seat') {
    const p = await requireStudentProfile(env, user);
    return json({ success: true, seat: await studentSeat(env, p) });
  }

  if (path === '/api/me/committee') {
    const p = await requireStudentProfile(env, user);
    return json({ success: true, items: await studentCommittee(env, p) });
  }

  // 首页汇总：学生 / 家长 / 教师 各自的未读数与摘要
  if (path === '/api/me/overview') {
    const notices = await listVisibleNotices(env, user, 200);
    const unreadNotices = notices.filter((n) => !n.read).length;

    if (user.role === 'student') {
      const p = await requireStudentProfile(env, user);
      const [scores, points, seat, committee] = await Promise.all([
        studentScores(env, p.student_no),
        studentPoints(env, p),
        studentSeat(env, p),
        studentCommittee(env, p),
      ]);
      const valid = scores.map((s) => Number(s.score)).filter((n) => Number.isFinite(n));
      const avg = valid.length ? Math.round((valid.reduce((a, b) => a + b, 0) / valid.length) * 10) / 10 : 0;
      const best = valid.length ? Math.max(...valid) : 0;
      return json({
        success: true,
        role: 'student',
        student: profileView(p),
        scoreCount: scores.length,
        avgScore: avg,
        bestScore: best,
        pointsTotal: points.total,
        pointsCount: points.count,
        seat,
        committee,
        unreadNotices,
      });
    }

    if (user.role === 'parent') {
      const children = await listChildrenProfiles(env, user.userId);
      return json({ success: true, role: 'parent', children, unreadNotices });
    }

    if (user.role === 'teacher') {
      return json({ success: true, role: 'teacher', unreadNotices });
    }

    if (user.role === 'admin') {
      return json({ success: true, role: 'admin', unreadNotices });
    }

    throw new ApiError(403, '无权限', 'FORBIDDEN');
  }

  throw new ApiError(404, '接口不存在', 'NOT_FOUND');
}
