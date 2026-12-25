# school-system

学校管理系统：静态前端（GitHub → Cloudflare Pages）+ Pages Functions（`/api/*`）+ D1（`school-system-db`）。

## 目录

```
*.html                    页面（API 全部走同源 /api）
_headers                  静态资源安全响应头
_routes.json              只让 /api/* 触发 Functions，静态资源不消耗 Functions 配额
functions/api/[[path]].js /api/* 唯一入口（路由分发 + 统一错误处理）
functions/api/_lib/       工具与路由实现
  http.js                 错误类型 / JSON 响应 / 字段清洗
  crypto.js               PBKDF2 密码哈希（兼容旧 SHA-256 并自动升级）、随机令牌
  auth.js                 会话（D1 sessions 表，可撤销）、requireAuth / requireAdmin
  permissions.js          班级 / 学生归属校验（服务端唯一权限来源）
  rate-limit.js           D1 固定窗口限流
  routes/auth.js          /api/auth/*
  routes/admin.js         /api/admin/*
  routes/students.js      /api/students*、/api/parents/*
  routes/exams.js         /api/exams、/api/scores/*
  routes/data.js          /api/data/roster、/api/data/points
migrations/0001_*.sql     S1 数据库迁移（sessions / rate_limits / parent_students / scores.created_at 等）
tests/                    本地回归测试（node:sqlite 模拟 D1，直接调 onRequest）
```

## 本地测试

需要 Node.js 22+（使用内置 `node:sqlite`）：

```
node tests/run.mjs
```

测试会先用旧版表结构建库、执行 `migrations/0001`，然后覆盖：伪造 token 被拒、会话撤销、
禁用即时生效、旧密码登录自动升级、登录限流、邀请码一次性/重名不烧码、家长注册需邀请码、
学生/教师/家长越权矩阵、成绩链路（批量录入、统计、详情、趋势、本人查询、0 分）、管理接口。

## 上线步骤（S1）

1. **先执行 D1 迁移**（向后兼容，旧 Worker 仍可正常工作）：
   - Cloudflare 控制台 → 存储和数据库 → D1 → `school-system-db` → Console，整段执行
     `migrations/0001_s1_sessions_and_fixes.sql`；或本地：
     `npx wrangler d1 execute school-system-db --remote --file=migrations/0001_s1_sessions_and_fixes.sql`
2. **推送本仓库到 GitHub main**（或先建分支用预览部署验证）。Pages 会自动同时发布静态页面和 `functions/`。
   - 若用预览部署验证：确认 Pages 项目绑定的 **Preview 环境** 也有 `DB → school-system-db`，否则预览的 `/api` 没有数据库。
3. **部署后验证**（应返回 JSON 401，而不是之前的 index.html）：
   ```
   curl -s -i https://zq.hiadb.dpdns.org/api/auth/me
   # HTTP/2 401 ... {"error":"未登录","code":"UNAUTHENTICATED"}
   ```
4. **所有人重新登录一次**（旧版 base64 token 已全部失效）；旧账号密码照常可用，
   登录成功后密码哈希会自动从旧的 SHA-256 升级为 PBKDF2。
5. **验证通过后尽快删除旧 Worker `school-api`**（以及它的自定义域 `zqapi.hiadb.dpdns.org`）。
   旧 Worker 的 base64 token 仍可被伪造——前端虽然不再调用它，但它和本系统共用同一个 D1，
   直接访问旧地址依然能越权，不能留作"观察"。删除前先在 Worker 的 Edit code 里把源码另存一份。

### 环境变量

- `ADMIN_REGISTRATION_KEY`：管理员注册密钥。注意它是配置在 **Pages 项目**（Settings → Variables and Secrets）里的，
  不是旧 Worker 上的那份；已有管理员的情况下不配置也不影响登录，但管理员注册接口会返回"未配置"。
- `PBKDF2_ITERATIONS`（可选）：密码哈希迭代次数。免费套餐 CPU 上限 10ms，默认 3000（约 3ms）；
  升级到 Workers Paid 后建议设置为 `600000`，用户下次登录自动按新次数重算。
  如果登录时出现 Error 1102（CPU 超限），说明默认值仍偏高，需要调低。

## S1 已修复的问题

- **token 可伪造**：改为 256 位随机不透明令牌，D1 `sessions` 表存 SHA-256 摘要；登出/禁用/删除用户/改密即时撤销会话。
- **密码哈希过弱**：PBKDF2-HMAC-SHA256 + 每用户随机盐；旧 SHA-256(固定盐) 登录成功时自动升级。
- **越权**：所有 `/api/admin/*` 强制 admin；`/api/exams`、`/api/scores/exam/*`、`/api/scores/student/*`、
  `/api/data/*` 仅教师/管理员且限任教班级；学生/家长按本人/已绑定孩子裁剪；`/api/data/*` 不再对学生/家长开放。
- **家长绑定**：需学生 ID + 姓名核验；已被其他家长绑定的学生不能被覆盖；`parent_students` 表支持后续审批流。
- **家长注册**：现在必须携带有效家长邀请码（之前完全没校验）。
- **邀请码**：学生码一次性且先查重名再消耗（重名注册不烧码）；家长/教师码可复用并记录使用次数；
  `GET /api/admin/invite-codes` 返回 camelCase 的 `gradeId` / `usedCount` 并包含家长码（旧版管理页永远显示"未生成"）。
- **成绩链路**：`scores` 补 `created_at` 列；修复 `/api/scores/exam/*`、`/api/scores/student/*` 被通用
  `/api/scores/:id` 分支抢占的问题；`/api/scores/batch` 校验分数并在同一事务内先删后插；0 分不再被当缺字段。
- **前端**：全部页面改用同源 `/api`；修复学生页 `WORKER_URL` 缺 `https://`；修复管理员注册后跳转
  `/admin-login.html` 404；密码前端提示同步为至少 8 位；家长端改用 `/api/parents/children` 并对渲染做转义。
- **其他**：500 不再返回 `error.stack`；登录/注册/管理员注册/绑定均有限流；CORS 回显已移除（同源）；
  `_routes.json` 防止静态资源消耗 Functions 配额；删除失效的 `_redirects`；`_headers` 增加基础安全头。

## 已知遗留（后续阶段）

- 前端公共层（api.js / auth.js / ui.js / base.css）与全量 XSS 转义（`innerHTML` 拼接用户输入）。
- 教师端 226KB 单文件拆分、`alert` 换 toast、内联 `onclick` 清理、严格 CSP。
- S3 数据一致性：`__sys_class_store__` 共享 blob 拆成按班 `class_data(class_id, key, version)` + 乐观锁；
  修复 `flushCloudStore` 竞态（`cloudPending.clear()`）。
- 学生身份打通：花名册里的前端生成学号（`scores.student_id`）与账号 `students.student_id` 尚未关联，
  学生/家长端按账号查成绩可能为空，需要一次数据迁移（教师花名册与 `students` 表合并）。
- 通知公告、审计日志、批量导入、修改密码/找回 UI、响应式、Playwright 冒烟测试、备份与合规材料。
- `xlsx@0.18.5` 本地化为 0.20.x；删掉写死密钥的前端 AES。
