# school-system

学校管理系统：静态前端（GitHub → Cloudflare Pages）+ Pages Functions（`/api/*`）+ D1（`school-system-db`）。

## 目录

```
*.html                    页面（只留结构与样式，脚本全部外链；API 走同源 /api）
_headers                  安全响应头 + 严格 CSP（script-src 'self'）
_routes.json              只让 /api/* 触发 Functions，静态资源不消耗 Functions 配额
assets/css/base.css       公共样式变量（toast 等）
assets/js/config.js       API_BASE = '/api'
assets/js/api.js          apiRequest()：超时、Bearer、401 清会话跳登录、错误归一
assets/js/auth.js         getToken/getUser/setSession/clearSession/logout/requireRole（调 /auth/me）
assets/js/ui.js           escapeHtml/esc、toast（并接管 window.alert）、data-act 事件委托
assets/js/pages/*.js      七个页面各自的脚本（原内联脚本抽出）
assets/js/pages/teacher-store.js  教师端云端同步 store（按 key 乐观锁、pending 落盘、冲突对话框）
assets/js/pages/teacher-extras.js 教师端扩展：花名册账号绑定面板 + 通知公告模块
assets/js/pages/admin-extras.js   管理员端扩展：通知公告（全校/角色/班级）
assets/vendor/xlsx.full.min.js  SheetJS 0.20.3 本地副本（替换有漏洞的 CDN 0.18.5）
assets/vendor/qrcode.min.js     qrcode-generator 1.4.4 本地副本（MIT，登录页二维码，不经 CDN）
qr-login.html + assets/js/pages/qr-login.js  手机端扫码确认页（输入账号密码 → 确认电脑端登录）
functions/api/[[path]].js /api/* 唯一入口（路由分发 + 统一错误处理）
functions/api/_lib/       工具与路由实现（http/crypto/auth/permissions/rate-limit/studentdata/notices/routes/*）
functions/api/_lib/routes/qrlogin.js  /api/auth/qr/* 扫码登录（start / info / confirm / poll）
migrations/0001_*.sql     S1 数据库迁移（sessions / rate_limits / parent_students / scores.created_at 等）
migrations/0002_*.sql     S3 数据库迁移（class_data 版本化表 + 存量 rosters/points/__sys_class_store__ 拆分）
migrations/0003_*.sql     连通性 Phase A：student_profiles（学号↔账号）+ parent_students 改按学号
migrations/0004_*.sql     连通性 Phase B：notices / notice_reads 通知公告与已读回执
migrations/0005_*.sql     扫码登录：qr_login_tickets 票据表
tests/run.mjs             后端本地回归（node:sqlite 模拟 D1，直接调 onRequest）
tests/migration-0002.test.mjs  单独验证 0002 迁移（含共享 blob 拆分）
tests/migration-0003.test.mjs  单独验证 0003/0004 迁移（学生身份桥回填 + 家长绑定改学号）
tests/verify-static.mjs   前端静态校验（无内联脚本/事件、CSP、依赖、data-a JSON）
tests/smoke-dom.mjs       jsdom 运行时冒烟（真实页面 + 真实后端 + 冲突/连通流程；需要 jsdom，见下）
```

## 本地测试

需要 Node.js 22+（使用内置 `node:sqlite`）：

```
node tests/run.mjs             # 后端 21 项（含连通性：身份桥/家长查看/通知/绑定；扫码登录 3 项）
node tests/migration-0002.test.mjs  # 0002 迁移 SQL 校验（blob 拆分）
node tests/migration-0003.test.mjs  # 0003/0004 迁移 SQL 校验（身份桥回填 + 通知表）
node tests/verify-static.mjs   # 静态校验，零依赖
node tests/smoke-dom.mjs       # jsdom 冒烟 59 项（可选，需要 npm i jsdom；否则跳过）
```

## 上线步骤（S1）

1. **先执行 D1 迁移**（向后兼容，旧 Worker 仍可正常工作）：
   - Cloudflare 控制台 → 存储和数据库 → D1 → `school-system-db` → Console，逐条执行
     `migrations/0001_s1_sessions_and_fixes.sql` 中的语句（控制台一次只执行一条）；或本地：
     `npx wrangler d1 execute school-system-db --remote --file=migrations/0001_s1_sessions_and_fixes.sql`
2. **把仓库更新到 GitHub main**（Pages 自动同时发布静态页面、`assets/` 和 `functions/`）。
3. **部署后验证**：`curl.exe -s -i https://zq.hiadb.dpdns.org/api/auth/me` 应返回 401 JSON。
4. **所有人重新登录一次**（旧版 base64 token 已失效）；旧密码登录成功后自动升级为 PBKDF2。
5. 旧 Worker `school-api` 已于 2026-12-25 删除（`zqapi.hiadb.dpdns.org` 已无法解析）。

### 环境变量

- `ADMIN_REGISTRATION_KEY`：管理员注册密钥（配置在 **Pages 项目** Settings → Variables and Secrets；
  已有管理员时可不配，管理员注册接口会返回“未配置”）。
- `PBKDF2_ITERATIONS`（可选）：密码哈希迭代次数。免费套餐 CPU 上限 10ms，默认 3000（约 3ms）；
  升级到 Workers Paid 后建议设为 `600000`，用户下次登录自动按新次数重算。

## S1 已修复（后端）

- **token 可伪造**：改为 256 位随机不透明令牌，D1 `sessions` 表存 SHA-256 摘要；登出/禁用/删除用户/改密即时撤销会话。
- **密码哈希过弱**：PBKDF2-HMAC-SHA256 + 每用户随机盐；旧 SHA-256(固定盐) 登录成功时自动升级。
- **越权**：`/api/admin/*` 强制 admin；`/api/exams`、`/api/scores/exam/*`、`/api/scores/student/*`、
  `/api/data/*` 仅教师/管理员且限任教班级；学生/家长按本人/已绑定孩子裁剪。
- **家长绑定**：需学生 ID + 姓名核验；已被其他家长绑定的学生不能被覆盖；`parent_students` 表支持后续审批流。
- **家长注册**：必须携带有效家长邀请码。
- **邀请码**：学生码一次性且先查重名再消耗；列表返回 `gradeId`/`usedCount` 并包含家长码。
- **成绩链路**：`scores` 补 `created_at`；修复 `/api/scores/exam/*`、`/api/scores/student/*` 被通用 `/api/scores/:id` 抢占；
  批量保存校验分数并在同一事务先删后插；0 分不再被当缺字段。
- 500 不再返回 `stack`；登录/注册/管理员注册/绑定均限流；移除任意 Origin 回显 CORS。

## S2 已完成（前端公共层与安全基线）

- **严格 CSP**：`_headers` 增加 `Content-Security-Policy`（`script-src 'self'`、`object-src 'none'`、
  `base-uri 'none'`、`frame-ancestors 'none'` 等）；全部页面已无内联 `<script>`、无内联事件属性。
- **脚本外链化**：7 个页面的内联脚本抽到 `assets/js/pages/*.js`；公共层 `config/api/auth/ui` 先行加载。
- **内联事件清零**：254 处 `onclick/onchange/oninput/ondblclick/onkeypress` 全部改为
  `data-act` + `data-a`（JSON 参数，含 `@this/@event/@this.checked/@this.value` 占位），由 ui.js 统一事件委托。
- **角色守卫**：四个工作台启动时调用 `requireRole()`（向 `/api/auth/me` 校验并刷新本地用户信息，
  教师身份/任教班级以服务端为准，不再只信 localStorage）。
- **依赖本地化**：`xlsx` 换为官方 0.20.3 本地文件（旧 CDN 0.18.5 有已公开原型污染/ReDoS）；
  删除 crypto-js 与写死密钥的前端 AES（本地缓存改明文 JSON，服务端为准）。
- **alert → toast**：ui.js 接管 `window.alert`，全站提示统一为 toast。
- **云端同步竞态修复**：`flushCloudStore` 只清除“已随本次快照成功提交且之后未被再次修改”的 pending key。
- 全站 `API_BASE` 统一为同源 `/api`；失效 `_redirects` 删除；`_routes.json` 限制 Functions 调用范围。

## S3 已完成（数据一致性）

- **`class_data` 版本化表**：按 `(class_name, data_key)` 一行，带 `version`（乐观锁）、`updated_by`、`updated_at`。
- **新接口 `/api/class-data`**：
  - `GET ?className=X[&keys=a,b]` → `{ success, items: { key: { value, version, updatedAt } } }`（教师仅任教班级）
  - `PUT { className, key, baseVersion, value }`：`baseVersion=0` 新建，`>0` 仅当 `version` 相等时更新（单条 SQL 原子完成）；
    不匹配返回 `409 VERSION_CONFLICT` + `current`（最新值与版本），供客户端弹窗让用户选择。
- **存量迁移（0002）**：`rosters` → `class_data('roster')`、`points_records` → `class_data('points')`，
  `__sys_class_store__` 共享 blob 按最后一个 `::` 拆成各班各 key（`schedule` / `committee` / `seating` / `finance` / `mod::<模块>`）。
- **教师端 store 重写（`assets/js/pages/teacher-store.js`）**：
  - `cloudSet(key, value)` 只把该 key 标为 pending（带 `baseVersion`），`flushCloudStore` 逐个 **PUT 单 key**，不再整包覆盖；
  - pending 队列持久化到 localStorage（`classdata_pending_v1`），刷新/断网/重连后自动续传；
  - 409 冲突弹出对话框：**使用云端版本**（写回本地缓存并刷新）或 **用我的覆盖云端**（以最新 version 为基准重试）；
  - 提交期间的新改动按内容对比，不会被误清；
  - 花名册 / 积分明细也走同一版本化 store（key 为 `roster::<班级>`、`points::<班级>`）。
- **旧接口兼容层**：`/api/data/roster|points` 的 GET 继续可读（读 `class_data`；`__sys_class_store__` 从 `class_data` 重建）；
  legacy POST 对 roster/points 仍可用（version+1）；对 `__sys_class_store__` 的整包 POST 返回 `410 CLIENT_OUTDATED`，防止旧缓存页面覆盖新数据。
- **D1 迁移 0002（控制台逐条执行 4 条）**：`CREATE TABLE class_data` → roster 迁移 → points 迁移 → 拆分共享 blob（完整 SQL 见 `migrations/0002_class_data_versions.sql`）。
  先执行迁移再上传代码；迁移只新增表/读取旧表，对 S2 线上代码无影响。

## 连通性改造已完成（Phase A + B）

- **学生身份桥 `student_profiles`**：`student_no`（花名册学号 = `scores.student_id`）↔ `user_id`（登录账号，可空）。
  迁移 0003 从各班花名册灌入并按「姓名+班级」回填旧账号；匹配不到的旧账号自建 profile 保底；
  `parent_students.student_id` 改存学号（旧绑定自动映射）。
- **注册自动绑定**：学生用邀请码注册时，后端按姓名在该班花名册里找**唯一未绑定**的同名学生并认领学号；
  花名册没有该姓名 → **自动补录一行花名册**（按班级数字生成学号）并绑定；同名多个 → 注册成功但标记「待认领」。
- **教师花名册同步与绑定**：保存花名册（`/api/class-data` key=roster 或旧 `/api/data/roster`）自动同步 `student_profiles`；
  教师端花名册工具栏新增「🔗 账号绑定」面板（`/api/teacher/roster-status`、`/api/teacher/roster-bind`、`/api/teacher/roster-unbind`）：
  查看每个学号的账号绑定状态、待认领的注册学生、手动绑定 / 解绑。
- **学生端 `/api/me/*`**（同一份班级空间数据，不复制）：
  `/api/me/student`、`/scores`、`/schedule`、`/points`、`/seat`、`/committee`、`/overview`。
  学生工作台改版为 5 个标签：我的成绩（含统计卡片）、我的课表、我的积分、通知公告（未读红点/标记已读）、个人信息（学号/座位/班委职务）。
- **家长端**：`/api/parents/children` 返回学号/班级/姓名；新增 `/api/parents/children/:studentNo/(scores|schedule|points|seat|committee)`；
  绑定改为「学号 + 姓名」核验（旧字段 `studentId` 仍兼容）；孩子卡片点击后展示 成绩 / 课表 / 积分 / 座位 / 班委；
  新增通知公告标签页。
- **通知公告（0004）**：`notices` + `notice_reads`；`GET/POST /api/notices`、`POST /api/notices/:id/read`、`DELETE /api/notices/:id`。
  可见范围：`all`（全校）/ `role`（按角色）/ `class`（该班学生、该班任课教师、该班学生已绑定家长），管理员可见全部并可按 `scope=sent|all` 查看已读人数。
  教师端侧栏新增「📢 通知公告」（发布本班通知 + 我发布的带已读人数 + 收到的通知可标记已读）；
  管理员端新增「📢 通知公告」标签页（全校/角色/班级发布、已读人数、删除）。

## 扫码登录（0005）

登录页新增「扫码登录」标签：电脑端展示二维码 → 手机扫码打开 `/qr-login.html?t=<ticket>` 输入账号密码 → 电脑端自动登录。

**上线步骤**：
1. 先在 D1 控制台逐条执行 `migrations/0005_qr_login.sql`（共 2 条：建 `qr_login_tickets` 表 + 索引）；
2. 再把仓库更新到 GitHub main（Pages 自动发布新页面 `qr-login.html`、`assets/vendor/qrcode.min.js` 和 `functions/api/_lib/routes/qrlogin.js`）；
3. 验证：电脑打开登录页 → 扫码登录 → 手机扫码输入账号密码 → 电脑端自动进入对应工作台。

**接口（`functions/api/_lib/routes/qrlogin.js`）**：
- `POST /api/auth/qr/start` → `{ ticket, pollSecret, expiresAt, ttlSeconds }`（有效期 3 分钟；二维码内容 = `<同源>/qr-login.html?t=<ticket>`）
- `GET /api/auth/qr/info?ticket=...` → `{ status: 'pending' | 'confirmed' | 'expired' | 'invalid' }`（手机端打开页面时检查）
- `POST /api/auth/qr/confirm { ticket, username, password }` → 校验账号密码（与 `/api/auth/login` 共用 `verifyCredentials` 与限流键），票据置为 `confirmed`；**不返回 token**
- `POST /api/auth/qr/poll { ticket, pollSecret }` → `pending` / `confirmed`（一次性返回 `token` + `user`）/ `expired` / `invalid`

**安全设计**：
- `ticket` 与 `pollSecret` 都是 256 位随机数，D1 只存 SHA-256 摘要；`pollSecret` 不进二维码，只留在电脑端内存里 —— 手机端（只知道 ticket）拿不到会话 token；
- 票据一次性：电脑端领取时先原子 `DELETE` 再建会话，并发轮询只有一个能领到；手机端确认用 `status='pending'` 条件更新防重复确认；
- 3 分钟过期；确认和领取时都重新校验账号状态（禁用账号无法登录）；确认接口与普通登录共用 `login:<ip>:<username>` 限流（20 次/15 分钟），不能借扫码接口绕过登录限流；
- 已知取舍：扫码确认后电脑端直接登录（不额外弹窗确认），存在“别人扫了你的码、把你电脑登进他的账号”的理论风险（与常见扫码登录一致）；登录后的用户名显示在工作台侧栏。
- 二维码在浏览器本地用 `assets/vendor/qrcode.min.js`（qrcode-generator 1.4.4，MIT）生成 SVG，不依赖外部 CDN，符合 `script-src 'self'` 的 CSP。
- `assets/js/api.js` 的 401 清会话跳转改为豁免所有 `/auth/*` 路径（`/auth/qr/confirm` 的 401 是“密码错误”，不能把手机端页面跳走）。

## 已知遗留（后续阶段）

- **全量 innerHTML 转义**：`esc()` 已全局可用、CSP 已挡住内联脚本与事件，但 131 处模板插值尚未逐个套 `esc()`（下一步做）。
- 教师端/管理端旧代码的 fetch 调用尚未统一改用 `apiRequest()`（新页面已用）；各页仍保留原生 `fetch` + 自己的错误处理。
- 教师端 226KB 单文件拆分（S4）、`style-src` 中内联样式的进一步收敛。
- 审计日志、批量导入、修改密码/找回 UI、响应式、Playwright 冒烟、备份与合规材料。
