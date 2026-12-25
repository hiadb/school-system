-- 旧版线上表结构（用于本地测试：先建旧库，再跑 migrations/0001 验证迁移）
CREATE TABLE grades ( grade_id TEXT PRIMARY KEY, grade_name TEXT NOT NULL, created_at TEXT DEFAULT (datetime('now')) );
CREATE TABLE classes ( class_id TEXT PRIMARY KEY, grade_id TEXT NOT NULL, class_name TEXT NOT NULL, student_count INTEGER DEFAULT 0, created_at TEXT DEFAULT (datetime('now')), FOREIGN KEY (grade_id) REFERENCES grades(grade_id) ON DELETE CASCADE );
CREATE TABLE users ( user_id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL, real_name TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('admin', 'teacher', 'student', 'parent')), email TEXT DEFAULT '', phone TEXT DEFAULT '', status TEXT DEFAULT 'active', teacher_type TEXT DEFAULT '', grade_name TEXT DEFAULT '', class_name TEXT DEFAULT '', subject TEXT DEFAULT '', class_teacher_of TEXT DEFAULT '[]', subject_teacher_of TEXT DEFAULT '[]', created_at TEXT DEFAULT (datetime('now')) );
CREATE TABLE students ( student_id TEXT PRIMARY KEY, name TEXT NOT NULL, username TEXT DEFAULT '', class TEXT DEFAULT '', grade_id TEXT DEFAULT '', parent_id TEXT DEFAULT '', enrollment_date TEXT DEFAULT '', status TEXT DEFAULT 'active' );
CREATE TABLE exams ( exam_id TEXT PRIMARY KEY, exam_name TEXT NOT NULL, class_name TEXT NOT NULL, exam_date TEXT DEFAULT (date('now')), created_at TEXT DEFAULT (datetime('now')) );
CREATE TABLE scores ( score_id TEXT PRIMARY KEY, exam_id TEXT NOT NULL, student_id TEXT NOT NULL, student_name TEXT NOT NULL, subject TEXT NOT NULL, score REAL NOT NULL, FOREIGN KEY (exam_id) REFERENCES exams(exam_id) ON DELETE CASCADE );
CREATE INDEX idx_scores_exam ON scores(exam_id);
CREATE TABLE invite_codes ( code TEXT PRIMARY KEY, role TEXT NOT NULL, target TEXT DEFAULT '', grade_id TEXT DEFAULT '', status TEXT DEFAULT 'unused', used_count INTEGER DEFAULT 0, used_by_list TEXT DEFAULT '[]', created_by TEXT DEFAULT '', created_at TEXT DEFAULT (datetime('now')) );
CREATE TABLE rosters ( class_name TEXT PRIMARY KEY, roster_data TEXT, updated_at TEXT DEFAULT (datetime('now')) );
CREATE TABLE points_records ( class_name TEXT PRIMARY KEY, points_data TEXT, updated_at TEXT DEFAULT (datetime('now')) );
