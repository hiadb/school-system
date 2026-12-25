// 公共 UI 工具：HTML 转义、toast、事件委托（替代内联 onclick 等，配合严格 CSP）
// 加载顺序：config.js -> api.js -> auth.js -> ui.js -> pages/<page>.js

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// 模板字符串里的简写
function esc(value) {
  return escapeHtml(value);
}

function toast(message, opts) {
  var options = opts || {};
  var text = String(message == null ? '' : message);
  var color = options.type === 'error' ? '#c62828' : (options.type === 'warn' ? '#e65100' : '#323232');
  var el = document.createElement('div');
  el.className = 'app-toast';
  el.setAttribute('role', 'status');
  el.textContent = text;
  el.style.cssText =
    'position:fixed;top:20px;left:50%;transform:translateX(-50%);max-width:86vw;z-index:100000;' +
    'padding:10px 18px;border-radius:8px;font-size:14px;line-height:1.5;color:#fff;background:' + color +
    ';box-shadow:0 6px 20px rgba(0,0,0,.25);transition:opacity .2s;pointer-events:none;';
  document.body.appendChild(el);
  setTimeout(function () {
    el.style.opacity = '0';
    setTimeout(function () { el.remove(); }, 220);
  }, options.duration || 2200);
}

// 兼容旧代码里的 alert()：统一改为 toast（模板加载前调用也无副作用）
if (typeof window !== 'undefined') {
  window.alert = function (message) {
    var msg = message == null ? '' : String(message);
    toast(msg, { type: /失败|错误|无权限|不能|不合法|请输入|请先|请选择|请填|不存在/.test(msg) ? 'error' : 'info' });
  };
}

// ---------- 事件委托：data-act="fnName" data-a='["arg1", 2]' ----------
// 参数占位：@this / @event / @this.checked / @this.value

function __resolveActArg(token, el, ev) {
  if (typeof token !== 'string') return token;
  if (token === '@this') return el;
  if (token === '@event') return ev;
  if (token === '@this.checked') return !!el.checked;
  if (token === '@this.value') return el.value;
  return token;
}

function __dispatchAction(ev) {
  var target = ev.target;
  if (!target || typeof target.closest !== 'function') return;
  var el = target.closest('[data-act]');
  if (!el) return;
  var action = el.getAttribute('data-act');
  if (!action) return;

  var args = [];
  var raw = el.getAttribute('data-a');
  if (raw) {
    try {
      args = JSON.parse(raw).map(function (t) { return __resolveActArg(t, el, ev); });
    } catch (e) {
      return;
    }
  }

  if (action === '__enter') {
    if (ev.key !== 'Enter') return;
    var enterFn = window[args[0]];
    if (typeof enterFn === 'function') enterFn.apply(el, args.slice(1));
    return;
  }
  if (action === '__selfclick') {
    if (ev.target !== el) return;
    var selfFn = window[args[0]];
    if (typeof selfFn === 'function') selfFn.apply(el, args.slice(1));
    return;
  }
  if (action === '__removeclosest') {
    var box = el.closest(args[0]);
    if (box) box.remove();
    return;
  }
  if (action === '__clear') {
    var el2 = document.getElementById(args[0]);
    if (el2) el2.innerHTML = '';
    return;
  }

  var fn = window[action];
  if (typeof fn === 'function') {
    fn.apply(el, args);
  } else {
    console.warn('Unknown action:', action);
  }
}

['click', 'dblclick', 'change', 'input', 'keypress'].forEach(function (type) {
  document.addEventListener(type, __dispatchAction);
});
