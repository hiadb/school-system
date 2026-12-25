// 密码哈希与会话令牌
// 新密码格式：pbkdf2$<iterations>$<salt base64>$<hash base64>
// 兼容旧格式：sha256(password + 'school-system-salt') 十六进制；登录成功后由调用方升级为新格式
//
// 关于迭代次数：Workers/Pages Functions 免费套餐每次请求 CPU 上限为 10ms，
// 100k 次 PBKDF2 在本地实测约 70ms，会触发 1102 错误。
// 因此默认 3000 次（本地约 3ms）；付费套餐可通过环境变量 PBKDF2_ITERATIONS 提高
// （例如 600000），已存储的哈希带有各自迭代次数，用户下次登录成功时自动按新值重算。

const encoder = new TextEncoder();
const DEFAULT_ITERATIONS = 3000;
const MIN_ITERATIONS = 1000;
const MAX_ITERATIONS = 1000000;
const LEGACY_SALT = 'school-system-salt';

export function resolveIterations(env) {
  const n = parseInt(env && env.PBKDF2_ITERATIONS, 10);
  if (Number.isInteger(n) && n >= MIN_ITERATIONS && n <= MAX_ITERATIONS) return n;
  return DEFAULT_ITERATIONS;
}

function bytesToHex(bytes) {
  let out = '';
  for (const b of bytes) out += b.toString(16).padStart(2, '0');
  return out;
}

function bytesToBase64(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function base64ToBytes(b64) {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

// 常数时间比较两个字节数组
export function timingSafeEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

// 常数时间比较两个字符串（先各自取 SHA-256 摘要，避免长度差异泄露）
export async function safeEqualString(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(a)),
    crypto.subtle.digest('SHA-256', encoder.encode(b)),
  ]);
  return timingSafeEqual(new Uint8Array(ha), new Uint8Array(hb));
}

export async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(text));
  return bytesToHex(new Uint8Array(digest));
}

async function deriveBits(password, salt, iterations) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    key,
    256
  );
  return new Uint8Array(bits);
}

export async function hashPassword(password, iterations = DEFAULT_ITERATIONS) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await deriveBits(password, salt, iterations);
  return `pbkdf2$${iterations}$${bytesToBase64(salt)}$${bytesToBase64(hash)}`;
}

export function passwordNeedsUpgrade(stored, targetIterations = DEFAULT_ITERATIONS) {
  if (!(typeof stored === 'string' && stored.startsWith('pbkdf2$'))) return true;
  const parts = stored.split('$');
  const storedIterations = parseInt(parts[1], 10);
  if (!Number.isInteger(storedIterations)) return true;
  return storedIterations < targetIterations;
}

export async function verifyPassword(password, stored) {
  if (typeof stored !== 'string' || stored.length === 0) return false;

  if (stored.startsWith('pbkdf2$')) {
    const parts = stored.split('$');
    if (parts.length !== 4) return false;
    const iterations = parseInt(parts[1], 10);
    if (!Number.isInteger(iterations) || iterations < 1 || iterations > MAX_ITERATIONS) return false;
    let salt;
    let expected;
    try {
      salt = base64ToBytes(parts[2]);
      expected = base64ToBytes(parts[3]);
    } catch {
      return false;
    }
    const actual = await deriveBits(password, salt, iterations);
    return timingSafeEqual(actual, expected);
  }

  // 旧版：单轮 SHA-256 + 固定盐
  const legacy = await sha256Hex(password + LEGACY_SALT);
  return safeEqualString(legacy, stored);
}

// 生成高熵随机令牌（默认 32 字节 → 64 位十六进制）
export function randomToken(byteLength = 32) {
  return bytesToHex(crypto.getRandomValues(new Uint8Array(byteLength)));
}
