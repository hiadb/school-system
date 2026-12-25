        
        // 跳转函数
        function redirectToDashboard(role) {
            const pages = {
                'admin': '/admin-dashboard.html',
                'teacher': '/teacher-dashboard.html',
                'student': '/student-dashboard.html',
                'parent': '/parent-dashboard.html'
            };
            
            const targetPage = pages[role];
            
            if (targetPage) {
                console.log('跳转到:', targetPage);
                window.location.href = targetPage;
            } else {
                console.error('未知角色:', role);
                alert('未知的用户角色: ' + role);
            }
        }
        
        // 登录处理
        document.getElementById('loginForm').addEventListener('submit', async function(e) {
            e.preventDefault();
            
            const username = document.getElementById('username').value.trim();
            const password = document.getElementById('password').value;
            
            try {
                const response = await fetch(API_BASE + '/auth/login', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ username, password })
                });
                
                const data = await response.json();
                
                if (response.ok && data.success) {
                    localStorage.setItem('token', data.token);
                    localStorage.setItem('user', JSON.stringify(data.user));
                    
                    console.log('登录成功，角色:', data.user.role);
                    
                    // 立即跳转
                    redirectToDashboard(data.user.role);
                } else {
                    alert(data.error || '登录失败');
                }
            } catch (error) {
                console.error('登录错误:', error);
                alert('网络错误，请重试');
            }
        });
