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
            
            if (tabName === 'children') {
                loadChildren();
            }
        }
        
                
        function getScoreClass(score) {
            if (score >= 90) return 'score-high';
            if (score >= 60) return 'score-medium';
            return 'score-low';
        }

        
        // ========== 加载孩子列表 ==========
        async function loadChildren() {
            const childrenList = document.getElementById('childrenList');

            try {
                const response = await fetch(API_BASE + '/parents/children', {
                    headers: {
                        'Authorization': 'Bearer ' + getToken()
                    }
                });

                if (response.status === 401) {
                    window.location.href = '/login.html';
                    return;
                }
                if (!response.ok) throw new Error('HTTP ' + response.status);

                const myChildren = await response.json();

                if (!Array.isArray(myChildren) || myChildren.length === 0) {
                    childrenList.innerHTML = `
                        <div class="empty-state">
                            <div class="icon">👨‍👩‍👦</div>
                            <p>还没有绑定学生</p>
                            <p style="margin-top: 10px;">请在"绑定学生"标签页中添加</p>
                        </div>
                    `;
                } else {
                    childrenList.innerHTML = myChildren.map(child => `
                        <div class="child-card" data-sid="${esc(child.studentId)}" data-name="${esc(child.name)}">
                            <div class="child-info">
                                <div>
                                    <div class="child-name">${esc(child.name)}</div>
                                    <div class="child-class">${esc(child.class || '未分班')}</div>
                                </div>
                                <div style="font-size: 32px;">📊</div>
                            </div>
                            <div id="scores-${esc(child.studentId)}" style="margin-top: 10px;">
                                <p style="color: #666;">点击查看成绩</p>
                            </div>
                        </div>
                    `).join('');
                    childrenList.querySelectorAll('.child-card').forEach(card => {
                        card.addEventListener('click', () => loadChildScores(card.dataset.sid, card.dataset.name));
                    });
                }
            } catch (error) {
                console.error('加载孩子列表失败:', error);
                childrenList.innerHTML = `
                    <div class="empty-state">
                        <div class="icon">⚠️</div>
                        <p>加载失败，请稍后重试</p>
                    </div>
                `;
            }
        }

        // ========== 加载孩子成绩 ==========
        async function loadChildScores(studentId, studentName) {
            const scoresContainer = document.getElementById('scores-' + studentId);
            if (!scoresContainer) return;
            scoresContainer.innerHTML = '<p style="color: #999;">加载中...</p>';

            try {
                const response = await fetch(API_BASE + '/scores/' + encodeURIComponent(studentId), {
                    headers: {
                        'Authorization': 'Bearer ' + getToken()
                    }
                });

                if (response.status === 401) {
                    window.location.href = '/login.html';
                    return;
                }
                if (!response.ok) throw new Error('HTTP ' + response.status);

                const scores = await response.json();

                if (!Array.isArray(scores) || scores.length === 0) {
                    scoresContainer.innerHTML = '<p style="color: #999;">暂无成绩记录</p>';
                } else {
                    const avgScore = (scores.reduce((sum, s) => sum + (parseFloat(s.score) || 0), 0) / scores.length).toFixed(1);

                    scoresContainer.innerHTML = `
                        <div style="background: white; padding: 15px; border-radius: 8px;">
                            <p style="font-weight: bold; margin-bottom: 10px;">
                                ${esc(studentName)}的成绩（平均分：${avgScore}）
                            </p>
                            <table style="width: 100%; font-size: 14px;">
                                <thead>
                                    <tr>
                                        <th>科目</th>
                                        <th>分数</th>
                                        <th>考试类型</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${scores.map(score => `
                                        <tr>
                                            <td>${esc(score.subject)}</td>
                                            <td class="${getScoreClass(score.score)}">${esc(score.score)}</td>
                                            <td>${esc(score.examType || '未分类')}</td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>
                    `;
                }
            } catch (error) {
                console.error('加载成绩失败:', error);
                scoresContainer.innerHTML = '<p style="color: #c33;">加载失败，请稍后重试</p>';
            }
        }

        // ========== 绑定学生 ==========
        document.getElementById('bindForm').addEventListener('submit', async function(e) {
            e.preventDefault();

            const studentId = document.getElementById('studentId').value.trim();
            const studentName = document.getElementById('studentName').value.trim();

            if (!studentId) {
                alert('请输入学生ID');
                return;
            }
            if (!studentName) {
                alert('请输入学生姓名以完成核验');
                return;
            }

            try {
                const response = await fetch(API_BASE + '/parents/bind-student', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': 'Bearer ' + getToken()
                    },
                    body: JSON.stringify({ studentId, studentName })
                });

                const data = await response.json();

                if (response.ok && data.success) {
                    alert('绑定成功！');
                    this.reset();
                    showTab('children');
                } else {
                    alert(data.error || '绑定失败');
                }
            } catch (error) {
                alert('网络错误');
            }
        });
        
        // ========== 初始化 ==========
        async function init() {
            const user = await requireRole('parent');
            if (!user) return;
            // 显示用户信息
            if (user.realName) {
                document.getElementById('userName').textContent = user.realName;
                document.getElementById('welcomeName').textContent = user.realName;
            }
            
            // 加载孩子列表
            loadChildren();
        }
        
        // 页面加载完成后初始化
        init();
