// 配置 - 请替换为你的 Worker URL
                
        let currentUserType = 'student';
        let allGrades = [];
        let allTeachers = [];
        let allStudents = [];
        
        const SUBJECTS = ['语文', '数学', '英语', '物理', '化学', '生物', '历史', '地理', '政治', '体育', '音乐', '美术', '信息技术', '科学', '道德与法治', '劳动'];
        
                
                
        function showTab(tabName) {
            document.querySelectorAll('.nav-tab').forEach(tab => tab.classList.remove('active'));
            event.target.classList.add('active');
            document.getElementById('usersTab').style.display = 'none';
            document.getElementById('gradesTab').style.display = 'none';
            document.getElementById('classesTab').style.display = 'none';
            document.getElementById('invitesTab').style.display = 'none';
            document.getElementById('noticesTab').style.display = 'none';
            
            if (tabName === 'users') {
                document.getElementById('usersTab').style.display = 'block';
            } else if (tabName === 'grades') {
                document.getElementById('gradesTab').style.display = 'block';
                loadGrades();
            } else if (tabName === 'classes') {
                document.getElementById('classesTab').style.display = 'block';
                loadClassManagementSelect();
            } else if (tabName === 'invites') {
                document.getElementById('invitesTab').style.display = 'block';
                loadAllInviteCodes();
            } else if (tabName === 'notices') {
                document.getElementById('noticesTab').style.display = 'block';
                showAdminNoticesTab();
            }
        }
        
        function showUserTab(userType) {
            currentUserType = userType;
            document.querySelectorAll('.user-sub-tab').forEach(tab => tab.classList.remove('active'));
            const tabs = document.querySelectorAll('.user-sub-tab');
            if (userType === 'student') tabs[0].classList.add('active');
            else if (userType === 'teacher') tabs[1].classList.add('active');
            else if (userType === 'parent') tabs[2].classList.add('active');
            
            document.getElementById('studentUsersTab').style.display = 'none';
            document.getElementById('teacherUsersTab').style.display = 'none';
            document.getElementById('parentUsersTab').style.display = 'none';
            
            if (userType === 'student') {
                document.getElementById('studentUsersTab').style.display = 'block';
                loadStudentUsers();
            } else if (userType === 'teacher') {
                document.getElementById('teacherUsersTab').style.display = 'block';
                loadTeacherUsers();
            } else if (userType === 'parent') {
                document.getElementById('parentUsersTab').style.display = 'block';
                loadParentUsers();
            }
        }
        
                
        function generateInviteCode() {
            const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
            let code = '';
            for (let i = 0; i < 8; i++) {
                code += chars.charAt(Math.floor(Math.random() * chars.length));
            }
            return code;
        }
        
        // ============ 统一加载年级数据 ============
        async function loadAllGradesData() {
            try {
                const token = getToken();
                const response = await fetch(API_BASE + '/admin/grades', {
                    headers: { 'Authorization': 'Bearer ' + token }
                });
                if (response.ok) {
                    const data = await response.json();
                    allGrades = Array.isArray(data) ? data : [];
                } else {
                    allGrades = [];
                }
            } catch (error) {
                console.error('加载年级数据失败:', error);
                allGrades = [];
            }
            return allGrades;
        }
        
        // ============ 统一加载教师数据 ============
        async function loadAllTeachersData() {
            try {
                const users = await loadAllUsers();
                allTeachers = users.filter(u => u.role === 'teacher');
            } catch (error) {
                console.error('加载教师数据失败:', error);
                allTeachers = [];
            }
            return allTeachers;
        }
        
        async function loadStats() {
            try {
                const token = getToken();
                if (!token) { window.location.href = '/login.html'; return; }
                
                const response = await fetch(API_BASE + '/admin/stats', {
                    headers: { 'Authorization': 'Bearer ' + token }
                });
                
                if (response.ok) {
                    const stats = await response.json();
                    document.getElementById('totalStudents').textContent = stats.totalStudents || 0;
                    document.getElementById('totalTeachers').textContent = stats.totalTeachers || 0;
                    document.getElementById('totalParents').textContent = stats.totalParents || 0;
                    document.getElementById('totalClasses').textContent = stats.totalClasses || 0;
                }
            } catch (error) {
                console.error('加载统计失败:', error);
            }
        }
        
        async function loadAllUsers() {
            try {
                const token = getToken();
                const response = await fetch(API_BASE + '/admin/users', {
                    headers: { 'Authorization': 'Bearer ' + token }
                });
                if (response.ok) {
                    return await response.json();
                }
                return [];
            } catch (error) {
                console.error('加载用户失败:', error);
                return [];
            }
        }
        
        async function loadAllStudentsData() {
            try {
                const token = getToken();
                const response = await fetch(API_BASE + '/students', {
                    headers: { 'Authorization': 'Bearer ' + token }
                });
                if (response.ok) {
                    const data = await response.json();
                    allStudents = Array.isArray(data) ? data : [];
                } else {
                    allStudents = [];
                }
            } catch (error) {
                console.error('加载学生数据失败:', error);
                allStudents = [];
            }
            return allStudents;
        }
        
        async function loadStudentUsers() {
            const tbody = document.getElementById('studentUserList');
            tbody.innerHTML = '<tr><td colspan="5" class="loading">加载中...</td></tr>';
            
            try {
                const users = await loadAllUsers();
                const studentUsers = users.filter(u => u.role === 'student');
                
                if (studentUsers.length === 0) {
                    tbody.innerHTML = '<tr><td colspan="5" class="empty-state">暂无学生</td></tr>';
                } else {
                    tbody.innerHTML = studentUsers.map(user => `
                        <tr>
                            <td>${user.realName}</td>
                            <td>${user.username}</td>
                            <td>${user.class || '未分班'}</td>
                            <td class="${user.status === 'active' ? 'status-active' : 'status-disabled'}">
                                ${user.status === 'active' ? '正常' : '禁用'}
                            </td>
                            <td>
                                <button class="btn btn-toggle" data-act="toggleUser" data-a="${esc(JSON.stringify([`${user.userId}`]))}">
                                    ${user.status === 'active' ? '禁用' : '启用'}
                                </button>
                                <button class="btn btn-delete" data-act="deleteUser" data-a="${esc(JSON.stringify([`${user.userId}`]))}">删除</button>
                            </td>
                        </tr>
                    `).join('');
                }
            } catch (error) {
                console.error('加载学生失败:', error);
                tbody.innerHTML = '<tr><td colspan="5" class="empty-state">加载失败</td></tr>';
            }
        }
        
        async function loadTeacherUsers() {
            const tbody = document.getElementById('teacherUserList');
            tbody.innerHTML = '<tr><td colspan="5" class="loading">加载中...</td></tr>';
            
            try {
                await loadAllGradesData();
                
                const users = await loadAllUsers();
                const teacherUsers = users.filter(u => u.role === 'teacher');
                allTeachers = teacherUsers;
                
                if (teacherUsers.length === 0) {
                    tbody.innerHTML = '<tr><td colspan="5" class="empty-state">暂无教师</td></tr>';
                } else {
                    tbody.innerHTML = teacherUsers.map(user => {
                        let identities = [];
                        
                        if (user.classTeacherOf && user.classTeacherOf.length > 0) {
                            user.classTeacherOf.forEach(cls => {
                                identities.push(`<span class="teacher-type-badge teacher-class">${cls}班主任</span>`);
                            });
                        }
                        
                        if (user.subjectTeacherOf && user.subjectTeacherOf.length > 0) {
                            user.subjectTeacherOf.forEach(subj => {
                                identities.push(`<span class="teacher-type-badge teacher-subject">${subj}</span>`);
                            });
                        }
                        
                        if (identities.length === 0) {
                            if (user.teacherType === 'class' && user.className) {
                                identities.push(`<span class="teacher-type-badge teacher-class">${user.className}班主任</span>`);
                            }
                            if (user.teacherType === 'subject' && user.subject) {
                                identities.push(`<span class="teacher-type-badge teacher-subject">${user.subject}教师</span>`);
                            }
                        }
                        
                        if (identities.length === 0) {
                            identities.push('<span style="color: #999;">未设置</span>');
                        }
                        
                        return `
                            <tr>
                                <td>${user.realName}</td>
                                <td>${user.username}</td>
                                <td>${identities.join(' ')}</td>
                                <td class="${user.status === 'active' ? 'status-active' : 'status-disabled'}">
                                    ${user.status === 'active' ? '正常' : '禁用'}
                                </td>
                                <td>
                                    <button class="btn btn-set-teacher" data-act="openTeacherSetting" data-a="${esc(JSON.stringify([`${user.userId}`]))}">设置身份</button>
                                    <button class="btn btn-toggle" data-act="toggleUser" data-a="${esc(JSON.stringify([`${user.userId}`]))}">
                                        ${user.status === 'active' ? '禁用' : '启用'}
                                    </button>
                                    <button class="btn btn-delete" data-act="deleteUser" data-a="${esc(JSON.stringify([`${user.userId}`]))}">删除</button>
                                </td>
                            </tr>
                        `;
                    }).join('');
                }
            } catch (error) {
                console.error('加载教师失败:', error);
                tbody.innerHTML = '<tr><td colspan="5" class="empty-state">加载失败</td></tr>';
            }
        }
        
        async function loadParentUsers() {
            const tbody = document.getElementById('parentUserList');
            tbody.innerHTML = '<tr><td colspan="5" class="loading">加载中...</td></tr>';
            
            try {
                const users = await loadAllUsers();
                const parentUsers = users.filter(u => u.role === 'parent');
                
                if (parentUsers.length === 0) {
                    tbody.innerHTML = '<tr><td colspan="5" class="empty-state">暂无家长</td></tr>';
                } else {
                    tbody.innerHTML = parentUsers.map(user => `
                        <tr>
                            <td>${user.realName}</td>
                            <td>${user.username}</td>
                            <td>${user.children && user.children.length > 0 ? user.children.length + ' 个孩子' : '未绑定'}</td>
                            <td class="${user.status === 'active' ? 'status-active' : 'status-disabled'}">
                                ${user.status === 'active' ? '正常' : '禁用'}
                            </td>
                            <td>
                                <button class="btn btn-toggle" data-act="toggleUser" data-a="${esc(JSON.stringify([`${user.userId}`]))}">
                                    ${user.status === 'active' ? '禁用' : '启用'}
                                </button>
                                <button class="btn btn-delete" data-act="deleteUser" data-a="${esc(JSON.stringify([`${user.userId}`]))}">删除</button>
                            </td>
                        </tr>
                    `).join('');
                }
            } catch (error) {
                console.error('加载家长失败:', error);
                tbody.innerHTML = '<tr><td colspan="5" class="empty-state">加载失败</td></tr>';
            }
        }
        
        // ============ 班级管理 ============
        async function loadClassManagementSelect() {
            const select = document.getElementById('classManagementSelect');
            
            try {
                await loadAllGradesData();
                await loadAllStudentsData();
                
                let options = '<option value="">请选择班级</option>';
                
                for (const grade of allGrades) {
                    if (grade.classes) {
                        for (const cls of grade.classes) {
                            const fullName = `${grade.gradeName}${cls.className}`;
                            options += `<option value="${fullName}">${fullName}</option>`;
                        }
                    }
                }
                
                select.innerHTML = options;
            } catch (error) {
                console.error('加载班级选择失败:', error);
            }
        }
        
        async function loadClassManagementData() {
            const select = document.getElementById('classManagementSelect');
            const selectedClass = select.value;
            const contentDiv = document.getElementById('classManagementContent');
            
            if (!selectedClass) {
                contentDiv.innerHTML = '<div class="empty-state">请选择班级查看详情</div>';
                return;
            }
            
            contentDiv.innerHTML = '<div class="loading">加载中...</div>';
            
            try {
                await loadAllTeachersData();
                await loadAllStudentsData();
                
                const classTeacher = allTeachers.find(t => 
                    t.classTeacherOf && t.classTeacherOf.includes(selectedClass)
                );
                
                const subjectTeachers = allTeachers.filter(t => 
                    t.subjectTeacherOf && t.subjectTeacherOf.some(s => s.startsWith(selectedClass))
                );
                
                const classStudents = allStudents.filter(s => {
                    const studentFullClass = s.class || '';
                    return studentFullClass === selectedClass || studentFullClass.includes(selectedClass);
                });
                
                let html = '';
                
                html += `
                    <div class="teacher-list-section">
                        <div class="list-title">👨‍🏫 任课教师名单</div>
                        <table>
                            <thead><tr><th>姓名</th><th>身份</th><th>科目/职务</th></tr></thead>
                            <tbody>
                `;
                
                if (classTeacher) {
                    html += `
                        <tr>
                            <td>${classTeacher.realName}</td>
                            <td><span class="teacher-type-badge teacher-class">班主任</span></td>
                            <td>${selectedClass}班主任</td>
                        </tr>
                    `;
                }
                
                if (subjectTeachers.length > 0) {
                    subjectTeachers.forEach(teacher => {
                        const subjectIdentity = teacher.subjectTeacherOf.find(s => s.startsWith(selectedClass));
                        if (subjectIdentity) {
                            const subjectName = subjectIdentity.replace(selectedClass, '');
                            html += `
                                <tr>
                                    <td>${teacher.realName}</td>
                                    <td><span class="teacher-type-badge teacher-subject">任课教师</span></td>
                                    <td>${subjectName}</td>
                                </tr>
                            `;
                        }
                    });
                }
                
                if (!classTeacher && subjectTeachers.length === 0) {
                    html += '<tr><td colspan="3" class="empty-state">暂无教师</td></tr>';
                }
                
                html += '</tbody></table></div>';
                
                html += `
                    <div class="student-list-section">
                        <div class="list-title">👨‍🎓 学生名单（${classStudents.length}人）</div>
                        <table>
                            <thead><tr><th>姓名</th><th>用户名</th><th>状态</th></tr></thead>
                            <tbody>
                `;
                
                if (classStudents.length > 0) {
                    classStudents.forEach(student => {
                        html += `
                            <tr>
                                <td>${student.name || '未知'}</td>
                                <td>${student.username || '-'}</td>
                                <td class="status-active">正常</td>
                            </tr>
                        `;
                    });
                } else {
                    html += '<tr><td colspan="3" class="empty-state">暂无学生</td></tr>';
                }
                
                html += '</tbody></table></div>';
                
                contentDiv.innerHTML = html;
                
            } catch (error) {
                console.error('加载班级管理数据失败:', error);
                contentDiv.innerHTML = '<div class="empty-state">加载失败</div>';
            }
        }
        
        // ============ 教师身份设置 ============
        async function openTeacherSetting(teacherId) {
            const teacher = allTeachers.find(t => t.userId === teacherId);
            if (!teacher) {
                alert('未找到该教师信息，请刷新页面重试');
                return;
            }
            
            if (!allGrades || allGrades.length === 0) {
                await loadAllGradesData();
            }
            
            if (!allGrades || allGrades.length === 0) {
                alert('还没有任何年级/班级，请先在「年级管理」中添加年级和班级');
                return;
            }
            
            const oldModal = document.querySelector('.modal-overlay');
            if (oldModal) oldModal.remove();
            
            const modal = document.createElement('div');
            modal.className = 'modal-overlay';
            
            const classTeacherOf = teacher.classTeacherOf || [];
            const subjectTeacherOf = teacher.subjectTeacherOf || [];
            
            if (classTeacherOf.length === 0 && teacher.teacherType === 'class' && teacher.className) {
                classTeacherOf.push(teacher.className);
            }
            if (subjectTeacherOf.length === 0 && teacher.teacherType === 'subject' && teacher.subject) {
                subjectTeacherOf.push(teacher.subject);
            }
            
            const gradeOptions = allGrades.map(g => 
                `<option value="${g.gradeId}">${g.gradeName}</option>`
            ).join('');
            
            const subjectOptions = SUBJECTS.map(s => 
                `<option value="${s}">${s}</option>`
            ).join('');
            
            const existingIdentities = [];
            classTeacherOf.forEach(cls => {
                existingIdentities.push({ type: 'class', value: cls, label: `${cls}班主任` });
            });
            subjectTeacherOf.forEach(subj => {
                existingIdentities.push({ type: 'subject', value: subj, label: subj });
            });
            
            modal.innerHTML = `
                <div class="modal-content">
                    <h3 class="modal-title">设置教师身份 - ${teacher.realName}</h3>
                    
                    <div class="form-group">
                        <label>当前身份</label>
                        <div class="identity-list" id="identityList">
                            ${existingIdentities.length > 0 ? 
                                existingIdentities.map((id, index) => `
                                    <div class="identity-item">
                                        <span class="identity-text">${id.label}</span>
                                        <button class="btn-remove-identity" data-act="removeIdentity" data-a="${esc(JSON.stringify([index]))}">移除</button>
                                    </div>
                                `).join('') 
                                : '<p style="color: #999;">暂无身份</p>'
                            }
                        </div>
                    </div>
                    
                    <div class="form-group">
                        <label>添加班主任身份</label>
                        <div class="add-identity-form">
                            <select id="classGradeSelect" data-act="updateClassOptions" data-a="${esc(JSON.stringify([]))}">
                                <option value="">选择年级</option>
                                ${gradeOptions}
                            </select>
                            <select id="classSelect">
                                <option value="">选择班级</option>
                            </select>
                            <button class="btn-add-identity" data-act="addClassIdentity" data-a="${esc(JSON.stringify([]))}">➕ 添加班主任</button>
                        </div>
                    </div>
                    
                    <div class="form-group">
                        <label>添加任课教师身份（年级+班级+科目）</label>
                        <div class="add-identity-form">
                            <select id="subjectGradeSelect" data-act="updateSubjectClassOptions" data-a="${esc(JSON.stringify([]))}">
                                <option value="">选择年级</option>
                                ${gradeOptions}
                            </select>
                            <select id="subjectClassSelect">
                                <option value="">选择班级</option>
                            </select>
                            <select id="subjectSelect">
                                <option value="">选择科目</option>
                                ${subjectOptions}
                            </select>
                            <button class="btn-add-identity" data-act="addSubjectIdentity" data-a="${esc(JSON.stringify([]))}">➕ 添加任课</button>
                        </div>
                    </div>
                    
                    <div class="modal-buttons">
                        <button class="btn-save" data-act="saveTeacherIdentities" data-a="${esc(JSON.stringify([`${teacherId}`]))}">保存</button>
                        <button class="btn-cancel" data-act="closeModal" data-a="${esc(JSON.stringify([]))}">取消</button>
                    </div>
                </div>
            `;
            
            document.body.appendChild(modal);
            window.tempIdentities = existingIdentities;
        }
        
        function updateClassOptions() {
            const gradeSelect = document.getElementById('classGradeSelect');
            const classSelect = document.getElementById('classSelect');
            
            if (!gradeSelect || !classSelect) return;
            
            const selectedGradeId = gradeSelect.value;
            const grade = allGrades.find(g => g.gradeId === selectedGradeId);
            
            if (grade && grade.classes && grade.classes.length > 0) {
                classSelect.innerHTML = '<option value="">选择班级</option>' + 
                    grade.classes.map(c => `<option value="${c.className}">${c.className}</option>`).join('');
            } else {
                classSelect.innerHTML = '<option value="">该年级暂无班级</option>';
            }
        }
        
        function updateSubjectClassOptions() {
            const gradeSelect = document.getElementById('subjectGradeSelect');
            const classSelect = document.getElementById('subjectClassSelect');
            
            if (!gradeSelect || !classSelect) return;
            
            const selectedGradeId = gradeSelect.value;
            const grade = allGrades.find(g => g.gradeId === selectedGradeId);
            
            if (grade && grade.classes && grade.classes.length > 0) {
                classSelect.innerHTML = '<option value="">选择班级</option>' + 
                    grade.classes.map(c => `<option value="${c.className}">${c.className}</option>`).join('');
            } else {
                classSelect.innerHTML = '<option value="">该年级暂无班级</option>';
            }
        }
        
        function addClassIdentity() {
            const gradeSelect = document.getElementById('classGradeSelect');
            const classSelect = document.getElementById('classSelect');
            
            const gradeId = gradeSelect.value;
            const className = classSelect.value;
            
            if (!gradeId) {
                alert('请选择年级');
                return;
            }
            
            if (!className) {
                alert('请选择班级');
                return;
            }
            
            const grade = allGrades.find(g => g.gradeId === gradeId);
            const gradeName = grade ? grade.gradeName : '';
            
            const fullClassName = `${gradeName}${className}`;
            
            if (window.tempIdentities.some(id => id.type === 'class' && id.value === fullClassName)) {
                alert('该班主任身份已存在');
                return;
            }
            
            window.tempIdentities.push({ 
                type: 'class', 
                value: fullClassName, 
                label: `${fullClassName}班主任`
            });
            renderIdentityList();
        }
        
        function addSubjectIdentity() {
            const gradeSelect = document.getElementById('subjectGradeSelect');
            const classSelect = document.getElementById('subjectClassSelect');
            const subjectSelect = document.getElementById('subjectSelect');
            
            const gradeId = gradeSelect.value;
            const className = classSelect.value;
            const subject = subjectSelect.value;
            
            if (!gradeId) {
                alert('请选择年级');
                return;
            }
            
            if (!className) {
                alert('请选择班级');
                return;
            }
            
            if (!subject) {
                alert('请选择科目');
                return;
            }
            
            const grade = allGrades.find(g => g.gradeId === gradeId);
            const gradeName = grade ? grade.gradeName : '';
            
            const fullSubjectIdentity = `${gradeName}${className}${subject}`;
            const label = `${gradeName}${className}${subject}教师`;
            
            if (window.tempIdentities.some(id => id.type === 'subject' && id.value === fullSubjectIdentity)) {
                alert('该任课教师身份已存在');
                return;
            }
            
            window.tempIdentities.push({ 
                type: 'subject', 
                value: fullSubjectIdentity, 
                label: label
            });
            renderIdentityList();
        }
        
        function removeIdentity(index) {
            window.tempIdentities.splice(index, 1);
            renderIdentityList();
        }
        
        function renderIdentityList() {
            const listContainer = document.getElementById('identityList');
            
            if (window.tempIdentities.length === 0) {
                listContainer.innerHTML = '<p style="color: #999;">暂无身份</p>';
            } else {
                listContainer.innerHTML = window.tempIdentities.map((id, index) => `
                    <div class="identity-item">
                        <span class="identity-text">${id.label}</span>
                        <button class="btn-remove-identity" data-act="removeIdentity" data-a="${esc(JSON.stringify([index]))}">移除</button>
                    </div>
                `).join('');
            }
        }
        
        function closeModal() {
            const modal = document.querySelector('.modal-overlay');
            if (modal) modal.remove();
        }
        
        async function saveTeacherIdentities(teacherId) {
            const classTeacherOf = window.tempIdentities.filter(id => id.type === 'class').map(id => id.value);
            const subjectTeacherOf = window.tempIdentities.filter(id => id.type === 'subject').map(id => id.value);
            
            try {
                const token = getToken();
                const response = await fetch(`${API_BASE}/admin/teachers/${teacherId}/identities`, {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': 'Bearer ' + token
                    },
                    body: JSON.stringify({
                        classTeacherOf,
                        subjectTeacherOf
                    })
                });
                
                const data = await response.json();
                
                if (response.ok) {
                    closeModal();
                    loadTeacherUsers();
                    loadGrades();
                    alert('设置成功');
                } else {
                    alert(data.error || '设置失败');
                }
            } catch (error) {
                console.error('保存失败:', error);
                alert('网络错误');
            }
        }
        
        // ============ 年级管理 ============
        async function loadGrades() {
            const gradeGrid = document.getElementById('gradeGrid');
            gradeGrid.innerHTML = '<div class="loading">加载中...</div>';
            
            try {
                await loadAllGradesData();
                await loadAllTeachersData();
                
                const grades = allGrades;
                const teachers = allTeachers;
                
                if (grades.length === 0) {
                    gradeGrid.innerHTML = '<div class="empty-state">暂无年级，请添加</div>';
                } else {
                    gradeGrid.innerHTML = grades.map(grade => `
                        <div class="grade-card">
                            <div class="grade-card-header">
                                <span class="grade-name">${grade.gradeName}</span>
                                <button class="btn-delete-grade" data-act="deleteGrade" data-a="${esc(JSON.stringify([`${grade.gradeId}`]))}">删除</button>
                            </div>
                            <div class="class-list">
                                ${grade.classes && grade.classes.length > 0 ? 
                                    grade.classes.map(cls => {
                                        const fullClassName = `${grade.gradeName}${cls.className}`;
                                        const classTeacher = teachers.find(t => 
                                            t.classTeacherOf && t.classTeacherOf.includes(fullClassName)
                                        );
                                        const teacherName = classTeacher ? classTeacher.realName : '';
                                        
                                        return `
                                            <div class="class-item">
                                                <div class="class-info">
                                                    <div class="class-name-row">
                                                        <span class="class-name">${cls.className}</span>
                                                        <span class="class-student-count">${cls.studentCount || 0} 人</span>
                                                    </div>
                                                    ${teacherName ? 
                                                        `<div class="class-teacher-info">班主任：<span class="class-teacher-name">${teacherName}</span></div>` 
                                                        : '<div class="class-teacher-info" style="color:#ccc;">未设置班主任</div>'
                                                    }
                                                </div>
                                                <button class="btn-delete-class" data-act="deleteClass" data-a="${esc(JSON.stringify([`${grade.gradeId}`, `${cls.className}`]))}">删除</button>
                                            </div>
                                        `;
                                    }).join('') 
                                    : '<div class="no-classes">暂无班级</div>'
                                }
                            </div>
                            <div class="class-add-form">
                                <input type="text" id="classInput_${grade.gradeId}" placeholder="输入班级名称" data-act="__enter" data-a="${esc(JSON.stringify(["addClass", `${grade.gradeId}`]))}">
                                <button class="btn-add-class" data-act="addClass" data-a="${esc(JSON.stringify([`${grade.gradeId}`]))}">➕ 添加</button>
                            </div>
                        </div>
                    `).join('');
                }
            } catch (error) {
                console.error('加载年级失败:', error);
                gradeGrid.innerHTML = '<div class="empty-state">加载失败</div>';
            }
        }
        
        async function addGrade() {
            const gradeName = document.getElementById('gradeNameInput').value.trim();
            if (!gradeName) { alert('请输入年级名称'); return; }
            
            try {
                const token = getToken();
                const response = await fetch(API_BASE + '/admin/grades', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': 'Bearer ' + token
                    },
                    body: JSON.stringify({ gradeName })
                });
                
                if (response.ok) {
                    document.getElementById('gradeNameInput').value = '';
                    await loadAllGradesData();
                    await Promise.all([loadGrades(), loadStats()]);
                }
            } catch (error) {
                alert('网络错误');
            }
        }
        
        async function addClass(gradeId) {
            const input = document.getElementById(`classInput_${gradeId}`);
            const className = input.value.trim();
            if (!className) { alert('请输入班级名称'); return; }
            
            try {
                const token = getToken();
                const response = await fetch(API_BASE + '/admin/classes', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': 'Bearer ' + token
                    },
                    body: JSON.stringify({ gradeId, className })
                });
                
                if (response.ok) {
                    await loadAllGradesData();
                    await Promise.all([loadGrades(), loadStats()]);
                }
            } catch (error) {
                alert('网络错误');
            }
        }
        
        async function deleteClass(gradeId, className) {
            if (!confirm(`确定要删除班级"${className}"吗？`)) return;
            
            try {
                const token = getToken();
                const response = await fetch(`${API_BASE}/admin/classes`, {
                    method: 'DELETE',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': 'Bearer ' + token
                    },
                    body: JSON.stringify({ gradeId, className })
                });
                
                if (response.ok) {
                    await loadAllGradesData();
                    await Promise.all([loadGrades(), loadStats()]);
                }
            } catch (error) {
                alert('网络错误');
            }
        }
        
        async function deleteGrade(gradeId) {
            if (!confirm('确定要删除这个年级吗？')) return;
            
            try {
                const token = getToken();
                const response = await fetch(`${API_BASE}/admin/grades/${gradeId}`, {
                    method: 'DELETE',
                    headers: { 'Authorization': 'Bearer ' + token }
                });
                
                if (response.ok) {
                    await loadAllGradesData();
                    await Promise.all([loadGrades(), loadStats()]);
                }
            } catch (error) {
                alert('网络错误');
            }
        }
        
        // ============ 邀请码管理 ============
        async function loadAllInviteCodes() {
            await Promise.all([loadStudentInviteCodes(), loadParentInviteCodes(), loadTeacherInviteCode()]);
        }
        
        async function loadStudentInviteCodes() {
            const tbody = document.getElementById('studentInviteList');
            tbody.innerHTML = '<tr><td colspan="5" class="loading">加载中...</td></tr>';
            
            try {
                const token = getToken();
                const gradesResponse = await fetch(API_BASE + '/admin/grades', {
                    headers: { 'Authorization': 'Bearer ' + token }
                });
                const codesResponse = await fetch(API_BASE + '/admin/invite-codes?type=class', {
                    headers: { 'Authorization': 'Bearer ' + token }
                });
                
                if (gradesResponse.ok && codesResponse.ok) {
                    const grades = await gradesResponse.json();
                    const codes = await codesResponse.json();
                    
                    const classList = [];
                    for (const grade of grades) {
                        if (grade.classes) {
                            for (const cls of grade.classes) {
                                // 筛选角色为学生（原有逻辑不变）
                                const code = codes.find(c => c.gradeId === grade.gradeId && c.target === cls.className && c.role === 'student');
                                classList.push({
                                    gradeId: grade.gradeId,
                                    gradeName: grade.gradeName,
                                    className: cls.className,
                                    inviteCode: code ? code.code : null,
                                    status: code ? code.status : 'none'
                                });
                            }
                        }
                    }
                    
                    if (classList.length === 0) {
                        tbody.innerHTML = '<tr><td colspan="5" class="empty-state">暂无班级，请先在年级管理中添加</td></tr>';
                    } else {
                        tbody.innerHTML = classList.map(item => `
                            <tr>
                                <td>${item.gradeName}</td>
                                <td>${item.className}</td>
                                <td>${item.inviteCode ? `<span class="invite-code-display">${item.inviteCode}</span>` : '<span style="color:#999;">未生成</span>'}</td>
                                <td>${item.inviteCode ? `<span class="invite-status ${item.status === 'unused' ? 'status-unused' : 'status-used'}">${item.status === 'unused' ? '未使用' : '已使用'}</span>` : '<span style="color:#999;">-</span>'}</td>
                                <td>
                                    ${item.inviteCode ? `
                                        <button class="btn btn-refresh" data-act="refreshStudentCode" data-a="${esc(JSON.stringify([`${item.gradeId}`, `${item.className}`]))}">刷新</button>
                                        <button class="btn btn-copy" data-act="copyInviteCode" data-a="${esc(JSON.stringify([`${item.inviteCode}`]))}">复制</button>
                                    ` : `
                                        <button class="btn btn-generate" data-act="generateStudentCode" data-a="${esc(JSON.stringify([`${item.gradeId}`, `${item.className}`]))}">生成</button>
                                    `}
                                </td>
                            </tr>
                        `).join('');
                    }
                }
            } catch (error) {
                console.error('加载学生邀请码失败:', error);
                tbody.innerHTML = '<tr><td colspan="5" class="empty-state">加载失败</td></tr>';
            }
        }
        
        // ============ 家长邀请码 ============
        async function loadParentInviteCodes() {
            const tbody = document.getElementById('parentInviteList');
            tbody.innerHTML = '<tr><td colspan="5" class="loading">加载中...</td></tr>';
            
            try {
                const token = getToken();
                const gradesResponse = await fetch(API_BASE + '/admin/grades', {
                    headers: { 'Authorization': 'Bearer ' + token }
                });
                const codesResponse = await fetch(API_BASE + '/admin/invite-codes?type=class', {
                    headers: { 'Authorization': 'Bearer ' + token }
                });
                
                if (gradesResponse.ok && codesResponse.ok) {
                    const grades = await gradesResponse.json();
                    const codes = await codesResponse.json();
                    
                    const classList = [];
                    for (const grade of grades) {
                        if (grade.classes) {
                            for (const cls of grade.classes) {
                                // 筛选角色为家长
                                const code = codes.find(c => c.gradeId === grade.gradeId && c.target === cls.className && c.role === 'parent');
                                classList.push({
                                    gradeId: grade.gradeId,
                                    gradeName: grade.gradeName,
                                    className: cls.className,
                                    inviteCode: code ? code.code : null,
                                    status: code ? code.status : 'none'
                                });
                            }
                        }
                    }
                    
                    if (classList.length === 0) {
                        tbody.innerHTML = '<tr><td colspan="5" class="empty-state">暂无班级，请先在年级管理中添加</td></tr>';
                    } else {
                        tbody.innerHTML = classList.map(item => `
                            <tr>
                                <td>${item.gradeName}</td>
                                <td>${item.className}</td>
                                <td>${item.inviteCode ? `<span class="invite-code-display">${item.inviteCode}</span>` : '<span style="color:#999;">未生成</span>'}</td>
                                <td>${item.inviteCode ? `<span class="invite-status ${item.status === 'unused' ? 'status-unused' : 'status-used'}">${item.status === 'unused' ? '未使用' : '已使用'}</span>` : '<span style="color:#999;">-</span>'}</td>
                                <td>
                                    ${item.inviteCode ? `
                                        <button class="btn btn-refresh" data-act="refreshParentCode" data-a="${esc(JSON.stringify([`${item.gradeId}`, `${item.className}`]))}">刷新</button>
                                        <button class="btn btn-copy" data-act="copyInviteCode" data-a="${esc(JSON.stringify([`${item.inviteCode}`]))}">复制</button>
                                    ` : `
                                        <button class="btn btn-generate" data-act="generateParentCode" data-a="${esc(JSON.stringify([`${item.gradeId}`, `${item.className}`]))}">生成</button>
                                    `}
                                </td>
                            </tr>
                        `).join('');
                    }
                }
            } catch (error) {
                console.error('加载家长邀请码失败:', error);
                tbody.innerHTML = '<tr><td colspan="5" class="empty-state">加载失败</td></tr>';
            }
        }
        
        async function generateParentCode(gradeId, className) {
            const code = generateInviteCode();
            try {
                const token = getToken();
                const response = await fetch(API_BASE + '/admin/invite-codes', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': 'Bearer ' + token
                    },
                    body: JSON.stringify({ type: 'class', target: className, gradeId, role: 'parent', codes: [code] })
                });
                if (response.ok) await loadParentInviteCodes();
            } catch (error) {
                alert('生成失败');
            }
        }
        
        async function refreshParentCode(gradeId, className) {
            if (!confirm('确定要刷新这个家长邀请码吗？')) return;
            try {
                const token = getToken();
                // 删除原有家长邀请码
                await fetch(`${API_BASE}/admin/invite-codes/class/${gradeId}/${className}?role=parent`, {
                    method: 'DELETE',
                    headers: { 'Authorization': 'Bearer ' + token }
                });
                await generateParentCode(gradeId, className);
            } catch (error) {
                alert('刷新失败');
            }
        }
        
        async function generateAllParentInviteCodes() {
            if (!confirm('确定要为所有未生成家长邀请码的班级生成邀请码吗？')) return;
            try {
                const token = getToken();
                const gradesResponse = await fetch(API_BASE + '/admin/grades', {
                    headers: { 'Authorization': 'Bearer ' + token }
                });
                const codesResponse = await fetch(API_BASE + '/admin/invite-codes?type=class', {
                    headers: { 'Authorization': 'Bearer ' + token }
                });
                
                if (gradesResponse.ok && codesResponse.ok) {
                    const grades = await gradesResponse.json();
                    const existingCodes = await codesResponse.json();
                    
                    for (const grade of grades) {
                        if (grade.classes) {
                            for (const cls of grade.classes) {
                                // 检查是否已存在家长邀请码
                                const hasCode = existingCodes.some(c => c.gradeId === grade.gradeId && c.target === cls.className && c.role === 'parent');
                                if (!hasCode) {
                                    const code = generateInviteCode();
                                    await fetch(API_BASE + '/admin/invite-codes', {
                                        method: 'POST',
                                        headers: {
                                            'Content-Type': 'application/json',
                                            'Authorization': 'Bearer ' + token
                                        },
                                        body: JSON.stringify({ type: 'class', target: cls.className, gradeId: grade.gradeId, role: 'parent', codes: [code] })
                                    });
                                }
                            }
                        }
                    }
                    await loadParentInviteCodes();
                    alert('已为所有班级生成家长邀请码！');
                }
            } catch (error) {
                alert('生成失败');
            }
        }
        
        // ============ 教师邀请码 ============
        async function loadTeacherInviteCode() {
            const tbody = document.getElementById('teacherInviteList');
            tbody.innerHTML = '<tr><td colspan="3" class="loading">加载中...</td></tr>';
            
            try {
                const token = getToken();
                const response = await fetch(API_BASE + '/admin/invite-codes?type=teacher', {
                    headers: { 'Authorization': 'Bearer ' + token }
                });
                
                if (response.ok) {
                    const codes = await response.json();
                    if (codes.length === 0) {
                        tbody.innerHTML = '<tr><td colspan="3" class="empty-state">暂无教师邀请码</td></tr>';
                    } else {
                        tbody.innerHTML = codes.map(code => `
                            <tr>
                                <td><span class="invite-code-display">${code.code}</span></td>
                                <td>${code.usedCount || 0} 次</td>
                                <td>
                                    <button class="btn btn-refresh" data-act="generateTeacherInviteCode" data-a="${esc(JSON.stringify([]))}">刷新</button>
                                    <button class="btn btn-copy" data-act="copyInviteCode" data-a="${esc(JSON.stringify([`${code.code}`]))}">复制</button>
                                </td>
                            </tr>
                        `).join('');
                    }
                }
            } catch (error) {
                console.error('加载教师邀请码失败:', error);
                tbody.innerHTML = '<tr><td colspan="3" class="empty-state">加载失败</td></tr>';
            }
        }
        
        async function generateStudentCode(gradeId, className) {
            const code = generateInviteCode();
            try {
                const token = getToken();
                const response = await fetch(API_BASE + '/admin/invite-codes', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': 'Bearer ' + token
                    },
                    body: JSON.stringify({ type: 'class', target: className, gradeId, role: 'student', codes: [code] })
                });
                if (response.ok) await loadStudentInviteCodes();
            } catch (error) {
                alert('生成失败');
            }
        }
        
        async function refreshStudentCode(gradeId, className) {
            if (!confirm('确定要刷新这个邀请码吗？')) return;
            try {
                const token = getToken();
                await fetch(`${API_BASE}/admin/invite-codes/class/${gradeId}/${className}?role=student`, {
                    method: 'DELETE',
                    headers: { 'Authorization': 'Bearer ' + token }
                });
                await generateStudentCode(gradeId, className);
            } catch (error) {
                alert('刷新失败');
            }
        }
        
        async function generateAllStudentInviteCodes() {
            if (!confirm('确定要为所有未生成邀请码的班级生成邀请码吗？')) return;
            try {
                const token = getToken();
                const gradesResponse = await fetch(API_BASE + '/admin/grades', {
                    headers: { 'Authorization': 'Bearer ' + token }
                });
                const codesResponse = await fetch(API_BASE + '/admin/invite-codes?type=class', {
                    headers: { 'Authorization': 'Bearer ' + token }
                });
                
                if (gradesResponse.ok && codesResponse.ok) {
                    const grades = await gradesResponse.json();
                    const existingCodes = await codesResponse.json();
                    
                    for (const grade of grades) {
                        if (grade.classes) {
                            for (const cls of grade.classes) {
                                const hasCode = existingCodes.some(c => c.gradeId === grade.gradeId && c.target === cls.className && c.role === 'student');
                                if (!hasCode) {
                                    const code = generateInviteCode();
                                    await fetch(API_BASE + '/admin/invite-codes', {
                                        method: 'POST',
                                        headers: {
                                            'Content-Type': 'application/json',
                                            'Authorization': 'Bearer ' + token
                                        },
                                        body: JSON.stringify({ type: 'class', target: cls.className, gradeId: grade.gradeId, role: 'student', codes: [code] })
                                    });
                                }
                            }
                        }
                    }
                    await loadStudentInviteCodes();
                    alert('已为所有班级生成学生邀请码！');
                }
            } catch (error) {
                alert('生成失败');
            }
        }
        
        async function generateTeacherInviteCode() {
            if (!confirm('确定要刷新教师邀请码吗？')) return;
            try {
                const token = getToken();
                await fetch(`${API_BASE}/admin/invite-codes/teacher`, {
                    method: 'DELETE',
                    headers: { 'Authorization': 'Bearer ' + token }
                });
                const code = generateInviteCode();
                await fetch(API_BASE + '/admin/invite-codes', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': 'Bearer ' + token
                    },
                    body: JSON.stringify({ type: 'teacher', target: 'all', role: 'teacher', codes: [code] })
                });
                await loadTeacherInviteCode();
            } catch (error) {
                alert('刷新失败');
            }
        }
        
        function copyInviteCode(code) {
            navigator.clipboard.writeText(code).then(() => {
                alert('邀请码已复制：' + code);
            });
        }
        
        async function toggleUser(userId) {
            if (!confirm('确定要切换用户状态吗？')) return;
            try {
                const token = getToken();
                await fetch(`${API_BASE}/admin/users/${userId}/toggle`, {
                    method: 'PUT',
                    headers: { 'Authorization': 'Bearer ' + token }
                });
                loadStats();
                if (currentUserType === 'student') loadStudentUsers();
                else if (currentUserType === 'teacher') loadTeacherUsers();
                else if (currentUserType === 'parent') loadParentUsers();
            } catch (error) {
                alert('操作失败');
            }
        }
        
        async function deleteUser(userId) {
            if (!confirm('确定要删除用户吗？')) return;
            try {
                const token = getToken();
                await fetch(`${API_BASE}/admin/users/${userId}`, {
                    method: 'DELETE',
                    headers: { 'Authorization': 'Bearer ' + token }
                });
                loadStats();
                if (currentUserType === 'student') loadStudentUsers();
                else if (currentUserType === 'teacher') loadTeacherUsers();
                else if (currentUserType === 'parent') loadParentUsers();
            } catch (error) {
                alert('删除失败');
            }
        }
        
        async function init() {
            const user = await requireRole('admin');
            if (!user) return;
            document.getElementById('userName').textContent = user.realName || '管理员';
            loadStats();
            Promise.all([loadAllGradesData(), loadAllTeachersData()]).then(() => {
                showUserTab('student');
            });
        }
        
        init();
