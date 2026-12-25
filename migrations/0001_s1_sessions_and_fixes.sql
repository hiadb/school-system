-- 0001: S1 止血所需的表结构与数据迁移
-- 只执行一次：wrangler d1 execute school-system-db --remote --file=migrations/0001_s1_sessions_and_fixes.sql
-- 或在 Cloudflare 控制台 D1 -> school-system-db -> Console 中整段执行。
-- 本迁移与旧版 Worker 兼容（只新增表和列，不改动旧逻辑依赖的字段）。

-- 1) 会话表：存随机令牌的 SHA-256 摘要，可撤销
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

-- 2) 固定窗口限流表
CREATE TABLE IF NOT EXISTS rate_limits (
  key          TEXT PRIMARY KEY,
  count        INTEGER NOT NULL,
  window_start INTEGER NOT NULL
);

-- 3) 家长-学生绑定（多对多，带状态）；旧 students.parent_id 回填为 approved
CREATE TABLE IF NOT EXISTS parent_students (
  parent_id   TEXT NOT NULL,
  student_id  TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'rejected')),
  created_at  TEXT DEFAULT (datetime('now')),
  approved_at TEXT,
  approved_by TEXT,
  PRIMARY KEY (parent_id, student_id)
);
CREATE INDEX IF NOT EXISTS idx_parent_students_student ON parent_students(student_id);

INSERT OR IGNORE INTO parent_students (parent_id, student_id, status, created_at, approved_at, approved_by)
SELECT parent_id, student_id, 'approved', datetime('now'), datetime('now'), 'legacy'
FROM students
WHERE parent_id IS NOT NULL AND parent_id <> '';

-- 4) scores 补 created_at 列并用所属考试的时间回填（旧代码按 created_at 排序会 500）
ALTER TABLE scores ADD COLUMN created_at TEXT;
UPDATE scores
SET created_at = COALESCE((SELECT e.created_at FROM exams e WHERE e.exam_id = scores.exam_id), datetime('now'))
WHERE created_at IS NULL OR created_at = '';

-- 5) 邀请码过期时间（可选，NULL 表示不过期；代码会校验）
ALTER TABLE invite_codes ADD COLUMN expires_at TEXT;

-- 6) 常用查询索引
CREATE INDEX IF NOT EXISTS idx_scores_student ON scores(student_id);
CREATE INDEX IF NOT EXISTS idx_students_class ON students(class);
CREATE INDEX IF NOT EXISTS idx_students_parent ON students(parent_id);
CREATE INDEX IF NOT EXISTS idx_exams_class ON exams(class_name);
