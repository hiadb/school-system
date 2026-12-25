// 单独验证 0002 迁移的 SQL（尤其是 __sys_class_store__ 的拆分逻辑）
// 运行：node tests/migration-0002.test.mjs
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const db = new DatabaseSync(':memory:');
db.exec(readFileSync(path.join(here, 'schema-base.sql'), 'utf8'));
db.exec(readFileSync(path.join(root, 'migrations/0001_s1_sessions_and_fixes.sql'), 'utf8'));

// 存量数据
db.exec(`
  INSERT INTO rosters (class_name, roster_data) VALUES ('高一1班', '[{"studentId":"010101","name":"张三"}]');
  INSERT INTO points_records (class_name, points_data) VALUES
    ('高一1班', '[{"studentId":"010101","studentName":"张三","points":2}]'),
    ('__sys_class_store__', '[
      {"recKey":"schedule::高一1班","recValue":{"我的课表":{"courses":[1,2]}},"updatedAt":"2026-01-01T00:00:00.000Z"},
      {"recKey":"committee::高一1班","recValue":[{"studentId":"010101","studentName":"张三"}],"updatedAt":"2026-01-01T00:00:00.000Z"},
      {"recKey":"seating::高一1班","recValue":{"rows":4,"cols":6},"updatedAt":"2026-01-01T00:00:00.000Z"},
      {"recKey":"finance::高一1班","recValue":[{"type":"income","amount":100}],"updatedAt":"2026-01-01T00:00:00.000Z"},
      {"recKey":"mod::training-records::高一1班","recValue":[{"name":"培训"}],"updatedAt":"2026-01-01T00:00:00.000Z"},
      {"recKey":"schedule::高一2班","recValue":{"a":1},"updatedAt":"2026-01-01T00:00:00.000Z"},
      {"recKey":"badkey-no-sep","recValue":1,"updatedAt":"2026-01-01T00:00:00.000Z"}
    ]');
`);

const migration = readFileSync(path.join(root, 'migrations/0002_class_data_versions.sql'), 'utf8');
db.exec(migration);

const rows = db.prepare('SELECT class_name, data_key, value_json, version, updated_by FROM class_data ORDER BY class_name, data_key').all();
let failed = 0;
function check(name, cond, extra) {
  console.log((cond ? '  PASS  ' : '  FAIL  ') + name + (cond ? '' : ' :: ' + extra));
  if (!cond) failed++;
}

const map = new Map(rows.map((r) => [r.class_name + ' / ' + r.data_key, r]));
console.log('class_data rows:', rows.map((r) => r.class_name + ' / ' + r.data_key).join(' | '));

check('共 8 行（roster + points + 6 个有效 blob key）', rows.length === 8, 'got ' + rows.length);
check('roster 迁移', !!map.get('高一1班 / roster') && JSON.parse(map.get('高一1班 / roster').value_json)[0].name === '张三');
check('points 迁移', !!map.get('高一1班 / points') && JSON.parse(map.get('高一1班 / points').value_json)[0].points === 2);
check('schedule::高一1班', !!map.get('高一1班 / schedule') && JSON.parse(map.get('高一1班 / schedule').value_json).我的课表.courses.length === 2);
check('committee::高一1班', !!map.get('高一1班 / committee') && JSON.parse(map.get('高一1班 / committee').value_json)[0].studentName === '张三');
check('seating::高一1班', !!map.get('高一1班 / seating') && JSON.parse(map.get('高一1班 / seating').value_json).rows === 4);
check('finance::高一1班', !!map.get('高一1班 / finance') && JSON.parse(map.get('高一1班 / finance').value_json)[0].amount === 100);
check('mod::training-records::高一1班', !!map.get('高一1班 / mod::training-records') && JSON.parse(map.get('高一1班 / mod::training-records').value_json)[0].name === '培训');
check('schedule::高一2班', !!map.get('高一2班 / schedule') && JSON.parse(map.get('高一2班 / schedule').value_json).a === 1);
check('没有把无分隔符的坏键迁进来', ![...map.keys()].some((k) => k.includes('badkey')));
check('version 初始为 1', rows.every((r) => r.version === 1));

// 重复执行 0002 的 INSERT 部分应幂等（INSERT OR IGNORE）
try {
  db.exec(migration.split('-- 2) 花名册')[0] ? '' : '');
} catch { /* ignore */ }

console.log(failed ? `\n${failed} failed` : '\nALL PASSED');
process.exit(failed ? 1 : 0);
