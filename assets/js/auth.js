// 会话与权限守卫
// token 只存 localStorage；角色校验以 /api/auth/me 为准（服务端仍然独立校验权限）

function getToken() {
  return localStorage.getItem('token');
}

function getUser() {
  try {
    var u = JSON.parse(localStorage.getItem('user') || '{}');
    return u && typeof u === 'object' ? u : {};
  } catch (e) {
    return {};
  }
}

function setSession(token, user) {
  if (token) localStorage.setItem('token', token);
  if (user) localStorage.setItem('user', JSON.stringify(user));
}

function clearSession() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
}

// 登出：先通知服务端撤销会话，再清本地并跳登录页
function logout() {
  var token = getToken();
  clearSession();
  if (token) {
    try {
      fetch(API_BASE + '/auth/logout', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + token },
        keepalive: true
      }).catch(function () {});
    } catch (e) { /* ignore */ }
  }
  window.location.href = '/login.html';
}

// 页面启动守卫：向服务端确认当前会话与角色，顺带刷新 localStorage 里的用户信息
// 角色不符 / 会话失效 → 清会话并跳登录页，返回 null
async function requireRole(role) {
  var token = getToken();
  if (!token) {
    window.location.href = '/login.html';
    return null;
  }
  var allowed = Array.isArray(role) ? role : [role];
  try {
    var res = await fetch(API_BASE + '/auth/me', {
      headers: { 'Authorization': 'Bearer ' + token }
    });
    if (!res.ok) {
      clearSession();
      window.location.href = '/login.html';
      return null;
    }
    var me = await res.json();
    if (!me || allowed.indexOf(me.role) === -1) {
      clearSession();
      window.location.href = '/login.html';
      return null;
    }
    localStorage.setItem('user', JSON.stringify(me));
    return me;
  } catch (e) {
    // 网络异常：退回本地缓存，但只做前端展示层的兜底（服务端仍会拒绝越权请求）
    var local = getUser();
    return local && allowed.indexOf(local.role) !== -1 ? local : null;
  }
}
