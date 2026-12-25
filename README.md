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
assets/vendor/xlsx.full.min.js  SheetJS 0.20.3 本地副本（替换有漏洞的 CDN 0.18.5）
functions/api/[[path]].js /api/* 唯一入口（路由分发 + 统一错误处理）
functions/api/_lib/       工具与路由实现（http/crypto/auth/permissions/rate-limit/routes/*）
migrations/0001_*.sql     S1 数据库迁移（sessions / rate_limits / parent_students / scores.created_at 等）
tests/run.mjs             后端本地回归（node:sqlite 模拟 D1，直接调 onRequest）
tests/verify-static.mjs   前端静态校验（无内联脚本/事件、CSP、依赖）
tests/smoke-dom.mjs       jsdom 运行时冒烟（真实页面 + 真实后端；需要 jsdom，见下）
```

## 本地测试

需要 Node.js 22+（使用内置 `node:sqlite`）：

```
node tests/run.mjs            # 后端 13 项
node tests/verify-static.mjs  # 静态校验，零依赖
node tests/smoke-dom.mjs      # jsdom 冒烟 26 项（可选，需要 npm i jsdom；否则跳过）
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

## 已知遗留（后续阶段）

- **全量 innerHTML 转义**：`esc()` 已全局可用、CSP 已挡住内联脚本与事件，但 131 处模板插值尚未逐个套 `esc()`（下一步做）。
- 教师端/管理端的 fetch 调用尚未统一改用 `apiRequest()`（公共层已就绪）；各页仍保留原生 `fetch` + 自己的错误处理。
- 教师端 226KB 单文件拆分（S4）、`style-src` 中内联样式的进一步收敛。
- S3 数据一致性：`__sys_class_store__` 共享 blob 拆成按班 `class_data(class_id, key, version)` + 乐观锁。
- 学生身份打通：花名册里的前端生成学号（`scores.student_id`）与账号 `students.student_id` 尚未关联。
- 通知公告、审计日志、批量导入、修改密码/找回 UI、响应式、Playwright 冒烟、备份与合规材料。
