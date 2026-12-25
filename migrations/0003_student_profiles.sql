-- 0003: 学生身份桥 —— student_profiles（学号 ↔ 账号）+ parent_students 改按学号存储
-- 只执行一次，控制台逐条执行（共 9 条，按文件中的顺序）。

-- 1) 学生身份表：student_no = 花名册学号（= scores.student_id），user_id = 绑定的登录账号（可空）
CREATE TABLE IF NOT EXISTS student_profiles (
  student_no TEXT PRIMARY KEY,
  class_name TEXT NOT NULL DEFAULT '',
  name       TEXT NOT NULL DEFAULT '',
  user_id    TEXT UNIQUE,
  bound_at   TEXT,
  source     TEXT NOT NULL DEFAULT 'roster',
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_student_profiles_class ON student_profiles(class_name);
CREATE INDEX IF NOT EXISTS idx_student_profiles_user ON student_profiles(user_id);

-- 2) 从各班花名册（class_data.roster JSON）灌入 student_profiles（未绑定）
INSERT OR IGNORE INTO student_profiles (student_no, class_name, name, user_id, source)
SELECT json_extract(j.value, '$.studentId'), d.class_name, COALESCE(json_extract(j.value, '$.name'), ''), NULL, 'roster'
FROM class_data d, json_each(d.value_json) j
WHERE d.data_key = 'roster'
  AND json_valid(d.value_json)
  AND json_extract(j.value, '$.studentId') IS NOT NULL
  AND TRIM(json_extract(j.value, '$.studentId')) <> '';

-- 3) 旧 students 账号行按「姓名 + 班级」回填到花名册学生上（每行学生只被绑定一次）
UPDATE student_profiles
SET user_id = (
      SELECT s.student_id FROM students s
      WHERE s.name = student_profiles.name
        AND (s.class = student_profiles.class_name
             OR (s.class IS NOT NULL AND s.class <> '' AND student_profiles.class_name LIKE '%' || s.class))
        AND NOT EXISTS (SELECT 1 FROM student_profiles p2 WHERE p2.user_id = s.student_id)
      ORDER BY (s.class = student_profiles.class_name) DESC
      LIMIT 1
    )
WHERE user_id IS NULL
  AND EXISTS (
      SELECT 1 FROM students s
      WHERE s.name = student_profiles.name
        AND (s.class = student_profiles.class_name
             OR (s.class IS NOT NULL AND s.class <> '' AND student_profiles.class_name LIKE '%' || s.class))
        AND NOT EXISTS (SELECT 1 FROM student_profiles p2 WHERE p2.user_id = s.student_id)
    );

-- 4) 刚绑定上的补记时间与来源
UPDATE student_profiles
SET bound_at = datetime('now'), source = 'migrated'
WHERE user_id IS NOT NULL AND bound_at IS NULL;

-- 5) 仍没匹配到花名册的旧账号：自建一条 profile（student_no 沿用旧账号 id），保证能登录看到自己的东西
INSERT OR IGNORE INTO student_profiles (student_no, class_name, name, user_id, bound_at, source)
SELECT s.student_id, COALESCE(s.class, ''), s.name, s.student_id, datetime('now'), 'legacy'
FROM students s
WHERE NOT EXISTS (SELECT 1 FROM student_profiles p WHERE p.user_id = s.student_id);

-- 6) parent_students.student_id 由旧账号 id 改为 student_no（映射后新增，重复则忽略）
INSERT OR IGNORE INTO parent_students (parent_id, student_id, status, created_at, approved_at, approved_by)
SELECT ps.parent_id, sp.student_no, ps.status, ps.created_at, ps.approved_at, ps.approved_by
FROM parent_students ps
JOIN student_profiles sp ON sp.user_id = ps.student_id
WHERE sp.student_no <> ps.student_id;

-- 7) 删除映射前的旧绑定行（student_no = user_id 的 legacy profile 不受影响）
DELETE FROM parent_students
WHERE student_id IN (
  SELECT user_id FROM student_profiles WHERE user_id IS NOT NULL AND user_id <> student_no
);
