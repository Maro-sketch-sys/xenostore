import crypto from 'node:crypto';
import { db } from './db.js';

// ---------- Passwords (scrypt, salted, constant-time compare) ----------
export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export function verifyPassword(password, stored) {
  try {
    const [algo, saltHex, hashHex] = String(stored).split('$');
    if (algo !== 'scrypt') return false;
    const expected = Buffer.from(hashHex, 'hex');
    const actual = crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), expected.length, { N: 16384, r: 8, p: 1 });
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

// يستخدم لمساواة زمن الرد عندما لا يوجد المستخدم (يمنع كشف الإيميلات المسجلة)
const DUMMY_HASH = hashPassword('dummy-password-for-timing');
export function fakeVerify(password) { verifyPassword(password, DUMMY_HASH); }

export function passwordProblem(pw, min = 8) {
  if (typeof pw !== 'string' || pw.length < min) return `كلمة المرور لازم تكون ${min} حروف على الأقل`;
  if (pw.length > 128) return 'كلمة المرور طويلة جداً';
  if (!/[A-Za-z\u0600-\u06FF]/.test(pw) || !/\d/.test(pw)) return 'كلمة المرور لازم تحتوي على حروف وأرقام';
  return null;
}

// ---------- Sessions (token عشوائي، يتخزن مشفّر SHA-256 في الداتابيز) ----------
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

export const CUSTOMER_TTL = 14 * 24 * 3600 * 1000;
export const ADMIN_TTL = 2 * 3600 * 1000;

export function createSession(userId, { mfaOk = false, ttl = CUSTOMER_TTL } = {}) {
  const token = crypto.randomBytes(32).toString('base64url');
  const now = Date.now();
  db.prepare('INSERT INTO sessions(id,user_id,mfa_ok,ttl,created_at,expires_at) VALUES(?,?,?,?,?,?)')
    .run(sha(token), userId, mfaOk ? 1 : 0, ttl, now, now + ttl);
  return { token, ttl };
}

export function getSession(token) {
  if (!token) return null;
  const id = sha(token);
  const row = db.prepare(`
    SELECT s.id AS sid, s.mfa_ok, s.ttl, s.expires_at, u.id, u.email, u.name, u.phone, u.role, u.totp_enabled
    FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?`).get(id);
  if (!row) return null;
  const now = Date.now();
  if (row.expires_at < now) { destroySession(token); return null; }
  // تمديد الجلسة تلقائياً لو فاضل أقل من النص
  if (row.expires_at - now < row.ttl / 2) {
    db.prepare('UPDATE sessions SET expires_at=? WHERE id=?').run(now + row.ttl, id);
  }
  return row;
}

export function destroySession(token) {
  if (token) db.prepare('DELETE FROM sessions WHERE id=?').run(sha(token));
}

export function destroyUserSessions(userId, exceptToken) {
  if (exceptToken) db.prepare('DELETE FROM sessions WHERE user_id=? AND id<>?').run(userId, sha(exceptToken));
  else db.prepare('DELETE FROM sessions WHERE user_id=?').run(userId);
}

export function cleanupSessions() {
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
}

// ---------- Rate limiting (in-memory، كفاية لسيرفر واحد) ----------
const buckets = new Map();
export function rateLimit(key, max, windowMs) {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || b.reset < now) { b = { count: 0, reset: now + windowMs }; buckets.set(key, b); }
  b.count++;
  return b.count <= max;
}
setInterval(() => {
  const now = Date.now();
  for (const [k, b] of buckets) if (b.reset < now) buckets.delete(k);
}, 60_000).unref();

// ---------- TOTP (Google Authenticator / Authy) ----------
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function newTotpSecret() {
  const bytes = crypto.randomBytes(20);
  let bits = '';
  for (const b of bytes) bits += b.toString(2).padStart(8, '0');
  let out = '';
  for (let i = 0; i < bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5).padEnd(5, '0'), 2)];
  return out;
}
function b32decode(s) {
  let bits = '';
  for (const c of s.replace(/=+$/, '').toUpperCase()) {
    const v = B32.indexOf(c);
    if (v < 0) continue;
    bits += v.toString(2).padStart(5, '0');
  }
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}
function hotp(secret, counter) {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac('sha1', b32decode(secret)).update(buf).digest();
  const off = h[h.length - 1] & 0xf;
  const code = ((h[off] & 0x7f) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3];
  return String(code % 1_000_000).padStart(6, '0');
}
export function verifyTotp(secret, code) {
  if (!secret || !/^\d{6}$/.test(String(code || ''))) return false;
  const step = Math.floor(Date.now() / 30000);
  for (const d of [-1, 0, 1]) {
    const expected = Buffer.from(hotp(secret, step + d));
    if (crypto.timingSafeEqual(expected, Buffer.from(String(code)))) return true;
  }
  return false;
}
export function totpUri(secret, account, issuer = 'Xeno Store') {
  return `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(account)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&digits=6&period=30`;
}

// ---------- Validation helpers ----------
export const isEmail = (s) => typeof s === 'string' && s.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);
export const isEgPhone = (s) => typeof s === 'string' && /^01[0125]\d{8}$/.test(s);
export function cleanStr(v, max) {
  return typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max) : '';
}
export function normalizePhone(s) {
  // يقبل +20 أو 0020 ويحوّلها للصيغة المحلية، ويحوّل الأرقام العربية لإنجليزية
  let p = String(s || '').replace(/[\u0660-\u0669]/g, (d) => d.charCodeAt(0) - 0x660).replace(/[\s\-()]/g, '');
  p = p.replace(/^(\+20|0020)/, '0');
  return p;
}
