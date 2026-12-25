-- 0004: 通知公告（管理员/教师发布 → 四端可见）+ 已读回执
-- 只执行一次，控制台逐条执行（共 4 条）。

-- 1) 通知表
CREATE TABLE IF NOT EXISTS notices (
  notice_id      TEXT PRIMARY KEY,
  title          TEXT NOT NULL,
  body           TEXT NOT NULL,
  sender_id      TEXT NOT NULL,
  sender_name    TEXT DEFAULT '',
  sender_role    TEXT NOT NULL,
  audience_type  TEXT NOT NULL CHECK(audience_type IN ('all', 'role', 'class')),
  audience_value TEXT DEFAULT '',
  pinned         INTEGER NOT NULL DEFAULT 0,
  created_at     TEXT DEFAULT (datetime('now')),
  expires_at     TEXT
);

-- 2) 通知列表查询索引
CREATE INDEX IF NOT EXISTS idx_notices_created ON notices(created_at);

-- 3) 已读回执表
CREATE TABLE IF NOT EXISTS notice_reads (
  notice_id TEXT NOT NULL,
  user_id   TEXT NOT NULL,
  read_at   TEXT DEFAULT (datetime('now')),
  PRIMARY KEY (notice_id, user_id)
);

-- 4) 按用户查已读索引
CREATE INDEX IF NOT EXISTS idx_notice_reads_user ON notice_reads(user_id);
