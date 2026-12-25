// 通知公告：可见性计算与视图
// 可见规则：
//   audience_type='all'                      → 所有人
//   audience_type='role'  + audience_value   → 指定角色（student/teacher/parent）
//   audience_type='class' + audience_value   → 该班学生、该班任课教师、该班学生的已绑定家长
// 管理员可见全部

import { teacherClassSet } from './permissions.js';
import { listChildrenProfiles } from './studentdata.js';

export function noticeView(n) {
  return {
    noticeId: n.notice_id,
    title: n.title,
    body: n.body,
    senderId: n.sender_id,
    senderName: n.sender_name || '',
    senderRole: n.sender_role,
    audienceType: n.audience_type,
    audienceValue: n.audience_value || '',
    pinned: !!n.pinned,
    createdAt: n.created_at,
    expiresAt: n.expires_at || null,
    read: n.read_flag !== undefined ? !!n.read_flag : undefined,
    readCount: n.read_count !== undefined ? Number(n.read_count) : undefined,
  };
}

export async function userClassNames(env, user) {
  if (user.role === 'teacher') return [...teacherClassSet(user)];
  if (user.role === 'student') {
    const p = await env.DB.prepare('SELECT class_name FROM student_profiles WHERE user_id = ?')
      .bind(user.userId)
      .first();
    return p && p.class_name ? [p.class_name] : [];
  }
  if (user.role === 'parent') {
    const children = await listChildrenProfiles(env, user.userId);
    return [...new Set(children.map((c) => c.className).filter(Boolean))];
  }
  return [];
}

export async function listVisibleNotices(env, user, limit = 100) {
  const classes = await userClassNames(env, user);

  if (user.role === 'admin') {
    const { results } = await env.DB.prepare(
      `SELECT n.*, CASE WHEN r.user_id IS NULL THEN 0 ELSE 1 END AS read_flag
         FROM notices n
         LEFT JOIN notice_reads r ON r.notice_id = n.notice_id AND r.user_id = ?
        WHERE (n.expires_at IS NULL OR n.expires_at = '' OR n.expires_at >= date('now'))
        ORDER BY n.pinned DESC, n.created_at DESC LIMIT ?`
    )
      .bind(user.userId, limit)
      .all();
    return (results || []).map(noticeView);
  }

  const conds = ["n.audience_type = 'all'", "(n.audience_type = 'role' AND n.audience_value = ?)"];
  const params = [user.userId, user.role];
  if (classes.length) {
    conds.push(
      `(n.audience_type = 'class' AND n.audience_value IN (${classes.map(() => '?').join(',')}))`
    );
    params.push(...classes);
  }
  params.push(limit);

  const { results } = await env.DB.prepare(
    `SELECT n.*, CASE WHEN r.user_id IS NULL THEN 0 ELSE 1 END AS read_flag
       FROM notices n
       LEFT JOIN notice_reads r ON r.notice_id = n.notice_id AND r.user_id = ?
      WHERE (${conds.join(' OR ')})
        AND (n.expires_at IS NULL OR n.expires_at = '' OR n.expires_at >= date('now'))
      ORDER BY n.pinned DESC, n.created_at DESC LIMIT ?`
  )
    .bind(...params)
    .all();
  return (results || []).map(noticeView);
}

export async function canSeeNotice(env, user, notice) {
  if (!notice) return false;
  if (user.role === 'admin') return true;
  if (notice.audience_type === 'all') return true;
  if (notice.audience_type === 'role') return notice.audience_value === user.role;
  if (notice.audience_type === 'class') {
    const classes = await userClassNames(env, user);
    return classes.includes(notice.audience_value);
  }
  return false;
}

export async function unreadNoticeCount(env, user) {
  const list = await listVisibleNotices(env, user, 200);
  return list.filter((n) => !n.read).length;
}
