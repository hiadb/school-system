// S2 运行时冒烟：用 jsdom 加载真实页面，fetch 走我们真实的 Functions 后端（node:sqlite 模拟 D1）
import http from 'node:http';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

let jsdomLoader = createRequire(import.meta.url);
try { jsdomLoader.resolve('jsdom'); } catch { jsdomLoader = createRequire('D:/zsk/claude/tools/codemod/package.json'); }
const { JSDOM, VirtualConsole } = jsdomLoader('jsdom');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { LocalD1 } = await import(pathToFileURL(path.join(root, 'tests/local-d1.mjs')).href);
const { onRequest } = await import(pathToFileURL(path.join(root, 'functions/api/[[path]].js')).href);

// ---------- 1. 内存库 + 初始数据 ----------
const DB = new LocalD1();
DB.db.exec(await readFile(path.join(root, 'tests/schema-base.sql'), 'utf8'));
DB.db.exec(await readFile(path.join(root, 'migrations/0001_s1_sessions_and_fixes.sql'), 'utf8'));
DB.db.exec(await readFile(path.join(root, 'migrations/0002_class_data_versions.sql'), 'utf8'));
DB.db.exec(await readFile(path.join(root, 'migrations/0003_student_profiles.sql'), 'utf8'));
DB.db.exec(await readFile(path.join(root, 'migrations/0004_notices.sql'), 'utf8'));
DB.db.exec(await readFile(path.join(root, 'migrations/0005_qr_login.sql'), 'utf8'));
DB.db.exec(`
  INSERT INTO grades (grade_id, grade_name) VALUES ('g1', '高一');
  INSERT INTO classes (class_id, grade_id, class_name) VALUES ('g1_1', 'g1', '1班');
  INSERT INTO invite_codes (code, role, target, grade_id) VALUES
    ('S1CODE0001', 'student', '1班', 'g1'),
    ('TCODE0001', 'teacher', '', ''),
    ('P1CODE0001', 'parent', '1班', 'g1');
`);
const env = { DB, ADMIN_REGISTRATION_KEY: 'test-admin-key' };

async function api(method, urlPath, opts = {}) {
  const headers = { 'CF-Connecting-IP': opts.ip || '10.1.1.1' };
  if (opts.token) headers.Authorization = 'Bearer ' + opts.token;
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  const request = new Request('https://x.test' + urlPath, {
    method, headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const res = await onRequest({ request, env });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: res.status, data };
}

const adminReg = await api('POST', '/api/auth/register', { body: { username: 'admin1', password: 'admin-pass-123', realName: '管理员', role: 'admin', adminKey: env.ADMIN_REGISTRATION_KEY } });
if (adminReg.status !== 200) throw new Error('admin register failed ' + JSON.stringify(adminReg.data));
const adminToken = adminReg.data.token;

const teacherReg = await api('POST', '/api/auth/register', { ip: '10.1.1.2', body: { username: 'teacher1', password: 'password123', realName: '王老师', role: 'teacher', inviteCode: 'TCODE0001' } });
if (teacherReg.status !== 200) throw new Error('teacher register failed');
await api('PUT', `/api/admin/teachers/${teacherReg.data.user.userId}/identities`, { token: adminToken, body: { classTeacherOf: ['高一1班'], subjectTeacherOf: [] } });
const teacherToken = teacherReg.data.token;

const stuReg = await api('POST', '/api/auth/register', { ip: '10.1.1.3', body: { username: 'stu1', password: 'password123', realName: '张三', role: 'student', inviteCode: 'S1CODE0001' } });
if (stuReg.status !== 200) throw new Error('student register failed');
const studentToken = stuReg.data.token;
const studentId = stuReg.data.user.userId;
const studentNo = stuReg.data.user.studentNo;
if (!studentNo) throw new Error('student register did not return studentNo');

const parReg = await api('POST', '/api/auth/register', { ip: '10.1.1.4', body: { username: 'par1', password: 'password123', realName: '张父', role: 'parent', inviteCode: 'P1CODE0001' } });
if (parReg.status !== 200) throw new Error('parent register failed');
const parentToken = parReg.data.token;
const bind = await api('POST', '/api/parents/bind-student', { token: parentToken, body: { studentNo, studentName: '张三' } });
if (bind.status !== 200) throw new Error('bind failed ' + JSON.stringify(bind.data));

// 给教师班级准备一点数据（身份桥打通后：学号 = studentNo）
const r1 = await api('POST', '/api/data/roster', { token: teacherToken, body: { className: '高一1班', data: [{ studentId: studentNo, name: '张三' }, { studentId: '010102', name: '李四' }] } });
if (r1.status !== 200) throw new Error('seed roster failed ' + JSON.stringify(r1.data));
await api('POST', '/api/scores/batch', { token: teacherToken, body: { className: '高一1班', examName: '期中考试', scoresData: [{ studentId: studentNo, studentName: '张三', subject: '语文', score: 88 }] } });
const p1 = await api('PUT', '/api/class-data', { token: teacherToken, body: { className: '高一1班', key: 'schedule', baseVersion: 0, value: { 我的课表: { periodTimes: [{ period: 1, startTime: '08:00', endTime: '08:45', timeSlot: '早上' }], courses: [{ day: 1, period: 1, courseName: '语文', className: '王老师' }] } } } });
if (p1.status !== 200) throw new Error('seed schedule failed ' + JSON.stringify(p1.data));
const p2 = await api('PUT', '/api/class-data', { token: teacherToken, body: { className: '高一1班', key: 'points', baseVersion: 0, value: [{ studentId: studentNo, studentName: '张三', date: '2026-12-01', points: 3, reason: '值日' }] } });
if (p2.status !== 200) throw new Error('seed points failed ' + JSON.stringify(p2.data));
const p3 = await api('PUT', '/api/class-data', { token: teacherToken, body: { className: '高一1班', key: 'seating', baseVersion: 0, value: { rows: 6, cols: 7, seats: { '1-1': studentNo } } } });
if (p3.status !== 200) throw new Error('seed seating failed ' + JSON.stringify(p3.data));
// 教师发布本班通知（学生/家长端应能看到）
const n1 = await api('POST', '/api/notices', { token: teacherToken, body: { title: '周五家长会', body: '请家长参加', audienceType: 'class', audienceValue: '高一1班' } });
if (n1.status !== 200) throw new Error('seed notice failed ' + JSON.stringify(n1.data));

// ---------- 2. 本地静态服务器 ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.sql': 'text/plain', '.md': 'text/plain' };
const server = http.createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/') p = '/index.html';
    if (!path.extname(p)) p += '.html';
    const file = path.resolve(root, '.' + p);
    if (!file.startsWith(path.resolve(root) + path.sep)) { res.writeHead(403); res.end(); return; }
    const buf = await readFile(file);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(buf);
  } catch {
    res.writeHead(404); res.end('not found');
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const baseUrl = `http://127.0.0.1:${port}`;

// ---------- 3. jsdom 加载辅助 ----------
const results = [];
let failed = 0;

async function openPage(pagePath, token, user) {
  const errors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => {
    const m = String(e && e.message || e);
    if (/Not implemented: navigation|Not implemented: window\.scrollTo|Could not parse CSS/.test(m)) return;
    errors.push('jsdomError: ' + m + (e && e.detail ? ' :: ' + (e.detail.stack || e.detail) : ''));
  });
  vc.on('error', (...args) => {
    const m = args.map((a) => (a && a.stack) || String(a)).join(' ');
    if (/Failed to load resource|Not implemented/.test(m)) return;
    errors.push('console.error: ' + m);
  });
  const dom = await JSDOM.fromURL(baseUrl + pagePath, {
    runScripts: 'dangerously',
    resources: 'usable',
    pretendToBeVisual: true,
    virtualConsole: vc,
    beforeParse(window) {
      if (token) {
        window.localStorage.setItem('token', token);
        window.localStorage.setItem('user', JSON.stringify(user || {}));
      }
      window.fetch = async (input, init) => {
        const rawUrl = typeof input === 'string' ? input : (input && input.url) || String(input);
        const full = rawUrl.startsWith('http') ? rawUrl : 'http://local' + rawUrl;
        const headers = {};
        if (init && init.headers) {
          if (typeof init.headers.forEach === 'function') init.headers.forEach((v, k) => { headers[k] = v; });
          else Object.assign(headers, init.headers);
        }
        const request = new Request(full, {
          method: (init && init.method) || 'GET',
          headers,
          body: init && init.body !== undefined && init.body !== null ? init.body : undefined,
        });
        return onRequest({ request, env });
      };
    },
  });
  await new Promise((resolve) => {
    if (dom.window.document.readyState === 'complete') resolve();
    else dom.window.addEventListener('load', resolve);
  });
  await sleep(250);
  return { dom, window: dom.window, document: dom.window.document, errors };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, timeout = 3000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    try { if (fn()) return true; } catch { /* ignore */ }
    await sleep(50);
  }
  return false;
}
function check(name, cond, extra) {
  if (cond) { results.push('  PASS  ' + name); }
  else { failed++; results.push('  FAIL  ' + name + (extra ? '  :: ' + extra : '')); }
}

// ---------- 4. 各页面冒烟 ----------
// 4.1 登录页：提交表单 → 本地存 token
{
  const { window, document, errors } = await openPage('/login.html');
  document.getElementById('username').value = 'teacher1';
  document.getElementById('password').value = 'password123';
  document.getElementById('loginForm').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await waitFor(() => !!window.localStorage.getItem('token'));
  check('login.html 表单登录写入 token', !!window.localStorage.getItem('token'));
  check('login.html 无脚本错误', errors.length === 0, errors.join(' | '));
  window.close();
}

// 4.1b 扫码登录：电脑端切到「扫码登录」→ 渲染二维码 → 手机端 qr-login.html 输入账号密码确认 → 电脑端轮询写入 token
{
  const { window, document, errors } = await openPage('/login.html');
  document.getElementById('tabQr').click();
  const rendered = await waitFor(() => !!document.querySelector('#qrCode svg') && window.qrSession && !!window.qrSession.ticket, 3000);
  check('login.html 扫码登录标签渲染二维码', rendered && document.querySelector('#qrCode svg').innerHTML.length > 100);
  check('login.html 扫码登录隐藏账号密码表单', document.getElementById('loginForm').hidden === true && document.getElementById('qrPanel').hidden === false);
  const ticket = rendered ? window.qrSession.ticket : '';
  const pollSecret = rendered ? window.qrSession.pollSecret : '';

  // 手机端扫码打开确认页
  const phone = await openPage('/qr-login.html?t=' + encodeURIComponent(ticket));
  const formShown = await waitFor(() => phone.document.getElementById('qrFormWrap').hidden === false, 3000);
  check('qr-login.html 打开后显示确认表单', formShown);
  phone.document.getElementById('username').value = 'teacher1';
  phone.document.getElementById('password').value = 'password123';
  phone.document.getElementById('qrLoginForm').dispatchEvent(new phone.window.Event('submit', { bubbles: true, cancelable: true }));
  const confirmed = await waitFor(() => phone.document.getElementById('qrStateText').textContent.includes('已确认'), 3000);
  check('qr-login.html 提交后显示已确认', confirmed, phone.document.getElementById('qrStateText').textContent);
  check('qr-login.html 不在手机端保存会话 token', !phone.window.localStorage.getItem('token'));

  // 电脑端轮询领取会话 → 写入 token 并跳转
  const gotToken = await waitFor(() => !!window.localStorage.getItem('token'), 6000);
  let user = {};
  try { user = JSON.parse(window.localStorage.getItem('user') || '{}'); } catch { user = {}; }
  check('login.html 电脑端轮询后写入 token 并登录 teacher1', gotToken && user.username === 'teacher1' && user.role === 'teacher', JSON.stringify(user));
  check('login.html 扫码登录无脚本错误', errors.length === 0, errors.join(' | '));
  check('qr-login.html 无脚本错误', phone.errors.length === 0, phone.errors.join(' | '));
  phone.window.close();
  window.close();

  // 二维码过期后刷新按钮可用（重新生成新票据）
  const { window: w2, document: d2, errors: e2 } = await openPage('/login.html');
  d2.getElementById('tabQr').click();
  await waitFor(() => w2.qrSession && !!w2.qrSession.ticket, 3000);
  const firstTicket = w2.qrSession.ticket;
  d2.getElementById('qrMask').hidden = false; // 模拟过期遮罩出现
  d2.getElementById('qrRefresh').click();
  const refreshed = await waitFor(() => !!w2.qrSession.ticket && w2.qrSession.ticket !== firstTicket, 3000);
  check('login.html 点击刷新二维码生成新票据', refreshed && d2.getElementById('qrMask').hidden === true);
  check('login.html 刷新二维码无脚本错误', e2.length === 0, e2.join(' | '));
  w2.close();

  // 无效票据打开手机页 → 提示无效，不显示表单
  const bad = await openPage('/qr-login.html?t=not-a-real-ticket');
  const badShown = await waitFor(() => bad.document.getElementById('qrStateText').textContent.includes('无效'), 3000);
  check('qr-login.html 无效票据提示无效且不显示表单', badShown && bad.document.getElementById('qrFormWrap').hidden === true, bad.document.getElementById('qrStateText').textContent);
  bad.window.close();
  void pollSecret;
}

// 4.2 注册页：点击角色卡片（data-act=selectRole）切换选中
{
  const { window, document, errors } = await openPage('/register.html');
  const opts = document.querySelectorAll('.role-option');
  opts[1].click(); // 学生
  const radio = document.querySelector('input[name="role"][value="student"]');
  check('register.html 点击学生角色后单选框选中', radio.checked === true);
  check('register.html 选中样式移动到被点击卡片', opts[1].classList.contains('selected') && !opts[0].classList.contains('selected'));
  check('register.html 无脚本错误', errors.length === 0, errors.join(' | '));
  window.close();
}

// 4.3 教师端：init → requireRole → 加载班级 → 点击导航模块
{
  const { window, document, errors } = await openPage('/teacher-dashboard.html', teacherToken, {});
  const okClass = await waitFor(() => document.getElementById('classSelect').value === '高一1班', 4000);
  check('teacher-dashboard 初始化并载入任教班级', okClass, 'classSelect=' + document.getElementById('classSelect').value);
  check('teacher-dashboard 侧栏显示教师名', document.getElementById('sidebarUserName').textContent === '王老师');
  // 点击「积分明细」与「考试列表」导航
  const navItems = [...document.querySelectorAll('.nav-item[data-act="showModule"]')];
  const target = navItems.find((el) => (el.getAttribute('data-a') || '').includes('points-details'));
  if (target) target.click();
  await sleep(200);
  check('teacher-dashboard 点击导航打开积分明细', document.getElementById('mainContent').innerHTML.includes('积分明细'));
  const examNav = [...document.querySelectorAll('.nav-item[data-act="showModule"]')].find((el) => (el.getAttribute('data-a') || '').includes('exam-list'));
  if (examNav) examNav.click();
  await sleep(400);
  check('teacher-dashboard 点击导航打开考试列表', document.getElementById('mainContent').innerHTML.includes('期中考试'));
  // 花名册（注意：侧栏最前面新增了「通知公告」，不能用 navItems[0]）
  const rosterNav = navItems.find((el) => (el.getAttribute('data-a') || '').includes('roster'));
  if (rosterNav) rosterNav.click();
  await sleep(300);
  check('teacher-dashboard 花名册渲染学生', document.getElementById('mainContent').innerHTML.includes(studentNo) && document.getElementById('mainContent').innerHTML.includes('李四'));
  // 花名册「账号绑定」面板：显示已绑定账号（stu1）
  const bindBtn = document.querySelector('[data-act="openRosterBindingPanel"]');
  if (bindBtn) bindBtn.click();
  await waitFor(() => document.body.textContent.includes('花名册账号绑定'), 3000);
  check('teacher-dashboard 账号绑定面板显示已绑定账号', document.body.textContent.includes('花名册账号绑定') && document.body.textContent.includes('已绑定') && document.body.textContent.includes('stu1'), document.body.textContent.slice(0, 140));
  const closeBindBtn = [...document.querySelectorAll('button')].find((b) => b.textContent === '关闭');
  if (closeBindBtn) closeBindBtn.click();
  await sleep(100);
  // 通知公告模块：收件箱有 setup 发布的本班通知；发布一条新通知出现在「我发布的」
  const noticesNav = [...document.querySelectorAll('.nav-item[data-act="showModule"]')].find((el) => (el.getAttribute('data-a') || '').includes('notices'));
  if (noticesNav) noticesNav.click();
  await waitFor(() => document.body.textContent.includes('发布本班通知'), 3000);
  check('teacher-dashboard 打开通知公告模块', document.body.textContent.includes('发布本班通知'));
  await waitFor(() => (document.getElementById('teacherInboxNotices') || {}).textContent && document.getElementById('teacherInboxNotices').textContent.includes('周五家长会'), 3000);
  check('teacher-dashboard 收件箱显示本班通知', (document.getElementById('teacherInboxNotices') || {}).textContent.includes('周五家长会'));
  document.getElementById('noticeTitle').value = '作业通知';
  document.getElementById('noticeBody').value = '今晚数学两张卷子';
  document.querySelector('[data-act="publishTeacherNotice"]').click();
  await waitFor(() => (document.getElementById('teacherSentNotices') || {}).textContent && document.getElementById('teacherSentNotices').textContent.includes('作业通知'), 4000);
  check('teacher-dashboard 发布本班通知并出现在我发布的', (document.getElementById('teacherSentNotices') || {}).textContent.includes('作业通知'));
  // 再切回花名册，验证折叠菜单
  if (rosterNav) rosterNav.click();
  await sleep(200);
  // 折叠菜单（静态 data-act="toggleGroup" data-a='["@this"]'，曾因 JSON 用了单引号导致点击无反应）
  const closedHeader = [...document.querySelectorAll('.nav-group-header[data-act="toggleGroup"]')].find((h) => !h.nextElementSibling.classList.contains('open'));
  if (closedHeader) {
    closedHeader.click();
    const opened = closedHeader.nextElementSibling.classList.contains('open');
    closedHeader.click();
    const closedAgain = !closedHeader.nextElementSibling.classList.contains('open');
    check('teacher-dashboard 点击折叠菜单可展开', opened);
    check('teacher-dashboard 再次点击可收起', closedAgain);
  } else {
    check('teacher-dashboard 找到可点击的折叠菜单', false, 'no closed nav-group-header');
  }
  check('teacher-dashboard 无脚本错误', errors.length === 0, errors.join(' | ').slice(0, 400));
  window.close();
}

// 4.4 管理员端
{
  const { window, document, errors } = await openPage('/admin-dashboard.html', adminToken, {});
  const okInit = await waitFor(() => document.getElementById('totalStudents').textContent !== '0', 4000);
  check('admin-dashboard 加载统计', okInit, 'totalStudents=' + document.getElementById('totalStudents').textContent);
  const teacherTab = [...document.querySelectorAll('[data-act="showUserTab"]')].find((el) => (el.getAttribute('data-a') || '').includes('teacher'));
  if (teacherTab) teacherTab.click();
  await sleep(400);
  const teacherList = document.getElementById('teacherUserList');
  check('admin-dashboard 教师列表渲染教师并含班主任身份', teacherList && teacherList.innerHTML.includes('王老师') && teacherList.innerHTML.includes('高一1班'), teacherList ? teacherList.innerHTML.slice(0, 160) : 'no list');
  // 模板生成的动态按钮（data-act + data-a 含插值参数）：点击应打开教师身份弹窗
  const settingBtn = document.querySelector('#teacherUserList [data-act="openTeacherSetting"]');
  if (settingBtn) settingBtn.click();
  await sleep(150);
  check('admin-dashboard 动态按钮(模板拼参数)打开教师身份弹窗', !!settingBtn && !!document.querySelector('.modal-overlay'), settingBtn ? 'clicked' : 'button missing');
  const inviteTab = [...document.querySelectorAll('[data-act="showTab"]')].find((el) => (el.getAttribute('data-a') || '').includes('invites'));
  if (inviteTab) inviteTab.click();
  await sleep(500);
  check('admin-dashboard 邀请码页出现学生邀请码', document.getElementById('studentInviteList').innerHTML.includes('S1CODE0001'));
  // 通知公告：列表含已有通知（教师发的），并可发布全校通知
  const noticesTabBtn = [...document.querySelectorAll('[data-act="showTab"]')].find((el) => (el.getAttribute('data-a') || '').includes('notices'));
  if (noticesTabBtn) noticesTabBtn.click();
  await sleep(500);
  check('admin-dashboard 通知公告页展示已有通知', document.getElementById('adminNoticeList').textContent.includes('周五家长会') || document.getElementById('adminNoticeList').textContent.includes('作业通知'), document.getElementById('adminNoticeList').textContent.slice(0, 140));
  document.getElementById('adminNoticeTitle').value = '全校通知';
  document.getElementById('adminNoticeBody').value = '明天放假一天';
  document.getElementById('adminNoticeAudience').value = 'all';
  document.querySelector('[data-act="publishAdminNotice"]').click();
  await waitFor(() => document.getElementById('adminNoticeList').textContent.includes('全校通知'), 4000);
  check('admin-dashboard 发布全校通知并出现在列表', document.getElementById('adminNoticeList').textContent.includes('全校通知'));
  check('admin-dashboard 无脚本错误', errors.length === 0, errors.join(' | ').slice(0, 400));
  window.close();
}

// 4.5 学生端
{
  const { window, document, errors } = await openPage('/student-dashboard.html', studentToken, {});
  const ok = await waitFor(() => document.getElementById('welcomeName').textContent === '张三', 3000);
  check('student-dashboard 加载个人信息', ok, 'welcomeName=' + document.getElementById('welcomeName').textContent);
  const okClass = await waitFor(() => document.getElementById('infoClass').textContent === '高一1班', 3000);
  check('student-dashboard 显示班级与学号', okClass && document.getElementById('infoStudentNo').textContent === studentNo, 'class=' + document.getElementById('infoClass').textContent + ' no=' + document.getElementById('infoStudentNo').textContent);
  const okScore = await waitFor(() => document.getElementById('scoreList').textContent.includes('语文'), 3000);
  check('student-dashboard 成绩显示教师录的分数', okScore && document.getElementById('scoreList').textContent.includes('88'), document.getElementById('scoreList').textContent.slice(0, 120));
  check('student-dashboard 统计卡片平均分', document.getElementById('avgScore').textContent === '88', 'avg=' + document.getElementById('avgScore').textContent);
  const schedTab = document.querySelector('.nav-tab[data-tab="schedule"]');
  if (schedTab) schedTab.click();
  await sleep(150);
  check('student-dashboard 我的课表显示课程', document.getElementById('scheduleBox').textContent.includes('语文') && document.getElementById('scheduleTab').style.display !== 'none');
  const pointsTab = document.querySelector('.nav-tab[data-tab="points"]');
  if (pointsTab) pointsTab.click();
  await sleep(150);
  check('student-dashboard 我的积分', document.getElementById('pointsBox').textContent.includes('值日') && document.getElementById('pointsTotal').textContent === '3', 'total=' + document.getElementById('pointsTotal').textContent);
  const infoTab = document.querySelector('.nav-tab[data-tab="info"]');
  if (infoTab) infoTab.click();
  check('student-dashboard 个人信息显示座位', document.getElementById('infoSeat').textContent === '1 排 1 座', document.getElementById('infoSeat').textContent);
  const noticesTab = document.querySelector('.nav-tab[data-tab="notices"]');
  if (noticesTab) noticesTab.click();
  await waitFor(() => document.getElementById('noticesBox').textContent.includes('周五家长会'), 3000);
  check('student-dashboard 通知列表显示班级/全校通知', document.getElementById('noticesBox').textContent.includes('周五家长会') && document.getElementById('noticesBox').textContent.includes('全校通知'), document.getElementById('noticesBox').textContent.slice(0, 160));
  const readBtn = document.querySelector('#noticesBox [data-act="readNotice"]');
  if (readBtn) readBtn.click();
  await waitFor(() => document.getElementById('noticesBox').textContent.includes('已读'), 3000);
  check('student-dashboard 标记通知已读', document.getElementById('noticesBox').textContent.includes('已读'));
  check('student-dashboard 无脚本错误', errors.length === 0, errors.join(' | ').slice(0, 400));
  window.close();
}

// 4.6 家长端
{
  const { window, document, errors } = await openPage('/parent-dashboard.html', parentToken, {});
  const okChild = await waitFor(() => document.getElementById('childrenList').textContent.includes('张三') && document.getElementById('childrenList').textContent.includes(studentNo), 3000);
  check('parent-dashboard 显示已绑定孩子（学号+姓名）', okChild, document.getElementById('childrenList').textContent.slice(0, 160));
  const okDetail = await waitFor(() => document.getElementById('childDetail').textContent.includes('语文') && document.getElementById('childDetail').textContent.includes('88'), 4000);
  check('parent-dashboard 孩子详情显示成绩/课表/积分/座位', okDetail && document.getElementById('childDetail').textContent.includes('1 排 1 座') && document.getElementById('childDetail').textContent.includes('值日'), document.getElementById('childDetail').textContent.slice(0, 200));
  const noticesTab = document.querySelector('.nav-tab[data-tab="notices"]');
  if (noticesTab) noticesTab.click();
  await waitFor(() => document.getElementById('noticesBox').textContent.includes('周五家长会'), 3000);
  check('parent-dashboard 通知列表显示班级/全校通知', document.getElementById('noticesBox').textContent.includes('周五家长会') && document.getElementById('noticesBox').textContent.includes('全校通知'), document.getElementById('noticesBox').textContent.slice(0, 160));
  check('parent-dashboard 无脚本错误', errors.length === 0, errors.join(' | ').slice(0, 400));
  window.close();
}

// 4.7 管理员注册页（静态、无 token 页面可加载）
{
  const { window, errors } = await openPage('/admin-register.html');
  check('admin-register.html 无脚本错误', errors.length === 0, errors.join(' | '));
  window.close();
}

// 4.8 未登录访问教师端 → 应被 requireRole 重定向并清空会话
{
  const { window, errors } = await openPage('/teacher-dashboard.html', 'bogus-token', {});
  // jsdom 不执行导航，但 clearSession 应已执行
  await waitFor(() => !window.localStorage.getItem('token'), 2000);
  check('teacher-dashboard 无效 token 时清空会话', !window.localStorage.getItem('token'));
  check('teacher-dashboard(无效 token) 无脚本错误', errors.length === 0, errors.join(' | ').slice(0, 300));
  window.close();
}

// 4.9 S3 同步与冲突：另一台设备先写 → 当前页 baseVersion 过期 → 409 → 弹窗选择
{
  const { window, document, errors } = await openPage('/teacher-dashboard.html', teacherToken, {});
  await waitFor(() => document.getElementById('classSelect').value === '高一1班', 4000);
  await sleep(400);

  // (a) 另一设备写入 finance v1；当前页缓存里没有 finance（baseVersion=0）→ 写入冲突 → 选“使用云端版本”
  const other = await api('PUT', '/api/class-data', { token: teacherToken, body: { className: '高一1班', key: 'finance', baseVersion: 0, value: [{ amount: 999 }] } });
  check('S3 另一设备写入 finance 成功(v1)', other.status === 200 && other.data.version === 1, JSON.stringify(other.data));

  window.cloudSet('finance::高一1班', [{ amount: 1 }]);
  const flushP1 = window.flushCloudStore();
  await waitFor(() => !!document.querySelector('[data-choice="theirs"]'), 3000);
  const theirsBtn = document.querySelector('[data-choice="theirs"]');
  check('S3 finance 冲突弹窗出现', !!theirsBtn);
  if (theirsBtn) theirsBtn.click();
  await flushP1;
  await sleep(200);
  check('S3 选择云端版本后本地缓存=云端值', JSON.stringify(window.cloudGet('finance::高一1班')) === JSON.stringify([{ amount: 999 }]), JSON.stringify(window.cloudGet('finance::高一1班')));

  // (b) 另一设备写入 mod::probe v1；当前页写 → 冲突 → 选“用我的覆盖云端” → 重试成功 v2
  const other2 = await api('PUT', '/api/class-data', { token: teacherToken, body: { className: '高一1班', key: 'mod::probe', baseVersion: 0, value: { n: 9 } } });
  check('S3 另一设备写入 mod::probe 成功(v1)', other2.status === 200 && other2.data.version === 1, JSON.stringify(other2.data));

  window.cloudSet('mod::probe::高一1班', { n: 4 });
  const flushP2 = window.flushCloudStore();
  await waitFor(() => !!document.querySelector('[data-choice="mine"]'), 3000);
  const mineBtn = document.querySelector('[data-choice="mine"]');
  check('S3 mod::probe 冲突弹窗出现', !!mineBtn);
  if (mineBtn) mineBtn.click();
  await flushP2;
  await sleep(250);
  await window.flushCloudStore(); // 触发以新 baseVersion 的重试
  await sleep(300);
  const final = await api('GET', '/api/class-data?className=' + encodeURIComponent('高一1班') + '&keys=' + encodeURIComponent('mod::probe'), { token: teacherToken });
  const probeItem = final.data && final.data.items && final.data.items['mod::probe'];
  check('S3 选择“用我的覆盖”后云端为我的值且版本升到 2', !!probeItem && probeItem.version === 2 && probeItem.value.n === 4, JSON.stringify(final.data));

  // (c) 不同 key 互不影响：pending 里只剩提交成功的（seating 已清）
  check('S3 冲突流程无脚本错误', errors.length === 0, errors.join(' | ').slice(0, 300));
  window.close();
}

server.close();
console.log(results.join('\n'));
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
