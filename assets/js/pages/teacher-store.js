// 教师端班级数据同步 store（S3）
//
// 模型：云端 class_data 表按 (className, dataKey) 一行、每行带 version（乐观锁）。
// 复合 key 与各业务模块调用保持一致：
//   'schedule::<班级>' / 'committee::<班级>' / 'seating::<班级>' / 'finance::<班级>'
//   'mod::<模块>::<班级>' / 'roster::<班级>' / 'points::<班级>'
// 规则：最后一个 '::' 之后是班级名，之前是 dataKey（与迁移 0002 的拆分规则一致）。
//
// 行为：
//   - 云端是唯一数据源；localStorage 只做缓存，pending 队列持久化（刷新/断网不丢）
//   - cloudSet 只标记该 key 为待提交；flush 时只 PUT 变更过的 key（不同 key 互不覆盖）
//   - 服务端返回 409 时弹窗选择：用云端版本 / 用我的覆盖云端
//   - 请求飞行期间的新改动不会被误清（按内容对比）

const storeState = {
  loadedClasses: new Set(),
  cache: new Map(),   // compositeKey -> { value, version, updatedAt }
  pending: new Map(), // compositeKey -> { value, baseVersion }
  flushing: false,
  timer: null,
  retry: 0,
};
const STORE_PENDING_KEY = 'classdata_pending_v1';
const CLOUD_MAX_RETRY = 3;

function splitCompositeKey(key) {
  const i = key.lastIndexOf('::');
  if (i === -1) return { className: '', dataKey: key };
  return { className: key.slice(i + 2), dataKey: key.slice(0, i) };
}

function cloudFetch(url, options) {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), 8000) : null;
  const opts = Object.assign({}, options, ctrl ? { signal: ctrl.signal } : {});
  return fetch(url, opts).finally(() => { if (timer) clearTimeout(timer); });
}

function cloudAuthHeaders() {
  return { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + getToken() };
}

function persistStorePending() {
  try {
    const obj = {};
    storeState.pending.forEach((p, k) => { obj[k] = { value: p.value, baseVersion: p.baseVersion }; });
    if (Object.keys(obj).length === 0) localStorage.removeItem(STORE_PENDING_KEY);
    else localStorage.setItem(STORE_PENDING_KEY, JSON.stringify(obj));
  } catch (e) { /* 存储配额或循环引用：忽略，内存队列仍有效 */ }
}

function restoreStorePending() {
  try {
    const raw = localStorage.getItem(STORE_PENDING_KEY);
    if (!raw) return;
    const obj = JSON.parse(raw);
    if (obj && typeof obj === 'object') {
      Object.keys(obj).forEach((k) => {
        const p = obj[k];
        if (p && typeof p === 'object') {
          storeState.pending.set(k, {
            value: p.value,
            baseVersion: typeof p.baseVersion === 'number' ? p.baseVersion : null,
          });
        }
      });
    }
  } catch (e) { /* ignore */ }
}
restoreStorePending();

// 从云端加载某个班级的全部 key（roster/points/schedule/committee/seating/finance/mod::*）
async function cloudLoadClass(className) {
  if (!className) return;
  try {
    const r = await cloudFetch(API_BASE + '/class-data?className=' + encodeURIComponent(className), {
      headers: { 'Authorization': 'Bearer ' + getToken() },
    });
    if (r.status === 401) {
      clearSession();
      window.location.href = '/login.html';
      return;
    }
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const data = await r.json();
    const items = (data && data.items) || {};
    Object.keys(items).forEach((dataKey) => {
      const rec = items[dataKey];
      storeState.cache.set(dataKey + '::' + className, {
        value: rec.value,
        version: rec.version,
        updatedAt: rec.updatedAt || '',
      });
    });
    // 上次会话/离线遗留的 pending：没有基准版本的，用刚加载到的云端版本（云端没有则为 0 → 新建）
    storeState.pending.forEach((p, ck) => {
      const parts = splitCompositeKey(ck);
      if (parts.className !== className) return;
      if (p.baseVersion === null || p.baseVersion === undefined) {
        const rec = storeState.cache.get(ck);
        p.baseVersion = rec ? rec.version : 0;
      }
    });
    storeState.loadedClasses.add(className);
    persistStorePending();
  } catch (e) {
    console.error('加载班级数据失败:', e);
    showToast('云端数据加载失败，当前显示本地缓存', '#f44336');
  }
}

function cloudGet(key) {
  const p = storeState.pending.get(key);
  if (p) return p.value;
  const rec = storeState.cache.get(key);
  return rec ? rec.version >= 0 ? rec.value : null : null;
}

function cloudSet(key, value) {
  if (!key) return;
  const existing = storeState.pending.get(key);
  const rec = storeState.cache.get(key);
  let baseVersion;
  if (existing) baseVersion = existing.baseVersion;
  else baseVersion = rec ? rec.version : 0;
  storeState.pending.set(key, { value, baseVersion });
  persistStorePending();
  storeState.retry = 0;
  clearTimeout(storeState.timer);
  storeState.timer = setTimeout(() => { flushCloudStore(); }, 400);
}

function storeKeyLabel(ck) {
  const parts = splitCompositeKey(ck);
  let label = parts.dataKey;
  if (parts.dataKey === 'schedule') label = '课程表';
  else if (parts.dataKey === 'committee') label = '班委名单';
  else if (parts.dataKey === 'seating') label = '座位表';
  else if (parts.dataKey === 'finance') label = '财务记录';
  else if (parts.dataKey === 'roster') label = '学生花名册';
  else if (parts.dataKey === 'points') label = '积分明细';
  else if (parts.dataKey.indexOf('mod::') === 0) label = '模块数据（' + parts.dataKey.slice(5) + '）';
  return (parts.className ? parts.className + ' · ' : '') + label;
}

// 冲突对话框：返回 Promise<'theirs' | 'mine'>
function showStoreConflictDialog(ck, myValue, current) {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:100001;display:flex;align-items:center;justify-content:center;padding:16px;';
    const box = document.createElement('div');
    box.style.cssText = 'background:#fff;border-radius:10px;max-width:480px;width:100%;padding:20px 22px;box-shadow:0 10px 30px rgba(0,0,0,.3);font-size:14px;line-height:1.7;color:#333;';
    const h = document.createElement('h3');
    h.textContent = '数据冲突';
    h.style.cssText = 'margin:0 0 8px;font-size:17px;';
    const p = document.createElement('p');
    p.style.cssText = 'margin:0 0 12px;color:#555;';
    const cloudTime = current && current.updatedAt ? '（' + new Date(current.updatedAt).toLocaleString() + '）' : '';
    p.textContent = '「' + storeKeyLabel(ck) + '」在云端已被其他设备修改' + cloudTime + '。请选择保留哪一份：';
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap;margin-top:8px;';
    const mkBtn = (text, bg, choice) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      b.dataset.choice = choice;
      b.style.cssText = 'padding:8px 14px;border:none;border-radius:6px;cursor:pointer;font-size:14px;color:#fff;background:' + bg + ';';
      b.addEventListener('click', () => { overlay.remove(); resolve(choice); });
      return b;
    };
    row.appendChild(mkBtn('使用云端版本', '#1976d2', 'theirs'));
    row.appendChild(mkBtn('用我的覆盖云端', '#d32f2f', 'mine'));
    box.appendChild(h);
    box.appendChild(p);
    box.appendChild(row);
    overlay.appendChild(box);
    document.body.appendChild(overlay);
  });
}

// 用户选择“使用云端版本”后，把云端值写回本地缓存并刷新当前页
function applyCloudValueToLocal(ck, value, parts) {
  const cls = parts.className;
  const dk = parts.dataKey;
  try {
    if (dk === 'schedule') localStorage.setItem('all_schedules_' + cls, JSON.stringify(value));
    else if (dk === 'committee') localStorage.setItem('committee_roster_encrypted_' + cls, encryptData(value));
    else if (dk === 'seating') localStorage.setItem('seating_local_' + cls, JSON.stringify(value));
    else if (dk === 'finance') localStorage.setItem('finance_local_' + cls, JSON.stringify(value));
    else if (dk.indexOf('mod::') === 0) localStorage.setItem('mod_local_' + dk.slice(5) + '_' + cls, JSON.stringify(value));
  } catch (e) { /* ignore */ }
  if (typeof currentClass !== 'undefined' && currentClass === cls) {
    showToast('已采用云端版本，页面即将刷新', '#323232');
    setTimeout(() => window.location.reload(), 1000);
  }
}

// 逐个 key 提交 pending（单飞；每个 key 独立，互不影响）
async function flushCloudStore() {
  if (storeState.flushing) return;
  if (storeState.pending.size === 0) return;
  storeState.flushing = true;
  clearTimeout(storeState.timer);
  try {
    const batch = [];
    storeState.pending.forEach((p, key) => {
      batch.push({ key: key, value: p.value, baseVersion: p.baseVersion, json: JSON.stringify(p.value) });
    });

    for (const item of batch) {
      if (item.baseVersion === null || item.baseVersion === undefined) continue; // 班级数据尚未加载，等加载后再提交
      const parts = splitCompositeKey(item.key);
      if (!parts.className) continue;

      const res = await cloudFetch(API_BASE + '/class-data', {
        method: 'PUT',
        headers: cloudAuthHeaders(),
        body: JSON.stringify({
          className: parts.className,
          key: parts.dataKey,
          baseVersion: item.baseVersion,
          value: item.value,
        }),
      });

      if (res.status === 409) {
        let body = null;
        try { body = await res.json(); } catch (e) { /* ignore */ }
        const current = body && body.current ? body.current : null;
        if (!current) {
          // 理论上不会发生：服务端说冲突却没给 current
          showToast('数据冲突，请刷新页面后重试', '#f44336');
          continue;
        }
        const choice = await showStoreConflictDialog(item.key, item.value, current);
        const pendingNow = storeState.pending.get(item.key);
        if (choice === 'theirs') {
          if (pendingNow && JSON.stringify(pendingNow.value) === item.json) storeState.pending.delete(item.key);
          storeState.cache.set(item.key, { value: current.value, version: current.version, updatedAt: current.updatedAt || '' });
          persistStorePending();
          applyCloudValueToLocal(item.key, current.value, parts);
        } else if (choice === 'mine') {
          if (pendingNow) {
            pendingNow.baseVersion = current.version; // 下一轮以最新版本为基准强制覆盖
            storeState.retry = 0;
          }
          persistStorePending();
        }
        continue;
      }

      if (!res.ok) throw new Error('HTTP ' + res.status);
      let body = null;
      try { body = await res.json(); } catch (e) { /* ignore */ }
      const newVersion = body && typeof body.version === 'number' ? body.version : item.baseVersion + 1;

      const pendingNow = storeState.pending.get(item.key);
      if (pendingNow && JSON.stringify(pendingNow.value) === item.json) {
        // 提交期间没有新改动：清除 pending，更新缓存版本
        storeState.pending.delete(item.key);
        storeState.cache.set(item.key, { value: item.value, version: newVersion, updatedAt: (body && body.updatedAt) || '' });
      } else if (pendingNow) {
        // 提交期间又被修改：只推进基准版本，新值下一轮再提交
        pendingNow.baseVersion = newVersion;
      }
    }
    persistStorePending();
    storeState.retry = 0;
  } catch (e) {
    storeState.retry++;
    console.error('云端同步失败（第' + storeState.retry + '次）:', e);
    if (storeState.retry >= CLOUD_MAX_RETRY) {
      showToast('云端同步暂不可用，数据已保存在本机队列，稍后会自动重试', '#f44336');
    }
  } finally {
    storeState.flushing = false;
    if (storeState.pending.size > 0 && storeState.retry < CLOUD_MAX_RETRY) {
      clearTimeout(storeState.timer);
      storeState.timer = setTimeout(() => { flushCloudStore(); }, 800 * Math.max(1, storeState.retry));
    }
  }
}

// 切换/进入班级时调用：从云端拉取整班数据，并把云端值镜像到旧的 localStorage 缓存键（供现有加载函数读取）
async function syncClassDataFromCloud(className) {
  if (!className) return;
  await cloudLoadClass(className);

  const ck = 'committee::' + className;
  const sk = 'schedule::' + className;

  const cloudCommittee = cloudGet(ck);
  const localCommitteeKey = 'committee_roster_encrypted_' + className;
  const localCommitteeRaw = localStorage.getItem(localCommitteeKey);
  if (cloudCommittee !== null) {
    localStorage.setItem(localCommitteeKey, encryptData(cloudCommittee));
  } else if (localCommitteeRaw) {
    const d = decryptData(localCommitteeRaw);
    if (d && Array.isArray(d)) cloudSet(ck, d);
  }

  const cloudSchedule = cloudGet(sk);
  const localScheduleKey = 'all_schedules_' + className;
  const localScheduleRaw = localStorage.getItem(localScheduleKey);
  if (cloudSchedule !== null) {
    localStorage.setItem(localScheduleKey, JSON.stringify(cloudSchedule));
  } else if (localScheduleRaw) {
    try {
      const d = JSON.parse(localScheduleRaw);
      if (d && typeof d === 'object' && !Array.isArray(d)) cloudSet(sk, d);
    } catch (e) { /* ignore */ }
  }

  // 有遗留 pending（离线/上次会话未提交）→ 立刻尝试提交（可能触发冲突对话框）
  if (storeState.pending.size > 0) setTimeout(() => { flushCloudStore(); }, 200);
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    storeState.retry = 0;
    flushCloudStore();
  });
}
