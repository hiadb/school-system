// /api/notices：通知公告（管理员/教师发布，四端可见）+ 已读回执

import { ApiError, json, readJson, str, decodeSegment } from '../http.js';
import { requireAuth } from '../auth.js';
import { assertClassAccess } from '../permissions.js';
import { listVisibleNotices, noticeView, canSeeNotice } from '../notices.js';

const MAX_TITLE = 100;
const MAX_BODY = 5000;

export async function handleNotices(request, env, url, path) {
  if (!path.startsWith('/api/notices')) return null;
  if (path !== '/api/notices' && !path.startsWith('/api/notices/')) return null;

  const method = request.method;
  const user = await requireAuth(request, env);

  // ============ 列表 ============
  if (path === '/api/notices' && method === 'GET') {
    const scope = str(url.searchParams.get('scope') || '', 16);

    if (scope === 'sent' || (scope === 'all' && user.role === 'admin')) {
      if (user.role !== 'teacher' && user.role !== 'admin') {
        throw new ApiError(403, '无权限', 'FORBIDDEN');
      }
      const base = `SELECT n.*, (SELECT COUNT(*) FROM notice_reads r WHERE r.notice_id = n.notice_id) AS read_count
                      FROM notices n`;
      const sql =
        scope === 'all' && user.role === 'admin'
          ? `${base} ORDER BY n.created_at DESC LIMIT 200`
          : `${base} WHERE n.sender_id = ? ORDER BY n.created_at DESC LIMIT 200`;
      const { results } = await (user.role === 'admin' && scope === 'all'
        ? env.DB.prepare(sql).all()
        : env.DB.prepare(sql).bind(user.userId).all());
      return json((results || []).map(noticeView));
    }

    return json(await listVisibleNotices(env, user, 100));
  }

  // ============ 发布 ============
  if (path === '/api/notices' && method === 'POST') {
    if (user.role !== 'admin' && user.role !== 'teacher') {
      throw new ApiError(403, '无权限', 'FORBIDDEN');
    }
    const body = await readJson(request);
    const title = str(body.title, MAX_TITLE);
    const content = typeof body.body === 'string' ? body.body.trim().slice(0, MAX_BODY) : '';
    const audienceType = str(body.audienceType, 16) || 'class';
    const audienceValue = str(body.audienceValue, 100);
    const pinned = body.pinned ? 1 : 0;
    const expiresAt = str(body.expiresAt, 32);

    if (!title || !content) throw new ApiError(400, '请填写标题和内容', 'MISSING_FIELD');
    if (['all', 'role', 'class'].indexOf(audienceType) === -1) {
      throw new ApiError(400, '无效的发布范围', 'INVALID_AUDIENCE');
    }
    if (audienceType === 'role' && ['student', 'teacher', 'parent'].indexOf(audienceValue) === -1) {
      throw new ApiError(400, '无效的角色范围', 'INVALID_AUDIENCE');
    }
    if (audienceType === 'class' && !audienceValue) {
      throw new ApiError(400, '请选择班级', 'INVALID_AUDIENCE');
    }

    if (user.role === 'teacher') {
      if (audienceType !== 'class') {
        throw new ApiError(403, '教师只能向自己任教的班级发布通知', 'FORBIDDEN');
      }
      assertClassAccess(user, audienceValue);
    }

    const noticeId = `notice_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO notices (notice_id, title, body, sender_id, sender_name, sender_role,
                            audience_type, audience_value, pinned, created_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        noticeId,
        title,
        content,
        user.userId,
        user.realName || '',
        user.role,
        audienceType,
        audienceType === 'all' ? '' : audienceValue,
        pinned,
        now,
        expiresAt || null
      )
      .run();
    return json({ success: true, noticeId });
  }

  // ============ 标记已读 ============
  const mRead = path.match(/^\/api\/notices\/([^/]+)\/read$/);
  if (mRead && method === 'POST') {
    const noticeId = decodeSegment(mRead[1]);
    const notice = await env.DB.prepare('SELECT * FROM notices WHERE notice_id = ?')
      .bind(noticeId)
      .first();
    if (!notice) throw new ApiError(404, '通知不存在', 'NOTICE_NOT_FOUND');
    if (!(await canSeeNotice(env, user, notice))) {
      throw new ApiError(403, '无权限', 'FORBIDDEN');
    }
    await env.DB.prepare(
      'INSERT INTO notice_reads (notice_id, user_id, read_at) VALUES (?, ?, ?) ON CONFLICT(notice_id, user_id) DO NOTHING'
    )
      .bind(noticeId, user.userId, new Date().toISOString())
      .run();
    return json({ success: true });
  }

  // ============ 删除（管理员或发布者） ============
  const mOne = path.match(/^\/api\/notices\/([^/]+)$/);
  if (mOne && method === 'DELETE') {
    const noticeId = decodeSegment(mOne[1]);
    const notice = await env.DB.prepare('SELECT * FROM notices WHERE notice_id = ?')
      .bind(noticeId)
      .first();
    if (!notice) throw new ApiError(404, '通知不存在', 'NOTICE_NOT_FOUND');
    if (user.role !== 'admin' && notice.sender_id !== user.userId) {
      throw new ApiError(403, '无权限', 'FORBIDDEN');
    }
    await env.DB.batch([
      env.DB.prepare('DELETE FROM notice_reads WHERE notice_id = ?').bind(noticeId),
      env.DB.prepare('DELETE FROM notices WHERE notice_id = ?').bind(noticeId),
    ]);
    return json({ success: true });
  }

  throw new ApiError(404, '接口不存在', 'NOT_FOUND');
}
