// Cloudflare Pages Functions 入口：/api/* 的全部请求由此分发
// 路由实现位于 ./_lib/routes/*，通用工具位于 ./_lib/*

import { ApiError, fail } from './_lib/http.js';
import { handleAuth } from './_lib/routes/auth.js';
import { handleQrLogin } from './_lib/routes/qrlogin.js';
import { handleAdmin } from './_lib/routes/admin.js';
import { handleMe } from './_lib/routes/me.js';
import { handleStudents } from './_lib/routes/students.js';
import { handleExams } from './_lib/routes/exams.js';
import { handleClassData } from './_lib/routes/classdata.js';
import { handleRoster } from './_lib/routes/roster.js';
import { handleNotices } from './_lib/routes/notices.js';
import { handleData } from './_lib/routes/data.js';

const HANDLERS = [
  handleAuth,
  handleQrLogin,
  handleAdmin,
  handleMe,
  handleStudents,
  handleExams,
  handleClassData,
  handleRoster,
  handleNotices,
  handleData,
];

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const rawPath = url.pathname;
  const path = rawPath.length > 1 ? rawPath.replace(/\/+$/, '') : rawPath;

  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: { Allow: 'GET, POST, PUT, DELETE, OPTIONS' },
    });
  }

  try {
    for (const handle of HANDLERS) {
      const response = await handle(request, env, url, path);
      if (response) return response;
    }
    return fail(404, '接口不存在', 'NOT_FOUND');
  } catch (err) {
    if (err instanceof ApiError) {
      return fail(err.status, err.message, err.code);
    }
    console.error('Unhandled error:', err && err.stack ? err.stack : err);
    return fail(500, '服务器内部错误', 'INTERNAL');
  }
}
