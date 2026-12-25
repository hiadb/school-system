// S2 静态校验（零依赖）：无内联脚本、无内联事件、无外部资源依赖、CSP 就绪
// 运行：node tests/verify-static.mjs
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const htmlFiles = readdirSync(root).filter((f) => f.endsWith('.html'));

function walkJs(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) walkJs(p, out);
    else if (name.endsWith('.js') && !p.includes('vendor')) out.push(p);
  }
  return out;
}

let problems = 0;
const bad = (msg) => { problems++; console.log('  FAIL ' + msg); };

console.log('== HTML 检查 ==');
for (const f of htmlFiles) {
  const t = readFileSync(path.join(root, f), 'utf8');
  const inlineScripts = t.match(/<script(?![^>]*\bsrc=)[^>]*>/g) || [];
  const handlers = t.match(/\son(click|dblclick|change|input|keypress|submit|keydown|keyup|error|load|mouseover|mouseout)\s*=/g) || [];
  const extRes = t.match(/(?:src|href)\s*=\s*["']https?:\/\/[^"']+["']/g) || [];
  console.log(`${f.padEnd(26)} inline<script> ${inlineScripts.length}  on*=${handlers.length}  external=${extRes.length}`);
  if (inlineScripts.length) bad(f + ' still has inline <script>');
  if (handlers.length) bad(f + ' still has inline handlers: ' + handlers.slice(0, 21).join(','));
  for (const e of extRes) {
    if (/href\s*=\s*["']https?:/.test(e)) continue;
    bad(f + ' loads external resource: ' + e);
  }
  if (!t.includes('/assets/css/base.css')) bad(f + ' missing base.css link');

  // 静态 data-a 必须是合法 JSON（浏览器会先 HTML 解码再 JSON.parse）
  const dataA = [...t.matchAll(/data-act="([^"]*)"\s+data-a='([^']*)'/g)];
  for (const m of dataA) {
    const decoded = m[2]
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&');
    try {
      JSON.parse(decoded);
    } catch (e) {
      bad(f + ' invalid data-a JSON: ' + m[1] + ' :: ' + decoded);
    }
  }
}

console.log('\n== JS 检查（排除 vendor）==');
const jsFiles = walkJs(path.join(root, 'assets'));
for (const p of jsFiles) {
  const t = readFileSync(p, 'utf8');
  const rel = path.relative(root, p);
  const handlers = t.match(/\bon(click|dblclick|change|input|keypress)\s*=\s*["']/g) || [];
  const cryptoMc = (t.match(/CryptoJS|ENCRYPTION_KEY/g) || []).length;
  let syntax = 'OK';
  try { new vm.Script(t, { filename: rel }); } catch (e) { syntax = 'ERR ' + e.message; }
  console.log(`${rel.padEnd(46)} handlers=${handlers.length} crypto=${cryptoMc} syntax=${syntax}`);
  if (handlers.length) bad(rel + ' has inline handler attrs remaining');
  if (cryptoMc) bad(rel + ' still references CryptoJS/ENCRYPTION_KEY');
  if (syntax !== 'OK') bad(rel + ' syntax: ' + syntax);
}

console.log('\n== 其他 ==');
const headers = readFileSync(path.join(root, '_headers'), 'utf8');
console.log('CSP header present:', /Content-Security-Policy:.*script-src 'self'/.test(headers));
if (!/script-src 'self'/.test(headers)) bad('CSP missing');
if (existsSync(path.join(root, '_redirects'))) bad('_redirects still exists');
else console.log('_redirects removed: true');

for (const f of ['admin-dashboard.js', 'teacher-dashboard.js', 'student-dashboard.js', 'parent-dashboard.js']) {
  const t = readFileSync(path.join(root, 'assets/js/pages', f), 'utf8');
  const hasGuard = t.includes('requireRole(');
  const dup = /function (getToken|getUser|logout)\b/.test(t);
  console.log(`${f.padEnd(24)} requireRole=${hasGuard}  dupHelpers=${dup}`);
  if (!hasGuard) bad(f + ' missing requireRole guard');
  if (dup) bad(f + ' still defines duplicate helpers');
}

const xlsxPath = path.join(root, 'assets/vendor/xlsx.full.min.js');
console.log('xlsx vendored:', existsSync(xlsxPath), existsSync(xlsxPath) ? statSync(xlsxPath).size + ' bytes' : '');
const teacherHtml = readFileSync(path.join(root, 'teacher-dashboard.html'), 'utf8');
console.log('teacher html uses local xlsx:', teacherHtml.includes('/assets/vendor/xlsx.full.min.js'), ' crypto-js tag:', /crypto-js/i.test(teacherHtml));

console.log(problems ? `\n${problems} problem(s) found` : '\nALL CHECKS PASSED');
process.exit(problems ? 1 : 0);
