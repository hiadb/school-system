// /api/exams、/api/scores/* 路由
// 注意：具体路由（/scores/exam/...、/scores/student/...）必须先于通用 /scores/:id 匹配

import { ApiError, json, readJson, str, decodeSegment } from '../http.js';
import { requireAuth } from '../auth.js';
import { assertClassAccess, assertStudentAccess, isParentOf, loadGradeNames } from '../permissions.js';

function requireTeacherOrAdmin(user) {
  if (user.role !== 'teacher' && user.role !== 'admin') {
    throw new ApiError(403, '无权限', 'FORBIDDEN');
  }
}

export async function handleExams(request, env, url, path) {
  const method = request.method;

  // ============ 考试列表（带统计） ============
  if (path === '/api/exams' && method === 'GET') {
    const user = await requireAuth(request, env);
    requireTeacherOrAdmin(user);
    const className = str(url.searchParams.get('className') || '', 64);
    if (!className) throw new ApiError(400, '缺少班级参数', 'MISSING_CLASS');
    assertClassAccess(user, className);

    const { results: exams } = await env.DB.prepare(
      'SELECT * FROM exams WHERE class_name = ? ORDER BY created_at DESC'
    )
      .bind(className)
      .all();
    const { results: allScores } = await env.DB.prepare(
      'SELECT s.* FROM scores s JOIN exams e ON s.exam_id = e.exam_id WHERE e.class_name = ?'
    )
      .bind(className)
      .all();

    const examStats = (exams || []).map((exam) => {
      const examScores = (allScores || []).filter((s) => s.exam_id === exam.exam_id);
      const subjects = [...new Set(examScores.map((s) => s.subject))];

      let totalScore = 0;
      let count = 0;
      const subjectStats = subjects.map((subj) => {
        const subjScores = examScores.filter((s) => s.subject === subj).map((s) => s.score);
        const total = subjScores.length;
        const sum = subjScores.reduce((a, b) => a + b, 0);
        const avg = total > 0 ? (sum / total).toFixed(1) : 0;
        const max = total > 0 ? Math.max(...subjScores) : 0;
        const min = total > 0 ? Math.min(...subjScores) : 0;
        const excellentCount = subjScores.filter((s) => s >= 85).length;
        const passCount = subjScores.filter((s) => s >= 60).length;

        totalScore += sum;
        count += total;

        return {
          subject: subj,
          count: total,
          avg: parseFloat(avg),
          max,
          min,
          excellentRate: total > 0 ? ((excellentCount / total) * 100).toFixed(1) : 0,
          passRate: total > 0 ? ((passCount / total) * 100).toFixed(1) : 0,
        };
      });

      return {
        examId: exam.exam_id,
        examName: exam.exam_name,
        examDate: exam.exam_date,
        totalStudents: new Set(examScores.map((s) => s.student_id)).size,
        overallAvg: count > 0 ? parseFloat((totalScore / count).toFixed(1)) : 0,
        subjectStats,
      };
    });

    return json(examStats);
  }

  // ============ 批量保存成绩（不存在考试则创建；同一事务内先删后插） ============
  if (path === '/api/scores/batch' && method === 'POST') {
    const user = await requireAuth(request, env);
    requireTeacherOrAdmin(user);

    const body = await readJson(request);
    const className = str(body.className, 64);
    const examName = str(body.examName, 100);
    const scoresData = Array.isArray(body.scoresData) ? body.scoresData : null;
    if (!className || !examName || !scoresData) {
      throw new ApiError(400, '参数错误', 'VALIDATION_ERROR');
    }
    assertClassAccess(user, className);
    if (scoresData.length === 0 || scoresData.length > 2000) {
      throw new ApiError(400, '成绩条数不合法', 'VALIDATION_ERROR');
    }

    const clean = [];
    for (const item of scoresData) {
      if (!item || typeof item !== 'object') {
        throw new ApiError(400, '成绩数据格式错误', 'VALIDATION_ERROR');
      }
      const studentId = str(item.studentId, 64);
      const studentName = str(item.studentName, 64);
      const subject = str(item.subject, 32);
      const score = Number(item.score);
      if (!studentId || !subject || !Number.isFinite(score) || score < 0 || score > 150) {
        throw new ApiError(400, '成绩数据格式错误', 'VALIDATION_ERROR');
      }
      clean.push({ studentId, studentName, subject, score });
    }

    const exam = await env.DB.prepare(
      'SELECT exam_id FROM exams WHERE class_name = ? AND exam_name = ?'
    )
      .bind(className, examName)
      .first();

    const now = new Date().toISOString();
    const statements = [];
    let examId;
    if (!exam) {
      examId = `exam_${crypto.randomUUID()}`;
      statements.push(
        env.DB.prepare(
          'INSERT INTO exams (exam_id, exam_name, class_name, created_at) VALUES (?, ?, ?, ?)'
        ).bind(examId, examName, className, now)
      );
    } else {
      examId = exam.exam_id;
    }

    statements.push(env.DB.prepare('DELETE FROM scores WHERE exam_id = ?').bind(examId));
    for (const item of clean) {
      statements.push(
        env.DB.prepare(
          `INSERT INTO scores (score_id, exam_id, student_id, student_name, subject, score, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        ).bind(`score_${crypto.randomUUID()}`, examId, item.studentId, item.studentName, item.subject, item.score, now)
      );
    }

    await env.DB.batch(statements);
    return json({ success: true, examId });
  }

  // ============ 单次考试全部成绩（教师 / 管理员，且限任教班级） ============
  const mExam = path.match(/^\/api\/scores\/exam\/([^/]+)$/);
  if (mExam && method === 'GET') {
    const user = await requireAuth(request, env);
    requireTeacherOrAdmin(user);
    const examId = decodeSegment(mExam[1]);

    const exam = await env.DB.prepare('SELECT exam_id, class_name FROM exams WHERE exam_id = ?')
      .bind(examId)
      .first();
    if (!exam) throw new ApiError(404, '考试不存在', 'EXAM_NOT_FOUND');
    assertClassAccess(user, exam.class_name);

    const { results } = await env.DB.prepare('SELECT * FROM scores WHERE exam_id = ?')
      .bind(examId)
      .all();
    return json(results || []);
  }

  // ============ 个人成绩趋势（教师 / 管理员，且限任教班级） ============
  const mTrend = path.match(/^\/api\/scores\/student\/([^/]+)$/);
  if (mTrend && method === 'GET') {
    const user = await requireAuth(request, env);
    requireTeacherOrAdmin(user);
    const studentId = decodeSegment(mTrend[1]);
    const className = str(url.searchParams.get('className') || '', 64);
    if (!className) throw new ApiError(400, '缺少班级参数', 'MISSING_CLASS');
    assertClassAccess(user, className);

    const { results } = await env.DB.prepare(
      `SELECT e.exam_name, s.subject, s.score
         FROM scores s JOIN exams e ON s.exam_id = e.exam_id
        WHERE s.student_id = ? AND e.class_name = ?
        ORDER BY e.created_at ASC`
    )
      .bind(studentId, className)
      .all();
    return json(results || []);
  }

  // ============ 按学生查成绩（学生本人 / 已绑定家长 / 任教教师 / 管理员） ============
  const mStudentScore = path.match(/^\/api\/scores\/([^/]+)$/);
  if (mStudentScore && method === 'GET') {
    const user = await requireAuth(request, env);
    const studentId = decodeSegment(mStudentScore[1]);

    if (user.role === 'student') {
      if (studentId !== user.userId) {
        const p = await env.DB.prepare('SELECT student_no FROM student_profiles WHERE user_id = ?')
          .bind(user.userId)
          .first();
        if (!p || p.student_no !== studentId) throw new ApiError(403, '无权限', 'FORBIDDEN');
      }
    } else if (user.role === 'parent') {
      if (!(await isParentOf(env, user.userId, studentId))) {
        throw new ApiError(403, '无权限', 'FORBIDDEN');
      }
    } else if (user.role === 'teacher') {
      const student = await env.DB.prepare('SELECT * FROM students WHERE student_id = ?')
        .bind(studentId)
        .first();
      if (!student) throw new ApiError(404, '学生不存在', 'STUDENT_NOT_FOUND');
      const gradeNames = await loadGradeNames(env);
      await assertStudentAccess(env, user, student, gradeNames);
    } else if (user.role !== 'admin') {
      throw new ApiError(403, '无权限', 'FORBIDDEN');
    }

    const { results } = await env.DB.prepare(
      `SELECT s.score_id, s.exam_id, s.student_id, s.student_name, s.subject, s.score, s.created_at,
              e.exam_name, e.exam_date
         FROM scores s LEFT JOIN exams e ON e.exam_id = s.exam_id
        WHERE s.student_id = ?
        ORDER BY COALESCE(s.created_at, e.created_at) DESC`
    )
      .bind(studentId)
      .all();

    return json(
      (results || []).map((r) => ({
        ...r,
        examName: r.exam_name || '',
        examType: r.exam_name || '未分类',
        createdAt: r.created_at || r.exam_date || null,
      }))
    );
  }

  return null;
}
