// ========== 配置 ==========
                
        // ========== 工具函数 ==========
                
                
        function showTab(tabName) {
            document.querySelectorAll('.nav-tab').forEach(tab => {
                tab.classList.remove('active');
            });
            document.querySelectorAll('[id$="Tab"]').forEach(tab => {
                tab.style.display = 'none';
            });
            
            event.target.classList.add('active');
            document.getElementById(tabName + 'Tab').style.display = 'block';
        }
        
                
        function getScoreClass(score) {
            if (score >= 90) return 'score-high';
            if (score >= 60) return 'score-medium';
            return 'score-low';
        }
        
        // ========== 加载成绩 ==========
        async function loadScores() {
            const user = getUser();
            
            try {
                const response = await fetch(API_BASE + '/scores/' + user.userId, {
                    headers: {
                        'Authorization': 'Bearer ' + getToken()
                    }
                });
                
                const scores = await response.json();
                const tbody = document.getElementById('scoreList');
                
                if (scores.length === 0) {
                    tbody.innerHTML = `
                        <tr>
                            <td colspan="4" class="empty-state">
                                <div class="icon">📭</div>
                                <p>暂无成绩数据</p>
                            </td>
                        </tr>
                    `;
                } else {
                    tbody.innerHTML = scores.map(score => `
                        <tr>
                            <td>${score.subject}</td>
                            <td class="${getScoreClass(score.score)}">${score.score}</td>
                            <td>${score.examType || '未分类'}</td>
                            <td>${new Date(score.createdAt).toLocaleDateString()}</td>
                        </tr>
                    `).join('');
                    
                    // 更新统计
                    updateStats(scores);
                }
            } catch (error) {
                console.error('加载成绩失败:', error);
            }
        }
        
        // ========== 更新统计 ==========
        function updateStats(scores) {
            const totalScores = scores.length;
            const avgScore = totalScores > 0 
                ? (scores.reduce((sum, s) => sum + parseFloat(s.score), 0) / totalScores).toFixed(1)
                : 0;
            const bestScore = totalScores > 0 
                ? Math.max(...scores.map(s => parseFloat(s.score)))
                : 0;
            
            document.getElementById('totalScores').textContent = totalScores;
            document.getElementById('avgScore').textContent = avgScore;
            document.getElementById('bestScore').textContent = bestScore;
        }
        
        // ========== 加载个人信息 ==========
        async function loadProfile() {
            const user = getUser();
            
            // 显示基本信息
            document.getElementById('infoName').textContent = user.realName || '-';
            document.getElementById('infoUsername').textContent = user.username || '-';
            document.getElementById('infoEmail').textContent = user.email || '未设置';
            document.getElementById('infoPhone').textContent = user.phone || '未设置';
            
            // 获取详细学生信息
            try {
                const response = await fetch(API_BASE + '/students/' + user.userId, {
                    headers: {
                        'Authorization': 'Bearer ' + getToken()
                    }
                });
                
                if (response.ok) {
                    const studentInfo = await response.json();
                    document.getElementById('infoClass').textContent = studentInfo.class || '未分班';
                    document.getElementById('infoEnrollment').textContent = 
                        studentInfo.enrollmentDate ? new Date(studentInfo.enrollmentDate).toLocaleDateString() : '-';
                }
            } catch (error) {
                console.error('加载个人信息失败:', error);
            }
        }
        
        // ========== 初始化 ==========
        async function init() {
            const user = await requireRole('student');
            if (!user) return;
            // 显示用户信息
            if (user.realName) {
                document.getElementById('userName').textContent = user.realName;
                document.getElementById('welcomeName').textContent = user.realName;
            }
            
            // 加载数据
            loadScores();
            loadProfile();
        }
        
        // 页面加载完成后初始化
        init();
