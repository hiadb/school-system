-- 0005: 扫码登录（电脑端展示二维码 → 手机扫码输入账号密码 → 电脑端自动登录）
-- 只执行一次，控制台逐条执行（共 2 条）。

-- 1) 扫码登录票据表
--    ticket 只出现在二维码 URL 里（手机端知道）；poll_secret 只保存在电脑端内存里、不进二维码。
--    库里只存两者的 SHA-256 摘要，不存明文。
CREATE TABLE IF NOT EXISTS qr_login_tickets (
  ticket_hash  TEXT PRIMARY KEY,
  poll_hash    TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'confirmed')),
  user_id      TEXT,
  created_at   INTEGER NOT NULL,
  expires_at   INTEGER NOT NULL,
  confirmed_at INTEGER
);

-- 2) 过期票据清理索引
CREATE INDEX IF NOT EXISTS idx_qr_login_expires ON qr_login_tickets(expires_at);
