// 教师端扩展（连通性 Phase A/B）：
//   1) 花名册「账号绑定」面板：查看学号绑定状态 / 待认领注册学生 / 手动绑定与解绑
//   2) 通知公告：发布本班通知、我发布的（带已读人数）、收到的通知（可标记已读）
// 加载顺序：teacher-store.js -> teacher-dashboard.js -> teacher-extras.js

// ==================== 花名册账号绑定面板 ====================
async function openRosterBindingPanel() {
  if (!currentClass) { showToast('请先选择班级'); return; }
  let data;
  try {
    data = await apiRequest('/teacher/roster-status?className=' + encodeURIComponent(currentClass));
  } catch (e) {
    if (e.status !== 401) alert(e.message || '加载绑定状态失败');
    return;
  }
  const roster = Array.isArray(data.roster) ? data.roster : [];
  const pending = Array.isArray(data.pending) ? data.pending : [];
  const unboundNos = roster.filter((r) => !r.bound).map((r) => r.studentNo);

  const overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:100000;display:flex;align-items:flex-start;justify-content:center;padding:24px 12px;overflow:auto;';
  const box = document.createElement('div');
  box.style.cssText = 'background:#fff;border-radius:10px;max-width:880px;width:100%;padding:20px 22px;box-shadow:0 10px 30px rgba(0,0,0,.3);font-size:14px;line-height:1.6;color:#333;';

  const title = document.createElement('h3');
  title.textContent = '🔗 ' + currentClass + ' · 花名册账号绑定';
  title.style.cssText = 'margin:0 0 12px;';
  box.appendChild(title);

  // 待认领注册学生
  const pendingWrap = document.createElement('div');
  pendingWrap.style.cssText = 'margin-bottom:16px;';
  if (pending.length) {
    const tip = document.createElement('div');
    tip.style.cssText = 'background:#fff3e0;border:1px solid #ffb74d;border-radius:8px;padding:10px 14px;margin-bottom:8px;color:#e65100;';
    tip.textContent = '待认领的注册学生（' + pending.length + '）：这些账号已注册但没匹配到花名册学号（同名多个或花名册里没有），请选择对应学号绑定。';
    pendingWrap.appendChild(tip);
    pending.forEach((p) => {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:8px 10px;border:1px solid #eee;border-radius:6px;margin-bottom:6px;background:#fffdf7;';
      const label = document.createElement('span');
      label.textContent = p.name + '（账号 ' + (p.username || '') + '）';
      label.style.cssText = 'min-width:170px;font-weight:bold;';
      const sel = document.createElement('select');
      sel.style.cssText = 'padding:6px;border:1px solid #ddd;border-radius:4px;min-width:190px;';
      let opts = '<option value="">选择学号…</option>';
      unboundNos.forEach((no) => {
        const r = roster.find((x) => x.studentNo === no);
        opts += `<option value="${esc(no)}">${esc(no)} ${esc(r ? r.name : '')}</option>`;
      });
      sel.innerHTML = opts;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = '绑定';
      btn.style.cssText = 'padding:6px 12px;background:#00897b;color:#fff;border:none;border-radius:5px;cursor:pointer;';
      btn.addEventListener('click', async () => {
        if (!sel.value) { alert('请选择学号'); return; }
        try {
          await apiRequest('/teacher/roster-bind', { method: 'POST', body: { className: currentClass, studentNo: sel.value, userId: p.userId } });
          alert('绑定成功');
          overlay.remove();
          openRosterBindingPanel();
        } catch (e) {
          if (e.status !== 401) alert(e.message || '绑定失败');
        }
      });
      row.appendChild(label);
      row.appendChild(sel);
      row.appendChild(btn);
      pendingWrap.appendChild(row);
    });
  } else {
    pendingWrap.innerHTML = '<div style="color:#666;margin-bottom:8px;">没有待认领的注册学生。</div>';
  }
  box.appendChild(pendingWrap);

  // 花名册绑定表
  const table = document.createElement('table');
  table.style.cssText = 'width:100%;border-collapse:collapse;';
  table.innerHTML = '<thead><tr><th style="text-align:left;padding:6px;border-bottom:1px solid #eee;">学号</th><th style="text-align:left;padding:6px;border-bottom:1px solid #eee;">姓名</th><th style="text-align:left;padding:6px;border-bottom:1px solid #eee;">账号状态</th><th style="text-align:left;padding:6px;border-bottom:1px solid #eee;">操作</th></tr></thead>';
  const tbody = document.createElement('tbody');
  roster.forEach((r) => {
    const tr = document.createElement('tr');
    const td1 = document.createElement('td');
    td1.style.cssText = 'padding:6px;border-bottom:1px solid #f0f0f0;';
    td1.textContent = r.studentNo;
    const td2 = document.createElement('td');
    td2.style.cssText = 'padding:6px;border-bottom:1px solid #f0f0f0;';
    td2.textContent = r.name;
    const td3 = document.createElement('td');
    td3.style.cssText = 'padding:6px;border-bottom:1px solid #f0f0f0;';
    if (r.bound) {
      td3.innerHTML = '已绑定 <b>' + esc(r.username || '') + '</b>' + (r.accountStatus && r.accountStatus !== 'active' ? ' <span style="color:#c62828;">（已禁用）</span>' : '');
    } else {
      td3.innerHTML = '<span style="color:#e65100;">未注册/未绑定</span>';
    }
    const td4 = document.createElement('td');
    td4.style.cssText = 'padding:6px;border-bottom:1px solid #f0f0f0;';
    if (r.bound) {
      const ub = document.createElement('button');
      ub.type = 'button';
      ub.textContent = '解绑';
      ub.style.cssText = 'padding:4px 10px;background:#e53935;color:#fff;border:none;border-radius:4px;cursor:pointer;font-size:12px;';
      ub.addEventListener('click', async () => {
        if (!confirm('确定解绑 ' + r.name + ' 的账号吗？')) return;
        try {
          await apiRequest('/teacher/roster-unbind', { method: 'POST', body: { className: currentClass, studentNo: r.studentNo } });
          overlay.remove();
          openRosterBindingPanel();
        } catch (e) {
          if (e.status !== 401) alert(e.message || '解绑失败');
        }
      });
      td4.appendChild(ub);
    }
    tr.appendChild(td1);
    tr.appendChild(td2);
    tr.appendChild(td3);
    tr.appendChild(td4);
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);
  box.appendChild(table);

  const foot = document.createElement('div');
  foot.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:14px;flex-wrap:wrap;';
  const hint = document.createElement('span');
  hint.style.cssText = 'color:#888;font-size:12px;';
  hint.textContent = '共 ' + roster.length + ' 名花名册学生，已绑定 ' + roster.filter((r) => r.bound).length + ' 人';
  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = '关闭';
  close.style.cssText = 'padding:8px 16px;background:#667eea;color:#fff;border:none;border-radius:6px;cursor:pointer;';
  close.addEventListener('click', () => overlay.remove());
  foot.appendChild(hint);
  foot.appendChild(close);
  box.appendChild(foot);

  overlay.appendChild(box);
  document.body.appendChild(overlay);
}

// ==================== 通知公告 ====================
function teacherNoticeRoleLabel(r) {
  return r === 'admin' ? '管理员' : r === 'teacher' ? '教师' : r === 'parent' ? '家长' : '学生';
}

function teacherNoticeTime(v) {
  const d = new Date(v);
  return isNaN(d.getTime()) ? String(v || '') : d.toLocaleString();
}

function teacherNoticeCard(n, isSent) {
  return `<div style="border:1px solid #e0e0e0;border-left:4px solid ${n.read ? '#ccc' : '#667eea'};border-radius:8px;padding:12px 14px;margin-bottom:10px;background:${n.read ? '#fafafa' : '#fff'};">
    <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;">
      <strong>${n.pinned ? '📌 ' : ''}${esc(n.title)}</strong>
      <span style="color:#999;font-size:12px;">${esc(n.senderName || '')}（${esc(teacherNoticeRoleLabel(n.senderRole))}） · ${esc(teacherNoticeTime(n.createdAt))}${isSent ? ' · 已读 ' + (n.readCount || 0) + ' 人' : ''}</span>
    </div>
    <div style="margin-top:6px;white-space:pre-wrap;color:#444;line-height:1.7;">${esc(n.body)}</div>
    ${isSent ? '' : `<div style="margin-top:6px;">${n.read ? '<span style="color:#999;font-size:12px;">已读</span>' : `<button class="btn-save" data-act="readTeacherNotice" data-a="${esc(JSON.stringify([n.noticeId]))}" style="padding:4px 12px;font-size:12px;">标记已读</button>`}</div>`}
  </div>`;
}

function showNoticesModule() {
  const c = document.getElementById('mainContent');
  if (!c) return;
  c.innerHTML = `<div id="module-notices">
    <h2 style="margin-bottom:16px;">📢 通知公告</h2>
    <div style="background:#f8f9fa;border-radius:8px;padding:16px;margin-bottom:20px;">
      <h3 style="margin-bottom:10px;font-size:16px;">发布本班通知（${esc(currentClass || '未选择班级')}）</h3>
      <div style="display:flex;flex-direction:column;gap:10px;">
        <input id="noticeTitle" type="text" maxlength="100" placeholder="标题" style="padding:8px;border:1px solid #ddd;border-radius:5px;">
        <textarea id="noticeBody" rows="4" placeholder="通知内容" style="padding:8px;border:1px solid #ddd;border-radius:5px;resize:vertical;"></textarea>
        <div style="display:flex;gap:10px;align-items:center;">
          <label style="font-size:13px;color:#555;"><input type="checkbox" id="noticePinned"> 置顶</label>
          <button class="btn-add" data-act="publishTeacherNotice" data-a="${esc(JSON.stringify([]))}">发布通知</button>
        </div>
      </div>
    </div>
    <h3 style="margin-bottom:10px;font-size:16px;">我发布的通知</h3>
    <div id="teacherSentNotices" style="margin-bottom:20px;"><p style="color:#999;">加载中...</p></div>
    <h3 style="margin-bottom:10px;font-size:16px;">收到的通知</h3>
    <div id="teacherInboxNotices"><p style="color:#999;">加载中...</p></div>
  </div>`;
  loadTeacherNotices();
}

async function publishTeacherNotice() {
  if (!currentClass) { alert('请先选择班级'); return; }
  const title = document.getElementById('noticeTitle').value.trim();
  const body = document.getElementById('noticeBody').value.trim();
  const pinned = document.getElementById('noticePinned').checked;
  if (!title || !body) { alert('请填写标题和内容'); return; }
  try {
    await apiRequest('/notices', { method: 'POST', body: { title, body, audienceType: 'class', audienceValue: currentClass, pinned } });
    showToast('通知已发布');
    showNoticesModule();
  } catch (e) {
    if (e.status !== 401) alert(e.message || '发布失败');
  }
}

async function loadTeacherNotices() {
  const inboxBox = document.getElementById('teacherInboxNotices');
  const sentBox = document.getElementById('teacherSentNotices');
  if (!inboxBox || !sentBox) return;
  try {
    const [inbox, sent] = await Promise.all([apiRequest('/notices'), apiRequest('/notices?scope=sent')]);
    if (!Array.isArray(inbox) || !inbox.length) inboxBox.innerHTML = '<p style="color:#999;">暂无通知</p>';
    else inboxBox.innerHTML = inbox.map((n) => teacherNoticeCard(n, false)).join('');
    if (!Array.isArray(sent) || !sent.length) sentBox.innerHTML = '<p style="color:#999;">还没有发布过通知</p>';
    else sentBox.innerHTML = sent.map((n) => teacherNoticeCard(n, true)).join('');
  } catch (e) {
    if (e.status === 401) return;
    inboxBox.innerHTML = '<p style="color:#999;">加载失败</p>';
    sentBox.innerHTML = '';
  }
}

async function readTeacherNotice(noticeId) {
  try {
    await apiRequest('/notices/' + encodeURIComponent(noticeId) + '/read', { method: 'POST' });
    showNoticesModule();
    refreshTeacherNoticeBadge();
  } catch (e) {
    if (e.status !== 401) alert(e.message || '操作失败');
  }
}

async function refreshTeacherNoticeBadge() {
  try {
    const o = await apiRequest('/me/overview');
    const b = document.getElementById('teacherNoticeBadge');
    if (!b) return;
    if (o && o.unreadNotices > 0) {
      b.textContent = String(o.unreadNotices);
      b.style.display = 'inline-block';
    } else {
      b.style.display = 'none';
    }
  } catch (e) { /* ignore */ }
}

setTimeout(refreshTeacherNoticeBadge, 500);
