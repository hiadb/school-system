// /api/data/roster、/api/data/points 路由
// 仅教师 / 管理员可访问；教师只能访问任教班级（__sys_class_store__ 系统数据区除外，待 S3 拆分为按班 key）

import { ApiError, json, readJson, str } from '../http.js';
import { requireAuth } from '../auth.js';
import { assertClassAccess } from '../permissions.js';

const SHARED_STORE_CLASS = '__sys_class_store__';
const MAX_PAYLOAD_BYTES = 2_000_000;

function assertDataClassAccess(user, className) {
  if (!className) throw new ApiError(400, '缺少班级', 'MISSING_CLASS');
  if (user.role !== 'teacher' && user.role !== 'admin') {
    throw new ApiError(403, '无权限', 'FORBIDDEN');
  }
  // 课表/班委/财务等目前都塞在同一个 __sys_class_store__ 里，S3 迁移前暂允许教师访问
  if (user.role === 'teacher' && className === SHARED_STORE_CLASS) return;
  assertClassAccess(user, className);
}

export async function handleData(request, env, url, path) {
  const method = request.method;
  if (path !== '/api/data/roster' && path !== '/api/data/points') return null;

  const table = path === '/api/data/roster' ? 'rosters' : 'points_records';
  const column = path === '/api/data/roster' ? 'roster_data' : 'points_data';

  const user = await requireAuth(request, env);

  if (method === 'GET') {
    const className = str(url.searchParams.get('className') || '', 100);
    assertDataClassAccess(user, className);
    const row = await env.DB.prepare(`SELECT ${column} AS data FROM ${table} WHERE class_name = ?`)
      .bind(className)
      .first();
    return new Response(row && row.data ? row.data : '[]', {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  if (method === 'POST') {
    if (user.role !== 'teacher' && user.role !== 'admin') {
      throw new ApiError(403, '无权限', 'FORBIDDEN');
    }
    const body = await readJson(request);
    const className = str(body.className, 100);
    assertDataClassAccess(user, className);
    if (body.data === undefined || body.data === null) {
      throw new ApiError(400, '参数错误', 'VALIDATION_ERROR');
    }
    const payload = JSON.stringify(body.data);
    if (payload.length > MAX_PAYLOAD_BYTES) {
      throw new ApiError(413, '数据过大', 'PAYLOAD_TOO_LARGE');
    }
    await env.DB.prepare(
      `INSERT INTO ${table} (class_name, ${column}, updated_at) VALUES (?, ?, datetime('now'))
       ON CONFLICT(class_name) DO UPDATE SET ${column} = excluded.${column}, updated_at = datetime('now')`
    )
      .bind(className, payload)
      .run();
    return json({ success: true });
  }

  return null;
}
