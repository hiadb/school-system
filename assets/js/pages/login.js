// 登录页：账号密码登录 + 扫码登录
// 扫码登录：电脑端展示二维码（内容为 <同源>/qr-login.html?t=<ticket>）
//          → 手机扫码打开页面并输入账号密码确认 → 电脑端轮询领取会话后自动登录

// 跳转函数
function redirectToDashboard(role) {
    var pages = {
        'admin': '/admin-dashboard.html',
        'teacher': '/teacher-dashboard.html',
        'student': '/student-dashboard.html',
        'parent': '/parent-dashboard.html'
    };
    var targetPage = pages[role];
    if (targetPage) {
        window.location.href = targetPage;
    } else {
        alert('未知的用户角色: ' + role);
    }
}

// ---------- 账号密码登录 ----------
document.getElementById('loginForm').addEventListener('submit', async function (e) {
    e.preventDefault();

    var username = document.getElementById('username').value.trim();
    var password = document.getElementById('password').value;

    try {
        var data = await apiRequest('/auth/login', { method: 'POST', body: { username: username, password: password } });
        setSession(data.token, data.user);
        redirectToDashboard(data.user.role);
    } catch (err) {
        alert((err && err.message) || '登录失败');
    }
});

// ---------- 扫码登录 ----------
var qrSeq = 0;            // 每次 start/stop 自增，用来丢弃过期的异步回调
var qrSession = {
    running: false,       // 当前是否有一张有效二维码在轮询
    ticket: '',
    pollSecret: '',
    deadline: 0,          // 本地倒计时截止时间（毫秒时间戳）
    pollTimer: null,
    tickTimer: null
};

function qrStop() {
    qrSeq++;
    qrSession.running = false;
    if (qrSession.pollTimer) { clearTimeout(qrSession.pollTimer); qrSession.pollTimer = null; }
    if (qrSession.tickTimer) { clearInterval(qrSession.tickTimer); qrSession.tickTimer = null; }
}

function qrSetHint(text) {
    var el = document.getElementById('qrHint');
    if (el) el.textContent = text;
}

function qrShowMask(text) {
    document.getElementById('qrMaskText').textContent = text || '';
    document.getElementById('qrMask').hidden = false;
}

function qrHideMask() {
    document.getElementById('qrMask').hidden = true;
}

function qrRender(text) {
    var box = document.getElementById('qrCode');
    if (typeof qrcode !== 'function') {
        box.textContent = '二维码组件加载失败，请刷新页面重试';
        return false;
    }
    var qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    box.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 8, scalable: true });
    return true;
}

function qrTick() {
    if (!qrSession.running) return;
    var remain = Math.ceil((qrSession.deadline - Date.now()) / 1000);
    if (remain <= 0) {
        qrExpire('二维码已过期');
        return;
    }
    var m = Math.floor(remain / 60);
    var s = remain % 60;
    qrSetHint('请用手机扫描二维码（' + m + ':' + (s < 10 ? '0' : '') + s + ' 后过期）');
}

function qrExpire(text) {
    qrStop();
    qrShowMask(text || '二维码已过期');
    qrSetHint('二维码已失效，请点击刷新');
}

// 切换登录方式：tab = 'password' | 'qr'
function switchLoginTab(tab) {
    var isQr = tab === 'qr';
    document.getElementById('tabPassword').classList.toggle('active', !isQr);
    document.getElementById('tabQr').classList.toggle('active', isQr);
    document.getElementById('loginForm').hidden = isQr;
    document.getElementById('qrPanel').hidden = !isQr;
    if (isQr) {
        if (!qrSession.running) startQrLogin();
    } else {
        qrStop();
    }
}

// 生成新二维码并开始轮询
async function startQrLogin() {
    qrStop();
    var seq = qrSeq;
    qrSession.running = true;
    qrHideMask();
    qrSetHint('正在生成二维码…');
    document.getElementById('qrCode').textContent = '加载中…';

    try {
        var data = await apiRequest('/auth/qr/start', { method: 'POST' });
        if (seq !== qrSeq) return;
        qrSession.ticket = data.ticket;
        qrSession.pollSecret = data.pollSecret;
        qrSession.deadline = Date.now() + (data.ttlSeconds || 180) * 1000;
        var url = window.location.origin + '/qr-login.html?t=' + encodeURIComponent(data.ticket);
        if (!qrRender(url)) {
            qrExpire('二维码组件加载失败');
            return;
        }
        qrSession.tickTimer = setInterval(qrTick, 1000);
        qrTick();
        qrPoll(seq, 800);
    } catch (err) {
        if (seq !== qrSeq) return;
        qrSession.running = false;
        qrShowMask((err && err.message) || '生成二维码失败，请点击刷新重试');
        qrSetHint('二维码生成失败');
    }
}

// 轮询票据状态；seq 不匹配（已切换/已刷新/已失效）时丢弃回调
function qrPoll(seq, delay) {
    qrSession.pollTimer = setTimeout(async function () {
        qrSession.pollTimer = null;
        if (seq !== qrSeq) return;
        try {
            var data = await apiRequest('/auth/qr/poll', {
                method: 'POST',
                body: { ticket: qrSession.ticket, pollSecret: qrSession.pollSecret }
            });
            if (seq !== qrSeq) return;
            if (data.status === 'confirmed' && data.token) {
                qrStop();
                setSession(data.token, data.user);
                qrSetHint('登录成功，正在进入…');
                redirectToDashboard(data.user.role);
                return;
            }
            if (data.status === 'expired' || data.status === 'invalid') {
                qrExpire('二维码已过期');
                return;
            }
            qrPoll(seq, 2000);
        } catch (err) {
            if (seq !== qrSeq) return;
            if (err && (err.status === 401 || err.status === 403)) {
                qrExpire(err.message || '无法登录，请刷新二维码重试');
                return;
            }
            // 网络抖动 / 限流：稍后重试；过期由倒计时和下一次轮询兜底
            qrPoll(seq, err && err.status === 429 ? 5000 : 3000);
        }
    }, delay);
}
