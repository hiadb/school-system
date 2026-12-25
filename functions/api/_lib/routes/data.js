// 旧版 /api/data/roster、/api/data/points 的兼容层
// S3 起数据统一存于 class_data（版本化），新版前端走 /api/class-data 的 PUT + baseVersion。
// 这里保留旧路径是为了：
//   - 旧缓存页面的 GET 仍能读到数据（roster/points 直接读 class_data；__sys_class_store__ 从 class_data 重建）
//   - 旧缓存页面对 roster/points 的无条件 POST 仍可用（按 version+1 覆盖，新客户端随后会收到 409 冲突提示）
//   - 旧缓存页面对 __sys_class_store__ 的整包 POST 返回 410，避免覆盖新模型（提示刷新页面）

import { ApiError, json, readJson, str } from '../http.js';
import { requireAuth } from '../auth.js';
import { assertClassAccess, teacherClassSet } from '../permissions.js';
import { syncRosterProfiles } from '../studentdata.js';

const SHARED_STORE_CLASS = '__sys_class_store__';
const MAX_PAYLOAD_BYTES = 2_000_000;
const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

function parseValue(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function handleData(request, env, url, path) {
  const method = request.method;
  if (path !== '/api/data/roster' && path !== '/api/data/points') return null;

  const dataKey = path === '/api/data/roster' ? 'roster' : 'points';
  const user = await requireAuth(request, env);
  if (user.role !== 'teacher' && user.role !== 'admin') {
    throw new ApiError(403, '无权限', 'FORBIDDEN');
  }

  if (method === 'GET') {
    const className = str(url.searchParams.get('className') || '', 100);
    if (!className) throw new ApiError(400, '缺少班级', 'MISSING_CLASS');

    if (className === SHARED_STORE_CLASS) {
      // 兼容旧客户端：把 class_data 重新拼成旧的 __sys_class_store__ 数组（教师仅可见任教班级）
      const { results } = await env.DB.prepare(
        "SELECT class_name, data_key, value_json, updated_at FROM class_data WHERE data_key NOT IN ('roster', 'points') ORDER BY class_name, data_key"
      ).all();
      const set = teacherClassSet(user);
      const rows = (results || [])
        .filter((r) => user.role === 'admin' || set.has(r.class_name))
        .map((r) => ({
          recKey: r.data_key + '::' + r.class_name,
          recValue: parseValue(r.value_json),
          updatedAt: r.updated_at,
        }));
      return json(rows);
    }

    assertClassAccess(user, className);
    const row = await env.DB.prepare(
      'SELECT value_json FROM class_data WHERE class_name = ? AND data_key = ?'
    )
      .bind(className, dataKey)
      .first();
    return new Response(row ? row.value_json : '[]', { headers: JSON_HEADERS });
  }

  if (method === 'POST') {
    const body = await readJson(request);
    const className = str(body.className, 100);
    if (!className) throw new ApiError(400, '缺少班级', 'MISSING_CLASS');

    if (className === SHARED_STORE_CLASS) {
      throw new ApiError(410, '数据存储已升级，请刷新页面后重试', 'CLIENT_OUTDATED');
    }

    assertClassAccess(user, className);
    if (body.data === undefined || body.data === null) {
      throw new ApiError(400, '参数错误', 'VALIDATION_ERROR');
    }
    const payload = JSON.stringify(body.data);
    if (payload.length > MAX_PAYLOAD_BYTES) {
      throw new ApiError(413, '数据过大', 'PAYLOAD_TOO_LARGE');
    }

    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO class_data (class_name, data_key, value_json, version, updated_by, updated_at)
       VALUES (?, ?, ?, 1, ?, ?)
       ON CONFLICT(class_name, data_key) DO UPDATE SET
         value_json = excluded.value_json,
         version = class_data.version + 1,
         updated_by = excluded.updated_by,
         updated_at = excluded.updated_at`
    )
      .bind(className, dataKey, payload, user.userId, now)
      .run();
    if (dataKey === 'roster') {
      try {
        await syncRosterProfiles(env, className, body.data);
      } catch (e) {
        console.error('syncRosterProfiles failed:', e && e.stack ? e.stack : e);
      }
    }
    return json({ success: true });
  }

  return null;
}
