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

const parReg = await api('POST', '/api/auth/register', { ip: '10.1.1.4', body: { username: 'par1', password: 'password123', realName: '张父', role: 'parent', inviteCode: 'P1CODE0001' } });
if (parReg.status !== 200) throw new Error('parent register failed');
const parentToken = parReg.data.token;
const bind = await api('POST', '/api/parents/bind-student', { token: parentToken, body: { studentId, studentName: '张三' } });
if (bind.status !== 200) throw new Error('bind failed ' + JSON.stringify(bind.data));

// 给教师班级准备一点数据
await api('POST', '/api/data/roster', { token: teacherToken, body: { className: '高一1班', data: [{ studentId: '010101', name: '张三' }, { studentId: '010102', name: '李四' }] } });
await api('POST', '/api/scores/batch', { token: teacherToken, body: { className: '高一1班', examName: '期中考试', scoresData: [{ studentId: '010101', studentName: '张三', subject: '语文', score: 88 }] } });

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
  // 花名册
  if (navItems[0]) navItems[0].click();
  await sleep(300);
  check('teacher-dashboard 花名册渲染学生', document.getElementById('mainContent').innerHTML.includes('010101'));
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
  check('admin-dashboard 无脚本错误', errors.length === 0, errors.join(' | ').slice(0, 400));
  window.close();
}

// 4.5 学生端
{
  const { window, document, errors } = await openPage('/student-dashboard.html', studentToken, {});
  const ok = await waitFor(() => document.getElementById('welcomeName').textContent === '张三', 3000);
  check('student-dashboard 加载个人信息', ok, 'welcomeName=' + document.getElementById('welcomeName').textContent);
  const okInfo = await waitFor(() => document.getElementById('infoClass').textContent === '1班', 3000);
  check('student-dashboard 个人信息显示班级', okInfo, 'infoClass=' + document.getElementById('infoClass').textContent);
  const infoTab = [...document.querySelectorAll('[data-act="showTab"]')].find((el) => (el.getAttribute('data-a') || '').includes('info'));
  if (infoTab) infoTab.click();
  check('student-dashboard 切换个人信息标签', document.getElementById('infoTab').style.display !== 'none');
  check('student-dashboard 无脚本错误', errors.length === 0, errors.join(' | ').slice(0, 400));
  window.close();
}

// 4.6 家长端
{
  const { window, document, errors } = await openPage('/parent-dashboard.html', parentToken, {});
  const okChild = await waitFor(() => document.getElementById('childrenList').innerHTML.includes('张三'), 3000);
  check('parent-dashboard 显示已绑定孩子', okChild, document.getElementById('childrenList').innerHTML.slice(0, 200));
  const card = document.querySelector('.child-card');
  if (card) card.click();
  await sleep(400);
  const scoresEl = card ? document.querySelector('[id^="scores-"]') : null;
  check('parent-dashboard 点击孩子加载成绩区域', !!scoresEl && (scoresEl.innerHTML.includes('暂无成绩记录') || scoresEl.innerHTML.includes('平均分')), scoresEl ? scoresEl.innerHTML.slice(0, 160) : 'none');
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

  // (b) 另一设备写入 seating v1；当前页写 → 冲突 → 选“用我的覆盖云端” → 重试成功 v2
  const other2 = await api('PUT', '/api/class-data', { token: teacherToken, body: { className: '高一1班', key: 'seating', baseVersion: 0, value: { rows: 9 } } });
  check('S3 另一设备写入 seating 成功(v1)', other2.status === 200 && other2.data.version === 1, JSON.stringify(other2.data));

  window.cloudSet('seating::高一1班', { rows: 4 });
  const flushP2 = window.flushCloudStore();
  await waitFor(() => !!document.querySelector('[data-choice="mine"]'), 3000);
  const mineBtn = document.querySelector('[data-choice="mine"]');
  check('S3 seating 冲突弹窗出现', !!mineBtn);
  if (mineBtn) mineBtn.click();
  await flushP2;
  await sleep(250);
  await window.flushCloudStore(); // 触发以新 baseVersion 的重试
  await sleep(300);
  const final = await api('GET', '/api/class-data?className=' + encodeURIComponent('高一1班') + '&keys=seating', { token: teacherToken });
  const seatItem = final.data && final.data.items && final.data.items.seating;
  check('S3 选择“用我的覆盖”后云端为我的值且版本升到 2', !!seatItem && seatItem.version === 2 && seatItem.value.rows === 4, JSON.stringify(final.data));

  // (c) 不同 key 互不影响：pending 里只剩提交成功的（seating 已清）
  check('S3 冲突流程无脚本错误', errors.length === 0, errors.join(' | ').slice(0, 300));
  window.close();
}

server.close();
console.log(results.join('\n'));
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
