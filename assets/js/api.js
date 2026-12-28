// 统一请求封装：拼基址、带 Bearer、超时、401 统一清会话跳登录、错误归一
// 用法：await apiRequest('/students') / await apiRequest('/scores/batch', { method: 'POST', body: {...} })

async function apiRequest(path, options) {
  var opts = Object.assign({}, options || {});
  var headers = Object.assign({}, opts.headers || {});
  var token = typeof getToken === 'function' ? getToken() : localStorage.getItem('token');
  if (token) headers['Authorization'] = 'Bearer ' + token;

  var body = opts.body;
  if (body && typeof body === 'object' && !(typeof FormData !== 'undefined' && body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  }
  opts.headers = headers;
  opts.body = body;

  var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, opts.timeout || 15000) : null;
  if (ctrl && !opts.signal) opts.signal = ctrl.signal;

  var res;
  try {
    res = await fetch(API_BASE + path, opts);
  } catch (e) {
    if (timer) clearTimeout(timer);
    var netErr = new Error(e && e.name === 'AbortError' ? '请求超时，请稍后再试' : '网络错误，请检查网络后重试');
    netErr.code = 'NETWORK';
    netErr.status = 0;
    throw netErr;
  }
  if (timer) clearTimeout(timer);

  var text = '';
  try { text = await res.text(); } catch (e) { /* ignore */ }
  var data = null;
  if (text) {
    try { data = JSON.parse(text); } catch (e) { data = null; }
  }

  // /auth/* 下的 401 是“账号密码错误/票据无效”等业务结果，不代表会话失效，不做清会话跳转
  if (res.status === 401 && path.indexOf('/auth/') !== 0) {
    if (typeof clearSession === 'function') clearSession();
    if (window.location.pathname !== '/login' && window.location.pathname !== '/login.html') {
      window.location.href = '/login.html';
    }
  }

  if (!res.ok) {
    var err = new Error((data && data.error) || ('请求失败（' + res.status + '）'));
    err.status = res.status;
    err.code = (data && data.code) || ('HTTP_' + res.status);
    err.data = data;
    throw err;
  }
  return data;
}
