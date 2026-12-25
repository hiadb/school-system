// 通用 HTTP 工具：统一错误类型、JSON 响应、请求体解析、字段清洗

export class ApiError extends Error {
  constructor(status, message, code = 'ERROR') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

const DEFAULT_CODES = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  405: 'METHOD_NOT_ALLOWED',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  429: 'RATE_LIMITED',
  500: 'INTERNAL',
};

export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export function fail(status, message, code) {
  return json({ error: message, code: code || DEFAULT_CODES[status] || 'ERROR' }, status);
}

export async function readJson(request) {
  let data;
  try {
    data = await request.json();
  } catch {
    throw new ApiError(400, '请求体不是有效的 JSON', 'INVALID_JSON');
  }
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    throw new ApiError(400, '请求体必须是 JSON 对象', 'INVALID_BODY');
  }
  return data;
}

// 字符串字段清洗：非字符串按空串处理，去首尾空白并截断
export function str(value, max = 200) {
  if (typeof value !== 'string') return '';
  const s = value.trim();
  return s.length > max ? s.slice(0, max) : s;
}

// 字符串数组清洗：非字符串元素丢弃，去空白、去空项、限长限量
export function strArray(value, maxItems = 100, maxLen = 100) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((x) => typeof x === 'string')
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, maxItems)
    .map((x) => x.slice(0, maxLen));
}

// 安全解码路径片段：非法百分号编码时原样返回，避免 500
export function decodeSegment(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function clientIp(request) {
  return request.headers.get('CF-Connecting-IP') || '0.0.0.0';
}
