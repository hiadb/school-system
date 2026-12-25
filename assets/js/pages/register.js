        
        function selectRole(role) {
            document.querySelector(`input[name="role"][value="${role}"]`).checked = true;
            document.querySelectorAll('.role-option').forEach(el => {
                el.classList.remove('selected');
            });
            this.classList.add('selected');
            
            // 学生、教师、家长均需要邀请码
            if (role === 'student' || role === 'teacher' || role === 'parent') {
                document.getElementById('inviteCodeGroup').style.display = 'block';
            } else {
                document.getElementById('inviteCodeGroup').style.display = 'none';
            }
        }
        
        function showError(message) {
            const errorEl = document.getElementById('errorMessage');
            errorEl.textContent = message;
            errorEl.style.display = 'block';
            setTimeout(() => { errorEl.style.display = 'none'; }, 5000);
        }
        
        document.getElementById('registerForm').addEventListener('submit', async function(e) {
            e.preventDefault();
            
            const role = document.querySelector('input[name="role"]:checked').value;
            const username = document.getElementById('username').value.trim();
            const realName = document.getElementById('realName').value.trim();
            const password = document.getElementById('password').value;
            const confirmPassword = document.getElementById('confirmPassword').value;
            const inviteCode = document.getElementById('inviteCode').value.trim();
            
            if (password !== confirmPassword) {
                showError('两次输入的密码不一致');
                return;
            }
            
            // 学生、教师、家长必须输入邀请码
            if ((role === 'student' || role === 'teacher' || role === 'parent') && !inviteCode) {
                showError('请输入邀请码');
                return;
            }
            
            try {
                const response = await fetch(API_BASE + '/auth/register', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username, password, realName, role, inviteCode })
                });
                
                const data = await response.json();
                
                if (response.ok && data.success) {
                    alert('注册成功！请登录');
                    window.location.href = '/login.html';
                } else {
                    showError(data.error || '注册失败');
                }
            } catch (error) {
                showError('网络错误，请重试');
            }
        });
        
        // 默认显示邀请码（教师角色）
        document.getElementById('inviteCodeGroup').style.display = 'block';
