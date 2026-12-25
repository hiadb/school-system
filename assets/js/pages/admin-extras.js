// 管理员端扩展（连通性 Phase B）：通知公告发布（全校 / 按角色 / 指定班级）+ 已读人数 + 删除

function adminNoticeRoleLabel(r) {
  return r === 'admin' ? '管理员' : r === 'teacher' ? '教师' : r === 'parent' ? '家长' : '学生';
}

function adminAudienceLabel(n) {
  if (n.audienceType === 'all') return '全校（所有人）';
  if (n.audienceType === 'role') return '仅' + adminNoticeRoleLabel(n.audienceValue);
  if (n.audienceType === 'class') return '班级：' + (n.audienceValue || '');
  return n.audienceType || '';
}

function showAdminNoticesTab() {
  loadAdminNotices();
}

async function publishAdminNotice() {
  const titleEl = document.getElementById('adminNoticeTitle');
  const bodyEl = document.getElementById('adminNoticeBody');
  const audienceEl = document.getElementById('adminNoticeAudience');
  const classEl = document.getElementById('adminNoticeClass');
  const pinnedEl = document.getElementById('adminNoticePinned');
  const title = titleEl.value.trim();
  const body = bodyEl.value.trim();
  const aud = audienceEl.value;
  let audienceType = 'all';
  let audienceValue = '';
  if (aud === 'class') {
    audienceType = 'class';
    audienceValue = classEl.value.trim();
    if (!audienceValue) { alert('请填写班级全名（例如 八年级803）'); return; }
  } else if (aud.indexOf('role:') === 0) {
    audienceType = 'role';
    audienceValue = aud.slice(5);
  }
  if (!title || !body) { alert('请填写标题和内容'); return; }
  try {
    await apiRequest('/notices', {
      method: 'POST',
      body: { title, body, audienceType, audienceValue, pinned: pinnedEl.checked },
    });
    alert('通知已发布');
    titleEl.value = '';
    bodyEl.value = '';
    pinnedEl.checked = false;
    loadAdminNotices();
  } catch (e) {
    if (e.status !== 401) alert(e.message || '发布失败');
  }
}

async function loadAdminNotices() {
  const box = document.getElementById('adminNoticeList');
  if (!box) return;
  try {
    const list = await apiRequest('/notices?scope=all');
    if (!Array.isArray(list) || !list.length) {
      box.innerHTML = '<p style="color:#999;">还没有通知</p>';
      return;
    }
    box.innerHTML = list
      .map((n) => {
        const time = new Date(n.createdAt);
        const t = isNaN(time.getTime()) ? String(n.createdAt || '') : time.toLocaleString();
        return `<div style="border:1px solid #e0e0e0;border-radius:8px;padding:12px 14px;margin-bottom:10px;background:#fff;">
          <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <strong>${n.pinned ? '📌 ' : ''}${esc(n.title)}</strong>
            <span style="color:#999;font-size:12px;">${esc(n.senderName || '')}（${esc(adminNoticeRoleLabel(n.senderRole))}） · ${esc(t)}</span>
          </div>
          <div style="color:#667eea;font-size:12px;margin:4px 0;">范围：${esc(adminAudienceLabel(n))} ｜ 已读 ${Number(n.readCount || 0)} 人</div>
          <div style="white-space:pre-wrap;color:#444;line-height:1.7;">${esc(n.body)}</div>
          <div style="margin-top:8px;"><button class="btn btn-delete" data-act="deleteAdminNotice" data-a="${esc(JSON.stringify([n.noticeId]))}">删除</button></div>
        </div>`;
      })
      .join('');
  } catch (e) {
    if (e.status === 401) return;
    box.innerHTML = '<p style="color:#999;">加载失败，请稍后重试</p>';
  }
}

async function deleteAdminNotice(noticeId) {
  if (!confirm('确定删除这条通知吗？')) return;
  try {
    await apiRequest('/notices/' + encodeURIComponent(noticeId), { method: 'DELETE' });
    loadAdminNotices();
  } catch (e) {
    if (e.status !== 401) alert(e.message || '删除失败');
  }
}
