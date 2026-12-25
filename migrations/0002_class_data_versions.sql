-- 0002: S3 数据一致性 —— 版本化的 class_data 表 + 存量数据迁移
-- 只执行一次。控制台请逐条执行（共 4 条）：
--   1) CREATE TABLE ...  2) roster 迁移  3) points 迁移  4) 拆分 __sys_class_store__
-- 与旧版代码兼容：只新增表并读取旧表，不改动旧表结构。

-- 1) 版本化班级数据表：每个班每个 key 一行，version 用于乐观锁
CREATE TABLE IF NOT EXISTS class_data (
  class_name TEXT NOT NULL,
  data_key   TEXT NOT NULL,
  value_json TEXT NOT NULL,
  version    INTEGER NOT NULL DEFAULT 1,
  updated_by TEXT DEFAULT '',
  updated_at TEXT DEFAULT (datetime('now')),
  PRIMARY KEY (class_name, data_key)
);

-- 2) 花名册：rosters -> class_data (data_key = 'roster')
INSERT OR IGNORE INTO class_data (class_name, data_key, value_json, version, updated_by, updated_at)
SELECT class_name, 'roster', COALESCE(roster_data, '[]'), 1, 'legacy', COALESCE(updated_at, datetime('now'))
FROM rosters
WHERE class_name IS NOT NULL AND class_name <> '' AND class_name <> '__sys_class_store__';

-- 3) 积分明细：points_records -> class_data (data_key = 'points')
INSERT OR IGNORE INTO class_data (class_name, data_key, value_json, version, updated_by, updated_at)
SELECT class_name, 'points', COALESCE(points_data, '[]'), 1, 'legacy', COALESCE(updated_at, datetime('now'))
FROM points_records
WHERE class_name IS NOT NULL AND class_name <> '' AND class_name <> '__sys_class_store__';

-- 4) 拆分共享的 __sys_class_store__ blob：
--    recKey 形如 'schedule::高一1班'、'committee::高一1班'、'seating::高一1班'、'finance::高一1班'、'mod::training-records::高一1班'
--    规则：去掉最后一段 “::班级” 后剩下的就是 data_key（mod 的 key 保留 'mod::模块名'）
INSERT OR IGNORE INTO class_data (class_name, data_key, value_json, version, updated_by, updated_at)
SELECT
  CASE WHEN j.recKey LIKE 'mod::%'
       THEN substr(j.recKey, instr(substr(j.recKey, 6), '::') + 7)
       ELSE substr(j.recKey, instr(j.recKey, '::') + 2) END,
  CASE WHEN j.recKey LIKE 'mod::%'
       THEN substr(j.recKey, 1, instr(substr(j.recKey, 6), '::') + 4)
       ELSE substr(j.recKey, 1, instr(j.recKey, '::') - 1) END,
  j.recValue,
  1,
  'legacy',
  COALESCE(j.updatedAt, datetime('now'))
FROM (
  SELECT
    json_extract(je.value, '$.recKey') AS recKey,
    COALESCE(json_extract(je.value, '$.recValue'), 'null') AS recValue,
    json_extract(je.value, '$.updatedAt') AS updatedAt
  FROM points_records pr, json_each(pr.points_data) je
  WHERE pr.class_name = '__sys_class_store__'
    AND json_valid(pr.points_data)
) j
WHERE j.recKey IS NOT NULL
  AND j.recKey LIKE '%::%'
  AND (j.recKey NOT LIKE 'mod::%' OR instr(substr(j.recKey, 6), '::') > 0);
