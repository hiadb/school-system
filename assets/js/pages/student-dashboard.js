// 学生工作台（连通版）：通过 /api/me/* 读取本人档案、成绩、课表、积分、座位、班委、通知
// 数据源与教师端同一份班级空间（class_data），学号 = 花名册学号（studentNo）

let currentNoticeItems = [];

const TAB_NAMES = ['scores', 'schedule', 'points', 'notices', 'info'];

function showTab(name) {
  document.querySelectorAll('.nav-tab').forEach((t) => {
    t.classList.toggle('active', t.getAttribute('data-tab') === name);
  });
  TAB_NAMES.forEach((n) => {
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

function showLinkBanner(message) {
  const b = document.getElementById('linkBanner');
  if (!b) return;
  b.textContent = message || '尚未匹配到班级花名册，请联系班主任或管理员完成绑定';
  b.style.display = 'block';
}

function hideLinkBanner() {
  const b = document.getElementById('linkBanner');
  if (b) b.style.display = 'none';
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

// ---------- 学生档案 ----------
async function loadStudent() {
  try {
    const data = await apiRequest('/me/student');
    const s = data.student || {};
    document.getElementById('userName').textContent = s.name || '同学';
    document.getElementById('welcomeName').textContent = s.name || '同学';
    document.getElementById('infoName').textContent = s.name || '-';
    document.getElementById('infoStudentNo').textContent = s.studentNo || '-';
    document.getElementById('infoClass').textContent = s.class || '未分班';
    hideLinkBanner();
    return s;
  } catch (e) {
    if (e.status === 401) return null;
    if (e.code === 'NOT_LINKED') {
      showLinkBanner(e.message);
      return null;
    }
    console.error('加载学生档案失败:', e);
    return null;
  }
}

// ---------- 概览（统计卡片 / 座位 / 班委 / 未读数） ----------
async function loadOverview() {
  try {
    const o = await apiRequest('/me/overview');
    document.getElementById('totalScores').textContent = o.scoreCount || 0;
    document.getElementById('avgScore').textContent = o.avgScore || 0;
    document.getElementById('bestScore').textContent = o.bestScore || 0;
    document.getElementById('infoSeat').textContent = o.seat
      ? o.seat.row + ' 排 ' + o.seat.col + ' 座'
      : '未安排';
    const com = Array.isArray(o.committee)
      ? o.committee.map((c) => c.position).filter(Boolean)
      : [];
    document.getElementById('infoCommittee').textContent = com.length ? com.join('、') : '无';
    setNoticeBadge(o.unreadNotices || 0);
  } catch (e) {
    if (e.status === 401 || e.code === 'NOT_LINKED') return;
    console.error('加载概览失败:', e);
  }
}

// ---------- 成绩 ----------
async function loadScores() {
  const tbody = document.getElementById('scoreList');
  try {
    const scores = await apiRequest('/me/scores');
    if (!Array.isArray(scores) || scores.length === 0) {
      tbody.innerHTML = '<tr><td colspan="4" class="empty-state"><div class="icon">📭</div><p>暂无成绩数据</p></td></tr>';
      return;
    }
    tbody.innerHTML = scores
      .map(
        (s) => `<tr>
          <td>${esc(s.subject)}</td>
          <td class="${getScoreClass(s.score)}">${esc(s.score)}</td>
          <td>${esc(s.examName || s.examType || '未分类')}</td>
          <td>${esc(formatDate(s.createdAt))}</td>
        </tr>`
      )
      .join('');
  } catch (e) {
    if (e.status === 401) return;
    if (e.code === 'NOT_LINKED') {
      tbody.innerHTML = '<tr><td colspan="4" class="empty-state">尚未匹配到花名册，绑定后即可查看成绩</td></tr>';
      return;
    }
    tbody.innerHTML = '<tr><td colspan="4" class="empty-state">加载失败，请稍后重试</td></tr>';
  }
}

// ---------- 课表 ----------
function renderSchedule(schedule) {
  const box = document.getElementById('scheduleBox');
  if (!schedule || typeof schedule !== 'object' || Object.keys(schedule).length === 0) {
    box.innerHTML = '<p style="color:#999;">还没有课表</p>';
    return;
  }
  const days = ['周一', '周二', '周三', '周四', '周五'];
  let html = '';
  Object.keys(schedule).forEach((name) => {
    const s = schedule[name] || {};
    const periods = Array.isArray(s.periodTimes) ? s.periodTimes.slice() : [];
    const courses = Array.isArray(s.courses) ? s.courses : [];
    if (!periods.length && !courses.length) return;
    periods.sort((a, b) => (a.period || 0) - (b.period || 0));
    html += `<h3 style="margin:14px 0 10px;font-size:16px;color:#444;">${esc(name)}</h3>`;
    html += '<div style="overflow-x:auto;"><table style="width:100%;border-collapse:collapse;min-width:560px;font-size:13px;">';
    html += '<thead><tr><th style="padding:8px;border:1px solid #e0e0e0;background:#f8f9fa;">节次</th>';
    html += days.map((d) => `<th style="padding:8px;border:1px solid #e0e0e0;background:#f8f9fa;">${d}</th>`).join('');
    html += '</tr></thead><tbody>';
    const periodMap = new Map(periods.map((p) => [p.period, p]));
    let maxPeriod = 0;
    periods.forEach((p) => { maxPeriod = Math.max(maxPeriod, p.period || 0); });
    courses.forEach((c) => { maxPeriod = Math.max(maxPeriod, c.period || 0); });
    for (let p = 1; p <= Math.max(maxPeriod, 8); p++) {
      const pm = periodMap.get(p);
      if (periods.length && !pm && !courses.some((c) => (c.period || 0) === p)) continue;
      html += `<tr><td style="padding:8px;border:1px solid #e0e0e0;text-align:center;background:#fafafa;white-space:nowrap;">第${p}节`;
      if (pm && pm.startTime) html += `<br><span style="color:#999;font-size:12px;">${esc(pm.startTime)}-${esc(pm.endTime || '')}</span>`;
      html += '</td>';
      for (let d = 1; d <= 5; d++) {
        const c = courses.find((x) => (x.day || 0) === d && (x.period || 0) === p);
        html += `<td style="padding:6px;border:1px solid #e0e0e0;text-align:center;">`;
        if (c) {
          html += `<strong>${esc(c.courseName || '')}</strong>`;
          if (c.className) html += `<br><span style="color:#888;font-size:12px;">${esc(c.className)}</span>`;
        }
        html += '</td>';
      }
      html += '</tr>';
    }
    html += '</tbody></table></div>';
  });
  box.innerHTML = html || '<p style="color:#999;">还没有课表</p>';
}

async function loadSchedule() {
  const box = document.getElementById('scheduleBox');
  try {
    const data = await apiRequest('/me/schedule');
    renderSchedule(data.schedule);
  } catch (e) {
    if (e.status === 401) return;
    if (e.code === 'NOT_LINKED') {
      box.innerHTML = '<p style="color:#999;">尚未匹配到花名册，绑定后即可查看课表</p>';
      return;
    }
    box.innerHTML = '<p style="color:#999;">加载失败，请稍后重试</p>';
  }
}

// ---------- 积分 ----------
async function loadPoints() {
  const box = document.getElementById('pointsBox');
  try {
    const data = await apiRequest('/me/points');
    document.getElementById('pointsTotal').textContent = data.total;
    document.getElementById('pointsCount').textContent = data.count;
    const items = Array.isArray(data.items) ? data.items : [];
    if (!items.length) {
      box.innerHTML = '<p style="color:#999;">暂无积分记录</p>';
      return;
    }
    box.innerHTML =
      '<div style="overflow-x:auto;"><table><thead><tr><th>日期</th><th>积分</th><th>原因</th></tr></thead><tbody>' +
      items
        .map(
          (p) =>
            `<tr><td>${esc(p.date)}</td><td class="${p.points >= 0 ? 'score-high' : 'score-low'}">${p.points > 0 ? '+' : ''}${esc(p.points)}</td><td>${esc(p.reason)}</td></tr>`
        )
        .join('') +
      '</tbody></table></div>';
  } catch (e) {
    if (e.status === 401) return;
    if (e.code === 'NOT_LINKED') {
      box.innerHTML = '<p style="color:#999;">尚未匹配到花名册，绑定后即可查看积分</p>';
      return;
    }
    box.innerHTML = '<p style="color:#999;">加载失败，请稍后重试</p>';
  }
}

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
    <div style="border:1px solid #e0e0e0;border-left:4px solid ${n.read ? '#ccc' : '#667eea'};border-radius:8px;padding:14px 16px;margin-bottom:12px;background:${n.read ? '#fafafa' : '#fff'};">
      <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap;">
        <strong style="font-size:16px;">${n.pinned ? '📌 ' : ''}${esc(n.title)}</strong>
        <span style="color:#999;font-size:12px;">${esc(n.senderName || '')}（${esc(roleLabel(n.senderRole))}） · ${esc(formatDateTime(n.createdAt))}</span>
      </div>
      <div style="margin-top:8px;white-space:pre-wrap;color:#444;line-height:1.7;">${esc(n.body)}</div>
      <div style="margin-top:8px;">${
        n.read
          ? '<span style="color:#999;font-size:12px;">已读</span>'
          : `<button data-act="readNotice" data-a="${esc(JSON.stringify([n.noticeId]))}" style="background:#667eea;color:#fff;border:none;padding:6px 12px;border-radius:5px;cursor:pointer;">标记已读</button>`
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

// ---------- 初始化 ----------
async function init() {
  const user = await requireRole('student');
  if (!user) return;

  document.getElementById('userName').textContent = user.realName || '同学';
  document.getElementById('welcomeName').textContent = user.realName || '同学';
  document.getElementById('infoUsername').textContent = user.username || '-';
  document.getElementById('infoEmail').textContent = user.email || '未设置';
  document.getElementById('infoPhone').textContent = user.phone || '未设置';
  document.getElementById('infoName').textContent = user.realName || '-';

  await Promise.all([loadStudent(), loadOverview(), loadScores(), loadSchedule(), loadPoints()]);
}

init();
