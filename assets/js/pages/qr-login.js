// 手机端扫码确认页：/qr-login.html?t=<ticket>
// 在手机上输入账号和密码 → POST /api/auth/qr/confirm → 电脑端轮询到 confirmed 后自动登录
// 注意：本页面不会登录手机端本身（不保存 token），会话由电脑端凭 pollSecret 领取
(function () {
    var ticket = '';
    try {
        ticket = (new URLSearchParams(window.location.search).get('t') || '').trim();
    } catch (e) {
        ticket = '';
    }

    var stateEl = document.getElementById('qrState');
    var stateIconEl = document.getElementById('qrStateIcon');
    var stateTextEl = document.getElementById('qrStateText');
    var formWrap = document.getElementById('qrFormWrap');
    var errEl = document.getElementById('qrError');
    var form = document.getElementById('qrLoginForm');
    var submitBtn = document.getElementById('qrSubmit');
    var busy = false;

    function showState(icon, text) {
        stateIconEl.textContent = icon;
        stateTextEl.textContent = text;
        stateEl.hidden = false;
        formWrap.hidden = true;
    }

    function showForm() {
        stateEl.hidden = true;
        formWrap.hidden = false;
    }

    function showError(msg) {
        errEl.textContent = msg;
        errEl.style.display = 'block';
    }

    function hideError() {
        errEl.style.display = 'none';
    }

    async function checkTicket() {
        if (!ticket) {
            showState('⚠️', '二维码无效，请在电脑上重新扫码');
            return;
        }
        showState('⏳', '正在验证二维码…');
        try {
            var data = await apiRequest('/auth/qr/info?ticket=' + encodeURIComponent(ticket));
            if (data.status === 'pending') {
                showForm();
                var u = document.getElementById('username');
                if (u && typeof u.focus === 'function') u.focus();
            } else if (data.status === 'confirmed') {
                showState('✅', '已确认登录，请回到电脑端查看');
            } else if (data.status === 'expired') {
                showState('⌛', '二维码已过期，请在电脑上刷新二维码后重新扫描');
            } else {
                showState('⚠️', '二维码无效或已使用，请在电脑上刷新二维码后重新扫描');
            }
        } catch (err) {
            showState('⚠️', (err && err.message) || '网络错误，请稍后重试');
        }
    }

    form.addEventListener('submit', async function (e) {
        e.preventDefault();
        if (busy) return;
        hideError();

        var username = document.getElementById('username').value.trim();
        var password = document.getElementById('password').value;
        if (!username || !password) {
            showError('请输入用户名和密码');
            return;
        }

        busy = true;
        submitBtn.disabled = true;
        submitBtn.textContent = '正在确认…';
        try {
            var data = await apiRequest('/auth/qr/confirm', {
                method: 'POST',
                body: { ticket: ticket, username: username, password: password }
            });
            var who = data && data.user && data.user.realName ? '（' + data.user.realName + '）' : '';
            showState('✅', '已确认' + who + '，电脑端将自动登录。可以关闭此页面。');
        } catch (err) {
            var code = err && err.code;
            if (code === 'QR_EXPIRED' || code === 'QR_USED') {
                showState('⌛', (err && err.message) || '二维码已失效，请在电脑上刷新后重新扫描');
            } else {
                showError((err && err.message) || '确认失败，请重试');
                busy = false;
                submitBtn.disabled = false;
                submitBtn.textContent = '确认登录';
            }
        }
    });

    checkTicket();
})();
