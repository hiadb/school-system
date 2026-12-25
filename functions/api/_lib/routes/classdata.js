// /api/class-data：按 (className, dataKey) 版本化存储（乐观锁）
//   GET  /api/class-data?className=X[&keys=a,b]  → { success, className, items: { key: { value, version, updatedAt, updatedBy } } }
//   PUT  /api/class-data { className, key, baseVersion, value }
//        - baseVersion=0 表示新建；记录已存在则 409 VERSION_CONFLICT + current
//        - baseVersion>0 仅在当前 version 相等时更新；不等则 409 VERSION_CONFLICT + current

import { ApiError, json, readJson, str } from '../http.js';
import { requireAuth } from '../auth.js';
import { assertClassAccess } from '../permissions.js';
import { syncRosterProfiles } from '../studentdata.js';

// 花名册保存后同步 student_profiles（学号 ↔ 账号桥）
async function afterKeySaved(env, className, key, value) {
  if (key !== 'roster') return;
  try {
    await syncRosterProfiles(env, className, value);
  } catch (e) {
    console.error('syncRosterProfiles failed:', e && e.stack ? e.stack : e);
  }
}

const KEY_RE = /^[A-Za-z0-9_:.-]{1,64}$/;
const MAX_VALUE_BYTES = 2_000_000;

function parseValue(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function recordView(row) {
  return {
    value: parseValue(row.value_json),
    version: row.version,
    updatedAt: row.updated_at,
    updatedBy: row.updated_by || '',
  };
}

export async function handleClassData(request, env, url, path) {
  if (path !== '/api/class-data') return null;

  const method = request.method;
  const user = await requireAuth(request, env);
  if (user.role !== 'teacher' && user.role !== 'admin') {
    throw new ApiError(403, '无权限', 'FORBIDDEN');
  }

  // ============ 读取整班数据 ============
  if (method === 'GET') {
    const className = str(url.searchParams.get('className') || '', 100);
    if (!className) throw new ApiError(400, '缺少班级', 'MISSING_CLASS');
    assertClassAccess(user, className);

    const keysParam = str(url.searchParams.get('keys') || '', 400);
    const only = keysParam ? new Set(keysParam.split(',').map((s) => s.trim()).filter(Boolean)) : null;

    const { results } = await env.DB.prepare(
      'SELECT data_key, value_json, version, updated_at, updated_by FROM class_data WHERE class_name = ?'
    )
      .bind(className)
      .all();

    const items = {};
    for (const row of results || []) {
      if (only && !only.has(row.data_key)) continue;
      items[row.data_key] = recordView(row);
    }
    return json({ success: true, className, items });
  }

  // ============ 单 key 条件写入 ============
  if (method === 'PUT' || method === 'POST') {
    const body = await readJson(request);
    const className = str(body.className, 100);
    const key = str(body.key, 64);
    const baseVersion = Number(body.baseVersion);

    if (!className || !key) throw new ApiError(400, '缺少参数', 'MISSING_FIELD');
    if (!KEY_RE.test(key)) throw new ApiError(400, '数据键不合法', 'INVALID_KEY');
    if (body.value === undefined) throw new ApiError(400, '缺少数据', 'MISSING_VALUE');
    if (!Number.isInteger(baseVersion) || baseVersion < 0) {
      throw new ApiError(400, '缺少有效的 baseVersion', 'INVALID_BASE_VERSION');
    }
    assertClassAccess(user, className);

    const valueJson = JSON.stringify(body.value);
    if (valueJson === undefined) throw new ApiError(400, '数据无法序列化', 'INVALID_VALUE');
    if (valueJson.length > MAX_VALUE_BYTES) throw new ApiError(413, '数据过大', 'PAYLOAD_TOO_LARGE');

    const now = new Date().toISOString();

    const conflictResponse = async () => {
      const cur = await env.DB.prepare(
        'SELECT data_key, value_json, version, updated_at, updated_by FROM class_data WHERE class_name = ? AND data_key = ?'
      )
        .bind(className, key)
        .first();
      if (!cur) return null;
      return json(
        {
          error: '该数据已被其他设备修改，请选择保留哪一份',
          code: 'VERSION_CONFLICT',
          current: recordView(cur),
        },
        409
      );
    };

    if (baseVersion === 0) {
      // 新建：只有不存在时才能插入
      const res = await env.DB.prepare(
        `INSERT INTO class_data (class_name, data_key, value_json, version, updated_by, updated_at)
         VALUES (?, ?, ?, 1, ?, ?)
         ON CONFLICT(class_name, data_key) DO NOTHING`
      )
        .bind(className, key, valueJson, user.userId, now)
        .run();
      if (res.meta && res.meta.changes === 1) {
        await afterKeySaved(env, className, key, body.value);
        return json({ success: true, version: 1, updatedAt: now });
      }
      const conflict = await conflictResponse();
      if (conflict) return conflict;
      throw new ApiError(500, '写入失败，请重试', 'WRITE_FAILED');
    }

    // 更新：version 必须匹配（单条 SQL 原子完成）
    const res = await env.DB.prepare(
      `UPDATE class_data
          SET value_json = ?, version = version + 1, updated_by = ?, updated_at = ?
        WHERE class_name = ? AND data_key = ? AND version = ?`
    )
      .bind(valueJson, user.userId, now, className, key, baseVersion)
      .run();
    if (res.meta && res.meta.changes === 1) {
      await afterKeySaved(env, className, key, body.value);
      return json({ success: true, version: baseVersion + 1, updatedAt: now });
    }

    const conflict = await conflictResponse();
    if (conflict) return conflict;
    throw new ApiError(404, '数据不存在', 'NOT_FOUND');
  }

  return null;
}
