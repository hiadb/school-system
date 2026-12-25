// 0003 学生身份桥迁移 + 0004 通知表 的本地 SQL 验证
// 运行：node tests/migration-0003.test.mjs
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const db = new DatabaseSync(':memory:');
db.exec(readFileSync(path.join(here, 'schema-base.sql'), 'utf8'));
for (const f of ['0001_s1_sessions_and_fixes.sql', '0002_class_data_versions.sql']) {
  db.exec(readFileSync(path.join(root, 'migrations', f), 'utf8'));
}

// 存量数据
db.exec(`
  INSERT INTO grades (grade_id, grade_name) VALUES ('g8', '八年级');
  INSERT INTO classes (class_id, grade_id, class_name) VALUES ('c803', 'g8', '803'), ('c804', 'g8', '804');

  -- 花名册（教师端 class_data.roster）
  INSERT INTO class_data (class_name, data_key, value_json, version, updated_by) VALUES
    ('八年级803', 'roster', '[{"studentId":"010101","name":"张三"},{"studentId":"010102","name":"李四"},{"studentId":"010103","name":"王五"},{"studentId":"010104","name":"赵六"}]', 3, 't'),
    ('八年级804', 'roster', '[{"studentId":"010201","name":"王五"}]', 1, 't');

  -- 旧 students 账号行
  INSERT INTO students (student_id, name, username, class, grade_id) VALUES
    ('user_a', '张三', 'zhangsan', '803', 'g8'),
    ('user_b', '李四', 'lisi', '八年级803', 'g8'),
    ('user_c', '陈七', 'chenqi', '803', 'g8'),
    ('user_d1', '王五', 'wangwu1', '803', 'g8'),
    ('user_d2', '王五', 'wangwu2', '803', 'g8');

  -- 旧家长绑定（按旧账号 id）
  INSERT INTO parent_students (parent_id, student_id) VALUES
    ('par_1', 'user_a'),
    ('par_2', 'user_c'),
    ('par_3', 'user_b');
`);

// 现在执行 0003 + 0004（回填步骤必须看到上面的存量数据）
for (const f of ['0003_student_profiles.sql', '0004_notices.sql']) {
  db.exec(readFileSync(path.join(root, 'migrations', f), 'utf8'));
}

const rows = db.prepare('SELECT student_no, class_name, name, user_id, source FROM student_profiles ORDER BY student_no').all();
const byNo = new Map(rows.map((r) => [r.student_no, r]));
let failed = 0;
function check(name, cond, extra) {
  console.log((cond ? '  PASS  ' : '  FAIL  ') + name + (cond ? '' : ' :: ' + extra));
  if (!cond) failed++;
}
console.log(rows.map((r) => `${r.student_no}:${r.name}:${r.user_id || '-'}:${r.source}`).join(' | '));

check('5 条花名册记录进入 profiles + 2 个未匹配账号建 legacy profile', rows.length === 7 && rows.filter((r) => r.source !== 'legacy').length === 5, 'rows=' + rows.length);
check('张三(010101) 按 姓名+班名 绑定 user_a', byNo.get('010101').user_id === 'user_a' && byNo.get('010101').source === 'migrated');
check('李四(010102) 按 姓名+全名 绑定 user_b', byNo.get('010102').user_id === 'user_b');
check('赵六(010104) 未绑定（保持 user_id null）', byNo.get('010104').user_id === null);
check('王五：两个账号只认领一条花名册记录（另一账号建 legacy profile 自保）',
  (byNo.get('010103').user_id === 'user_d1' || byNo.get('010103').user_id === 'user_d2') &&
  byNo.get('010103').user_id !== null &&
  rows.filter((r) => r.name === '王五' && r.source === 'legacy').length === 1, JSON.stringify(rows.filter(r => r.name === '王五')));
check('804 的王五不抢占 803 的王五', byNo.get('010201').user_id === null, JSON.stringify(byNo.get('010201')));
check('陈七（无花名册）建 legacy profile：student_no=user_c、user_id=user_c', byNo.get('user_c') && byNo.get('user_c').user_id === 'user_c' && byNo.get('user_c').source === 'legacy');
check('每个账号只绑定一次（user_id 唯一）', new Set(rows.filter((r) => r.user_id).map((r) => r.user_id)).size === rows.filter((r) => r.user_id).length);

const binds = db.prepare('SELECT parent_id, student_id FROM parent_students ORDER BY parent_id').all();
console.log('parent_students:', JSON.stringify(binds));
check('家长绑定已改按学号：par_1→010101、par_3→010102', binds.find((b) => b.parent_id === 'par_1').student_id === '010101' && binds.find((b) => b.parent_id === 'par_3').student_id === '010102');
check('陈七的绑定保持 user_c（legacy profile 学号即账号 id）', binds.find((b) => b.parent_id === 'par_2').student_id === 'user_c');
check('旧账号 id 绑定行已清理（无 user_a/user_b 残留）', !binds.some((b) => b.student_id === 'user_a' || b.student_id === 'user_b'));

// 0004 表
const noticeTables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('notices','notice_reads') ORDER BY name").all().map((r) => r.name);
check('notices 与 notice_reads 表已创建', noticeTables.join(',') === 'notice_reads,notices', noticeTables.join(','));

console.log(failed ? `\n${failed} failed` : '\nALL PASSED');
process.exit(failed ? 1 : 0);
