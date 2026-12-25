// 家长工作台（连通版）：孩子列表 + 分孩子查看 成绩/课表/积分/座位/班委 + 学号姓名绑定 + 通知公告
// 数据与教师端/学生端同源：/api/parents/children/:studentNo/:section

let childrenList = [];
let currentChild = null;
let currentNoticeItems = [];

function showTab(name) {
  document.querySelectorAll('.nav-tab').forEach((t) => {
    t.classList.toggle('active', t.getAttribute('data-tab') === name);
  });
  ['children', 'bind', 'notices'].forEach((n) => {
    const el = document.getElementById(n + 'Tab');
    if (el) el.style.display = n === name ? 'block' : 'none';
  });
  if (name === 'notices') loadNotices();
}

function formatDate(v) {
  if (!v) return '-';
  const d = new Date(v);
  return isNaN(d.getTime()) ? String(v).slice(0, 10) : d.toLocaleDateString();
}

function formatDateTime(v) {
  if (!v) return '';
  const d = new Date(v);
  return isNaN(d.getTime()) ? String(v) : d.toLocaleString();
}

function getScoreClass(score) {
  const n = Number(score);
  if (n >= 90) return 'score-high';
  if (n >= 60) return 'score-medium';
  return 'score-low';
}

function roleLabel(role) {
  if (role === 'admin') return '管理员';
  if (role === 'teacher') return '教师';
  if (role === 'parent') return '家长';
  if (role === 'student') return '学生';
  return role || '';
}

function setNoticeBadge(n) {
  const b = document.getElementById('noticeBadge');
  if (!b) return;
  if (n > 0) {
    b.textContent = String(n);
    b.style.display = 'inline-block';
  } else {
    b.style.display = 'none';
  }
}

// ---------- 孩子列表 ----------
async function loadChildren() {
  const box = document.getElementById('childrenList');
  try {
    const list = await apiRequest('/parents/children');
    childrenList = Array.isArray(list) ? list : [];
    if (!childrenList.length) {
      box.innerHTML = `
        <div class="empty-state">
          <div class="icon">👨‍👩‍👦</div>
          <p>还没有绑定学生</p>
          <p style="margin-top: 10px;">请在"绑定学生"标签页中输入学号与姓名</p>
        </div>`;
      document.getElementById('childDetail').innerHTML = '';
      return;
    }
    if (!currentChild || !childrenList.some((c) => c.studentNo === currentChild)) {
      currentChild = childrenList[0].studentNo;
    }
    box.innerHTML = childrenList
      .map(
        (c) => `
      <div class="child-card${c.studentNo === currentChild ? ' selected' : ''}" data-act="selectChild" data-a="${esc(JSON.stringify([c.studentNo]))}" style="margin-bottom:12px;">
        <div class="child-info" style="margin-bottom:0;">
          <div>
            <div class="child-name">${esc(c.name)}</div>
            <div class="child-class">学号：${esc(c.studentNo)} · ${esc(c.class || '未分班')}</div>
          </div>
          <div style="font-size: 32px;">📊</div>
        </div>
      </div>`
      )
      .join('');
  } catch (e) {
    if (e.status === 401) return;
    box.innerHTML = '<div class="empty-state"><div class="icon">⚠️</div><p>加载失败，请稍后重试</p></div>';
  }
}

function selectChild(studentNo) {
  currentChild = studentNo;
  document.querySelectorAll('.child-card').forEach((card) => {
    let no = '';
    try { no = (JSON.parse(card.getAttribute('data-a') || '[]')[0]) || ''; } catch (e) { /* ignore */ }
    card.classList.toggle('selected', no === studentNo);
  });
  loadChildDetail(studentNo);
}

// ---------- 孩子详情：成绩/课表/积分/座位/班委 ----------
function scheduleHtml(schedule) {
  if (!schedule || typeof schedule !== 'object' || Object.keys(schedule).length === 0) {
    return '<p style="color:#999;">暂无课表</p>';
  }
  const days = ['周一', '周二', '周三', '周四', '周五'];
  let html = '';
  Object.keys(schedule).forEach((name) => {
    const s = schedule[name] || {};
    const periods = Array.isArray(s.periodTimes) ? s.periodTimes.slice() : [];
    const courses = Array.isArray(s.courses) ? s.courses : [];
    if (!periods.length && !courses.length) return;
    periods.sort((a, b) => (a.period || 0) - (b.period || 0));
    html += `<h4 style="margin:12px 0 8px;font-size:15px;color:#444;">${esc(name)}</h4>`;
    html += '<div style="overflow-x:auto;"><table style="width:100%;border-collapse:collapse;min-width:520px;font-size:13px;">';
    html += '<thead><tr><th style="padding:6px;border:1px solid #e0e0e0;background:#f8f9fa;">节次</th>' + days.map((d) => `<th style="padding:6px;border:1px solid #e0e0e0;background:#f8f9fa;">${d}</th>`).join('') + '</tr></thead><tbody>';
    const periodMap = new Map(periods.map((p) => [p.period, p]));
    let maxPeriod = 0;
    periods.forEach((p) => { maxPeriod = Math.max(maxPeriod, p.period || 0); });
    courses.forEach((c) => { maxPeriod = Math.max(maxPeriod, c.period || 0); });
    for (let p = 1; p <= Math.max(maxPeriod, 8); p++) {
      const pm = periodMap.get(p);
      if (periods.length && !pm && !courses.some((c) => (c.period || 0) === p)) continue;
      html += `<tr><td style="padding:6px;border:1px solid #e0e0e0;text-align:center;background:#fafafa;white-space:nowrap;">第${p}节`;
      if (pm && pm.startTime) html += `<br><span style="color:#999;font-size:12px;">${esc(pm.startTime)}-${esc(pm.endTime || '')}</span>`;
      html += '</td>';
      for (let d = 1; d <= 5; d++) {
        const c = courses.find((x) => (x.day || 0) === d && (x.period || 0) === p);
        html += '<td style="padding:5px;border:1px solid #e0e0e0;text-align:center;">' +
          (c ? `<strong>${esc(c.courseName || '')}</strong>` + (c.className ? `<br><span style="color:#888;font-size:12px;">${esc(c.className)}</span>` : '') : '') +
          '</td>';
      }
      html += '</tr>';
    }
    html += '</tbody></table></div>';
  });
  return html || '<p style="color:#999;">暂无课表</p>';
}

async function loadChildDetail(studentNo) {
  const box = document.getElementById('childDetail');
  const child = childrenList.find((c) => c.studentNo === studentNo);
  if (!child) { box.innerHTML = ''; return; }
  box.innerHTML = '<p style="color:#999;">加载中...</p>';
  const base = '/parents/children/' + encodeURIComponent(studentNo);
  try {
    const [scores, sched, points, seat, committee] = await Promise.all([
      apiRequest(base + '/scores'),
      apiRequest(base + '/schedule'),
      apiRequest(base + '/points'),
      apiRequest(base + '/seat'),
      apiRequest(base + '/committee'),
    ]);

    // 成绩
    const scoreArr = Array.isArray(scores) ? scores : [];
    let scoreHtml;
    if (!scoreArr.length) {
      scoreHtml = '<p style="color:#999;">暂无成绩</p>';
    } else {
      const nums = scoreArr.map((s) => Number(s.score)).filter((n) => Number.isFinite(n));
      const avg = nums.length ? (nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(1) : '0';
      scoreHtml = `<p style="color:#666;margin-bottom:8px;">共 ${scoreArr.length} 条，平均分 <b>${esc(avg)}</b></p>
        <div style="overflow-x:auto;"><table style="width:100%;font-size:14px;"><thead><tr><th>科目</th><th>分数</th><th>考试</th><th>日期</th></tr></thead><tbody>${
          scoreArr.map((s) => `<tr><td>${esc(s.subject)}</td><td class="${getScoreClass(s.score)}">${esc(s.score)}</td><td>${esc(s.examName || s.examType || '未分类')}</td><td>${esc(formatDate(s.createdAt))}</td></tr>`).join('')
        }</tbody></table></div>`;
    }

    // 积分
    const pItems = Array.isArray(points.items) ? points.items : [];
    const pointsHtml = pItems.length
      ? `<p style="color:#666;margin-bottom:8px;">总积分 <b>${esc(points.total)}</b>（${esc(points.count)} 条）</p><div style="overflow-x:auto;"><table style="width:100%;font-size:14px;"><thead><tr><th>日期</th><th>积分</th><th>原因</th></tr></thead><tbody>${
          pItems.map((p) => `<tr><td>${esc(p.date)}</td><td class="${p.points >= 0 ? 'score-high' : 'score-low'}">${p.points > 0 ? '+' : ''}${esc(p.points)}</td><td>${esc(p.reason)}</td></tr>`).join('')
        }</tbody></table></div>`
      : '<p style="color:#999;">暂无积分记录</p>';

    // 座位 / 班委
    const seatText = seat && seat.seat ? `${seat.seat.row} 排 ${seat.seat.col} 座` : '未安排';
    const comArr = Array.isArray(committee.items) ? committee.items : [];
    const comText = comArr.length ? comArr.map((c) => c.position + (c.duty ? '（' + c.duty + '）' : '')).join('、') : '无';

    box.innerHTML = `
      <div style="border:1px solid #e0e0e0;border-radius:10px;padding:18px;background:#fafafa;">
        <h3 style="margin-bottom:4px;">${esc(child.name)} <span style="font-size:13px;color:#888;font-weight:normal;">学号 ${esc(child.studentNo)} · ${esc(child.class || '')}</span></h3>
        <p style="color:#666;margin:8px 0 14px;">座位：<b>${esc(seatText)}</b> ｜ 班委职务：<b>${esc(comText)}</b></p>
        <h4 style="margin:14px 0 8px;color:#444;">📊 成绩</h4>
        <div style="background:#fff;border-radius:8px;padding:12px;margin-bottom:14px;">${scoreHtml}</div>
        <h4 style="margin:14px 0 8px;color:#444;">📅 课表</h4>
        <div style="background:#fff;border-radius:8px;padding:12px;margin-bottom:14px;">${scheduleHtml(sched && sched.schedule)}</div>
        <h4 style="margin:14px 0 8px;color:#444;">⭐ 积分</h4>
        <div style="background:#fff;border-radius:8px;padding:12px;">${pointsHtml}</div>
      </div>`;
  } catch (e) {
    if (e.status === 401) return;
    box.innerHTML = '<p style="color:#c33;">加载失败，请稍后重试</p>';
  }
}

// ---------- 绑定 ----------
document.getElementById('bindForm').addEventListener('submit', async function (e) {
  e.preventDefault();
  const studentNo = document.getElementById('studentNo').value.trim();
  const studentName = document.getElementById('studentName').value.trim();
  if (!studentNo) { alert('请输入学生学号'); return; }
  if (!studentName) { alert('请输入学生姓名以完成核验'); return; }

  try {
    await apiRequest('/parents/bind-student', { method: 'POST', body: { studentNo, studentName } });
    alert('绑定成功！');
    this.reset();
    currentChild = studentNo;
    showTab('children');
    await loadChildren();
    selectChild(studentNo);
  } catch (err) {
    if (err.status !== 401) alert(err.message || '绑定失败');
  }
});

// ---------- 通知公告 ----------
async function loadNotices() {
  const box = document.getElementById('noticesBox');
  try {
    const items = await apiRequest('/notices');
    currentNoticeItems = Array.isArray(items) ? items : [];
    renderNotices();
    setNoticeBadge(currentNoticeItems.filter((n) => !n.read).length);
  } catch (e) {
    if (e.status === 401) return;
    box.innerHTML = '<p style="color:#999;">加载失败，请稍后重试</p>';
  }
}

function renderNotices() {
  const box = document.getElementById('noticesBox');
  if (!currentNoticeItems.length) {
    box.innerHTML = '<p style="color:#999;">暂无通知</p>';
    return;
  }
  box.innerHTML = currentNoticeItems
    .map(
      (n) => `
    <div style="border:1px solid #e0e0e0;border-left:4px solid ${n.read ? '#ccc' : '#f5576c'};border-radius:8px;padding:14px 16px;margin-bottom:12px;background:${n.read ? '#fafafa' : '#fff'};">
      <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap;">
        <strong style="font-size:16px;">${n.pinned ? '📌 ' : ''}${esc(n.title)}</strong>
        <span style="color:#999;font-size:12px;">${esc(n.senderName || '')}（${esc(roleLabel(n.senderRole))}） · ${esc(formatDateTime(n.createdAt))}</span>
      </div>
      <div style="margin-top:8px;white-space:pre-wrap;color:#444;line-height:1.7;">${esc(n.body)}</div>
      <div style="margin-top:8px;">${
        n.read
          ? '<span style="color:#999;font-size:12px;">已读</span>'
          : `<button data-act="readNotice" data-a="${esc(JSON.stringify([n.noticeId]))}" style="background:#f5576c;color:#fff;border:none;padding:6px 12px;border-radius:5px;cursor:pointer;">标记已读</button>`
      }</div>
    </div>`
    )
    .join('');
}

async function readNotice(noticeId) {
  try {
    await apiRequest('/notices/' + encodeURIComponent(noticeId) + '/read', { method: 'POST' });
    const item = currentNoticeItems.find((n) => n.noticeId === noticeId);
    if (item) item.read = true;
    renderNotices();
    setNoticeBadge(currentNoticeItems.filter((n) => !n.read).length);
  } catch (e) {
    if (e.status !== 401) alert(e.message || '操作失败');
  }
}

// ---------- 概览未读数 ----------
async function loadOverview() {
  try {
    const o = await apiRequest('/me/overview');
    setNoticeBadge(o.unreadNotices || 0);
  } catch (e) { /* ignore */ }
}

// ---------- 初始化 ----------
async function init() {
  const user = await requireRole('parent');
  if (!user) return;
  document.getElementById('userName').textContent = user.realName || '家长';
  document.getElementById('welcomeName').textContent = user.realName || '家长';
  await loadChildren();
  loadOverview();
  if (currentChild) selectChild(currentChild);
}

init();
