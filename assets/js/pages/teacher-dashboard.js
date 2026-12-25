        
        let currentClass = '';
        let allStudents = [];
        let rosterStudents = [];
        let filteredRosterStudents = [];
        let scheduleData = [];
        let currentScheduleName = '';
        let allSchedules = {};
        let editingStudentId = null;
        let activeFilters = {};
        let committeeRosterData = [];
        let pointsDetailsData = [];
        
        let pointsDateState = { year: 2026, month: 9, day: 1 };
        let editingDateType = null;
        
        let batchDateState = { year: 2026, month: 9, day: 1 };
        let batchEditingDateType = null;

        // 成绩分析全局变量
        let currentExamList = [];
        let currentExamData = [];
        let currentTrendData = [];
        
        const gradeMap = { 
            '一': '01', '二': '02', '三': '03', '四': '04', '五': '05', '六': '06', '七': '07', '八': '08', '九': '09', 
            '初一': '07', '初二': '08', '初三': '09', '高一': '10', '高二': '11', '高三': '12',
            '701': '25', '702': '25', '703': '25', '704': '25', 
            '801': '24', '802': '24', '803': '24', '804': '24',
            '901': '24', '902': '24', '903': '24', '904': '24'
        };
        
        const semesterWeeks = [
            { week: 1, label: '第一周', start: '09-01', end: '09-05' },
            { week: 2, label: '第二周', start: '09-08', end: '09-17' },
            { week: 3, label: '第三周', start: '09-21', end: '09-30' },
            { week: 4, label: '第四周', start: '10-08', end: '10-16' },
            { week: 5, label: '第五周', start: '10-19', end: '10-29' },
            { week: 6, label: '第六周', start: '11-02', end: '11-12' },
            { week: 7, label: '第七周', start: '11-16', end: '11-26' },
            { week: 8, label: '第八周', start: '11-30', end: '12-09' },
            { week: 9, label: '第九周', start: '12-14', end: '12-24' },
            { week: 10, label: '第十周', start: '12-28', end: '01-07' },
            { week: 11, label: '第十一周', start: '01-12', end: '01-31' } 
        ];
        
        function getWeekByDate(dateStr) {
            if (!dateStr) return '-';
            const parts = dateStr.split('-');
            if (parts.length < 3) return '-';
            const month = parseInt(parts[1]);
            const day = parseInt(parts[2]);
            for (const w of semesterWeeks) {
                const [sm, sd] = w.start.split('-').map(Number);
                const [em, ed] = w.end.split('-').map(Number);
                if (sm <= em) {
                    if (month === sm && day >= sd && month === em && day <= ed) return w.label;
                    if (month > sm && month < em) return w.label;
                    if (month === sm && day >= sd && month < em) return w.label;
                    if (month === em && day <= ed && month > sm) return w.label;
                } else {
                    if (month === sm && day >= sd) return w.label;
                    if (month === em && day <= ed) return w.label;
                }
            }
            return '未分周';
        }
        
        const studentFields = [
            { key: 'studentId', label: '学号', width: 'width-medium' }, { key: 'name', label: '姓名', width: 'width-short' },
            { key: 'gender', label: '性别', width: 'width-short' }, { key: 'ethnicity', label: '民族', width: 'width-short' },
            { key: 'idCard', label: '身份证号码', width: 'width-long' }, { key: 'birthday', label: '生日', width: 'width-medium' },
            { key: 'birthdayType', label: '生日类型', width: 'width-short' }, { key: 'householdType', label: '户口性质', width: 'width-short' },
            { key: 'currentAddress', label: '现住址', width: 'width-xlong' }, { key: 'householdAddress', label: '户籍所在地', width: 'width-xlong' },
            { key: 'isLeftBehind', label: '农村留守儿童', width: 'width-medium' }, { key: 'isOrphan', label: '孤儿/事实无人抚养', width: 'width-medium' },
            { key: 'isOnlyChild', label: '独生子女', width: 'width-short' }, { key: 'isMartyrChild', label: '烈士/优抚对象子女', width: 'width-medium' },
            { key: 'disabilityType', label: '残疾类型及等级', width: 'width-medium' }, { key: 'politicalStatus', label: '政治面貌', width: 'width-short' },
            { key: 'joinTeamDate', label: '入队时间', width: 'width-medium' }, { key: 'joinLeagueDate', label: '入团时间', width: 'width-medium' },
            { key: 'joinPartyDate', label: '入党时间', width: 'width-medium' }, { key: 'teamPosition', label: '团/队内职务', width: 'width-medium' },
            { key: 'enrollmentYear', label: '入学年份', width: 'width-short' }, { key: 'subsidyStatus', label: '资助情况', width: 'width-long' },
            { key: 'transportMode', label: '上下学交通方式', width: 'width-short' }, { key: 'firstContactName', label: '第一联系人姓名', width: 'width-medium' },
            { key: 'firstContactPhone', label: '第一联系人电话', width: 'width-medium' }, { key: 'firstContactIdCard', label: '第一联系人身份证', width: 'width-long' },
            { key: 'secondContactName', label: '第二联系人姓名', width: 'width-medium' }, { key: 'secondContactPhone', label: '第二联系人电话', width: 'width-medium' },
            { key: 'secondContactIdCard', label: '第二联系人身份证', width: 'width-long' }, { key: 'emergencyContact', label: '紧急备用联系人', width: 'width-long' },
            { key: 'homeAddress', label: '家庭详细住址', width: 'width-xlong' }, { key: 'isBoarding', label: '是否住校', width: 'width-short' },
            { key: 'bloodType', label: '血型', width: 'width-short' }, { key: 'majorDisease', label: '重大疾病史', width: 'width-long' },
            { key: 'allergyHistory', label: '药物/食物过敏史', width: 'width-long' }, { key: 'specialConstitution', label: '特殊体质/禁忌', width: 'width-long' },
            { key: 'transportDetail', label: '上下学方式及接送人', width: 'width-xlong' }, { key: 'medicationInfo', label: '在校服药情况', width: 'width-long' },
            { key: 'psychologicalLevel', label: '心理预警等级', width: 'width-short' }
        ];
        
        const committeePositions = [
            { category: '第一类：主要班委（8个）', points: 2, positions: [
                { name: '班长', alias: '班主任助理', duty: '统筹全局，记录班级日志，老师不在时协调各委员。' },
                { name: '副班长', alias: '纪律督导', duty: '主抓课间、自习、路队纪律，负责"静"的文化。' },
                { name: '学习委员', alias: '', duty: '汇总各科作业情况，组织早读领读，对接课代表。' },
                { name: '卫生委员', alias: '劳动部长', duty: '安排值日表，检查卫生死角，对接学校卫生评比。' },
                { name: '体育委员', alias: '领操员', duty: '整队、带操、组织体育课集合，运动会报名。' },
                { name: '文艺委员', alias: '文娱总监', duty: '负责班级文化布置、黑板报、节日联欢节目编排。' },
                { name: '生活委员', alias: '后勤总管', duty: '管理班费、发放牛奶点心、关注同学吃没吃饱、桌椅损坏报修。' },
                { name: '心理委员', alias: '暖心大使', duty: '男女生各一个，观察同学情绪，填写"晴雨表"，发现异常悄悄报告老师。' }
            ]},
            { category: '第二类：学科专业岗（12个）', points: 1, positions: [
                { name: '语文课代表', alias: '诵读领航员', duty: '' }, { name: '数学课代表', alias: '逻辑先锋', duty: '' },
                { name: '英语课代表', alias: '外交官', duty: '' }, { name: '科学课代表', alias: '实验员', duty: '负责科学课器材的准备和整理。' },
                { name: '道德与法治课代表', alias: '文明观察员', duty: '' }, { name: '音乐课代表', alias: '金嗓子领唱', duty: '' },
                { name: '美术课代表', alias: '色彩总监', duty: '' }, { name: '信息技术课代表', alias: '机房管理员', duty: '负责开关电脑、收发鞋套。' },
                { name: '书法课代表', alias: '墨香督导', duty: '' }, { name: '劳动/综合实践课代表', alias: '工具管家', duty: '' },
                { name: '校本/地方课程课代表', alias: '资料收发员', duty: '' }, { name: '阅读课代表', alias: '图书银行行长', duty: '' }
            ]},
            { category: '第三类：日常事务服务岗（20个）', points: 1, positions: [
                { name: '门窗管理员', alias: '光明使者/安全哨兵', duty: '负责开关灯、关窗锁门。' },
                { name: '电教设备管理员', alias: '电脑小管家', duty: '负责开关投影仪、电脑，提醒老师及时关闭。' },
                { name: '空调/风扇管理员', alias: '温度调控师', duty: '控制温度，节能环保。' },
                { name: '饮水机管理员', alias: '水长', duty: '负责接水、断电、保持饮水机清洁。' },
                { name: '绿植养护员', alias: '护花使者', duty: '浇花、摘黄叶、观察植物生长。' },
                { name: '图书角管理员', alias: '图书银行行长', duty: '负责借阅登记、修补图书、摆放整齐。' },
                { name: '讲台整理员', alias: '讲桌美容师', duty: '每节课后擦讲台，把粉笔盒、教具摆整齐。' },
                { name: '黑板保洁员', alias: '黑板美容师', duty: '每节课间擦黑板，负责黑板槽粉笔灰清理。' },
                { name: '粉笔管理员', alias: '粉笔司令', duty: '领取粉笔，管理彩色粉笔的使用。' },
                { name: '桌椅摆放员', alias: '直线规划师', duty: '每节课后或放学时提醒并检查桌椅是否对齐地砖线。' },
                { name: '窗帘管理员', alias: '光线调节师', duty: '根据强光、投影需求调节窗帘。' },
                { name: '失物招领员', alias: '失物招领处处长', duty: '保管捡到的铅笔、橡皮，帮助同学找回失物。' },
                { name: '雨具管理员', alias: '雨天向导', duty: '下雨天提醒大家把伞放桶里、叠好雨衣，避免滴水。' },
                { name: '安全监督员', alias: '楼道巡查员', duty: '课间在教室门口和走廊提醒同学不追逐打闹。' },
                { name: '眼保健操检查员', alias: '护眼小卫士', duty: '督促大家闭眼、穴位按准。' },
                { name: '红领巾/校服检查员', alias: '形象顾问', duty: '早上到校检查红领巾佩戴、校服拉链。' },
                { name: '体温登记员', alias: '健康小护士', duty: '晨午检帮老师测体温、发消毒液。' },
                { name: '用餐管理员', alias: '光盘监督员', duty: '管好打饭排队、检查桌面清理、倡导光盘。' },
                { name: '午休管理员', alias: '静音守护者', duty: '管好午休纪律，拉窗帘，营造安静环境。' },
                { name: '路队旗手', alias: '领航员', duty: '举班牌，带领放学路队喊口号。' }
            ]},
            { category: '第四类：特色创意岗（10个）', points: 1, positions: [
                { name: '班级摄影师', alias: '时光记录师', duty: '有相机或手机拍照任务时，负责抓拍班级活动、好人好事。' },
                { name: '班级小记者', alias: '通讯员', duty: '负责写班级新闻稿投给学校广播站、公众号。' },
                { name: '班级小法官', alias: '矛盾调解员', duty: '同学发生小摩擦时，负责初步调解，引导双方道歉。' },
                { name: '节能督察员', alias: '环保卫士', duty: '负责检查课间操、体育课教室是否关灯、关投影。' },
                { name: '垃圾分类督导员', alias: '环保局长', duty: '站在垃圾桶旁指导可回收/不可回收/厨余分类。' },
                { name: '卫生角管理员', alias: '洁具摆放师', duty: '拖把挂整齐、扫把朝一个方向、垃圾桶套袋。' },
                { name: '板报设计师', alias: '美编', duty: '主导黑板报构图、插画、美术字。' },
                { name: '班会主持人', alias: '金牌司仪', duty: '轮流主持每周班会，负责写串词。' },
                { name: '班级银行行长', alias: '积分管家', duty: '负责统计全班同学的积分币、盖章数、小红花，每周五兑换奖品。' },
                { name: '"小老师"帮帮团团长', alias: '互助社社长', duty: '负责安排学优生结对帮扶学困生，记录帮扶进度。' }
            ]}
        ];
        
        const defaultPeriodTimes = [
            { period: 1, periodLabel: '第1节', timeSlot: '早上', startTime: '07:30', endTime: '08:15' },
            { period: 2, periodLabel: '第2节', timeSlot: '早上', startTime: '08:25', endTime: '09:10' },
            { period: 3, periodLabel: '第3节', timeSlot: '上午', startTime: '09:30', endTime: '10:15' },
            { period: 4, periodLabel: '第4节', timeSlot: '上午', startTime: '10:25', endTime: '11:10' },
            { period: 5, periodLabel: '第5节', timeSlot: '下午', startTime: '14:00', endTime: '14:45' },
            { period: 6, periodLabel: '第6节', timeSlot: '下午', startTime: '14:55', endTime: '15:40' },
            { period: 7, periodLabel: '第7节', timeSlot: '晚上', startTime: '19:00', endTime: '19:45' },
            { period: 8, periodLabel: '第8节', timeSlot: '晚上', startTime: '19:55', endTime: '20:40' }
        ];
        
        const weekDays = ['周一', '周二', '周三', '周四', '周五', '周六', '周七', '周八', '周九', '周十'];
        const timeSlots = ['早上', '上午', '下午', '晚上'];
        
        function goHome() { document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active')); document.getElementById('mainContent').innerHTML = '<div id="module-schedule-main"></div>'; loadMainSchedule(); }
        function toggleGroup(h) { const s = h.nextElementSibling; const a = h.querySelector('.arrow'); if (s.classList.contains('open')) { s.classList.remove('open'); a.classList.remove('open'); } else { document.querySelectorAll('.nav-submenu.open').forEach(m => { if (m !== s) { m.classList.remove('open'); const oa = m.previousElementSibling.querySelector('.arrow'); if (oa) oa.classList.remove('open'); } }); s.classList.add('open'); a.classList.add('open'); } }
        function getTeacherClasses() { const u = getUser(); const c = []; if (u.classTeacherOf) u.classTeacherOf.forEach(x => c.push(x)); if (u.subjectTeacherOf) u.subjectTeacherOf.forEach(s => { const m = s.match(/^(.+?)(语文|数学|英语|物理|化学|生物|历史|地理|政治|体育|音乐|美术|信息技术|科学|道德与法治|劳动)/); if (m && m[1] && !c.includes(m[1])) c.push(m[1]); }); if (c.length === 0 && u.className) c.push(u.className); return c; }
        async function loadClassSelector() { const sel = document.getElementById('classSelect'); const classes = getTeacherClasses(); let o = '<option value="">请选择班级</option>'; classes.forEach(c => o += `<option value="${c}">${c}</option>`); sel.innerHTML = o; if (classes.length > 0) { sel.value = classes[0]; currentClass = classes[0]; await syncClassDataFromCloud(currentClass); loadAllSchedules(); await loadRosterStudents(); loadCommitteeRosterData(); await loadPointsDetailsData(); loadMainSchedule(); } }
        async function changeCurrentClass() { currentClass = document.getElementById('classSelect').value; activeFilters = {}; await syncClassDataFromCloud(currentClass); loadAllSchedules(); await loadRosterStudents(); loadCommitteeRosterData(); await loadPointsDetailsData(); loadMainSchedule(); }
        // 本地缓存不再做“加密”：旧版密钥写死在前端（且云端本来就是明文），属于混淆而非加密，已移除 crypto-js。
        // 旧数据（AES 密文）解密失败会返回 null，随后由云端权威数据覆盖本地缓存。
        function encryptData(d) { return JSON.stringify(d); }
        function decryptData(e) { try { return JSON.parse(e); } catch { return null; } }

        // ==================== 班级数据云端同步（修复 localStorage 单点风险） ====================
        // 后端仅开放 /data/roster 与 /data/points 两个白名单 key，且 /data/points 是按 className
        // 存取数组的通用接口。这里使用一个保留 className 作为“系统数据区”，把课表、班委数据
        // 存到服务端；localStorage 降级为离线缓存，云端数据优先，并自动迁移历史本地数据。
        const CLOUD_STORE_CLASS = '__sys_class_store__';
        let cloudStoreCache = [];
        const cloudPending = new Map();
        let cloudFlushTimer = null;
        let cloudFlushing = false;
        let cloudRetryCount = 0;
        const CLOUD_MAX_RETRY = 3;

        function cloudFetch(url, options) {
            const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
            const timer = ctrl ? setTimeout(() => ctrl.abort(), 8000) : null;
            const opts = Object.assign({}, options, ctrl ? { signal: ctrl.signal } : {});
            return fetch(url, opts).finally(() => { if (timer) clearTimeout(timer); });
        }
        function cloudAuthHeaders() { return { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + getToken() }; }
        function cloudUpsert(arr, key, value) {
            const rec = { recKey: key, recValue: value, updatedAt: new Date().toISOString() };
            const i = arr.findIndex(x => x && x.recKey === key);
            if (i >= 0) arr[i] = rec; else arr.push(rec);
        }
        async function loadCloudStore() {
            try {
                const r = await cloudFetch(API_BASE + `/data/points?className=${encodeURIComponent(CLOUD_STORE_CLASS)}`, { headers: { 'Authorization': 'Bearer ' + getToken() } });
                const d = r.ok ? await r.json() : [];
                cloudStoreCache = Array.isArray(d) ? d : [];
            } catch (e) {
                console.error('加载云端系统数据失败:', e);
                cloudStoreCache = [];
            }
            cloudPending.forEach((v, k) => cloudUpsert(cloudStoreCache, k, v));
            return cloudStoreCache;
        }
        function cloudGet(key) {
            if (cloudPending.has(key)) return cloudPending.get(key);
            const rec = cloudStoreCache.find(x => x && x.recKey === key);
            return rec ? rec.recValue : null;
        }
        function cloudSet(key, value) {
            cloudPending.set(key, value);
            cloudUpsert(cloudStoreCache, key, value);
            cloudRetryCount = 0;
            clearTimeout(cloudFlushTimer);
            cloudFlushTimer = setTimeout(flushCloudStore, 400);
        }
        async function flushCloudStore() {
            if (cloudFlushing || cloudPending.size === 0) return;
            cloudFlushing = true;
            try {
                const snapshot = JSON.parse(JSON.stringify(cloudStoreCache));
                // 记录本次提交时各 pending key 的内容，成功后只清掉“未被再次修改”的 key
                const sentPending = new Map();
                cloudPending.forEach((v, k) => sentPending.set(k, JSON.stringify(v)));
                const r = await cloudFetch(API_BASE + '/data/points', {
                    method: 'POST',
                    headers: cloudAuthHeaders(),
                    body: JSON.stringify({ className: CLOUD_STORE_CLASS, data: snapshot })
                });
                if (!r.ok) throw new Error('HTTP ' + r.status);
                sentPending.forEach((sentJson, k) => {
                    if (cloudPending.has(k) && JSON.stringify(cloudPending.get(k)) === sentJson) cloudPending.delete(k);
                });
                cloudRetryCount = 0;
                console.log('班级数据已同步到云端');
            } catch (e) {
                cloudRetryCount++;
                console.error('云端同步失败（第' + cloudRetryCount + '次）:', e);
                if (cloudRetryCount >= CLOUD_MAX_RETRY) {
                    showToast('云端同步暂不可用，数据已保存在本机，稍后可重试', '#f44336');
                }
            } finally {
                cloudFlushing = false;
                if (cloudPending.size > 0 && cloudRetryCount < CLOUD_MAX_RETRY) {
                    clearTimeout(cloudFlushTimer);
                    cloudFlushTimer = setTimeout(flushCloudStore, 800 * cloudRetryCount);
                }
            }
        }
        async function syncClassDataFromCloud(className) {
            if (!className) return;
            await loadCloudStore();
            const ck = 'committee::' + className;
            const sk = 'schedule::' + className;
            const cloudCommittee = cloudGet(ck);
            const localCommitteeKey = 'committee_roster_encrypted_' + className;
            const localCommitteeRaw = localStorage.getItem(localCommitteeKey);
            if (cloudCommittee !== null) {
                localStorage.setItem(localCommitteeKey, encryptData(cloudCommittee));
            } else if (localCommitteeRaw) {
                const d = decryptData(localCommitteeRaw);
                if (d && Array.isArray(d)) cloudSet(ck, d);
            }
            const cloudSchedule = cloudGet(sk);
            const localScheduleKey = 'all_schedules_' + className;
            const localScheduleRaw = localStorage.getItem(localScheduleKey);
            if (cloudSchedule !== null) {
                localStorage.setItem(localScheduleKey, JSON.stringify(cloudSchedule));
            } else if (localScheduleRaw) {
                try { const d = JSON.parse(localScheduleRaw); if (d && typeof d === 'object' && !Array.isArray(d)) cloudSet(sk, d); } catch (e) {}
            }
            if (cloudPending.size > 0) await flushCloudStore();
        }
        function persistAllSchedules() {
            if (!currentClass) return;
            window.localStorage.setItem('all_schedules_' + currentClass, JSON.stringify(allSchedules));
            cloudSet('schedule::' + currentClass, allSchedules);
        }
        
        function generateStudentId() { 
            let prefix = '';
            for (const [k, v] of Object.entries(gradeMap)) {
                if (currentClass === k || currentClass.includes(k)) {
                    prefix = v;
                    break;
                }
            }
            if (!prefix) {
                const yearStr = String(new Date().getFullYear()).slice(-2);
                let g = '', c = '';
                const cm = currentClass.match(/(\d+)班/);
                if (cm) c = cm[1].padStart(2, '0');
                if (currentClass.includes('七') || currentClass.includes('高一')) g = String(parseInt(yearStr) - 2).padStart(2, '0');
                else if (currentClass.includes('八') || currentClass.includes('高二')) g = String(parseInt(yearStr) - 1).padStart(2, '0');
                else if (currentClass.includes('九') || currentClass.includes('高三')) g = yearStr;
                if (g && c) prefix = g + c;
            }
            if (!prefix) {
                const existingIds = rosterStudents.map(s => s.studentId).filter(id => id && id.length >= 4);
                if (existingIds.length > 0) prefix = existingIds[0].substring(0, 4);
                else prefix = '0101';
            }
            const cnt = rosterStudents.filter(s => s.studentId && s.studentId.startsWith(prefix)).length;
            return prefix + String(cnt + 1).padStart(2, '0');
        }
        
        function addMinutes(t, m) { const [h, mi] = t.split(':').map(Number); const total = h * 60 + mi + m; return String(Math.floor(total / 60) % 24).padStart(2, '0') + ':' + String(total % 60).padStart(2, '0'); }
        
        // ==================== 学生花名册模块 ====================
        async function loadRosterStudents() { 
            try {
                const t = getToken();
                const r = await fetch(API_BASE + `/data/roster?className=${encodeURIComponent(currentClass)}`, { headers: { 'Authorization': 'Bearer ' + t } });
                if (r.ok) {
                    const d = await r.json();
                    rosterStudents = (d && Array.isArray(d)) ? d : []; 
                } else {
                    rosterStudents = [];
                }
            } catch (e) {
                console.error('加载花名册失败:', e);
                rosterStudents = [];
            }
            filteredRosterStudents = [...rosterStudents]; 
        }
        async function saveRosterStudents() { 
            try {
                const t = getToken();
                await fetch(API_BASE + '/data/roster', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + t },
                    body: JSON.stringify({ className: currentClass, data: rosterStudents })
                });
            } catch (e) {
                console.error('保存花名册失败:', e);
            }
        }
        function applyFilters() { filteredRosterStudents = rosterStudents.filter(s => Object.entries(activeFilters).every(([k, v]) => { if (!v) return true; return (s[k] || '').toString().includes(v); })); }
        function showFilterDropdown(k, e) { e.stopPropagation(); document.querySelectorAll('.filter-dropdown').forEach(x => x.remove()); const rect = e.target.getBoundingClientRect(); const d = document.createElement('div'); d.className = 'filter-dropdown'; d.style.cssText = `position:fixed;top:${rect.bottom+5}px;left:${rect.left}px;z-index:1000;`; const vals = [...new Set(rosterStudents.map(s => s[k] || '').filter(v => v))]; let h = `<input type="text" placeholder="搜索..." data-act="filterDropdownOptions" data-a="${esc(JSON.stringify(['@this', `${k}`]))}"><label><input type="checkbox" ${!activeFilters[k]?'checked':''} data-act="clearFilter" data-a="${esc(JSON.stringify([`${k}`]))}"> 全部</label>`; vals.forEach(v => h += `<label><input type="checkbox" value="${v}" ${activeFilters[k]===v?'checked':''} data-act="setFilter" data-a="${esc(JSON.stringify([`${k}`, `${v}`, '@this.checked']))}"> ${v}</label>`); d.innerHTML = h; document.body.appendChild(d); setTimeout(() => document.addEventListener('click', function close(e) { if (!d.contains(e.target)) { d.remove(); document.removeEventListener('click', close); } }), 10); }
        function setFilter(k, v, c) { if (c) activeFilters[k] = v; else delete activeFilters[k]; applyFilters(); renderRosterTable(); }
        function clearFilter(k) { delete activeFilters[k]; applyFilters(); renderRosterTable(); document.querySelectorAll('.filter-dropdown').forEach(x => x.remove()); }
        function filterDropdownOptions(i, k) { const t = i.value.toLowerCase(); i.parentElement.querySelectorAll('label').forEach(l => l.style.display = l.textContent.toLowerCase().includes(t) ? 'flex' : 'none'); }
        
        function showAddStudentForm() { 
            editingStudentId = null; 
            document.getElementById('studentModalTitle').textContent = '添加新学生';
            document.getElementById('studentModalBody').innerHTML = generateStudentFormHTML({ studentId: generateStudentId() }); 
            document.getElementById('studentEditModal').classList.add('show');
        }
        function editStudent(id) { 
            const s = rosterStudents.find(x => x.studentId === id); 
            if (!s) return; 
            editingStudentId = id; 
            document.getElementById('studentModalTitle').textContent = '编辑学生信息 - ' + s.name;
            document.getElementById('studentModalBody').innerHTML = generateStudentFormHTML(s); 
            document.getElementById('studentEditModal').classList.add('show');
        }
        function closeEditModal() { document.getElementById('studentEditModal').classList.remove('show'); editingStudentId = null; }
        function showRosterModule() { 
            const c = document.getElementById('mainContent'); 
            c.innerHTML = `
                <div id="module-roster">
                    <h2 style="margin-bottom:20px;">📋 学生花名册</h2>
                    <div class="class-info-banner">
                        <span>当前班级：<span class="current-class">${currentClass||'未选择'}</span></span>
                        <span>学生数量：${filteredRosterStudents.length} / ${rosterStudents.length} 人</span>
                    </div>
                    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:20px;">
                        <button class="btn-add" data-act="showAddStudentForm" data-a="${esc(JSON.stringify([]))}">➕ 添加学生</button>
                        <button class="btn-export" data-act="exportRosterExcel" data-a="${esc(JSON.stringify([]))}">📤 导出Excel</button>
                        <button class="btn-import" data-act="showImportRosterForm" data-a="${esc(JSON.stringify([]))}">📥 导入Excel</button>
                        <button class="btn-import" data-act="downloadExcelTemplate" data-a="${esc(JSON.stringify([]))}" style="background:#607d8b;">📋 下载模板</button>
                    </div>
                    <div id="importRosterContainer"></div>
                    <div class="roster-table-container">
                        <table class="roster-table">
                            <thead>
                                <tr>
                                    <th class="col-frozen col-frozen-1">序号</th>
                                    <th class="col-frozen col-frozen-2">学号 <button class="filter-btn" data-act="showFilterDropdown" data-a="${esc(JSON.stringify(["studentId", '@event']))}">🔽</button></th>
                                    <th class="col-frozen col-frozen-3">姓名 <button class="filter-btn" data-act="showFilterDropdown" data-a="${esc(JSON.stringify(["name", '@event']))}">🔽</button></th>
                                    ${studentFields.slice(3).map(f=>`
                                        <th>${f.label} <button class="filter-btn" data-act="showFilterDropdown" data-a="${esc(JSON.stringify([`${f.key}`, '@event']))}">🔽</button></th>
                                    `).join('')}
                                    <th style="position:sticky; right:0; background:#5a67d8; z-index:30; box-shadow:-2px 0 5px rgba(0,0,0,0.15);">操作</th>
                                </tr>
                            </thead>
                            <tbody id="rosterTableBody"></tbody>
                        </table>
                    </div>
                </div>
            `; 
            renderRosterTable(); 
        }
        function renderRosterTable() { 
            const t = document.getElementById('rosterTableBody'); 
            if (!t) return; 
            if (!filteredRosterStudents.length) { t.innerHTML = `<tr><td colspan="${studentFields.length+2}" class="empty-state">暂无学生数据</td></tr>`; return; } 
            t.innerHTML = filteredRosterStudents.map((s, i) => `
                <tr>
                    <td class="col-frozen col-frozen-1">${i+1}</td>
                    <td class="col-frozen col-frozen-2">${s.studentId||''}</td>
                    <td class="col-frozen col-frozen-3">${s.name||''}</td>
                    ${studentFields.slice(3).map(f => {
                        const colorStyle = f.key === 'allergyHistory' ? 'color:red;font-weight:bold;' : '';
                        return `<td style="${colorStyle}">${s[f.key]||''}</td>`;
                    }).join('')}
                    <td style="position:sticky; right:0; background:#fff; z-index:15; box-shadow:-2px 0 5px rgba(0,0,0,0.1); white-space:nowrap;">
                        <button class="btn btn-edit btn-edit-row" data-id="${s.studentId}">编辑</button> 
                        <button class="btn btn-delete btn-del-row" data-id="${s.studentId}">删除</button>
                    </td>
                </tr>
            `).join(''); 
            t.querySelectorAll('.btn-edit-row').forEach(btn => { btn.onclick = function() { editStudent(this.getAttribute('data-id')); }; });
            t.querySelectorAll('.btn-del-row').forEach(btn => { btn.onclick = function() { deleteStudent(this.getAttribute('data-id')); }; });
        }
        function generateStudentFormHTML(st) { 
            const sf = { gender:['','男','女'], birthdayType:['公历','农历'], householdType:['','农业','非农业','居民户'], isLeftBehind:['是','否'], isOrphan:['是','否'], isOnlyChild:['是','否'], isMartyrChild:['是','否'], politicalStatus:['群众','少先队员','共青团员','中共党员'], transportMode:['','步行','公交','家长接送','校车','拼车'], isBoarding:['住校','走读'], bloodType:['','A型','B型','AB型','O型','未知'], psychologicalLevel:['一般','重点关注','预警'] }; 
            const group1 = ['studentId', 'name', 'gender', 'ethnicity', 'idCard', 'birthday', 'birthdayType', 'householdType'];
            const group2 = ['politicalStatus', 'joinTeamDate', 'joinLeagueDate', 'joinPartyDate', 'teamPosition', 'enrollmentYear', 'isBoarding'];
            const group3 = ['firstContactName', 'firstContactPhone', 'firstContactIdCard', 'secondContactName', 'secondContactPhone', 'secondContactIdCard', 'emergencyContact'];
            const group4 = ['homeAddress', 'currentAddress', 'householdAddress', 'transportMode', 'transportDetail', 'subsidyStatus'];
            const group5 = ['bloodType', 'majorDisease', 'allergyHistory', 'specialConstitution', 'medicationInfo', 'psychologicalLevel', 'isLeftBehind', 'isOrphan', 'isOnlyChild', 'isMartyrChild', 'disabilityType'];
            function renderFields(keys) {
                let html = '';
                keys.forEach(key => {
                    const f = studentFields.find(x => x.key === key);
                    if (!f) return;
                    const v = st[f.key] || '';
                    let fh = '';
                    if (f.key === 'studentId') fh = `<div class="form-group" style="margin-bottom:0;"><label>${f.label}（自动生成）</label><input type="text" id="f_${f.key}" value="${v}" readonly style="background:#e9ecef;"></div>`;
                    else if (sf[f.key]) { const opts = sf[f.key].map(o => `<option value="${o}" ${v===o?'selected':''}>${o||'请选择'}</option>`).join(''); fh = `<div class="form-group" style="margin-bottom:0;"><label>${f.label}</label><select id="f_${f.key}">${opts}</select></div>`; }
                    else if (f.key === 'birthday' || f.key === 'joinLeagueDate' || f.key === 'joinPartyDate') fh = `<div class="form-group" style="margin-bottom:0;"><label>${f.label}</label><input type="date" id="f_${f.key}" value="${v}"></div>`;
                    else if (f.key === 'joinTeamDate') fh = `<div class="form-group" style="margin-bottom:0;"><label>${f.label}</label><input type="month" id="f_${f.key}" value="${v}"></div>`;
                    else if (f.key === 'allergyHistory') fh = `<div class="form-group" style="margin-bottom:0;"><label>${f.label}（红色加粗）</label><input type="text" id="f_${f.key}" value="${v}" style="color:red;font-weight:bold;"></div>`;
                    else if (f.key === 'name') fh = `<div class="form-group" style="margin-bottom:0;"><label>${f.label} *</label><input type="text" id="f_${f.key}" value="${v}" required></div>`;
                    else fh = `<div class="form-group" style="margin-bottom:0;"><label>${f.label}</label><input type="text" id="f_${f.key}" value="${v}"></div>`;
                    html += fh;
                });
                return html;
            }
            let h = `<div class="student-edit-grid">`;
            h += `<div class="form-section-title">📌 基本信息</div>` + renderFields(group1);
            h += `<div class="form-section-title">🎓 学籍与政治面貌</div>` + renderFields(group2);
            h += `<div class="form-section-title">📞 联系人信息</div>` + renderFields(group3);
            h += `<div class="form-section-title">🏠 住址与通勤</div>` + renderFields(group4);
            h += `<div class="form-section-title">🏥 健康与特殊体质</div>` + renderFields(group5);
            h += `</div>`;
            return h; 
        }
        async function saveStudentModal() { 
            const nameEl = document.getElementById('f_name');
            if (!nameEl) { alert('表单异常，请重试'); return; }
            const n = nameEl.value.trim(); 
            if (!n) { alert('请输入学生姓名'); return; } 
            const d = {}; 
            studentFields.forEach(f => { const el = document.getElementById('f_' + f.key); if (el) d[f.key] = el.value.trim(); }); 
            d.class = currentClass; 
            if (editingStudentId) { const i = rosterStudents.findIndex(s => s.studentId === editingStudentId); if (i !== -1) rosterStudents[i] = { ...rosterStudents[i], ...d }; } else { rosterStudents.push(d); }
            await saveRosterStudents(); applyFilters(); closeEditModal(); showRosterModule(); 
            showToast('✅ 学生信息已保存', '#4CAF50');
        }
        async function deleteStudent(id) { 
            if (!confirm('确定要删除该学生吗？此操作不可恢复！')) return;
            rosterStudents = rosterStudents.filter(s => s.studentId !== id); 
            await saveRosterStudents(); applyFilters(); showRosterModule(); 
            showToast('🗑️ 已删除该学生', '#f44336');
        }
        function downloadExcelTemplate() { try { if (typeof XLSX === 'undefined') { alert('Excel 组件未加载，请刷新重试'); return; } const t = [{}]; studentFields.forEach(f => t[0][f.label] = ''); const ws = XLSX.utils.json_to_sheet(t); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, '模板'); XLSX.writeFile(wb, currentClass + '_花名册模板.xlsx'); } catch (err) { alert('模板生成失败：' + err.message); } }
        function exportRosterExcel() { try { if (typeof XLSX === 'undefined') { alert('Excel 组件未加载，请刷新重试'); return; } if (filteredRosterStudents.length === 0) { alert('当前没有学生数据可导出'); return; } const d = filteredRosterStudents.map(s => { const r = {}; studentFields.forEach(f => r[f.label] = s[f.key] || ''); return r; }); const ws = XLSX.utils.json_to_sheet(d); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, '学生花名册'); XLSX.writeFile(wb, currentClass + '_花名册.xlsx'); } catch (err) { alert('导出失败：' + err.message); } }
        function showImportRosterForm() { document.getElementById('importRosterContainer').innerHTML = `<div style="background:#e0f7fa;border:2px solid #00bcd4;border-radius:5px;padding:10px;margin-bottom:10px;"><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;"><input type="file" id="importRosterFileInput" accept=".xlsx,.xls" data-act="handleImportRosterExcel" data-a="${esc(JSON.stringify(['@this']))}"><button class="btn btn-cancel-inline" data-act="cancelImportRoster" data-a="${esc(JSON.stringify([]))}">取消</button></div><p style="font-size:12px;color:#666;margin-top:5px;">支持 .xlsx 和 .xls 格式</p></div>`; }
        async function handleImportRosterExcel(input) { const f = input.files[0]; if (!f) return; if (typeof XLSX === 'undefined') { alert('Excel 组件未加载，请刷新重试'); return; } const r = new FileReader(); r.onload = async function(e) { try { const data = new Uint8Array(e.target.result); const wb = XLSX.read(data, { type: 'array' }); const ws = wb.Sheets[wb.SheetNames[0]]; const jd = XLSX.utils.sheet_to_json(ws, { defval: "" }); if (!jd || jd.length === 0) { alert('Excel文件为空'); return; } const importedStudents = jd.map(row => { const s = {}; studentFields.forEach(field => { let val = row[field.label]; if (val === undefined) { const key = Object.keys(row).find(k => k.trim() === field.label); if (key) val = row[key]; } s[field.key] = String(val || '').trim(); }); s.class = currentClass; return s; }).filter(s => s.name); if (importedStudents.length === 0) { alert('未解析到有效数据，请检查表头'); return; } if (rosterStudents.length > 0 && !confirm(`导入将覆盖原有 ${rosterStudents.length} 条数据，继续？`)) return; rosterStudents = importedStudents; await saveRosterStudents(); applyFilters(); document.getElementById('importRosterContainer').innerHTML = ''; showRosterModule(); alert('导入成功！共导入 ' + rosterStudents.length + ' 名学生。'); } catch (err) { alert('文件解析失败：' + err.message); } }; r.readAsArrayBuffer(f); }
        function cancelImportRoster() { document.getElementById('importRosterContainer').innerHTML = ''; }

        // ==================== 班级值日（班委管理） ====================
        function loadCommitteeRosterData() { const s = localStorage.getItem('committee_roster_encrypted_' + currentClass); if (s) { const d = decryptData(s); committeeRosterData = (d && Array.isArray(d)) ? d : []; } else committeeRosterData = []; }
        function saveCommitteeRosterData() { if (!currentClass) return; localStorage.setItem('committee_roster_encrypted_' + currentClass, encryptData(committeeRosterData)); cloudSet('committee::' + currentClass, committeeRosterData); }
        function showDutyModule() { 
            loadCommitteeRosterData(); 
            const c = document.getElementById('mainContent'); 
            c.innerHTML = `
                <div id="module-duty">
                    <h2 style="margin-bottom:20px;">👥 班级值日（班委管理）</h2>
                    <div class="class-info-banner">
                        <span>当前班级：<span class="current-class">${currentClass||'未选择'}</span></span>
                        <span>班委数量：${committeeRosterData.length} 人</span>
                    </div>
                    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:20px;">
                        <button class="btn-add" data-act="addCommitteeMember" data-a="${esc(JSON.stringify([]))}">➕ 添加班委</button>
                        <button class="btn-save" data-act="openBatchModal" data-a="${esc(JSON.stringify([]))}" style="background:#e91e63;">⚡ 一键加分</button>
                        <button class="btn-export" data-act="exportCommitteeRoster" data-a="${esc(JSON.stringify([]))}">📤 导出</button>
                        <button class="btn-import" data-act="importCommitteeRoster" data-a="${esc(JSON.stringify([]))}">📥 导入</button>
                    </div>
                    <div class="roster-table-container">
                        <table class="roster-table" style="min-width:1000px;">
                            <thead>
                                <tr>
                                    <th class="col-frozen col-frozen-1">序号</th>
                                    <th class="col-frozen col-frozen-2">学号</th>
                                    <th class="col-frozen col-frozen-3">姓名</th>
                                    <th>职务</th>
                                    <th>职务别名</th>
                                    <th>工作内容</th>
                                    <th>积分</th>
                                    <th>操作</th>
                                </tr>
                            </thead>
                            <tbody id="committeeRosterBody">
                                ${committeeRosterData.length===0?'<tr><td colspan="8" class="empty-state">暂无数据，请点击“添加班委”</td></tr>':committeeRosterData.map((m,i)=>`
                                    <tr>
                                        <td class="col-frozen col-frozen-1">${i+1}</td>
                                        <td class="col-frozen col-frozen-2">${m.studentId||''}</td>
                                        <td class="col-frozen col-frozen-3">${m.studentName||''}</td>
                                        <td>${m.position||''}</td>
                                        <td>${m.alias||''}</td>
                                        <td>${m.duty||''}</td>
                                        <td>${m.points||0}</td>
                                        <td><button class="btn btn-edit" data-act="editCommitteeMemberInline" data-a="${esc(JSON.stringify([i]))}">编辑</button> <button class="btn btn-delete" data-act="deleteCommitteeMember" data-a="${esc(JSON.stringify([i]))}">删除</button></td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                    <h3 style="margin:20px 0 10px;">📋 职务设置参考</h3>
                    ${committeePositions.map(cat=>`<div style="background:#f8f9fa;border:1px solid #ddd;border-radius:5px;padding:10px;margin-bottom:10px;"><strong>${cat.category}（积分+${cat.points}）</strong><div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:5px;">${cat.positions.map(p=>`<span style="background:white;border:1px solid #ddd;border-radius:3px;padding:3px 8px;font-size:12px;">${p.name}${p.alias?'（'+p.alias+'）':''}</span>`).join('')}</div></div>`).join('')}
                </div>
            `; 
        }
        function addCommitteeMember() { 
            const studentOptions = rosterStudents.map(s => `<option value="${s.studentId}" data-name="${s.name}">${s.name}（${s.studentId}）</option>`).join(''); 
            let posOptions = '<option value="">请选择职务</option>'; 
            committeePositions.forEach(cat => { 
                posOptions += `<optgroup label="${cat.category}（+${cat.points}分）">`; 
                cat.positions.forEach(p => posOptions += `<option value="${p.name}" data-alias="${p.alias}" data-duty="${p.duty.replace(/"/g,'&quot;')}" data-points="${cat.points}">${p.name}${p.alias?'（'+p.alias+'）':''}</option>`); 
                posOptions += '</optgroup>'; 
            }); 
            const fc = document.createElement('div'); 
            fc.style.cssText = 'background:#f8f9fa;border:2px solid #e0e0e0;border-radius:8px;padding:20px;margin-bottom:20px;'; 
            fc.innerHTML = `
                <h3 style="margin-bottom:15px;">添加班委</h3>
                <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
                    <div class="form-group" style="flex:1;min-width:200px;"><label>学生</label><select id="committeeStudentSelect" style="width:100%;padding:8px;border:1px solid #ddd;border-radius:3px;" data-act="autoFillStudentInfo" data-a="${esc(JSON.stringify([]))}"><option value="">请选择学生</option>${studentOptions}</select></div>
                    <div class="form-group" style="flex:1;min-width:200px;"><label>职务</label><select id="committeePosition" style="width:100%;padding:8px;border:1px solid #ddd;border-radius:3px;" data-act="autoFillCommitteeInfo" data-a="${esc(JSON.stringify([]))}">${posOptions}</select></div>
                </div>
                <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
                    <div class="form-group" style="flex:0 0 100px;"><label>学号</label><input type="text" id="committeeStudentId" readonly style="width:100%;padding:8px;border:1px solid #ddd;border-radius:3px;background:#e9ecef;"></div>
                    <div class="form-group" style="flex:0 0 100px;"><label>姓名</label><input type="text" id="committeeStudentName" readonly style="width:100%;padding:8px;border:1px solid #ddd;border-radius:3px;background:#e9ecef;"></div>
                    <div class="form-group" style="flex:1;min-width:150px;"><label>职务别名</label><input type="text" id="committeeAlias" readonly style="width:100%;padding:8px;border:1px solid #ddd;border-radius:3px;"></div>
                    <div class="form-group" style="flex:0 0 80px;"><label>积分</label><input type="number" id="committeePoints" value="1" min="0" style="width:100%;padding:8px;border:1px solid #ddd;border-radius:3px;"></div>
                </div>
                <div class="form-group" style="margin-bottom:10px;"><label>工作内容</label><textarea id="committeeDuty" rows="2" readonly style="width:100%;padding:8px;border:1px solid #ddd;border-radius:3px;"></textarea></div>
                <div style="display:flex;gap:10px;"><button class="btn-save" data-act="saveCommitteeMember" data-a="${esc(JSON.stringify([]))}">💾 保存</button><button class="btn-cancel-inline" data-act="__removeclosest" data-a="${esc(JSON.stringify(["div[style]"]))}">取消</button></div>
            `; 
            document.getElementById('module-duty').prepend(fc); 
        }
        function autoFillStudentInfo() { const sel = document.getElementById('committeeStudentSelect'); const opt = sel.options[sel.selectedIndex]; document.getElementById('committeeStudentId').value = opt.value || ''; document.getElementById('committeeStudentName').value = opt.getAttribute('data-name') || ''; }
        function autoFillCommitteeInfo() { const sel = document.getElementById('committeePosition'); const opt = sel.options[sel.selectedIndex]; document.getElementById('committeeAlias').value = opt.getAttribute('data-alias') || ''; document.getElementById('committeeDuty').value = opt.getAttribute('data-duty') || ''; document.getElementById('committeePoints').value = opt.getAttribute('data-points') || '1'; }
        function saveCommitteeMember() { const sid = document.getElementById('committeeStudentId').value; const sname = document.getElementById('committeeStudentName').value; const pos = document.getElementById('committeePosition').value; const alias = document.getElementById('committeeAlias').value; const duty = document.getElementById('committeeDuty').value; const pts = parseInt(document.getElementById('committeePoints').value) || 0; if (!sid || !sname || !pos) { alert('请选择学生和职务'); return; } committeeRosterData.push({ studentId: sid, studentName: sname, position: pos, alias, duty, points: pts }); saveCommitteeRosterData(); showDutyModule(); }
        function editCommitteeMemberInline(index) { const m = committeeRosterData[index]; if (!m) return; const tbody = document.getElementById('committeeRosterBody'); const row = tbody.querySelectorAll('tr')[index]; row.cells[3].innerHTML = `<input type="text" id="editPos_${index}" value="${m.position||''}" style="width:100px;padding:4px;border:1px solid #667eea;border-radius:3px;">`; row.cells[4].innerHTML = `<input type="text" id="editAlias_${index}" value="${m.alias||''}" style="width:100px;padding:4px;border:1px solid #667eea;border-radius:3px;">`; row.cells[5].innerHTML = `<textarea id="editDuty_${index}" rows="2" style="width:150px;padding:4px;border:1px solid #667eea;border-radius:3px;">${m.duty||''}</textarea>`; row.cells[6].innerHTML = `<input type="number" id="editPoints_${index}" value="${m.points||0}" style="width:60px;padding:4px;border:1px solid #667eea;border-radius:3px;">`; row.cells[7].innerHTML = `<button class="btn btn-confirm" data-act="saveCommitteeMemberInline" data-a="${esc(JSON.stringify([index]))}">保存</button> <button class="btn btn-cancel-inline" data-act="showDutyModule" data-a="${esc(JSON.stringify([]))}">取消</button>`; }
        function saveCommitteeMemberInline(index) { const pos = document.getElementById(`editPos_${index}`).value.trim(); const alias = document.getElementById(`editAlias_${index}`).value.trim(); const duty = document.getElementById(`editDuty_${index}`).value.trim(); const pts = parseInt(document.getElementById(`editPoints_${index}`).value) || 0; if (!pos) { alert('职务不能为空'); return; } committeeRosterData[index].position = pos; committeeRosterData[index].alias = alias; committeeRosterData[index].duty = duty; committeeRosterData[index].points = pts; saveCommitteeRosterData(); showDutyModule(); }
        function deleteCommitteeMember(i) { if (!confirm('确定删除该班委吗？')) return; committeeRosterData.splice(i, 1); saveCommitteeRosterData(); showDutyModule(); }
        function exportCommitteeRoster() { try { const d = committeeRosterData.map(m => ({ '学号': m.studentId, '姓名': m.studentName, '职务': m.position || '', '职务别名': m.alias || '', '工作内容': m.duty || '', '积分': m.points || 0 })); const ws = XLSX.utils.json_to_sheet(d); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, '班级值日'); XLSX.writeFile(wb, currentClass + '_班级值日.xlsx'); } catch(e) { alert('导出失败：' + e.message); } }
        function importCommitteeRoster() { const i = document.createElement('input'); i.type = 'file'; i.accept = '.xlsx,.xls'; i.onchange = function(e) { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = function(e) { try { const d = new Uint8Array(e.target.result); const wb = XLSX.read(d, { type: 'array' }); const ws = wb.Sheets[wb.SheetNames[0]]; const jd = XLSX.utils.sheet_to_json(ws); committeeRosterData = jd.map(row => ({ studentId: row['学号'] || '', studentName: row['姓名'] || '', position: row['职务'] || '', alias: row['职务别名'] || '', duty: row['工作内容'] || '', points: parseInt(row['积分']) || 0 })); saveCommitteeRosterData(); showDutyModule(); alert('导入成功！'); } catch (err) { alert('文件解析失败：' + err.message); } }; r.readAsArrayBuffer(f); }; i.click(); }
        
        // ==================== 积分明细与清单 ====================
        async function loadPointsDetailsData() { 
            try {
                const t = getToken();
                const r = await fetch(API_BASE + `/data/points?className=${encodeURIComponent(currentClass)}`, { headers: { 'Authorization': 'Bearer ' + t } });
                if (r.ok) {
                    const d = await r.json();
                    pointsDetailsData = (d && Array.isArray(d)) ? d : []; 
                } else {
                    pointsDetailsData = [];
                }
            } catch (e) {
                console.error('加载积分失败:', e);
                pointsDetailsData = [];
            }
        }
        async function savePointsDetailsData() { 
            try {
                const t = getToken();
                await fetch(API_BASE + '/data/points', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + t },
                    body: JSON.stringify({ className: currentClass, data: pointsDetailsData })
                });
            } catch (e) {
                console.error('保存积分失败:', e);
            }
        }
        // 积分明细模块（带多选筛选功能）
        function showPointsDetailsModule() {
            loadPointsDetailsData();
            const c = document.getElementById('mainContent');
            const totalAdd = pointsDetailsData.filter(p => p.points > 0).reduce((s, p) => s + p.points, 0);
            const totalMinus = pointsDetailsData.filter(p => p.points < 0).reduce((s, p) => s + p.points, 0);
            const netTotal = totalAdd + totalMinus;
            
            // 获取当前生效的筛选条件
            const filters = window.pointsFilters || {};

            c.innerHTML = `
                <div id="module-points-details" class="points-details-container">
                    <div class="points-header">
                        <h2>📝 积分明细</h2>
                        <div class="points-actions">
                            <button class="btn-add" data-act="openPointsModal" data-a="${esc(JSON.stringify([]))}">➕ 添加积分</button>
                            <button class="btn-export" data-act="exportPointsDetails" data-a="${esc(JSON.stringify([]))}">📤 导出</button>
                            <button class="btn-import" data-act="importPointsDetails" data-a="${esc(JSON.stringify([]))}">📥 导入</button>
                        </div>
                    </div>
                    <div class="class-info-banner">
                        <span>当前班级：<span class="current-class">${currentClass||'未选择'}</span></span>
                        <span>记录条数：${pointsDetailsData.length} 条</span>
                    </div>
                    <div class="points-summary">
                        <div class="points-summary-item"><span class="label">累计加分</span><span class="value" style="color:#4CAF50;">+${totalAdd.toFixed(1).replace(/\.0$/, '')}</span></div>
                        <div class="points-summary-item"><span class="label">累计扣分</span><span class="value" style="color:#f44336;">${totalMinus.toFixed(1).replace(/\.0$/, '')}</span></div>
                        <div class="points-summary-item"><span class="label">净积分</span><span class="value">${netTotal.toFixed(1).replace(/\.0$/, '')}</span></div>
                        <div class="points-summary-item"><span class="label">参与学生</span><span class="value">${new Set(pointsDetailsData.map(p => p.studentId)).size} 人</span></div>
                    </div>
                    <div class="points-table-container">
                        <table class="points-table">
                            <thead>
                                <tr>
                                    <th style="width:50px;">序号</th>
                                    <th style="width:90px;">周次 <button class="filter-btn" style="color:#333" data-act="showPointsFilter" data-a="${esc(JSON.stringify(["week", '@event']))}">🔽</button></th>
                                    <th style="width:110px;">日期 <button class="filter-btn" style="color:#333" data-act="showPointsFilter" data-a="${esc(JSON.stringify(["date", '@event']))}">🔽</button></th>
                                    <th style="width:90px;">学号 <button class="filter-btn" style="color:#333" data-act="showPointsFilter" data-a="${esc(JSON.stringify(["studentId", '@event']))}">🔽</button></th>
                                    <th style="width:80px;">姓名 <button class="filter-btn" style="color:#333" data-act="showPointsFilter" data-a="${esc(JSON.stringify(["studentName", '@event']))}">🔽</button></th>
                                    <th style="width:80px;">积分 <button class="filter-btn" style="color:#333" data-act="showPointsFilter" data-a="${esc(JSON.stringify(["points", '@event']))}">🔽</button></th>
                                    <th>加分原因 <button class="filter-btn" style="color:#333" data-act="showPointsFilter" data-a="${esc(JSON.stringify(["reason", '@event']))}">🔽</button></th>
                                    <th style="width:80px;">操作</th>
                                </tr>
                            </thead>
                            <tbody id="pointsDetailsBody">
                                ${renderPointsDetailsRows()}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;
        }

        // 渲染表格数据（应用筛选）
        function renderPointsDetailsRows() {
            const filters = window.pointsFilters || {};
            let filteredData = pointsDetailsData;

            // 根据筛选条件过滤数据
            Object.keys(filters).forEach(key => {
                if (filters[key] && filters[key].length > 0) {
                    const filterValues = filters[key];
                    filteredData = filteredData.filter(p => {
                        let val = '';
                        if (key === 'week') val = getWeekByDate(p.date);
                        else if (key === 'date') val = p.date || '';
                        else if (key === 'studentId') val = p.studentId || '';
                        else if (key === 'studentName') val = p.studentName || '';
                        else if (key === 'points') val = p.points > 0 ? '+' + p.points.toFixed(1).replace(/\.0$/, '') : p.points.toFixed(1).replace(/\.0$/, '');
                        else if (key === 'reason') val = String(p.reason || '');
                        return filterValues.includes(val);
                    });
                }
            });

            if (filteredData.length === 0) {
                return `<tr><td colspan="8" class="points-empty"><div class="icon">📝</div><p>没有匹配的积分记录</p></td></tr>`;
            }

            return filteredData.map((p, i) => `
                <tr>
                    <td>${i + 1}</td>
                    <td>${getWeekByDate(p.date)}</td>
                    <td>${p.date || ''}</td>
                    <td>${p.studentId || ''}</td>
                    <td>${p.studentName || ''}</td>
                    <td class="${p.points > 0 ? 'points-positive' : 'points-negative'}">${p.points > 0 ? '+' + p.points.toFixed(1).replace(/\.0$/, '') : p.points.toFixed(1).replace(/\.0$/, '')}</td>
                    <td class="points-reason" title="${String(p.reason || '').replace(/"/g, '&quot;')}">${String(p.reason || '')}</td>
                    <td><button class="btn btn-delete" data-act="deletePointsRecord" data-a="${esc(JSON.stringify([i]))}">删除</button></td>
                </tr>
            `).join('');
        }

        // 显示筛选下拉菜单
        function showPointsFilter(key, event) {
            event.stopPropagation();
            document.querySelectorAll('.filter-dropdown').forEach(x => x.remove());

            const rect = event.target.getBoundingClientRect();
            const dropdown = document.createElement('div');
            dropdown.className = 'filter-dropdown';
            dropdown.style.cssText = `position:fixed;top:${rect.bottom+5}px;left:${rect.left}px;z-index:1000;width:220px;background:#fff;border:1px solid #ddd;border-radius:8px;box-shadow:0 4px 12px rgba(0,0,0,0.15);padding:10px;`;
            
            // 获取该列所有唯一值
            const uniqueValues = [...new Set(pointsDetailsData.map(p => {
                if (key === 'week') return getWeekByDate(p.date);
                if (key === 'date') return p.date || '';
                if (key === 'studentId') return p.studentId || '';
                if (key === 'studentName') return p.studentName || '';
                if (key === 'points') return p.points > 0 ? '+' + p.points.toFixed(1).replace(/\.0$/, '') : p.points.toFixed(1).replace(/\.0$/, '');
                if (key === 'reason') return String(p.reason || '');
                return '';
            }).filter(v => v))].sort();

            const currentFilters = window.pointsFilters && window.pointsFilters[key] ? window.pointsFilters[key] : [];

            let html = `<input type="text" placeholder="搜索选项..." data-act="filterDropdownOptions" data-a="${esc(JSON.stringify(['@this', `${key}`]))}" style="width:100%;padding:5px;margin-bottom:8px;border:1px solid #ddd;border-radius:4px;font-size:12px;">`;
            html += `<label style="display:flex;align-items:center;gap:5px;padding:4px 0;font-size:12px;cursor:pointer;font-weight:bold;border-bottom:1px solid #eee;margin-bottom:5px;">
                        <input type="checkbox" data-act="toggleAllPointsFilter" data-a="${esc(JSON.stringify([`${key}`, '@this.checked']))}" ${currentFilters.length === 0 || currentFilters.length === uniqueValues.length ? 'checked' : ''}> 全选 / 取消全选
                    </label>`;

            uniqueValues.forEach(val => {
                const checked = currentFilters.length === 0 || currentFilters.includes(val) ? 'checked' : '';
                html += `<label style="display:flex;align-items:center;gap:5px;padding:4px 0;font-size:12px;cursor:pointer;">
                            <input type="checkbox" value="${val}" ${checked} data-act="updatePointsFilter" data-a="${esc(JSON.stringify([key, val.replace(/'/g, "\\'"), '@this.checked']))}"> ${val}
                        </label>`;
            });

            dropdown.innerHTML = html;
            document.body.appendChild(dropdown);

            // 点击外部关闭
            setTimeout(() => {
                document.addEventListener('click', function close(e) {
                    if (!dropdown.contains(e.target)) {
                        dropdown.remove();
                        document.removeEventListener('click', close);
                    }
                });
            }, 10);
        }

        // 更新筛选条件（勾选/取消勾选）
        function updatePointsFilter(key, val, checked) {
            if (!window.pointsFilters) window.pointsFilters = {};
            if (!window.pointsFilters[key]) window.pointsFilters[key] = [];

            if (checked) {
                if (!window.pointsFilters[key].includes(val)) {
                    window.pointsFilters[key].push(val);
                }
            } else {
                window.pointsFilters[key] = window.pointsFilters[key].filter(v => v !== val);
            }

            // 如果取消全选了，但数组为空，则视为全选（不过滤）
            // 如果用户只勾选了一个，而原本是全选（数组为空），则需要先全选，再剔除那个没勾的
            // 为了简化逻辑，我们规定：如果数组长度为 0，则表示全选；如果有值，则只显示包含的值。
            // 如果要支持一开始全选，取消勾选其中一个，需要特殊处理。
            // 这里采用简单逻辑：勾选谁就显示谁（除非全选被勾上了，那就清空数组）。
            // 由于上面的全选 checkbox 会在全选时清空数组，所以这里只需要正常维护数组即可。
            
            // 如果当前列表全被取消了，清理该 key，表示不过滤
            if (window.pointsFilters[key].length === 0) {
                delete window.pointsFilters[key];
            }

            // 重新渲染表格
            const tbody = document.getElementById('pointsDetailsBody');
            if (tbody) {
                tbody.innerHTML = renderPointsDetailsRows();
            }
        }

        // 全选/取消全选
        function toggleAllPointsFilter(key, checked) {
            if (!window.pointsFilters) window.pointsFilters = {};
            if (checked) {
                delete window.pointsFilters[key]; // 清空表示全选
            } else {
                window.pointsFilters[key] = []; // 空数组表示什么都不选
            }
            // 重新渲染表格
            const tbody = document.getElementById('pointsDetailsBody');
            if (tbody) {
                tbody.innerHTML = renderPointsDetailsRows();
            }
        }

        // 筛选下拉搜索
        function filterDropdownOptions(input, key) {
            const term = input.value.toLowerCase();
            input.parentElement.querySelectorAll('label:not(:first-child)').forEach(label => {
                label.style.display = label.textContent.toLowerCase().includes(term) ? 'flex' : 'none';
            });
        }
        function openPointsModal() {
            const now = new Date(); pointsDateState = { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() }; editingDateType = null; updateDateDisplay();
            document.getElementById('pointsStudentIdSuffix').value = ''; document.getElementById('pointsStudentNameDisplay').textContent = ''; document.getElementById('pointsValue').value = '1'; document.getElementById('pointsReason').value = '';
            document.getElementById('pointsModal').classList.add('show'); setTimeout(() => document.getElementById('pointsStudentIdSuffix').focus(), 100);
        }
        function closePointsModal() { document.getElementById('pointsModal').classList.remove('show'); editingDateType = null; }
        function onStudentIdSuffixInput(input) { input.value = input.value.replace(/\D/g, ''); const suffix = input.value; const display = document.getElementById('pointsStudentNameDisplay'); if (suffix.length === 0) { display.textContent = ''; display.style.color = '#667eea'; return; } const matched = rosterStudents.filter(s => { if (!s.studentId) return false; const sid = String(s.studentId); return sid.length >= 2 && sid.slice(-2) === suffix; }); if (matched.length === 0) { display.textContent = '⚠️ 未找到匹配的学生'; display.style.color = '#f44336'; } else if (matched.length === 1) { display.textContent = '✅ ' + matched[0].name + '（' + matched[0].studentId + '）'; display.style.color = '#4CAF50'; } else { display.textContent = '⚠️ 匹配到 ' + matched.length + ' 名学生：' + matched.map(s => s.name + '(' + s.studentId + ')').join('、') + '，请检查'; display.style.color = '#ff9800'; } }
        function updateDateDisplay() { document.getElementById('dateYear').textContent = pointsDateState.year; document.getElementById('dateMonth').textContent = String(pointsDateState.month).padStart(2, '0'); document.getElementById('dateDay').textContent = String(pointsDateState.day).padStart(2, '0'); }
        function scrollDate(type, delta, target) { if (target === 'main') { if (editingDateType === type) return; if (type === 'year') { pointsDateState.year += delta; if (pointsDateState.year < 2000) pointsDateState.year = 2000; if (pointsDateState.year > 2100) pointsDateState.year = 2100; } else if (type === 'month') { pointsDateState.month += delta; if (pointsDateState.month > 12) { pointsDateState.month = 1; pointsDateState.year++; } if (pointsDateState.month < 1) { pointsDateState.month = 12; pointsDateState.year--; } } else if (type === 'day') { pointsDateState.day += delta; const maxDay = getMaxDay(pointsDateState.year, pointsDateState.month); if (pointsDateState.day > maxDay) { pointsDateState.day = 1; pointsDateState.month++; if (pointsDateState.month > 12) { pointsDateState.month = 1; pointsDateState.year++; } } if (pointsDateState.day < 1) { pointsDateState.month--; if (pointsDateState.month < 1) { pointsDateState.month = 12; pointsDateState.year--; } pointsDateState.day = getMaxDay(pointsDateState.year, pointsDateState.month); } } updateDateDisplay(); } else if (target === 'batch') { if (batchEditingDateType === type) return; if (type === 'year') { batchDateState.year += delta; if (batchDateState.year < 2000) batchDateState.year = 2000; if (batchDateState.year > 2100) batchDateState.year = 2100; } else if (type === 'month') { batchDateState.month += delta; if (batchDateState.month > 12) { batchDateState.month = 1; batchDateState.year++; } if (batchDateState.month < 1) { batchDateState.month = 12; batchDateState.year--; } } else if (type === 'day') { batchDateState.day += delta; const maxDay = getMaxDay(batchDateState.year, batchDateState.month); if (batchDateState.day > maxDay) { batchDateState.day = 1; batchDateState.month++; if (batchDateState.month > 12) { batchDateState.month = 1; batchDateState.year++; } } if (batchDateState.day < 1) { batchDateState.month--; if (batchDateState.month < 1) { batchDateState.month = 12; batchDateState.year--; } batchDateState.day = getMaxDay(batchDateState.year, batchDateState.month); } } updateBatchDateDisplay(); } }
        function getMaxDay(year, month) { return new Date(year, month, 0).getDate(); }
        function setPointsValue(v) { document.getElementById('pointsValue').value = v; }
        async function addPointsRecord() { const suffix = document.getElementById('pointsStudentIdSuffix').value.trim(); const pointsVal = parseFloat(document.getElementById('pointsValue').value); const reason = document.getElementById('pointsReason').value.trim(); if (!suffix) { alert('请输入学号后两位'); return; } if (isNaN(pointsVal) || pointsVal < -100 || pointsVal > 300) { alert('积分必须在 -100 到 300 之间'); return; } if (!reason) { alert('请输入加分原因'); return; } const matched = rosterStudents.filter(s => { if (!s.studentId) return false; const sid = String(s.studentId); return sid.length >= 2 && sid.slice(-2) === suffix; }); if (matched.length === 0) { alert('未找到学号后两位为 "' + suffix + '" 的学生'); return; } if (matched.length > 1) { alert('匹配到多名学生，请检查学号后两位是否唯一：' + matched.map(s => s.name + '(' + s.studentId + ')').join('、')); return; } const student = matched[0]; const dateStr = pointsDateState.year + '-' + String(pointsDateState.month).padStart(2, '0') + '-' + String(pointsDateState.day).padStart(2, '0'); loadPointsDetailsData(); pointsDetailsData.push({ studentId: student.studentId, studentName: student.name, date: dateStr, points: pointsVal, reason: reason, createdAt: new Date().toISOString() }); await savePointsDetailsData();
            window.pointsFilters = {}; // 添加后清空筛选
            document.getElementById('pointsStudentIdSuffix').value = ''; document.getElementById('pointsStudentIdSuffix').value = ''; document.getElementById('pointsStudentNameDisplay').textContent = ''; document.getElementById('pointsReason').value = ''; document.getElementById('pointsValue').value = '1'; showPointsDetailsModule(); document.getElementById('pointsModal').classList.add('show'); showToast('✅ 已添加：' + student.name + ' ' + (pointsVal > 0 ? '+' : '') + pointsVal + ' 分', '#4CAF50'); setTimeout(() => document.getElementById('pointsStudentIdSuffix').focus(), 100); }
        async function deletePointsRecord(i) {
            // 注意：这里的 i 是当前筛选后表格的行号，不是原数组的索引
            // 需要根据当前表格渲染出的内容反查对应原始数据
            if (!confirm('确定删除这条积分记录吗？')) return;

            // 获取当前筛选后的数据
            const filters = window.pointsFilters || {};
            let filteredData = pointsDetailsData;
            Object.keys(filters).forEach(key => {
                if (filters[key] && filters[key].length > 0) {
                    const filterValues = filters[key];
                    filteredData = filteredData.filter(p => {
                        let val = '';
                        if (key === 'week') val = getWeekByDate(p.date);
                        else if (key === 'date') val = p.date || '';
                        else if (key === 'studentId') val = p.studentId || '';
                        else if (key === 'studentName') val = p.studentName || '';
                        else if (key === 'points') val = p.points > 0 ? '+' + p.points.toFixed(1).replace(/\.0$/, '') : p.points.toFixed(1).replace(/\.0$/, '');
                        else if (key === 'reason') val = String(p.reason || '');
                        return filterValues.includes(val);
                    });
                }
            });

            const targetRow = filteredData[i];
            if (!targetRow) return;

            // 在原始数组中找匹配的项，然后删除
            const originalIndex = pointsDetailsData.findIndex(p => 
                p.studentId === targetRow.studentId && 
                p.date === targetRow.date && 
                p.reason === targetRow.reason &&
                p.points === targetRow.points &&
                p.createdAt === targetRow.createdAt
            );

            if (originalIndex !== -1) {
                pointsDetailsData.splice(originalIndex, 1);
                await savePointsDetailsData();
                showPointsDetailsModule();
                showToast('🗑️ 记录已删除', '#f44336');
            }
        }
        function exportPointsDetails() { try { const d = pointsDetailsData.map(p => ({ '周次': getWeekByDate(p.date), '日期': p.date || '', '学号': p.studentId || '', '姓名': p.studentName || '', '积分': p.points, '加分原因': String(p.reason || '') })); const ws = XLSX.utils.json_to_sheet(d); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, '积分明细'); XLSX.writeFile(wb, currentClass + '_积分明细.xlsx'); } catch (err) { alert('导出失败：' + err.message); } }
        function importPointsDetails() { const i = document.createElement('input'); i.type = 'file'; i.accept = '.xlsx,.xls'; i.onchange = async function(e) { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = async function(ev) { try { const d = new Uint8Array(ev.target.result); const wb = XLSX.read(d, { type: 'array' }); const ws = wb.Sheets[wb.SheetNames[0]]; const jd = XLSX.utils.sheet_to_json(ws); if (!jd || !jd.length) { alert('Excel文件为空'); return; } const imported = jd.map(row => ({ studentId: String(row['学号'] || ''), studentName: row['姓名'] || '', date: row['日期'] || '', points: parseFloat(row['积分']) || 0, reason: row['加分原因'] || '', createdAt: new Date().toISOString() })).filter(p => p.studentId); if (imported.length === 0) { alert('没有有效数据'); return; } if (!confirm('导入将覆盖当前所有积分明细记录（' + pointsDetailsData.length + ' 条），确定继续？\n将导入 ' + imported.length + ' 条记录')) return; pointsDetailsData = imported; await savePointsDetailsData(); showPointsDetailsModule(); alert('导入成功！共 ' + imported.length + ' 条记录'); } catch (err) { alert('文件解析失败：' + err.message); } }; r.readAsArrayBuffer(f); }; i.click(); }

        // ==================== 积分清单（总榜，保持不变） ====================
        function showPointsListModule() {
            loadPointsDetailsData();
            const c = document.getElementById('mainContent');
            const studentTotals = {};
            pointsDetailsData.forEach(p => { const key = p.studentId || 'unknown'; if (!studentTotals[key]) studentTotals[key] = { studentId: p.studentId || '', studentName: p.studentName || '', total: 0, addTotal: 0, minusTotal: 0, count: 0 }; studentTotals[key].total += p.points; if (p.points > 0) studentTotals[key].addTotal += p.points; else studentTotals[key].minusTotal += p.points; studentTotals[key].count++; });
            const list = Object.values(studentTotals).sort((a, b) => b.total - a.total);
            const maxTotal = list.length > 0 ? Math.max(...list.map(x => Math.abs(x.total))) : 1;
            const grandTotal = list.reduce((s, x) => s + x.total, 0);
            c.innerHTML = `
                <div id="module-points-list">
                    <div class="points-header"><h2>📋 积分清单</h2><div class="points-actions"><button class="btn-export" data-act="exportPointsList" data-a="${esc(JSON.stringify([]))}">📤 导出汇总</button></div></div>
                    <div class="class-info-banner"><span>当前班级：<span class="current-class">${currentClass||'未选择'}</span></span><span>学生人数：${list.length} 人</span><span>班级总积分：${grandTotal.toFixed(1).replace(/\.0$/, '')} 分</span></div>
                    <div class="points-table-container">
                        <table class="points-table">
                            <thead><tr><th style="width:60px;">排名</th><th style="width:100px;">学号</th><th style="width:100px;">姓名</th><th style="width:80px;">记录数</th><th style="width:80px;">加分</th><th style="width:80px;">扣分</th><th style="width:100px;">净积分</th><th>积分可视化</th></tr></thead>
                            <tbody>
                                ${list.length === 0 ? '<tr><td colspan="8" class="points-empty"><div class="icon">📋</div><p>暂无积分记录，请先在“积分明细”中添加</p></td></tr>' : list.map((s, i) => {
                                    const rankClass = i === 0 ? 'rank-1' : i === 1 ? 'rank-2' : i === 2 ? 'rank-3' : 'rank-normal';
                                    const barWidth = maxTotal > 0 ? Math.max(2, Math.abs(s.total) / maxTotal * 100) : 2;
                                    const barClass = s.total < 0 ? 'negative' : '';
                                    return `<tr><td><span class="rank-badge ${rankClass}">${i + 1}</span></td><td>${s.studentId}</td><td><strong>${s.studentName}</strong></td><td>${s.count}</td><td class="points-positive">+${s.addTotal.toFixed(1).replace(/\.0$/, '')}</td><td class="points-negative">${s.minusTotal.toFixed(1).replace(/\.0$/, '')}</td><td class="${s.total >= 0 ? 'points-positive' : 'points-negative'}" style="font-size:15px;">${s.total > 0 ? '+' : ''}${s.total.toFixed(1).replace(/\.0$/, '')}</td><td><div class="points-bar-wrapper"><div class="points-bar ${barClass}" style="width:${barWidth}%;"></div><span style="font-size:12px;color:#666;">${s.total.toFixed(1).replace(/\.0$/, '')}分</span></div></td></tr>`;
                                }).join('')}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;
        }
        function exportPointsList() { try { const studentTotals = {}; pointsDetailsData.forEach(p => { const key = p.studentId || 'unknown'; if (!studentTotals[key]) studentTotals[key] = { studentId: p.studentId || '', studentName: p.studentName || '', total: 0, addTotal: 0, minusTotal: 0, count: 0 }; studentTotals[key].total += p.points; if (p.points > 0) studentTotals[key].addTotal += p.points; else studentTotals[key].minusTotal += p.points; studentTotals[key].count++; }); const list = Object.values(studentTotals).sort((a, b) => b.total - a.total); const d = list.map((s, i) => ({ '排名': i + 1, '学号': s.studentId, '姓名': s.studentName, '记录数': s.count, '累计加分': s.addTotal, '累计扣分': s.minusTotal, '净积分': s.total })); const ws = XLSX.utils.json_to_sheet(d); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, '积分汇总'); XLSX.writeFile(wb, currentClass + '_积分汇总.xlsx'); alert('积分汇总已开始下载。'); } catch (err) { alert('导出失败：' + err.message); } }

        // ==================== 周积分 ====================
        function showPointsAssessmentModule() {
            loadPointsDetailsData();
            const c = document.getElementById('mainContent');
            const currentWeek = getWeekByDate(new Date().toISOString().split('T')[0]);
            let weekOptions = '<option value="">请选择周次</option>';
            semesterWeeks.forEach(w => { weekOptions += `<option value="${w.label}" ${w.label === currentWeek ? 'selected' : ''}>${w.label} (${w.start} ~ ${w.end})</option>`; });
            c.innerHTML = `
                <div id="module-points-assessment">
                    <div class="points-header"><h2>📅 周积分排行榜</h2><div class="points-actions"><select id="weekSelector" class="form-group" style="margin-bottom:0; padding:10px; border:2px solid #667eea; border-radius:5px; font-size:14px; cursor:pointer;" data-act="renderWeeklyPoints" data-a="${esc(JSON.stringify([]))}">${weekOptions}</select><button class="btn-export" data-act="exportWeeklyPoints" data-a="${esc(JSON.stringify([]))}">📤 导出本周汇总</button></div></div>
                    <div id="weeklyPointsContent" style="margin-top: 20px;"></div>
                </div>
            `;
            renderWeeklyPoints();
        }
        function renderWeeklyPoints() {
            const weekLabel = document.getElementById('weekSelector').value;
            const container = document.getElementById('weeklyPointsContent');
            if (!weekLabel) { container.innerHTML = '<div class="empty-state">请选择要查看的周次</div>'; return; }
            const weekInfo = semesterWeeks.find(w => w.label === weekLabel);
            if (!weekInfo) return;
            const weekData = pointsDetailsData.filter(p => getWeekByDate(p.date) === weekLabel);
            if (weekData.length === 0) { container.innerHTML = '<div class="empty-state"><div class="icon">📭</div><p>本周暂无积分记录</p></div>'; return; }
            const studentTotals = {};
            weekData.forEach(p => { const key = p.studentId || 'unknown'; if (!studentTotals[key]) studentTotals[key] = { studentId: p.studentId || '', studentName: p.studentName || '', total: 0, count: 0 }; studentTotals[key].total += p.points; studentTotals[key].count++; });
            const list = Object.values(studentTotals).sort((a, b) => b.total - a.total);
            const maxTotal = list.length > 0 ? Math.max(...list.map(x => Math.abs(x.total))) : 1;
            container.innerHTML = `
                <div class="class-info-banner"><span>统计周期：<span class="current-class">${weekLabel} (${weekInfo.start} ~ ${weekInfo.end})</span></span><span>参与学生：${list.length} 人</span></div>
                <div class="points-table-container">
                    <table class="points-table">
                        <thead><tr><th style="width:60px;">排名</th><th style="width:100px;">学号</th><th style="width:100px;">姓名</th><th style="width:80px;">记录数</th><th style="width:100px;">本周积分</th><th>积分可视化</th></tr></thead>
                        <tbody>
                            ${list.map((s, i) => {
                                const rankClass = i === 0 ? 'rank-1' : i === 1 ? 'rank-2' : i === 2 ? 'rank-3' : 'rank-normal';
                                const barWidth = maxTotal > 0 ? Math.max(2, Math.abs(s.total) / maxTotal * 100) : 2;
                                const barClass = s.total < 0 ? 'negative' : '';
                                return `<tr><td><span class="rank-badge ${rankClass}">${i + 1}</span></td><td>${s.studentId}</td><td><strong>${s.studentName}</strong></td><td>${s.count}</td><td class="${s.total >= 0 ? 'points-positive' : 'points-negative'}" style="font-size:15px;">${s.total > 0 ? '+' : ''}${s.total.toFixed(1).replace(/\.0$/, '')}</td><td><div class="points-bar-wrapper"><div class="points-bar ${barClass}" style="width:${barWidth}%;"></div><span style="font-size:12px;color:#666;">${s.total.toFixed(1).replace(/\.0$/, '')}分</span></div></td></tr>`;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
            `;
        }
        function exportWeeklyPoints() {
            const weekLabel = document.getElementById('weekSelector').value;
            if (!weekLabel) { alert('请先选择周次'); return; }
            try {
                const weekData = pointsDetailsData.filter(p => getWeekByDate(p.date) === weekLabel);
                const studentTotals = {};
                weekData.forEach(p => { const key = p.studentId || 'unknown'; if (!studentTotals[key]) studentTotals[key] = { studentId: p.studentId || '', studentName: p.studentName || '', total: 0, count: 0 }; studentTotals[key].total += p.points; studentTotals[key].count++; });
                const list = Object.values(studentTotals).sort((a, b) => b.total - a.total);
                const d = list.map((s, i) => ({ '排名': i + 1, '周次': weekLabel, '学号': s.studentId, '姓名': s.studentName, '记录数': s.count, '周积分': s.total }));
                const ws = XLSX.utils.json_to_sheet(d); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, weekLabel + '_积分');
                XLSX.writeFile(wb, currentClass + '_' + weekLabel + '_积分汇总.xlsx'); alert('导出成功。');
            } catch (err) { alert('导出失败：' + err.message); }
        }

        // ==================== 成绩分析模块 ====================

        // 1. 考试列表（统计看板）
        async function showExamListModule() {
            const c = document.getElementById('mainContent');
            c.innerHTML = `<div class="loading">正在加载考试数据...</div>`;
            try {
                const t = getToken();
                const r = await fetch(API_BASE + `/exams?className=${encodeURIComponent(currentClass)}`, { headers: { 'Authorization': 'Bearer ' + t } });
                if (!r.ok) throw new Error('加载失败');
                const data = await r.json();
                currentExamList = data;
                if (data.length === 0) { c.innerHTML = `<div class="empty-state"><div class="icon">📝</div><p>暂无考试数据，请先前往“成绩录入”</p></div>`; return; }
                let h = `<div class="points-header"><h2>📝 考试列表</h2><div class="points-actions"><span style="color:#666;font-size:14px;">当前班级：<b>${currentClass}</b></span></div></div><div class="points-table-container"><table class="points-table"><thead><tr><th>考试名称</th><th>参考人数</th><th>综合平均分</th><th>科目情况</th><th>操作</th></tr></thead><tbody>`;
                data.forEach(exam => {
                    h += `<tr><td><strong>${exam.examName}</strong></td><td>${exam.totalStudents} 人</td><td><span style="color:#667eea;font-weight:bold;font-size:16px;">${exam.overallAvg}</span> 分</td><td><div style="display:flex;flex-wrap:wrap;gap:5px;">${exam.subjectStats.map(s => `<span style="background:#f0f0ff;padding:2px 8px;border-radius:4px;font-size:12px;border:1px solid #ccc;">${s.subject}: 均分 ${s.avg}</span>`).join('')}</div></td><td><button class="btn btn-edit" data-act="viewExamDetails" data-a="${esc(JSON.stringify([`${exam.examId}`]))}">查看详情</button></td></tr>`;
                });
                h += `</tbody></table></div>`;
                c.innerHTML = h;
            } catch (e) { c.innerHTML = `<div class="empty-state">加载失败：${e.message}</div>`; }
        }

        // 补充：查看考试详情的跳转逻辑
        function viewExamDetails(examId) {
            // 跳转到单次分析，并自动选中该考试
            showExamAnalysisModule().then(() => {
                const sel = document.getElementById('analysisExamSelect');
                if (sel) {
                    sel.value = examId;
                    renderExamAnalysis();
                }
            });
        }

        // 2. 成绩录入
        function showScoreEntryModule() {
            const c = document.getElementById('mainContent');
            c.innerHTML = `
                <div class="points-header"><h2>✏️ 成绩录入</h2></div>
                <div class="class-info-banner" style="display:block;">
                    <div style="margin-bottom:15px; display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
                        <label style="font-weight:bold;">选择考试：</label>
                        <select id="entryExamSelect" style="padding:8px;border-radius:5px;border:1px solid #ddd;min-width:200px;">
                            <option value="26期中考试">26期中考试</option>
                            <option value="27期末考试">27期末考试</option>
                            <option value="月考1">月考1</option>
                            <option value="月考2">月考2</option>
                            <option value="自定义">--- 自定义 ---</option>
                        </select>
                        <input type="text" id="customExamName" style="padding:8px;border-radius:5px;border:1px solid #ddd;display:none;" placeholder="输入自定义考试名称">
                        
                        <label style="font-weight:bold;margin-left:20px;">科目：</label>
                        <select id="entrySubjectSelect" style="padding:8px;border-radius:5px;border:1px solid #ddd;">
                            <option value="语文">语文</option>
                            <option value="数学">数学</option>
                            <option value="英语">英语</option>
                            <option value="物理">物理</option>
                            <option value="化学">化学</option>
                            <option value="生物">生物</option>
                            <option value="历史">历史</option>
                            <option value="地理">地理</option>
                            <option value="政治">政治</option>
                            <option value="自定义科目">--- 自定义科目 ---</option>
                        </select>
                        <input type="text" id="customSubjectName" style="padding:8px;border-radius:5px;border:1px solid #ddd;display:none;" placeholder="输入自定义科目名称">

                        <button class="btn-add" style="margin-bottom:0;" data-act="renderScoreEntryTable" data-a="${esc(JSON.stringify([]))}">生成录入表</button>
                        <button class="btn-import" style="margin-bottom:0;" data-act="importScoreExcel" data-a="${esc(JSON.stringify([]))}">📥 导入成绩Excel</button>
                    </div>
                    <div style="font-size:12px;color:#666;">提示：Excel 导入格式需包含“学号”和“分数”两列。</div>
                </div>
                <div id="scoreEntryTableContainer"></div>
            `;
            document.getElementById('entryExamSelect').addEventListener('change', function() { document.getElementById('customExamName').style.display = this.value === '自定义' ? 'inline-block' : 'none'; });
            document.getElementById('entrySubjectSelect').addEventListener('change', function() { document.getElementById('customSubjectName').style.display = this.value === '自定义科目' ? 'inline-block' : 'none'; });
        }

        function renderScoreEntryTable() {
            let examName = document.getElementById('entryExamSelect').value;
            if (examName === '自定义') examName = document.getElementById('customExamName').value;
            if (!examName) { alert('请输入或选择考试名称'); return; }

            let subject = document.getElementById('entrySubjectSelect').value;
            if (subject === '自定义科目') subject = document.getElementById('customSubjectName').value;
            if (!subject) { alert('请输入或选择科目'); return; }

            const container = document.getElementById('scoreEntryTableContainer');
            if (rosterStudents.length === 0) { container.innerHTML = `<div class="empty-state">当前班级暂无花名册学生，请先添加学生</div>`; return; }
            let h = `<div style="margin-top:20px;"><h3 style="margin-bottom:10px;">${examName} - ${subject} 成绩录入表</h3><table class="points-table"><thead><tr><th>学号</th><th>姓名</th><th>分数 (0-100)</th></tr></thead><tbody>`;
            rosterStudents.forEach(s => { 
                h += `<tr><td>${s.studentId}</td><td>${s.name || ''}</td><td><input type="number" class="score-input" data-sid="${s.studentId}" data-sname="${s.name || ''}" data-subject="${subject}" min="0" max="100" placeholder="输入分数" style="width:100px;padding:5px;"></td></tr>`; 
            });
            h += `</tbody></table><div style="margin-top:20px; text-align:right;"><button class="btn-save" data-act="saveBatchScores" data-a="${esc(JSON.stringify([`${examName}`]))}">💾 保存该科成绩</button></div></div>`;
            container.innerHTML = h;
        }

        async function saveBatchScores(examName) {
            const inputs = document.querySelectorAll('.score-input');
            const scoresData = [];
            let hasError = false;
            inputs.forEach(input => {
                const val = parseFloat(input.value);
                if (!isNaN(val)) {
                    if (val < 0 || val > 100) { hasError = true; return; }
                    scoresData.push({ studentId: input.getAttribute('data-sid'), studentName: input.getAttribute('data-sname'), subject: input.getAttribute('data-subject'), score: val });
                }
            });
            if (hasError) { alert('分数必须在 0-100 之间'); return; }
            if (scoresData.length === 0) { alert('请至少录入一个学生的有效分数'); return; }
            try {
                const t = getToken();
                const r = await fetch(API_BASE + '/scores/batch', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + t }, body: JSON.stringify({ className: currentClass, examName, scoresData }) });
                const res = await r.json();
                if (res.success) { showToast('✅ 成绩保存成功！'); } else { alert('保存失败：' + res.error); }
            } catch (e) { alert('网络错误'); }
        }

        function importScoreExcel() {
            const examName = document.getElementById('entryExamSelect').value === '自定义' ? document.getElementById('customExamName').value : document.getElementById('entryExamSelect').value;
            if (!examName) { alert('请先选择或输入考试名称'); return; }
            const subject = document.getElementById('entrySubjectSelect').value === '自定义科目' ? document.getElementById('customSubjectName').value : document.getElementById('entrySubjectSelect').value;
            if (!subject) { alert('请先选择或输入科目'); return; }

            const input = document.createElement('input');
            input.type = 'file'; input.accept = '.xlsx,.xls';
            input.onchange = function(e) {
                const f = e.target.files[0]; if (!f) return;
                const r = new FileReader();
                r.onload = function(ev) {
                    try {
                        const d = new Uint8Array(ev.target.result);
                        const wb = XLSX.read(d, { type: 'array' });
                        const ws = wb.Sheets[wb.SheetNames[0]];
                        const jd = XLSX.utils.sheet_to_json(ws);
                        if (!jd || jd.length === 0) { alert('文件为空'); return; }
                        const inputs = document.querySelectorAll('.score-input');
                        const scoreMap = {};
                        jd.forEach(row => {
                            const sid = String(row['学号'] || '').trim();
                            const score = parseFloat(row['分数'] || row['成绩'] || row['score']);
                            if (sid && !isNaN(score)) scoreMap[sid] = score;
                        });
                        let matched = 0;
                        inputs.forEach(inp => {
                            const sid = inp.getAttribute('data-sid');
                            if (scoreMap[sid] !== undefined) { inp.value = scoreMap[sid]; matched++; }
                        });
                        alert(`解析完毕！匹配到 ${matched} 名学生成绩。请核对无误后点击保存。`);
                    } catch (err) { alert('文件解析失败：' + err.message); }
                };
                r.readAsArrayBuffer(f);
            };
            input.click();
        }

        // 3. 单次分析
        async function showExamAnalysisModule() {
            const c = document.getElementById('mainContent');
            if (currentExamList.length === 0) {
                c.innerHTML = `<div class="loading">正在加载考试数据...</div>`;
                const t = getToken();
                const r = await fetch(API_BASE + `/exams?className=${encodeURIComponent(currentClass)}`, { headers: { 'Authorization': 'Bearer ' + t } });
                currentExamList = await r.json();
            }
            if (currentExamList.length === 0) { c.innerHTML = `<div class="empty-state">暂无考试数据</div>`; return; }
            let options = currentExamList.map(e => `<option value="${e.examId}">${e.examName}</option>`).join('');
            c.innerHTML = `<div class="points-header"><h2>📊 单次分析</h2><div class="points-actions"><select id="analysisExamSelect" style="padding:10px;border-radius:5px;border:2px solid #667eea;" data-act="renderExamAnalysis" data-a="${esc(JSON.stringify([]))}">${options}</select></div></div><div id="examAnalysisContent"></div>`;
            renderExamAnalysis();
        }

        async function renderExamAnalysis() {
            const examId = document.getElementById('analysisExamSelect').value;
            const exam = currentExamList.find(e => e.examId === examId);
            if (!exam) return;
            const container = document.getElementById('examAnalysisContent');
            container.innerHTML = `<div class="loading">正在进行测量学诊断...</div>`;
            let raw = [];
            try {
                const t = getToken();
                const r = await fetch(API_BASE + `/scores/exam/${examId}`, { headers: { 'Authorization': 'Bearer ' + t } });
                const d = await r.json();
                if (Array.isArray(d)) raw = d;
            } catch (e) { console.error('获取原始成绩失败:', e); }

            let h = `<div class="class-info-banner"><span>考试名称：<b>${exam.examName}</b></span><span>参考人数：<b>${exam.totalStudents}</b> 人</span><span>综合平均分：<b>${exam.overallAvg}</b> 分</span></div>`;
            h += `<div class="points-table-container"><table class="points-table"><thead><tr><th>科目</th><th>参考人数</th><th>平均分</th><th>最高分</th><th>最低分</th><th>优秀率 (≥85)</th><th>及格率 (≥60)</th></tr></thead><tbody>`;
            exam.subjectStats.forEach(s => { h += `<tr><td><strong>${s.subject}</strong></td><td>${s.count}</td><td class="points-positive">${s.avg}</td><td style="color:#4CAF50;">${s.max}</td><td style="color:#f44336;">${s.min}</td><td>${s.excellentRate}%</td><td>${s.passRate}%</td></tr>`; });
            h += `</tbody></table></div>`;

            if (!raw.length) {
                h += `<div class="empty-state" style="margin-top:20px;">该考试暂无可用原始成绩，无法计算难度/区分度</div>`;
                container.innerHTML = h;
                return;
            }
            const fullScore = Math.max(100, ...exam.subjectStats.map(s => parseFloat(s.max) || 0));
            const stats = computeExamMetrics(raw, fullScore);
            const keys = Object.keys(stats);
            const n = keys.length ? Math.max(...keys.map(k => stats[k].count)) : 0;
            h += `<h3 style="margin:25px 0 10px;">📐 测量学诊断（难度 × 区分度）</h3>`;
            if (n < 20) h += `<div style="background:#fff3e0;border-left:4px solid #ff9800;padding:10px;margin-bottom:10px;font-size:13px;">当前样本量 ${n} 人，区分度结果仅供参考，不作为唯一决策依据。</div>`;
            h += `<div class="points-table-container"><table class="points-table"><thead><tr><th>科目</th><th>N</th><th>平均分</th><th>标准差</th><th>难度P</th><th>区分度D</th><th>得分率</th><th>判读</th></tr></thead><tbody>`;
            keys.forEach(k => {
                const s = stats[k];
                let verdict = '', color = '#333';
                if (s.p >= 0.4 && s.p <= 0.7 && s.d >= 0.3) { verdict = '黄金题：真实差异，可做分层诊断'; color = '#4CAF50'; }
                else if (s.p < 0.4 && s.d < 0.2) { verdict = '全班性漏洞：优先排查教学环节/命题'; color = '#f44336'; }
                else if (s.p > 0.9 && s.d < 0.2) { verdict = '送分题：占比过高会掩盖问题'; color = '#ff9800'; }
                else if (s.p < 0.4 && s.d >= 0.3) { verdict = '拔尖题：可用于培优，不作全班依据'; color = '#667eea'; }
                else if (s.d < 0.2) { verdict = '区分不足：检查命题或教学覆盖'; color = '#ff9800'; }
                else { verdict = '基本正常'; }
                h += `<tr><td><strong>${k}</strong></td><td>${s.count}</td><td>${s.avg}</td><td>${s.sd}</td><td>${s.p}</td><td style="color:${s.d >= 0.3 ? '#4CAF50' : s.d < 0.2 ? '#f44336' : '#ff9800'};font-weight:bold;">${s.d}</td><td>${s.rate}%</td><td style="color:${color};font-size:13px;">${verdict}</td></tr>`;
            });
            h += `</tbody></table></div>`;
            const weak = keys.filter(k => stats[k].rate < 70).sort((a, b) => stats[a].rate - stats[b].rate);
            h += `<div style="background:#f8f9fa;border-left:4px solid #667eea;padding:15px;margin-top:20px;"><h3 style="margin-bottom:10px;">🎯 诊断结论与教学建议</h3>`;
            if (weak.length) {
                h += `<p style="font-size:13px;line-height:1.8;">得分率低于 70% 的科目：<b>${weak.join('、')}</b>。其中 <b>${weak[0]}</b> 最低（${stats[weak[0]].rate}%）。</p>`;
                const classWide = weak.filter(k => stats[k].d < 0.2);
                if (classWide.length) h += `<p style="font-size:13px;line-height:1.8;">${classWide.join('、')} 属于<b>得分率低且区分度低</b>——这是全班性教学环节缺口，建议本周内安排 1 课时专题重讲，配 3-5 道变式练习，下次小测复测得分率，而不是让学生自行看书。</p>`;
                const layered = weak.filter(k => stats[k].d >= 0.2);
                if (layered.length) h += `<p style="font-size:13px;line-height:1.8;">${layered.join('、')} 区分度较高，说明是<b>班级分层差异</b>而非全班性漏洞。建议分 A/B 两层：A 层布置拓展任务，B 层安排 20 分钟小组辅导 + 基础变式练习。</p>`;
            } else {
                h += `<p style="font-size:13px;line-height:1.8;">本次各科目得分率均在 70% 以上，整体掌握良好。保持现有教学节奏，关注个别学生即可。</p>`;
            }
            h += `<p style="font-size:12px;color:#999;margin-top:10px;">说明：难度P=平均分/满分；区分度D=前27%高分组得分率−后27%低分组得分率；标准差反映分数离散程度。单次数据存在偶然性，建议结合多次考试趋势判断。</p></div>`;
            container.innerHTML = h;
        }

        function computeExamMetrics(raw, fullScore) {
            const full = fullScore || 100;
            const bySubject = {};
            raw.forEach(d => {
                const s = d.subject || d.subjectName || '未分类';
                const score = parseFloat(d.score);
                if (isNaN(score)) return;
                if (!bySubject[s]) bySubject[s] = [];
                bySubject[s].push(score);
            });
            const out = {};
            Object.keys(bySubject).forEach(s => {
                const arr = bySubject[s].slice().sort((a, b) => a - b);
                const n = arr.length;
                if (!n) return;
                const avg = arr.reduce((a, b) => a + b, 0) / n;
                const variance = arr.reduce((sum, x) => sum + (x - avg) * (x - avg), 0) / n;
                const sd = Math.sqrt(variance);
                const p = avg / full;
                const k = Math.max(1, Math.round(n * 0.27));
                const low = arr.slice(0, k), high = arr.slice(n - k);
                const lowAvg = low.reduce((a, b) => a + b, 0) / low.length;
                const highAvg = high.reduce((a, b) => a + b, 0) / high.length;
                const d = (highAvg - lowAvg) / full;
                out[s] = {
                    count: n,
                    avg: avg.toFixed(1),
                    sd: sd.toFixed(1),
                    p: p.toFixed(2),
                    d: d.toFixed(2),
                    rate: (p * 100).toFixed(1)
                };
            });
            return out;
        }

        // 4. 个人趋势 (雷达图/折线图)
        async function showTrendAnalysisModule() {
            const c = document.getElementById('mainContent');
            let studentOptions = rosterStudents.map(s => `<option value="${s.studentId}">${s.name || ''} (${s.studentId})</option>`).join('');
            
            c.innerHTML = `
                <div class="points-header">
                    <h2>📈 个人趋势分析</h2>
                    <div class="points-actions">
                        <select id="trendStudentSelect" style="padding:10px;border-radius:5px;border:2px solid #667eea;" data-act="renderStudentTrend" data-a="${esc(JSON.stringify([]))}">
                            ${studentOptions}
                        </select>
                    </div>
                </div>
                <div id="trendChartContainer" style="margin-top:30px; display:flex; justify-content:center;"></div>
            `;
            renderStudentTrend();
        }

        async function renderStudentTrend() {
            const studentId = document.getElementById('trendStudentSelect').value;
            if (!studentId) return;
            const container = document.getElementById('trendChartContainer');
            container.innerHTML = '<div class="loading">加载成绩轨迹中...</div>';
            try {
                const t = getToken();
                const r = await fetch(API_BASE + `/scores/student/${studentId}?className=${encodeURIComponent(currentClass)}`, { headers: { 'Authorization': 'Bearer ' + t } });
                
                // 修复 data.forEach is not a function：如果后端返回错误，直接抛出
                const data = await r.json();
                if (!Array.isArray(data)) {
                    container.innerHTML = `<div class="empty-state" style="color:red;">获取失败：${data.error || '接口返回格式错误'}</div>`; 
                    return;
                }

                if (data.length === 0) { container.innerHTML = `<div class="empty-state">该生暂无成绩记录</div>`; return; }
                
                const examMap = {};
                data.forEach(d => { if (!examMap[d.exam_name]) examMap[d.exam_name] = {}; examMap[d.exam_name][d.subject] = d.score; });
                const examNames = Object.keys(examMap);
                const latestExam = examNames[examNames.length - 1];
                const latestScores = examMap[latestExam];
                const subjects = Object.keys(latestScores);
                
                // 如果只有1门或2门课，用柱状图展示，否则用雷达图
                if (subjects.length < 3) { 
                    let barsHtml = subjects.map(s => `
                        <div style="margin:15px 0; display:flex; align-items:center; justify-content:center; gap:15px;">
                            <span style="width:80px; text-align:right; font-weight:bold; color:#555;">${s}</span>
                            <div style="width:250px; background:#eee; height:20px; border-radius:10px; overflow:hidden; position:relative;">
                                <div style="height:100%; width:${latestScores[s]}%; background:linear-gradient(90deg, #667eea, #764ba2); border-radius:10px;"></div>
                            </div>
                            <span style="width:40px; text-align:left; color:#667eea; font-weight:bold;">${latestScores[s]}分</span>
                        </div>
                    `).join('');
                    
                    container.innerHTML = `
                        <div style="text-align:center; width:100%;">
                            <h3 style="margin-bottom:20px;">${latestExam} 成绩概况</h3>
                            <div style="background:white; padding:20px; border-radius:8px; box-shadow:0 2px 10px rgba(0,0,0,0.05); max-width:500px; margin:0 auto;">
                                ${barsHtml}
                            </div>
                            <p style="color:#999; margin-top:20px; font-size:12px;">说明：科目少于 3 门，暂不显示雷达图。</p>
                        </div>
                    `; 
                    return; 
                }
                
                container.innerHTML = `<div style="text-align:center;"><h3 style="margin-bottom:15px;">${latestExam} 成绩雷达图</h3><canvas id="radarCanvas" width="400" height="400"></canvas><div style="margin-top:20px; color:#666;">${subjects.map(s => `<span style="margin:0 10px;">${s}: <b>${latestScores[s]}</b>分</span>`).join('')}</div></div>`;
                drawRadarChart('radarCanvas', subjects, subjects.map(s => latestScores[s]));
            } catch (e) { 
                container.innerHTML = `<div class="empty-state" style="color:red;">加载失败：${e.message}</div>`; 
            }
        }

        function drawRadarChart(canvasId, labels, data) {
            const canvas = document.getElementById(canvasId);
            const ctx = canvas.getContext('2d');
            const centerX = canvas.width / 2;
            const centerY = canvas.height / 2;
            const radius = Math.min(centerX, centerY) - 40;
            const sides = labels.length;
            const angleStep = (Math.PI * 2) / sides;
            const maxScore = 100;
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            const levels = 5;
            for (let i = 1; i <= levels; i++) {
                const r = (radius / levels) * i;
                ctx.beginPath();
                for (let j = 0; j < sides; j++) {
                    const angle = j * angleStep - Math.PI / 2;
                    const x = centerX + Math.cos(angle) * r;
                    const y = centerY + Math.sin(angle) * r;
                    if (j === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
                }
                ctx.closePath(); ctx.strokeStyle = '#ddd'; ctx.stroke();
            }
            ctx.fillStyle = '#333'; ctx.font = '12px sans-serif'; ctx.textAlign = 'center';
            for (let i = 0; i < sides; i++) {
                const angle = i * angleStep - Math.PI / 2;
                const x = centerX + Math.cos(angle) * radius;
                const y = centerY + Math.sin(angle) * radius;
                ctx.beginPath(); ctx.moveTo(centerX, centerY); ctx.lineTo(x, y); ctx.strokeStyle = '#ddd'; ctx.stroke();
                const textX = centerX + Math.cos(angle) * (radius + 20);
                const textY = centerY + Math.sin(angle) * (radius + 20);
                ctx.fillText(labels[i], textX, textY);
            }
            ctx.beginPath();
            for (let i = 0; i < sides; i++) {
                const val = Math.min(data[i], maxScore);
                const r = (val / maxScore) * radius;
                const angle = i * angleStep - Math.PI / 2;
                const x = centerX + Math.cos(angle) * r;
                const y = centerY + Math.sin(angle) * r;
                if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
            }
            ctx.closePath(); ctx.fillStyle = 'rgba(102, 126, 234, 0.4)'; ctx.fill(); ctx.strokeStyle = '#667eea'; ctx.lineWidth = 2; ctx.stroke();
            for (let i = 0; i < sides; i++) {
                const val = Math.min(data[i], maxScore);
                const r = (val / maxScore) * radius;
                const angle = i * angleStep - Math.PI / 2;
                const x = centerX + Math.cos(angle) * r;
                const y = centerY + Math.sin(angle) * r;
                ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fillStyle = '#667eea'; ctx.fill();
            }
        }

        // 5. 考试情况（成绩单页面）
        async function showSubjectSettingsModule() {
            const c = document.getElementById('mainContent');
            
            // 如果没有加载过考试列表，先加载
            if (currentExamList.length === 0) {
                c.innerHTML = `<div class="loading">加载中...</div>`;
                try {
                    const t = getToken();
                    const r = await fetch(API_BASE + `/exams?className=${encodeURIComponent(currentClass)}`, { headers: { 'Authorization': 'Bearer ' + t } });
                    currentExamList = await r.json();
                } catch (e) {
                    c.innerHTML = `<div class="empty-state">加载失败</div>`;
                    return;
                }
            }

            if (currentExamList.length === 0) {
                c.innerHTML = `<div class="empty-state">暂无考试数据，请先录入成绩</div>`;
                return;
            }

            let examOptions = currentExamList.map(e => `<option value="${e.examId}">${e.examName}</option>`).join('');

            c.innerHTML = `
                <div class="points-header">
                    <h2>⚙️ 考试情况 (全班成绩单)</h2>
                    <div class="points-actions">
                        <select id="reportExamSelect" style="padding:10px; border-radius:5px; border:2px solid #667eea; font-size:14px;" data-act="renderExamReport" data-a="${esc(JSON.stringify([]))}">
                            ${examOptions}
                        </select>
                        <button class="btn-export" data-act="exportExamReport" data-a="${esc(JSON.stringify([]))}">📤 导出成绩单</button>
                    </div>
                </div>
                <div id="examReportContent"></div>
            `;
            renderExamReport();
        }

        async function renderExamReport() {
            const examId = document.getElementById('reportExamSelect').value;
            const exam = currentExamList.find(e => e.examId === examId);
            if (!exam) return;
            
            const container = document.getElementById('examReportContent');
            container.innerHTML = `<div class="loading">正在生成成绩单...</div>`;

            try {
                const t = getToken();
                const r = await fetch(API_BASE + `/scores/exam/${examId}`, { headers: { 'Authorization': 'Bearer ' + t } });
                const data = await r.json(); // 获取该考试的所有原始成绩

                if (!Array.isArray(data)) {
                    container.innerHTML = `<div class="empty-state" style="color:red;">获取失败：${data.error}</div>`; 
                    return;
                }

                // 将数据转换为学生维度的成绩单
                const studentMap = {};
                const subjectSet = new Set();

                data.forEach(d => {
                    if (!studentMap[d.student_id]) {
                        studentMap[d.student_id] = { studentId: d.student_id, studentName: d.student_name, scores: {}, total: 0 };
                    }
                    studentMap[d.student_id].scores[d.subject] = d.score;
                    studentMap[d.student_id].total += d.score;
                    subjectSet.add(d.subject);
                });

                const subjects = Array.from(subjectSet);
                const students = Object.values(studentMap);
                
                // 按总分降序排序
                students.sort((a, b) => b.total - a.total);

                // 渲染表格
                let h = `<div class="points-table-container"><table class="points-table"><thead><tr><th style="width:80px;">排名</th><th>学号</th><th>姓名</th>`;
                subjects.forEach(sub => h += `<th>${sub}</th>`);
                h += `<th style="color:#FFD700; font-weight:bold;">总分</th></tr></thead><tbody>`;

                students.forEach((s, index) => {
                    const rankClass = index === 0 ? 'rank-1' : index === 1 ? 'rank-2' : index === 2 ? 'rank-3' : 'rank-normal';
                    h += `<tr>
                        <td><span class="rank-badge ${rankClass}">${index + 1}</span></td>
                        <td>${s.studentId}</td>
                        <td><strong>${s.studentName}</strong></td>`;
                    
                    subjects.forEach(sub => {
                        const score = s.scores[sub] !== undefined ? s.scores[sub] : '-';
                        const color = score >= 85 ? '#4CAF50' : score < 60 ? '#f44336' : '#333';
                        h += `<td style="color:${color}; font-weight:bold;">${score}</td>`;
                    });

                    h += `<td style="color:#667eea; font-weight:bold; font-size:15px;">${s.total}</td></tr>`;
                });
                
                h += `</tbody></table></div>`;
                container.innerHTML = h;

            } catch (e) {
                container.innerHTML = `<div class="empty-state" style="color:red;">加载失败：${e.message}</div>`;
            }
        }

        function exportExamReport() {
            const examId = document.getElementById('reportExamSelect').value;
            const exam = currentExamList.find(e => e.examId === examId);
            if (!exam) return;
            
            try {
                const t = getToken(); // 这里用同步方式可能不安全，但为了简化，我们直接调用接口
                fetch(API_BASE + `/scores/exam/${examId}`, { headers: { 'Authorization': 'Bearer ' + t } })
                .then(r => r.json())
                .then(data => {
                    if (!Array.isArray(data)) { alert('数据获取失败'); return; }

                    const studentMap = {};
                    const subjectSet = new Set();
                    data.forEach(d => {
                        if (!studentMap[d.student_id]) studentMap[d.student_id] = { '学号': d.student_id, '姓名': d.student_name, '总分': 0 };
                        studentMap[d.student_id][d.subject] = d.score;
                        studentMap[d.student_id]['总分'] += d.score;
                        subjectSet.add(d.subject);
                    });

                    const students = Object.values(studentMap);
                    students.sort((a, b) => b['总分'] - a['总分']);
                    
                    const exportData = students.map((s, i) => {
                        return { '排名': i + 1, ...s };
                    });

                    const ws = XLSX.utils.json_to_sheet(exportData);
                    const wb = XLSX.utils.book_new();
                    XLSX.utils.book_append_sheet(wb, ws, '成绩单');
                    XLSX.writeFile(wb, `${currentClass}_${exam.examName}_成绩单.xlsx`);
                })
                .catch(err => alert('导出失败：' + err.message));
            } catch (e) {
                alert('导出失败：' + e.message);
            }
        }

        // ==================== 课程表模块 ====================
        function loadAllSchedules() { const s = localStorage.getItem('all_schedules_' + currentClass); allSchedules = s ? JSON.parse(s) : {}; }
        function loadMainSchedule() { 
            const sc = document.getElementById('module-schedule-main'); if (!sc) return; 
            if (!currentClass) { sc.innerHTML = '<div class="empty-state"><div class="icon">📅</div><p>请选择班级</p></div>'; return; } 
            const names = Object.keys(allSchedules); 
            if (!names.length) { currentScheduleName = '我的课表'; allSchedules[currentScheduleName] = { periodTimes: JSON.parse(JSON.stringify(defaultPeriodTimes)), courses: [] }; persistAllSchedules(); } else { currentScheduleName = names[0]; } 
            scheduleData = allSchedules[currentScheduleName].courses || []; renderMainSchedule(); 
        }
        function renderMainSchedule() { 
            const c = document.getElementById('module-schedule-main'); if (!c) return; 
            const cs = allSchedules[currentScheduleName] || { periodTimes: [], courses: [] }; const pt = cs.periodTimes || []; const names = Object.keys(allSchedules); const hasPeriods = pt.length > 0; 
            let h = `<div class="schedule-header"><input type="text" class="schedule-title-input" id="scheduleTitleInput" value="${currentScheduleName}"><select class="schedule-selector" id="scheduleSelector" data-act="switchSchedule" data-a="${esc(JSON.stringify(['@this.value']))}"><option value="">切换课表</option>${names.map(n=>`<option value="${n}" ${n===currentScheduleName?'selected':''}>${n}</option>`).join('')}</select><div class="schedule-actions"><button class="btn-save" data-act="saveSchedule" data-a="${esc(JSON.stringify([]))}">💾 保存</button><button class="btn-export" data-act="exportSchedule" data-a="${esc(JSON.stringify([]))}">📤 导出</button><button class="btn-import" data-act="showImportForm" data-a="${esc(JSON.stringify([]))}">📥 导入</button><button class="btn-clear" data-act="showClearConfirm" data-a="${esc(JSON.stringify([]))}">🗑️ 清空课程</button><button class="btn-delete" style="padding:10px 20px;margin-bottom:20px;" data-act="showDeleteScheduleConfirm" data-a="${esc(JSON.stringify([]))}">❌ 删除整个课表</button><button class="btn-new" data-act="showNewScheduleForm" data-a="${esc(JSON.stringify([]))}">📄 新建课表</button></div></div><div id="newScheduleFormContainer"></div><div id="importFormContainer"></div><div id="clearConfirmContainer"></div><div id="deleteScheduleConfirmContainer"></div>`; 
            if (!hasPeriods) { h += `<div class="empty-schedule"><div class="icon">📅</div><p>当前课程表已清空，没有任何节次</p><button class="btn-add" data-act="resetScheduleToDefault" data-a="${esc(JSON.stringify([]))}" style="font-size:16px;padding:12px 30px;">🔄 恢复默认8节课程</button><p style="margin-top:20px;font-size:13px;">或点击各时间段的"+"按钮添加节次</p></div>`; } 
            else { 
                h += `<div class="schedule-container"><table class="schedule-table"><thead><tr><th class="time-slot-header">时间段</th><th class="period-time-header">节数/时间</th>${weekDays.map(d=>`<th class="day-header">${d}</th>`).join('')}</tr></thead><tbody>`; 
                timeSlots.forEach(ts => { 
                    const ps = pt.filter(p => p.timeSlot === ts); 
                    if (ps.length === 0) { h += `<tr><td class="period-group-header">${ts}<button class="add-period-btn" data-act="addPeriod" data-a="${esc(JSON.stringify([`${ts}`]))}" title="添加节数">+</button></td><td colspan="${weekDays.length + 1}" style="color:#999;font-size:12px;padding:10px;">暂无节次，点击左侧"+"添加</td></tr>`; } 
                    else { 
                        ps.forEach((p, idx) => { 
                            h += '<tr>'; 
                            if (idx === 0) h += `<td class="period-group-header" rowspan="${ps.length}">${ts}<button class="add-period-btn" data-act="addPeriod" data-a="${esc(JSON.stringify([`${ts}`]))}" title="添加节数">+</button></td>`; 
                            h += `<td class="period-time-cell"><span class="period-label" data-act="editPeriodLabel" data-a="${esc(JSON.stringify([p.period]))}" title="点击修改节数名称">${p.periodLabel||'第'+p.period+'节'}</span><span class="period-time" data-act="editPeriodTime" data-a="${esc(JSON.stringify([p.period]))}" title="点击修改时间">${p.startTime}-${p.endTime}</span><button class="delete-period-btn" data-act="removePeriod" data-a="${esc(JSON.stringify([p.period]))}" title="删除这一节">×</button></td>`; 
                            for (let d = 1; d <= weekDays.length; d++) { 
                                const course = scheduleData.find(x => x.day === d && x.period === p.period); 
                                if (course) h += `<td class="course-cell" data-act="editCourseInline" data-a="${esc(JSON.stringify([d, p.period]))}" title="点击编辑课程"><span class="course-name">${course.courseName||''}</span><span class="class-name">${course.className||''}</span></td>`; 
                                else h += `<td class="course-cell" data-act="editCourseInline" data-a="${esc(JSON.stringify([d, p.period]))}" title="点击添加课程"><span class="edit-hint">+ 添加</span></td>`; 
                            } 
                            h += '</tr>'; 
                        }); 
                    } 
                }); 
                h += '</tbody></table></div>'; 
            } 
            c.innerHTML = h; 
        }
        function addPeriod(ts) { const cs = allSchedules[currentScheduleName]; if (!cs) return; if (!cs.periodTimes) cs.periodTimes = []; const ps = cs.periodTimes.filter(p => p.timeSlot === ts); let maxP = 0; cs.periodTimes.forEach(p => { if (p.period > maxP) maxP = p.period; }); const np = maxP + 1; let st = '08:00', et = '08:45'; if (ps.length) { const lp = ps[ps.length-1]; st = lp.endTime; et = addMinutes(lp.endTime, 45); } else { const dt = { '早上':{start:'07:30',end:'08:15'}, '上午':{start:'09:30',end:'10:15'}, '下午':{start:'14:00',end:'14:45'}, '晚上':{start:'19:00',end:'19:45'} }; st = dt[ts].start; et = dt[ts].end; } cs.periodTimes.push({ period: np, periodLabel: '第'+np+'节', timeSlot: ts, startTime: st, endTime: et }); cs.periodTimes.sort((a,b) => a.period - b.period); scheduleData = cs.courses || []; persistAllSchedules(); renderMainSchedule(); }
        function removePeriod(p) { const cs = allSchedules[currentScheduleName]; if (!cs) return; cs.periodTimes = (cs.periodTimes || []).filter(x => x.period !== p); cs.courses = (cs.courses || []).filter(x => x.period !== p); scheduleData = cs.courses; persistAllSchedules(); renderMainSchedule(); }
        function switchSchedule(n) { if (!n) return; currentScheduleName = n; scheduleData = allSchedules[n].courses || []; const ti = document.getElementById('scheduleTitleInput'); if (ti) ti.value = n; renderMainSchedule(); }
        function editPeriodLabel(p) { const cs = allSchedules[currentScheduleName]; const pi = (cs.periodTimes||[]).find(x => x.period === p); if (!pi) return; const el = event.target; const cl = pi.periodLabel || ('第'+p+'节'); el.innerHTML = `<input type="text" class="inline-editor" id="editPeriodLabelInput" value="${cl}"><div class="inline-edit-actions"><button class="btn btn-confirm" data-act="savePeriodLabel" data-a="${esc(JSON.stringify([p]))}">确定</button><button class="btn btn-cancel-inline" data-act="renderMainSchedule" data-a="${esc(JSON.stringify([]))}">取消</button></div>`; setTimeout(() => { const i = document.getElementById('editPeriodLabelInput'); if (i) { i.focus(); i.select(); } }, 50); }
        function savePeriodLabel(p) { const v = document.getElementById('editPeriodLabelInput').value.trim(); if (!v) return; const cs = allSchedules[currentScheduleName]; const pi = (cs.periodTimes||[]).find(x => x.period === p); if (pi) pi.periodLabel = v; persistAllSchedules(); renderMainSchedule(); }
        function editPeriodTime(p) { const cs = allSchedules[currentScheduleName]; const pi = (cs.periodTimes||[]).find(x => x.period === p); if (!pi) return; const el = event.target; el.innerHTML = `<input type="time" class="inline-editor" id="editStartTimeInput" value="${pi.startTime}"><input type="time" class="inline-editor" id="editEndTimeInput" value="${pi.endTime}"><div class="inline-edit-actions"><button class="btn btn-confirm" data-act="savePeriodTime" data-a="${esc(JSON.stringify([p]))}">确定</button><button class="btn btn-cancel-inline" data-act="renderMainSchedule" data-a="${esc(JSON.stringify([]))}">取消</button></div>`; setTimeout(() => { const i = document.getElementById('editStartTimeInput'); if (i) i.focus(); }, 50); }
        function savePeriodTime(p) { const st = document.getElementById('editStartTimeInput').value; const et = document.getElementById('editEndTimeInput').value; if (!st || !et) return; const cs = allSchedules[currentScheduleName]; const pi = (cs.periodTimes||[]).find(x => x.period === p); if (pi) { pi.startTime = st; pi.endTime = et; } persistAllSchedules(); renderMainSchedule(); }
        function editCourseInline(d, p) { const cell = event.target.closest('.course-cell'); if (!cell) return; const ec = scheduleData.find(x => x.day === d && x.period === p); cell.innerHTML = `<input type="text" class="inline-editor" id="editCourseNameInput" value="${ec?ec.courseName:''}" placeholder="课程名"><input type="text" class="inline-editor" id="editClassNameInput" value="${ec?ec.className:''}" placeholder="班级"><div class="inline-edit-actions"><button class="btn btn-confirm" data-act="saveCourseInline" data-a="${esc(JSON.stringify([d, p]))}">确定</button><button class="btn btn-cancel-inline" data-act="renderMainSchedule" data-a="${esc(JSON.stringify([]))}">取消</button></div>`; setTimeout(() => { const i = document.getElementById('editCourseNameInput'); if (i) i.focus(); }, 50); }
        function saveCourseInline(d, p) { const cn = document.getElementById('editCourseNameInput').value.trim(); const cl = document.getElementById('editClassNameInput').value.trim(); if (!cn) return; const ec = scheduleData.find(x => x.day === d && x.period === p); if (ec) { ec.courseName = cn; ec.className = cl; } else scheduleData.push({ day: d, period: p, courseName: cn, className: cl }); persistAllSchedules(); renderMainSchedule(); }
        function saveSchedule() { if (!currentClass) return; const ti = document.getElementById('scheduleTitleInput'); const nn = ti ? ti.value.trim() : currentScheduleName; if (!nn) return; if (nn !== currentScheduleName) { const od = allSchedules[currentScheduleName]; delete allSchedules[currentScheduleName]; allSchedules[nn] = od; currentScheduleName = nn; } if (!allSchedules[currentScheduleName]) allSchedules[currentScheduleName] = { periodTimes: [], courses: [] }; allSchedules[currentScheduleName].courses = scheduleData; persistAllSchedules(); const btn = event.target; const ot = btn.textContent; btn.textContent = '✅ 已保存'; btn.style.background = '#4CAF50'; setTimeout(() => { btn.textContent = ot; btn.style.background = ''; }, 2000); renderMainSchedule(); }
        function exportSchedule() { try { const cs = allSchedules[currentScheduleName]; const d = { scheduleName: currentScheduleName, periodTimes: cs.periodTimes || [], courses: scheduleData, exportedAt: new Date().toISOString() }; const json = JSON.stringify(d, null, 2); const blob = new Blob([json], { type: 'application/json' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = currentScheduleName + '_' + currentClass + '.json'; document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url); alert('课表已导出。'); } catch(e) { alert('导出失败：' + e.message); } }
        function showImportForm() { document.getElementById('importFormContainer').innerHTML = `<div style="background:#e0f7fa;border:2px solid #00bcd4;border-radius:5px;padding:10px;margin-bottom:10px;"><div class="new-schedule-form"><input type="file" id="importFileInput" accept=".json" data-act="handleImportFile" data-a="${esc(JSON.stringify(['@this']))}"><button class="btn btn-cancel-inline" data-act="cancelImport" data-a="${esc(JSON.stringify([]))}">取消</button></div></div>`; }
        function handleImportFile(i) { const f = i.files[0]; if (!f) return; const r = new FileReader(); r.onload = function(e) { try { const d = JSON.parse(e.target.result); if (!d.periodTimes || !d.courses) { alert('无效文件'); return; } let nn = d.scheduleName || '导入的课表'; let idx = 1; while (allSchedules[nn]) { nn = d.scheduleName + '_' + idx; idx++; } allSchedules[nn] = { periodTimes: d.periodTimes, courses: d.courses }; currentScheduleName = nn; scheduleData = d.courses; persistAllSchedules(); document.getElementById('importFormContainer').innerHTML = ''; renderMainSchedule(); alert('课表导入成功！'); } catch (err) { alert('解析失败：' + err.message); } }; r.readAsText(f); }
        function cancelImport() { document.getElementById('importFormContainer').innerHTML = ''; }
        function showClearConfirm() { document.getElementById('clearConfirmContainer').innerHTML = `<div style="background:#fff3e0;border:2px solid #ff9800;border-radius:5px;padding:10px;margin-bottom:10px;display:flex;align-items:center;gap:10px;flex-wrap:wrap;"><span>确定要清空当前课程表的所有课程吗？（保留节次）</span><button class="btn btn-clear" data-act="confirmClearSchedule" data-a="${esc(JSON.stringify([]))}">确定清空</button><button class="btn btn-cancel-inline" data-act="cancelClearConfirm" data-a="${esc(JSON.stringify([]))}">取消</button></div>`; }
        function confirmClearSchedule() { const cs = allSchedules[currentScheduleName]; if (cs) { cs.courses = []; } scheduleData = []; persistAllSchedules(); document.getElementById('clearConfirmContainer').innerHTML = ''; renderMainSchedule(); }
        function cancelClearConfirm() { document.getElementById('clearConfirmContainer').innerHTML = ''; }
        function showDeleteScheduleConfirm() { document.getElementById('deleteScheduleConfirmContainer').innerHTML = `<div style="background:#ffebee;border:2px solid #f44336;border-radius:5px;padding:10px;margin-bottom:10px;display:flex;align-items:center;gap:10px;flex-wrap:wrap;"><span>⚠️ 确定要删除整个课程表「${currentScheduleName}」吗？此操作不可恢复！</span><button class="btn btn-delete" data-act="confirmDeleteSchedule" data-a="${esc(JSON.stringify([]))}">确定删除</button><button class="btn btn-cancel-inline" data-act="cancelDeleteScheduleConfirm" data-a="${esc(JSON.stringify([]))}">取消</button></div>`; }
        function confirmDeleteSchedule() { delete allSchedules[currentScheduleName]; persistAllSchedules(); const remaining = Object.keys(allSchedules); if (remaining.length > 0) { currentScheduleName = remaining[0]; scheduleData = allSchedules[currentScheduleName].courses || []; } else { currentScheduleName = ''; scheduleData = []; } document.getElementById('deleteScheduleConfirmContainer').innerHTML = ''; if (!currentScheduleName) { document.getElementById('module-schedule-main').innerHTML = `<div class="empty-schedule"><div class="icon">📅</div><p>所有课程表已删除</p><button class="btn-add" data-act="createFirstSchedule" data-a="${esc(JSON.stringify([]))}" style="font-size:16px;padding:12px 30px;">📄 创建新课程表</button></div>`; } else { renderMainSchedule(); } }
        function cancelDeleteScheduleConfirm() { document.getElementById('deleteScheduleConfirmContainer').innerHTML = ''; }
        function createFirstSchedule() { currentScheduleName = '我的课表'; allSchedules[currentScheduleName] = { periodTimes: JSON.parse(JSON.stringify(defaultPeriodTimes)), courses: [] }; scheduleData = []; persistAllSchedules(); renderMainSchedule(); }
        function resetScheduleToDefault() { const cs = allSchedules[currentScheduleName]; if (!cs) { allSchedules[currentScheduleName] = { periodTimes: JSON.parse(JSON.stringify(defaultPeriodTimes)), courses: [] }; } else { cs.periodTimes = JSON.parse(JSON.stringify(defaultPeriodTimes)); cs.courses = []; } scheduleData = []; persistAllSchedules(); renderMainSchedule(); }
        function showNewScheduleForm() { document.getElementById('newScheduleFormContainer').innerHTML = `<div style="background:#e3f2fd;border:2px solid #2196f3;border-radius:5px;padding:10px;margin-bottom:10px;"><div class="new-schedule-form"><input type="text" id="newScheduleNameInput" placeholder="输入新课表名称"><button class="btn btn-new" data-act="confirmNewSchedule" data-a="${esc(JSON.stringify([]))}">创建</button><button class="btn btn-cancel-inline" data-act="cancelNewSchedule" data-a="${esc(JSON.stringify([]))}">取消</button></div></div>`; setTimeout(() => { const i = document.getElementById('newScheduleNameInput'); if (i) i.focus(); }, 50); }
        function confirmNewSchedule() { const nn = document.getElementById('newScheduleNameInput').value.trim(); if (!nn) return; if (allSchedules[nn]) { alert('已存在'); return; } allSchedules[nn] = { periodTimes: JSON.parse(JSON.stringify(defaultPeriodTimes)), courses: [] }; currentScheduleName = nn; scheduleData = []; persistAllSchedules(); document.getElementById('newScheduleFormContainer').innerHTML = ''; renderMainSchedule(); }
        function cancelNewSchedule() { document.getElementById('newScheduleFormContainer').innerHTML = ''; }

        // ==================== 通用模块框架：配置驱动 CRUD ====================
        // 所有模块数据统一走云端系统数据区（cloudGet/cloudSet），localStorage 仅作离线缓存。
        const MODULE_DEFS = {
            'homework-list': { title: '作业列表', icon: '📚', group: 'subject', fields: [
                {k:'date',label:'布置日期',t:'date',req:true},
                {k:'subject',label:'科目',t:'select',opts:['语文','数学','英语','物理','化学','生物','历史','地理','道德与法治','体育','音乐','美术','其他']},
                {k:'title',label:'作业内容',t:'text',req:true},
                {k:'type',label:'作业类型',t:'select',opts:['书面作业','实践作业','阅读作业','背诵作业','其他']},
                {k:'deadline',label:'截止日期',t:'date'},
                {k:'assignCount',label:'布置人数',t:'number'},
                {k:'submitCount',label:'提交人数',t:'number'},
                {k:'correctStatus',label:'批改状态',t:'select',opts:['未批改','批改中','已批改']},
                {k:'note',label:'备注',t:'textarea'}
            ]},
            'discipline-records': { title: '违纪记录明细', icon: '📋', group: 'type', fields: [
                {k:'date',label:'发生日期',t:'date',req:true},
                {k:'studentId',label:'学号',t:'text'},
                {k:'name',label:'学生姓名',t:'text',req:true},
                {k:'type',label:'违纪类型',t:'select',opts:['迟到','旷课','作业未交','课堂纪律','打架','携带违禁品','其他']},
                {k:'level',label:'严重程度',t:'select',opts:['一般','较重','严重']},
                {k:'description',label:'情况描述',t:'textarea'},
                {k:'handle',label:'处理方式',t:'text'},
                {k:'result',label:'处理结果',t:'textarea'},
                {k:'follower',label:'跟进人',t:'text'}
            ]},
            activities: { title: '班级活动', icon: '🎉', group: 'type', fields: [
                {k:'date',label:'活动日期',t:'date',req:true},
                {k:'name',label:'活动名称',t:'text',req:true},
                {k:'type',label:'活动类型',t:'select',opts:['主题班会','文体活动','社会实践','志愿服务','竞赛活动','其他']},
                {k:'place',label:'活动地点',t:'text'},
                {k:'host',label:'负责人',t:'text'},
                {k:'count',label:'参与人数',t:'number'},
                {k:'summary',label:'活动小结',t:'textarea'}
            ]},
            cleaning: { title: '班级卫生', icon: '🧹', group: 'area', fields: [
                {k:'date',label:'检查日期',t:'date',req:true},
                {k:'area',label:'检查区域',t:'select',opts:['教室','走廊','清洁区','宿舍','功能室','其他']},
                {k:'checker',label:'检查人',t:'text'},
                {k:'score',label:'得分',t:'number'},
                {k:'problem',label:'发现问题',t:'textarea'},
                {k:'rectify',label:'整改情况',t:'textarea'}
            ]},
            leave: { title: '请假管理', icon: '🏥', group: 'status', fields: [
                {k:'studentId',label:'学号',t:'text',req:true},
                {k:'name',label:'学生姓名',t:'text',req:true},
                {k:'type',label:'请假类型',t:'select',opts:['病假','事假','其他']},
                {k:'startDate',label:'开始日期',t:'date'},
                {k:'endDate',label:'结束日期',t:'date'},
                {k:'days',label:'天数',t:'number'},
                {k:'reason',label:'请假事由',t:'text'},
                {k:'approver',label:'审批人',t:'text'},
                {k:'status',label:'状态',t:'select',opts:['待审批','已批准','已驳回','已销假']}
            ]},
            'emotion-warning': { title: '学生情绪预警', icon: '😟', group: 'level', fields: [
                {k:'date',label:'观察日期',t:'date',req:true},
                {k:'studentId',label:'学号',t:'text'},
                {k:'name',label:'学生姓名',t:'text',req:true},
                {k:'level',label:'预警等级',t:'select',opts:['红色','橙色','黄色']},
                {k:'performance',label:'异常表现',t:'textarea'},
                {k:'trigger',label:'可能诱因',t:'text'},
                {k:'measure',label:'干预措施',t:'textarea'},
                {k:'status',label:'跟进状态',t:'select',opts:['待跟进','跟进中','已缓解','持续观察']}
            ]},
            'special-constitution': { title: '特殊体质登记', icon: '🏥', group: 'type', fields: [
                {k:'studentId',label:'学号',t:'text',req:true},
                {k:'name',label:'学生姓名',t:'text',req:true},
                {k:'type',label:'体质类型',t:'select',opts:['食物过敏','药物过敏','哮喘','心脏病','癫痫','其他']},
                {k:'detail',label:'具体情况',t:'textarea'},
                {k:'trigger',label:'诱发因素',t:'text'},
                {k:'emergency',label:'应急处理',t:'textarea'},
                {k:'notice',label:'告知情况',t:'text'},
                {k:'status',label:'状态',t:'select',opts:['在读','已毕业','转出']}
            ]},
            'dropout-risk': { title: '辍学风险预警', icon: '🚫', group: 'level', fields: [
                {k:'studentId',label:'学号',t:'text',req:true},
                {k:'name',label:'学生姓名',t:'text',req:true},
                {k:'level',label:'风险等级',t:'select',opts:['高风险','中风险','低风险']},
                {k:'factors',label:'风险因素',t:'textarea'},
                {k:'attendance',label:'出勤情况',t:'text'},
                {k:'measure',label:'干预措施',t:'textarea'},
                {k:'owner',label:'责任人',t:'text'},
                {k:'status',label:'当前状态',t:'select',opts:['跟进中','已劝返','持续跟踪','已解除']}
            ]},
            'return-tracking': { title: '未返校跟踪', icon: '🔍', group: 'status', fields: [
                {k:'studentId',label:'学号',t:'text',req:true},
                {k:'name',label:'学生姓名',t:'text',req:true},
                {k:'leaveDate',label:'离校日期',t:'date'},
                {k:'reason',label:'未返校原因',t:'text'},
                {k:'contactDate',label:'联系日期',t:'date'},
                {k:'contactWay',label:'联系方式',t:'select',opts:['电话','微信','家访','其他']},
                {k:'feedback',label:'沟通反馈',t:'textarea'},
                {k:'returnDate',label:'返校日期',t:'date'},
                {k:'status',label:'跟踪状态',t:'select',opts:['未联系','联系中','已返校','无法联系']}
            ]},
            'conflict-resolution': { title: '矛盾排查', icon: '🤝', group: 'type', fields: [
                {k:'date',label:'发生日期',t:'date',req:true},
                {k:'students',label:'涉及学生',t:'text',req:true},
                {k:'type',label:'矛盾类型',t:'select',opts:['同学冲突','师生冲突','家校矛盾','其他']},
                {k:'description',label:'情况描述',t:'textarea'},
                {k:'cause',label:'原因分析',t:'textarea'},
                {k:'process',label:'调解过程',t:'textarea'},
                {k:'result',label:'处理结果',t:'textarea'},
                {k:'status',label:'状态',t:'select',opts:['待处理','处理中','已化解']}
            ]},
            conversations: { title: '谈话记录', icon: '💬', group: 'type', fields: [
                {k:'date',label:'谈话日期',t:'date',req:true},
                {k:'studentId',label:'学号',t:'text'},
                {k:'name',label:'学生姓名',t:'text',req:true},
                {k:'type',label:'谈话类型',t:'select',opts:['学业指导','心理疏导','行为矫正','家校反馈','其他']},
                {k:'topic',label:'谈话主题',t:'text'},
                {k:'content',label:'谈话内容',t:'textarea'},
                {k:'feedback',label:'学生反馈',t:'textarea'},
                {k:'plan',label:'后续计划',t:'textarea'},
                {k:'followDate',label:'跟进日期',t:'date'}
            ]},
            'parent-communication': { title: '家校沟通', icon: '📞', group: 'way', fields: [
                {k:'date',label:'沟通日期',t:'date',req:true},
                {k:'studentId',label:'学号',t:'text'},
                {k:'name',label:'学生姓名',t:'text',req:true},
                {k:'parent',label:'沟通对象',t:'text'},
                {k:'way',label:'沟通方式',t:'select',opts:['电话','微信','家访','面谈','其他']},
                {k:'topic',label:'沟通主题',t:'text'},
                {k:'content',label:'沟通内容',t:'textarea'},
                {k:'feedback',label:'家长反馈',t:'textarea'},
                {k:'followup',label:'后续跟进',t:'textarea'}
            ]},
            'work-traces': { title: '工作留痕', icon: '📁', group: 'type', fields: [
                {k:'date',label:'日期',t:'date',req:true},
                {k:'type',label:'工作类型',t:'select',opts:['班会记录','班级活动','学生谈话','安全检查','其他']},
                {k:'title',label:'工作标题',t:'text',req:true},
                {k:'content',label:'工作内容',t:'textarea'},
                {k:'result',label:'工作成效',t:'textarea'}
            ]},
            'training-records': { title: '培训记录', icon: '📝', group: 'type', fields: [
                {k:'date',label:'培训日期',t:'date',req:true},
                {k:'title',label:'培训名称',t:'text',req:true},
                {k:'type',label:'培训类别',t:'select',opts:['校本培训','区级培训','市级培训','省级培训','网络研修']},
                {k:'organizer',label:'主办单位',t:'text'},
                {k:'hours',label:'学时',t:'number'},
                {k:'content',label:'主要内容',t:'textarea'},
                {k:'certificate',label:'证书情况',t:'text'}
            ]},
            'lecture-records': { title: '讲座记录', icon: '🎤', group: 'type', fields: [
                {k:'date',label:'讲座日期',t:'date',req:true},
                {k:'title',label:'讲座主题',t:'text',req:true},
                {k:'type',label:'讲座类别',t:'select',opts:['教育理论','学科教学','班级管理','心理健康','信息技术','其他']},
                {k:'speaker',label:'主讲人',t:'text'},
                {k:'audience',label:'参与对象',t:'text'},
                {k:'hours',label:'学时',t:'number'},
                {k:'summary',label:'学习心得',t:'textarea'}
            ]},
            'activity-participation': { title: '活动参与', icon: '🎯', group: 'level', fields: [
                {k:'date',label:'活动日期',t:'date',req:true},
                {k:'name',label:'活动名称',t:'text',req:true},
                {k:'role',label:'参与角色',t:'select',opts:['组织者','主讲人','评委','参与者','指导教师']},
                {k:'level',label:'活动级别',t:'select',opts:['校级','区级','市级','省级','国家级']},
                {k:'hours',label:'学时',t:'number'},
                {k:'award',label:'获奖情况',t:'text'}
            ]}
        };

        function modKey(m) { return 'mod::' + m + '::' + currentClass; }
        function loadModData(m) {
            const v = cloudGet(modKey(m));
            if (Array.isArray(v)) return v;
            try { const s = localStorage.getItem('mod_local_' + m + '_' + currentClass); if (s) { const d = JSON.parse(s); if (Array.isArray(d)) return d; } } catch (e) {}
            return [];
        }
        function saveModData(m, data) {
            localStorage.setItem('mod_local_' + m + '_' + currentClass, JSON.stringify(data));
            cloudSet(modKey(m), data);
        }
        function modStatsHtml(m, rows) {
            const def = MODULE_DEFS[m];
            let html = `<div class="points-summary"><div class="points-summary-item"><span class="label">总记录</span><span class="value">${rows.length}</span></div>`;
            if (def.group) {
                const counts = {};
                rows.forEach(r => { const k = r[def.group] || '未分类'; counts[k] = (counts[k] || 0) + 1; });
                Object.keys(counts).sort((a,b) => counts[b] - counts[a]).slice(0, 5).forEach(k => {
                    html += `<div class="points-summary-item"><span class="label">${k}</span><span class="value">${counts[k]}</span></div>`;
                });
            }
            return html + `</div>`;
        }
        function renderGenericModule(m) {
            const def = MODULE_DEFS[m];
            const rows = loadModData(m);
            const c = document.getElementById('mainContent');
            const cols = def.fields.map(f => `<th>${f.label}</th>`).join('');
            const body = rows.length ? rows.map((r, i) => `<tr>` + def.fields.map(f => {
                let v = r[f.k] == null ? '' : String(r[f.k]);
                if (v.length > 28) v = v.slice(0, 28) + '…';
                return `<td title="${v.replace(/"/g,'&quot;')}">${v}</td>`;
            }).join('') + `<td style="white-space:nowrap;"><button class="btn btn-edit" data-act="openModRecord" data-a="${esc(JSON.stringify([`${m}`, i]))}">编辑</button> <button class="btn btn-delete" data-act="deleteModRecord" data-a="${esc(JSON.stringify([`${m}`, i]))}">删除</button></td></tr>`).join('') : `<tr><td colspan="${def.fields.length + 1}" class="empty-state">暂无数据，点击「新增记录」开始</td></tr>`;
            c.innerHTML = `<div class="points-header"><h2>${def.icon} ${def.title}</h2><div class="points-actions"><button class="btn-add" data-act="openModRecord" data-a="${esc(JSON.stringify([`${m}`]))}">➕ 新增记录</button><button class="btn-export" data-act="exportModExcel" data-a="${esc(JSON.stringify([`${m}`]))}">📤 导出Excel</button><button class="btn-import" data-act="showModImport" data-a="${esc(JSON.stringify([`${m}`]))}">📥 导入Excel</button></div></div><div class="class-info-banner"><span>当前班级：<span class="current-class">${currentClass || '未选择'}</span></span><span>记录条数：<b>${rows.length}</b> 条</span></div><div id="modImport_${m}"></div>${modStatsHtml(m, rows)}<div class="points-table-container"><table class="points-table"><thead><tr>${cols}<th>操作</th></tr></thead><tbody>${body}</tbody></table></div><div id="modForm_${m}"></div>`;
        }
        function openModRecord(m, idx) {
            const def = MODULE_DEFS[m];
            const rows = loadModData(m);
            const rec = idx == null ? {} : rows[idx];
            if (!rec) return;
            const today = new Date().toISOString().slice(0, 10);
            const fields = def.fields.map(f => {
                const val = rec[f.k] == null ? '' : String(rec[f.k]).replace(/"/g, '&quot;');
                let input;
                if (f.t === 'textarea') input = `<textarea id="mf_${f.k}" rows="3" style="width:100%;padding:8px;border:1px solid #ddd;border-radius:4px;">${val}</textarea>`;
                else if (f.t === 'select') input = `<select id="mf_${f.k}" style="width:100%;padding:8px;border:1px solid #ddd;border-radius:4px;"><option value="">请选择</option>${f.opts.map(o => `<option value="${o}" ${o === val ? 'selected' : ''}>${o}</option>`).join('')}</select>`;
                else input = `<input type="${f.t}" id="mf_${f.k}" value="${f.t === 'date' && !val ? today : val}" style="width:100%;padding:8px;border:1px solid #ddd;border-radius:4px;">`;
                return `<div class="form-group"><label>${f.label}${f.req ? ' *' : ''}</label>${input}</div>`;
            }).join('');
            const box = document.getElementById('modForm_' + m);
            box.innerHTML = `<div style="background:#f8f9fa;border:2px solid #667eea;border-radius:8px;padding:20px;margin:20px 0;"><h3 style="margin-bottom:15px;">${idx == null ? '新增' : '编辑'}${def.title}</h3><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;">${fields}</div><div style="display:flex;gap:10px;margin-top:15px;"><button class="btn-save" data-act="saveModRecord" data-a="${esc(JSON.stringify([`${m}`, idx == null ? -1 : idx]))}">💾 保存</button><button class="btn-cancel-inline" data-act="__clear" data-a="${esc(JSON.stringify([`modForm_${m}`]))}">取消</button></div></div>`;
            box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
        function saveModRecord(m, idx) {
            const def = MODULE_DEFS[m];
            const rows = loadModData(m);
            const rec = {};
            for (const f of def.fields) {
                const el = document.getElementById('mf_' + f.k);
                rec[f.k] = el ? el.value.trim() : '';
                if (f.req && !rec[f.k]) { alert('请填写「' + f.label + '」'); return; }
            }
            if (idx < 0) rows.push(rec); else rows[idx] = rec;
            saveModData(m, rows);
            document.getElementById('modForm_' + m).innerHTML = '';
            showToast('已保存并同步云端');
            renderGenericModule(m);
        }
        function deleteModRecord(m, idx) {
            if (!confirm('确定删除这条记录吗？')) return;
            const rows = loadModData(m);
            rows.splice(idx, 1);
            saveModData(m, rows);
            showToast('已删除');
            renderGenericModule(m);
        }
        function exportModExcel(m) {
            try {
                const def = MODULE_DEFS[m], rows = loadModData(m);
                if (!rows.length) { alert('当前没有数据可导出'); return; }
                const data = rows.map(r => { const o = {}; def.fields.forEach(f => o[f.label] = r[f.k] || ''); return o; });
                const ws = XLSX.utils.json_to_sheet(data);
                const wb = XLSX.utils.book_new();
                XLSX.utils.book_append_sheet(wb, ws, def.title);
                XLSX.writeFile(wb, currentClass + '_' + def.title + '.xlsx');
            } catch (e) { alert('导出失败：' + e.message); }
        }
        function showModImport(m) {
            document.getElementById('modImport_' + m).innerHTML = `<div style="background:#e0f7fa;border:2px solid #00bcd4;border-radius:5px;padding:10px;margin-bottom:10px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;"><input type="file" id="modFile_${m}" accept=".xlsx,.xls" data-act="importModExcel" data-a="${esc(JSON.stringify([`${m}`, '@this']))}"><button class="btn btn-cancel-inline" data-act="__clear" data-a="${esc(JSON.stringify([`modImport_${m}`]))}">取消</button></div>`;
        }
        function importModExcel(m, input) {
            const f = input.files[0]; if (!f) return;
            const r = new FileReader();
            r.onload = function(e) {
                try {
                    const wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
                    const jd = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
                    const def = MODULE_DEFS[m];
                    const rows = jd.map(row => { const o = {}; def.fields.forEach(fld => o[fld.k] = String(row[fld.label] == null ? '' : row[fld.label]).trim()); return o; }).filter(o => def.fields.some(fld => fld.req && o[fld.k]));
                    if (!rows.length) { alert('未解析到有效数据，请检查表头是否与字段名称一致'); return; }
                    if (loadModData(m).length && !confirm('导入将覆盖现有 ' + loadModData(m).length + ' 条记录，继续？')) return;
                    saveModData(m, rows);
                    showToast('导入成功，共 ' + rows.length + ' 条');
                    renderGenericModule(m);
                } catch (err) { alert('导入失败：' + err.message); }
            };
            r.readAsArrayBuffer(f);
        }

        // ==================== 排座位 ====================
        function seatKey() { return 'seating::' + currentClass; }
        function loadSeating() {
            const v = cloudGet(seatKey());
            if (v && typeof v === 'object') return v;
            try { const s = localStorage.getItem('seating_local_' + currentClass); if (s) return JSON.parse(s); } catch (e) {}
            return { rows: 6, cols: 7, seats: {} };
        }
        function saveSeating(data) { localStorage.setItem('seating_local_' + currentClass, JSON.stringify(data)); cloudSet(seatKey(), data); }
        function showSeatingModule() {
            const st = loadSeating();
            const c = document.getElementById('mainContent');
            let html = `<div class="points-header"><h2>💺 排座位</h2><div class="points-actions"><button class="btn-add" data-act="autoArrangeSeats" data-a="${esc(JSON.stringify([]))}">🔀 自动排座</button><button class="btn-save" data-act="randomArrangeSeats" data-a="${esc(JSON.stringify([]))}">🎲 随机排座</button><button class="btn-export" data-act="exportSeating" data-a="${esc(JSON.stringify([]))}">📤 导出</button><button class="btn-clear" data-act="clearSeats" data-a="${esc(JSON.stringify([]))}">🗑️ 清空座位</button></div></div>
            <div class="class-info-banner"><span>当前班级：<span class="current-class">${currentClass || '未选择'}</span></span><span>已落座：<b>${Object.keys(st.seats || {}).length}</b> / ${rosterStudents.length} 人</span></div>
            <div style="display:flex;gap:10px;align-items:center;margin:15px 0;flex-wrap:wrap;"><label>行数：<input type="number" id="seatRows" value="${st.rows || 6}" min="2" max="12" style="width:70px;padding:6px;border:1px solid #ddd;border-radius:4px;"></label><label>列数：<input type="number" id="seatCols" value="${st.cols || 7}" min="2" max="12" style="width:70px;padding:6px;border:1px solid #ddd;border-radius:4px;"></label><button class="btn-save" data-act="resizeSeats" data-a="${esc(JSON.stringify([]))}">应用布局</button><span style="color:#999;font-size:12px;">点击座位可安排/更换学生</span></div>
            <div style="text-align:center;margin-bottom:10px;font-weight:bold;color:#667eea;">▶ 黑板 / 讲台 ◀</div>
            <div id="seatGrid" style="overflow-x:auto;"></div>`;
            c.innerHTML = html;
            renderSeatGrid();
        }
        function renderSeatGrid() {
            const grid = document.getElementById('seatGrid'); if (!grid) return;
            const st = loadSeating();
            const rows = st.rows || 6, cols = st.cols || 7, seats = st.seats || {};
            let h = `<div style="display:inline-grid;grid-template-columns:repeat(${cols}, minmax(90px,1fr));gap:8px;min-width:${cols * 100}px;">`;
            for (let r = 1; r <= rows; r++) {
                for (let col = 1; col <= cols; col++) {
                    const key = r + '-' + col;
                    const sid = seats[key];
                    const stu = sid ? rosterStudents.find(s => s.studentId === sid) : null;
                    h += `<div data-act="openSeatPicker" data-a="${esc(JSON.stringify([`${key}`]))}" style="min-height:56px;border:2px solid ${stu ? '#667eea' : '#ddd'};background:${stu ? '#f0f0ff' : '#fff'};border-radius:8px;display:flex;flex-direction:column;align-items:center;justify-content:center;cursor:pointer;padding:5px;"><span style="font-size:12px;color:#999;">${stu ? sid : key}</span><strong style="font-size:14px;">${stu ? stu.name : '＋'}</strong></div>`;
                }
            }
            h += `</div>`;
            grid.innerHTML = h;
        }
        function openSeatPicker(key) {
            const st = loadSeating();
            const opts = rosterStudents.map(s => `<option value="${s.studentId}" ${st.seats[key] === s.studentId ? 'selected' : ''}>${s.name}（${s.studentId}）</option>`).join('');
            const div = document.createElement('div');
            div.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.4);z-index:10000;display:flex;align-items:center;justify-content:center;';
            div.innerHTML = `<div style="background:white;border-radius:10px;padding:24px;min-width:320px;"><h3 style="margin-bottom:15px;">安排座位 ${key}</h3><select id="seatStuSelect" style="width:100%;padding:10px;border:1px solid #ddd;border-radius:4px;margin-bottom:15px;"><option value="">-- 空座位 --</option>${opts}</select><div style="display:flex;gap:10px;justify-content:flex-end;"><button class="btn btn-confirm" data-act="confirmSeat" data-a="${esc(JSON.stringify([`${key}`, '@this']))}">确定</button><button class="btn btn-cancel-inline" data-act="__removeclosest" data-a="${esc(JSON.stringify(["div[style*=fixed]"]))}">取消</button></div></div>`;
            document.body.appendChild(div);
        }
        function confirmSeat(key, btn) {
            const sid = document.getElementById('seatStuSelect').value;
            const st = loadSeating();
            if (!st.seats) st.seats = {};
            Object.keys(st.seats).forEach(k => { if (st.seats[k] === sid && k !== key) delete st.seats[k]; });
            if (sid) st.seats[key] = sid; else delete st.seats[key];
            saveSeating(st);
            btn.closest('div[style*=fixed]').remove();
            renderSeatGrid();
            showToast('座位已保存');
        }
        function resizeSeats() {
            const rows = parseInt(document.getElementById('seatRows').value) || 6;
            const cols = parseInt(document.getElementById('seatCols').value) || 7;
            const st = loadSeating(); st.rows = rows; st.cols = cols; saveSeating(st); renderSeatGrid(); showToast('布局已更新');
        }
        function autoArrangeSeats() { arrangeSeats(false); }
        function randomArrangeSeats() { arrangeSeats(true); }
        function arrangeSeats(random) {
            const st = loadSeating();
            const list = rosterStudents.map(s => s.studentId).filter(Boolean);
            if (random) list.sort(() => Math.random() - 0.5);
            const seats = {}; let i = 0;
            for (let r = 1; r <= (st.rows || 6) && i < list.length; r++) {
                for (let c = 1; c <= (st.cols || 7) && i < list.length; c++) { seats[r + '-' + c] = list[i++]; }
            }
            st.seats = seats; saveSeating(st); renderSeatGrid(); showToast('排座完成并已保存');
        }
        function clearSeats() { if (!confirm('确定清空所有座位安排吗？')) return; const st = loadSeating(); st.seats = {}; saveSeating(st); renderSeatGrid(); }
        function exportSeating() {
            const st = loadSeating();
            const data = Object.keys(st.seats || {}).map(k => { const s = rosterStudents.find(x => x.studentId === st.seats[k]); return { 位置: k, 学号: st.seats[k], 姓名: s ? s.name : '' }; });
            if (!data.length) { alert('暂无座位数据'); return; }
            const ws = XLSX.utils.json_to_sheet(data); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, '座位表'); XLSX.writeFile(wb, currentClass + '_座位表.xlsx');
        }

        // ==================== 班级记账 ====================
        function financeKey() { return 'finance::' + currentClass; }
        function loadFinance() { const v = cloudGet(financeKey()); if (Array.isArray(v)) return v; try { const s = localStorage.getItem('finance_local_' + currentClass); if (s) return JSON.parse(s); } catch (e) {} return []; }
        function saveFinance(data) { localStorage.setItem('finance_local_' + currentClass, JSON.stringify(data)); cloudSet(financeKey(), data); }
        function showFinanceModule(view) {
            const all = loadFinance();
            const rows = view === 'income' ? all.filter(r => r.type === '收入') : view === 'expense' ? all.filter(r => r.type === '支出') : all;
            const income = all.filter(r => r.type === '收入').reduce((s, r) => s + (parseFloat(r.amount) || 0), 0);
            const expense = all.filter(r => r.type === '支出').reduce((s, r) => s + (parseFloat(r.amount) || 0), 0);
            const title = view === 'income' ? '收入详情' : view === 'expense' ? '支出详情' : '收支总览';
            let body = rows.length ? rows.map((r, i) => {
                const idx = all.indexOf(r);
                return `<tr><td>${r.date || ''}</td><td><span style="color:${r.type === '收入' ? '#4CAF50' : '#f44336'};font-weight:bold;">${r.type || ''}</span></td><td>${r.category || ''}</td><td>${r.item || ''}</td><td style="font-weight:bold;color:${r.type === '收入' ? '#4CAF50' : '#f44336'};">${r.type === '收入' ? '+' : '-'}${r.amount || 0}</td><td>${r.handler || ''}</td><td>${r.note || ''}</td><td><button class="btn btn-edit" data-act="openFinanceRecord" data-a="${esc(JSON.stringify([idx]))}">编辑</button> <button class="btn btn-delete" data-act="deleteFinanceRecord" data-a="${esc(JSON.stringify([idx]))}">删除</button></td></tr>`;
            }).join('') : `<tr><td colspan="8" class="empty-state">暂无记录</td></tr>`;
            document.getElementById('mainContent').innerHTML = `<div class="points-header"><h2>💰 ${title}</h2><div class="points-actions"><button class="btn-add" data-act="openFinanceRecord" data-a="${esc(JSON.stringify([]))}">➕ 记一笔</button><button class="btn-export" data-act="exportFinance" data-a="${esc(JSON.stringify([]))}">📤 导出Excel</button></div></div><div class="class-info-banner"><span>当前班级：<span class="current-class">${currentClass || '未选择'}</span></span><span>记录：<b>${all.length}</b> 笔</span></div><div class="points-summary"><div class="points-summary-item"><span class="label">累计收入</span><span class="value" style="color:#4CAF50;">¥${income.toFixed(2)}</span></div><div class="points-summary-item"><span class="label">累计支出</span><span class="value" style="color:#f44336;">¥${expense.toFixed(2)}</span></div><div class="points-summary-item"><span class="label">当前结余</span><span class="value" style="color:#667eea;">¥${(income - expense).toFixed(2)}</span></div></div><div class="points-table-container"><table class="points-table"><thead><tr><th>日期</th><th>类型</th><th>分类</th><th>项目</th><th>金额</th><th>经手人</th><th>备注</th><th>操作</th></tr></thead><tbody>${body}</tbody></table></div><div id="financeForm"></div>`;
        }
        function openFinanceRecord(idx) {
            const all = loadFinance(); const rec = idx == null ? {} : all[idx]; if (!rec) return;
            const today = new Date().toISOString().slice(0, 10);
            document.getElementById('financeForm').innerHTML = `<div style="background:#f8f9fa;border:2px solid #667eea;border-radius:8px;padding:20px;margin:20px 0;"><h3 style="margin-bottom:15px;">${idx == null ? '新增' : '编辑'}收支记录</h3><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;"><div class="form-group"><label>日期</label><input type="date" id="fin_date" value="${rec.date || today}" style="width:100%;padding:8px;border:1px solid #ddd;"></div><div class="form-group"><label>类型 *</label><select id="fin_type" style="width:100%;padding:8px;border:1px solid #ddd;"><option value="收入" ${rec.type === '收入' ? 'selected' : ''}>收入</option><option value="支出" ${rec.type === '支出' ? 'selected' : ''}>支出</option></select></div><div class="form-group"><label>分类</label><input id="fin_category" value="${rec.category || ''}" placeholder="如：班费/活动/资料" style="width:100%;padding:8px;border:1px solid #ddd;"></div><div class="form-group"><label>项目 *</label><input id="fin_item" value="${rec.item || ''}" style="width:100%;padding:8px;border:1px solid #ddd;"></div><div class="form-group"><label>金额 *</label><input type="number" id="fin_amount" value="${rec.amount || ''}" step="0.01" style="width:100%;padding:8px;border:1px solid #ddd;"></div><div class="form-group"><label>经手人</label><input id="fin_handler" value="${rec.handler || ''}" style="width:100%;padding:8px;border:1px solid #ddd;"></div><div class="form-group" style="grid-column:1/-1;"><label>备注</label><input id="fin_note" value="${rec.note || ''}" style="width:100%;padding:8px;border:1px solid #ddd;"></div></div><div style="display:flex;gap:10px;margin-top:15px;"><button class="btn-save" data-act="saveFinanceRecord" data-a="${esc(JSON.stringify([idx == null ? -1 : idx]))}">💾 保存</button><button class="btn-cancel-inline" data-act="__clear" data-a="${esc(JSON.stringify(["financeForm"]))}">取消</button></div></div>`;
        }
        function saveFinanceRecord(idx) {
            const g = id => document.getElementById(id).value.trim();
            if (!g('fin_item') || !g('fin_amount')) { alert('请填写项目和金额'); return; }
            const rec = { date: g('fin_date'), type: g('fin_type'), category: g('fin_category'), item: g('fin_item'), amount: parseFloat(g('fin_amount')) || 0, handler: g('fin_handler'), note: g('fin_note') };
            const all = loadFinance(); if (idx < 0) all.push(rec); else all[idx] = rec;
            saveFinance(all); document.getElementById('financeForm').innerHTML = ''; showToast('已保存并同步云端'); showFinanceModule('all');
        }
        function deleteFinanceRecord(idx) { if (!confirm('确定删除这笔记录吗？')) return; const all = loadFinance(); all.splice(idx, 1); saveFinance(all); showFinanceModule('all'); }
        function exportFinance() { const all = loadFinance(); if (!all.length) { alert('暂无数据'); return; } const ws = XLSX.utils.json_to_sheet(all.map(r => ({ 日期: r.date, 类型: r.type, 分类: r.category, 项目: r.item, 金额: r.amount, 经手人: r.handler, 备注: r.note }))); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, '班级账目'); XLSX.writeFile(wb, currentClass + '_班级账目.xlsx'); }

        // ==================== 作业管理 ====================
        function showHomeworkModule(view) {
            if (view === 'stats') { showHomeworkStats(); return; }
            renderGenericModule('homework-list');
        }
        function showHomeworkStats() {
            const rows = loadModData('homework-list');
            const bySubject = {};
            let totalAssign = 0, totalSubmit = 0;
            rows.forEach(r => {
                const s = r.subject || '未分类';
                if (!bySubject[s]) bySubject[s] = { count: 0, assign: 0, submit: 0 };
                bySubject[s].count++;
                bySubject[s].assign += parseInt(r.assignCount) || 0;
                bySubject[s].submit += parseInt(r.submitCount) || 0;
                totalAssign += parseInt(r.assignCount) || 0;
                totalSubmit += parseInt(r.submitCount) || 0;
            });
            const rate = totalAssign ? (totalSubmit / totalAssign * 100).toFixed(1) : '0.0';
            let h = `<div class="points-header"><h2>📊 作业统计看板</h2><div class="points-actions"><button class="btn-add" data-act="showModule" data-a="${esc(JSON.stringify(["homework-list"]))}">📚 返回作业列表</button></div></div><div class="points-summary"><div class="points-summary-item"><span class="label">作业总数</span><span class="value">${rows.length}</span></div><div class="points-summary-item"><span class="label">累计布置</span><span class="value">${totalAssign}</span></div><div class="points-summary-item"><span class="label">累计提交</span><span class="value">${totalSubmit}</span></div><div class="points-summary-item"><span class="label">平均提交率</span><span class="value">${rate}%</span></div></div><div class="points-table-container"><table class="points-table"><thead><tr><th>科目</th><th>作业次数</th><th>布置人次</th><th>提交人次</th><th>提交率</th></tr></thead><tbody>`;
            Object.keys(bySubject).sort().forEach(s => { const v = bySubject[s]; const r = v.assign ? (v.submit / v.assign * 100).toFixed(1) : '0.0'; h += `<tr><td><strong>${s}</strong></td><td>${v.count}</td><td>${v.assign}</td><td>${v.submit}</td><td style="color:${r >= 90 ? '#4CAF50' : r >= 70 ? '#ff9800' : '#f44336'};font-weight:bold;">${r}%</td></tr>`; });
            h += `</tbody></table></div>`;
            document.getElementById('mainContent').innerHTML = h;
        }
        function showDisciplineDashboard() {
            const rows = loadModData('discipline-records');
            const byType = {}, byLevel = {}, byStudent = {};
            rows.forEach(r => {
                const t = r.type || '未分类', lv = r.level || '未分类', n = r.name || '未知';
                byType[t] = (byType[t] || 0) + 1; byLevel[lv] = (byLevel[lv] || 0) + 1; byStudent[n] = (byStudent[n] || 0) + 1;
            });
            const top = Object.keys(byStudent).sort((a, b) => byStudent[b] - byStudent[a]).slice(0, 8);
            let h = `<div class="points-header"><h2>⚠️ 违纪数据看板</h2><div class="points-actions"><button class="btn-add" data-act="showModule" data-a="${esc(JSON.stringify(["discipline-records"]))}">📋 查看明细</button></div></div><div class="points-summary"><div class="points-summary-item"><span class="label">违纪总数</span><span class="value">${rows.length}</span></div><div class="points-summary-item"><span class="label">涉及学生</span><span class="value">${Object.keys(byStudent).length}</span></div><div class="points-summary-item"><span class="label">严重违纪</span><span class="value" style="color:#f44336;">${byLevel['严重'] || 0}</span></div></div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:20px;"><div><h3 style="margin:15px 0 10px;">按类型分布</h3><div class="points-table-container"><table class="points-table"><thead><tr><th>类型</th><th>次数</th><th>占比</th></tr></thead><tbody>`;
            Object.keys(byType).sort((a, b) => byType[b] - byType[a]).forEach(t => { h += `<tr><td>${t}</td><td>${byType[t]}</td><td>${rows.length ? (byType[t] / rows.length * 100).toFixed(1) : 0}%</td></tr>`; });
            h += `</tbody></table></div></div><div><h3 style="margin:15px 0 10px;">重点关注学生</h3><div class="points-table-container"><table class="points-table"><thead><tr><th>学生</th><th>违纪次数</th></tr></thead><tbody>`;
            top.forEach(n => { h += `<tr><td>${n}</td><td style="color:#f44336;font-weight:bold;">${byStudent[n]}</td></tr>`; });
            h += `</tbody></table></div></div></div>`;
            document.getElementById('mainContent').innerHTML = h;
        }
        function showRiskHome() {
            const riskModules = [['emotion-warning', '学生情绪预警', '😟'], ['special-constitution', '特殊体质登记', '🏥'], ['dropout-risk', '辍学风险预警', '🚫'], ['return-tracking', '未返校跟踪', '🔍'], ['conflict-resolution', '矛盾排查', '🤝']];
            let h = `<div class="points-header"><h2>🚨 风险预警首页</h2></div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px;margin-top:20px;">`;
            riskModules.forEach(([m, title, icon]) => {
                const rows = loadModData(m);
                const pending = rows.filter(r => r.status && /待|中|未|跟进中/.test(r.status)).length;
                h += `<div style="background:white;border:1px solid #ddd;border-radius:10px;padding:20px;cursor:pointer;" data-act="showModule" data-a="${esc(JSON.stringify([`${m}`]))}"><div style="font-size:32px;margin-bottom:10px;">${icon}</div><h3 style="margin-bottom:10px;">${title}</h3><p style="color:#666;font-size:13px;">总记录 <b style="color:#667eea;">${rows.length}</b> 条</p><p style="color:#666;font-size:13px;">待处理 <b style="color:#f44336;">${pending}</b> 条</p></div>`;
            });
            h += `</div>`;
            document.getElementById('mainContent').innerHTML = h;
        }
        function showHoursStats() {
            const t = loadModData('training-records'), l = loadModData('lecture-records'), a = loadModData('activity-participation');
            const sum = arr => arr.reduce((s, r) => s + (parseFloat(r.hours) || 0), 0);
            const ht = sum(t), hl = sum(l), ha = sum(a);
            document.getElementById('mainContent').innerHTML = `<div class="points-header"><h2>⏱️ 学时统计</h2></div><div class="points-summary"><div class="points-summary-item"><span class="label">培训学时</span><span class="value">${ht}</span></div><div class="points-summary-item"><span class="label">讲座学时</span><span class="value">${hl}</span></div><div class="points-summary-item"><span class="label">活动学时</span><span class="value">${ha}</span></div><div class="points-summary-item"><span class="label">合计学时</span><span class="value" style="color:#667eea;">${ht + hl + ha}</span></div></div><div class="points-table-container"><table class="points-table"><thead><tr><th>类别</th><th>记录数</th><th>学时合计</th><th>操作</th></tr></thead><tbody><tr><td>培训记录</td><td>${t.length}</td><td>${ht}</td><td><button class="btn btn-edit" data-act="showModule" data-a="${esc(JSON.stringify(["training-records"]))}">查看</button></td></tr><tr><td>讲座记录</td><td>${l.length}</td><td>${hl}</td><td><button class="btn btn-edit" data-act="showModule" data-a="${esc(JSON.stringify(["lecture-records"]))}">查看</button></td></tr><tr><td>活动参与</td><td>${a.length}</td><td>${ha}</td><td><button class="btn btn-edit" data-act="showModule" data-a="${esc(JSON.stringify(["activity-participation"]))}">查看</button></td></tr></tbody></table></div>`;
        }

        // ==================== 其他模块 ====================
        function showModule(moduleName) { 
            document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active')); 
            const ai = document.querySelector(`.nav-item[data-tab="${moduleName}"]`); 
            if (ai) ai.classList.add('active'); 
            const mt = { 
                'roster':'📋 学生花名册', 'points-list':'📋 积分清单', 'points-assessment':'📅 周积分', 'points-details':'📝 积分明细', 
                'duty':'👥 班级值日', 'cleaning':'📋 班级卫生', 
                'seating':'💺 排座位','activities':'🎉 班级活动','finance-overview':'💰 收支总览','finance-income':'📈 收入详情','finance-expense':'📉 支出详情','exam-list':'📝 考试列表','score-entry':'✏️ 成绩录入','exam-analysis':'📊 单次分析','trend-analysis':'📈 个人趋势','subject-settings':'⚙️ 考试情况','homework-list':'📚 作业列表','homework-stats':'📊 作业统计看板','discipline-dashboard':'⚠️ 违纪数据看板','discipline-records':'📋 违纪记录明细','leave':'🏥 请假管理','risk-home':'🚨 风险预警首页','emotion-warning':'😟 学生情绪预警','special-constitution':'🏥 特殊体质登记','dropout-risk':'🚫 辍学风险预警','return-tracking':'🔍 未返校跟踪','conflict-resolution':'🤝 矛盾排查','conversations':'💬 谈话记录','parent-communication':'📞 家校沟通','work-traces':'📁 工作留痕','training-records':'📝 培训记录','lecture-records':'🎤 讲座记录','activity-participation':'🎯 活动参与','hours-stats':'⏱️ 学时统计' 
            }; 
            const title = mt[moduleName] || '模块'; 
            const content = document.getElementById('mainContent'); 
            if (moduleName === 'roster') showRosterModule(); 
            else if (moduleName === 'points-list') showPointsListModule(); 
            else if (moduleName === 'points-assessment') showPointsAssessmentModule(); 
            else if (moduleName === 'points-details') showPointsDetailsModule(); 
            else if (moduleName === 'duty') showDutyModule(); 
            else if (moduleName === 'exam-list') showExamListModule();
            else if (moduleName === 'score-entry') showScoreEntryModule();
            else if (moduleName === 'exam-analysis') showExamAnalysisModule();
            else if (moduleName === 'trend-analysis') showTrendAnalysisModule();
            else if (moduleName === 'subject-settings') showSubjectSettingsModule();
            else if (moduleName === 'seating') showSeatingModule();
            else if (moduleName === 'activities') renderGenericModule('activities');
            else if (moduleName === 'finance-overview') showFinanceModule('all');
            else if (moduleName === 'finance-income') showFinanceModule('income');
            else if (moduleName === 'finance-expense') showFinanceModule('expense');
            else if (moduleName === 'homework-list') showHomeworkModule('list');
            else if (moduleName === 'homework-stats') showHomeworkModule('stats');
            else if (moduleName === 'discipline-dashboard') showDisciplineDashboard();
            else if (moduleName === 'discipline-records') renderGenericModule('discipline-records');
            else if (moduleName === 'risk-home') showRiskHome();
            else if (moduleName === 'hours-stats') showHoursStats();
            else if (MODULE_DEFS[moduleName]) renderGenericModule(moduleName);
            else content.innerHTML = `<div style="text-align:center;padding:60px 20px;"><div style="font-size:48px;margin-bottom:20px;">🚧</div><h2>${title}</h2><p style="color:#999;">该功能正在开发中</p></div>`; 
        }
        
        function showToast(text, bg = '#4CAF50') {
            const toast = document.createElement('div');
            toast.style.cssText = `position:fixed;top:20px;right:20px;background:${bg};color:white;padding:12px 20px;border-radius:6px;font-size:14px;z-index:9999;box-shadow:0 4px 12px rgba(0,0,0,0.2);`;
            toast.textContent = text; document.body.appendChild(toast); setTimeout(() => toast.remove(), 2000);
        }

        async function loadAllStudentsData() { try { const t = getToken(); const r = await fetch(API_BASE + '/students', { headers: { 'Authorization': 'Bearer ' + t } }); if (r.ok) allStudents = await r.json(); } catch (e) { console.error('加载学生数据失败:', e); } }
        async function init() { const u = await requireRole('teacher'); if (!u) return; document.getElementById('sidebarUserName').textContent = u.realName || '教师'; document.getElementById('welcomeName').textContent = u.realName || '教师'; await loadAllStudentsData(); await loadClassSelector(); const fg = document.querySelector('.nav-group-header'); if (fg) toggleGroup(fg); }
        
        init();
