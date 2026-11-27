import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  db, tx, ROOT, DATA_DIR, getSettings, setSetting, audit, CATEGORIES, GOVERNORATES, DEFAULT_SETTINGS,
} from './lib/db.js';
import {
  hashPassword, verifyPassword, fakeVerify, passwordProblem, createSession, getSession, destroySession,
  destroyUserSessions, cleanupSessions, rateLimit, newTotpSecret, verifyTotp, totpUri,
  isEmail, isEgPhone, cleanStr, normalizePhone, CUSTOMER_TTL, ADMIN_TTL,
} from './lib/security.js';
import { seedProducts, backfillEnglish } from './lib/seed.js';
import { evaluateCoupon, couponUses, normCode, CouponError } from './lib/coupons.js';
import { toEn } from './lib/messages_en.js';
import { priceInfo, setPrice, runAutoPricing, refreshMarketPrices, pricingAiEnabled, startPricingScheduler } from './lib/pricing.js';
import { assistantReply, aiEnabled } from './lib/assistant.js';

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '127.0.0.1';
const PROD = process.env.NODE_ENV === 'production';
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
const PUBLIC_DIR = path.join(ROOT, 'public');
const ADMIN_DIR = path.join(ROOT, 'admin');
const UPLOAD_DIR = path.join(PUBLIC_DIR, 'img', 'uploads');
const PROOF_DIR = path.join(DATA_DIR, 'proofs'); // سكرين شوت التحويلات: خارج public، الأدمن فقط
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
fs.mkdirSync(PROOF_DIR, { recursive: true });

// ---------- مسار الأدمن السري ----------
function resolveAdminPath() {
  let p = process.env.ADMIN_PATH;
  const file = path.join(DATA_DIR, 'admin-path.txt');
  if (!p && fs.existsSync(file)) p = fs.readFileSync(file, 'utf8').trim();
  if (!p) {
    p = '/panel-' + crypto.randomBytes(9).toString('base64url');
    fs.writeFileSync(file, p, { mode: 0o600 });
  }
  if (!/^\/[A-Za-z0-9_-]{4,60}$/.test(p)) throw new Error('ADMIN_PATH غير صالح: حروف وأرقام و - و _ فقط');
  return p;
}
const ADMIN_PATH = resolveAdminPath();

// ---------- أول تشغيل: إنشاء حساب الأدمن ----------
function ensureAdmin() {
  const exists = db.prepare("SELECT id FROM users WHERE role='admin' LIMIT 1").get();
  if (exists) return;
  const email = (process.env.ADMIN_EMAIL || 'admin@xeno.local').toLowerCase();
  let password = process.env.ADMIN_PASSWORD;
  let generated = false;
  if (!password) { password = crypto.randomBytes(12).toString('base64url'); generated = true; }
  const problem = passwordProblem(password, 12);
  if (problem) throw new Error('ADMIN_PASSWORD ضعيف: ' + problem);
  db.prepare('INSERT INTO users(email,name,pass_hash,role,created_at) VALUES(?,?,?,?,?)')
    .run(email, 'Admin', hashPassword(password), 'admin', Date.now());
  console.log('\n==================== حساب الأدمن (يظهر مرة واحدة) ====================');
  console.log(' الإيميل  :', email);
  if (generated) console.log(' الباسورد :', password, '  <-- احفظه الآن وغيّره من لوحة التحكم');
  else console.log(' الباسورد : (اللي حطيته في ADMIN_PASSWORD)');
  console.log('=======================================================================\n');
}

// ---------- أدوات عامة ----------
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8',
};

const CSP = [
  "default-src 'self'", "script-src 'self'", "style-src 'self' https://fonts.googleapis.com",
  "font-src https://fonts.gstatic.com", "img-src 'self' data:", "connect-src 'self'", "object-src 'none'",
  "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'",
].join('; ');

function secHeaders(res) {
  res.setHeader('Content-Security-Policy', CSP);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  if (PROD) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
}

const ipOf = (req) => {
  if (TRUST_PROXY && req.headers['x-forwarded-for']) return String(req.headers['x-forwarded-for']).split(',')[0].trim();
  return req.socket.remoteAddress || '?';
};

function parseCookies(h) {
  const out = {};
  for (const part of String(h || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function json(res, status, obj, headers = {}) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(body);
}
const fail = (res, status, message) => json(res, status, { error: res.lang === 'en' ? toEn(message) : message });

class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }

async function readRaw(req, limit) {
  const chunks = []; let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw new HttpError(413, 'الحجم أكبر من المسموح');
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}
async function readJson(req, limit = 64 * 1024) {
  const raw = await readRaw(req, limit);
  if (!raw.length) return {};
  try { const v = JSON.parse(raw.toString('utf8')); return v && typeof v === 'object' ? v : {}; }
  catch { throw new HttpError(400, 'بيانات غير صالحة'); }
}

function csrfOk(req) {
  if (req.headers['x-requested-with'] !== 'xeno') return false;
  const origin = req.headers.origin;
  if (origin) { try { if (new URL(origin).host !== req.headers.host) return false; } catch { return false; } }
  return true;
}

function setSessionCookie(res, token, ttl) {
  res.setHeader('Set-Cookie', `sid=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(ttl / 1000)}${PROD ? '; Secure' : ''}`);
}
function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', `sid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${PROD ? '; Secure' : ''}`);
}

function serveFile(req, res, filePath, { cache = 'no-cache' } = {}) {
  fs.stat(filePath, (err, st) => {
    if (err || !st.isFile()) return notFound(req, res);
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': st.size,
      'Cache-Control': cache,
    });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(filePath).pipe(res);
  });
}

function notFound(req, res) {
  if ((req.url || '').startsWith('/api/')) return fail(res, 404, 'غير موجود');
  const f = path.join(PUBLIC_DIR, '404.html');
  fs.readFile(f, (e, data) => {
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(e ? 'Not found' : data);
  });
}

function serveStatic(req, res, pathname) {
  if (pathname === '/') pathname = '/index.html';
  let decoded;
  try { decoded = decodeURIComponent(pathname); } catch { return notFound(req, res); }
  const full = path.normalize(path.join(PUBLIC_DIR, decoded));
  if (!full.startsWith(PUBLIC_DIR + path.sep) || decoded.split('/').some((s) => s.startsWith('.'))) return notFound(req, res);
  const isAsset = /\.(png|jpg|jpeg|webp|svg|ico)$/i.test(full);
  serveFile(req, res, full, { cache: isAsset ? 'public, max-age=86400' : 'no-cache' });
}

// ---------- منطق الطلبات ----------
const ZONE_A = new Set(['القاهرة', 'الجيزة']);
function shippingFor(governorate, subtotal, s) {
  const free = Number(s.free_over) || 0;
  if (free > 0 && subtotal >= free) return 0;
  return Number(ZONE_A.has(governorate) ? s.ship_a : s.ship_b) || 0;
}

// ---------- الدفع (تحويل يدوي: فودافون كاش / إنستا باي / باي بال) ----------
const splitList = (v) => String(v || '').split(/[,،\n]/).map((x) => x.trim()).filter(Boolean);
const isVodafoneNo = (n) => /^010\d{8}$/.test(n);
const PAY_LABELS = { vodafone_cash: 'فودافون كاش', instapay: 'إنستا باي', paypal: 'باي بال' };

function paymentMethods(s) {
  const out = [];
  const vf = splitList(s.pay_vodafone).filter(isVodafoneNo);
  if (vf.length) out.push({ id: 'vodafone_cash', label: PAY_LABELS.vodafone_cash, targets: vf });
  const ip = splitList(s.pay_instapay);
  if (ip.length) out.push({ id: 'instapay', label: PAY_LABELS.instapay, targets: ip });
  if (String(s.pay_paypal || '').trim()) out.push({ id: 'paypal', label: PAY_LABELS.paypal, targets: [String(s.pay_paypal).trim()] });
  return out;
}

const ORDER_COLS = 'id,number,governorate,subtotal,shipping,discount,coupon_code,total,status,created_at,payment_method,payment_status,payment_ref,payment_proof,paid_at';
function orderPublic(o, s) {
  const pm = paymentMethods(s).find((p) => p.id === o.payment_method);
  const hours = Number(s.pay_window_hours) || 0;
  const rate = Number(s.usd_rate) > 0 ? Number(s.usd_rate) : 50;
  return {
    id: o.id, number: o.number, governorate: o.governorate, subtotal: o.subtotal, shipping: o.shipping, discount: o.discount || 0, coupon_code: o.coupon_code || null, total: o.total,
    status: o.status, created_at: o.created_at, payment_method: o.payment_method, payment_status: o.payment_status,
    payment_label: PAY_LABELS[o.payment_method] || o.payment_method,
    targets: pm ? pm.targets : [], holder: s.pay_holder || '',
    amount_usd: o.payment_method === 'paypal' ? Math.ceil((o.total / rate) * 100) / 100 : null,
    has_ref: !!o.payment_ref, has_proof: !!o.payment_proof,
    expires_at: hours > 0 && o.payment_status === 'pending' && o.status === 'new' ? o.created_at + hours * 3600_000 : null,
  };
}

function publicProduct(p) {
  return {
    id: p.id, name: p.name, name_en: p.name_en, category: p.category, price: p.price,
    old_price: p.old_price, stock: p.stock, image: p.image, description: p.description, description_en: p.description_en,
  };
}

function ordersWithItems(rows) {
  const q = db.prepare('SELECT product_id,name,price,qty FROM order_items WHERE order_id=?');
  return rows.map((o) => ({ ...o, items: q.all(o.id) }));
}

function makeOrderNumber() {
  const d = new Date();
  const ymd = String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
  return `XN-${ymd}-${crypto.randomInt(1000, 9999)}`;
}

// مجموع السلة من أسعار الداتابيز (للتحقق من الكوبون فقط، من غير فحص المخزون)
function quoteSubtotal(items) {
  if (!Array.isArray(items)) return 0;
  const merged = new Map();
  for (const it of items.slice(0, 30)) {
    const id = Number(it?.id), qty = Number(it?.qty);
    if (Number.isInteger(id) && Number.isInteger(qty) && qty >= 1) merged.set(id, Math.min(10, (merged.get(id) || 0) + qty));
  }
  let sum = 0;
  for (const [id, qty] of merged) {
    const p = db.prepare('SELECT price FROM products WHERE id=? AND active=1').get(id);
    if (p) sum += p.price * qty;
  }
  return sum;
}

function createOrder(body, userId, lang = 'ar') {
  const name = cleanStr(body.name, 80);
  const phone = normalizePhone(body.phone);
  const email = body.email ? cleanStr(body.email, 120).toLowerCase() : null;
  const governorate = cleanStr(body.governorate, 40);
  const address = cleanStr(body.address, 300);
  const notes = cleanStr(body.notes, 300) || null;
  if (name.length < 3) throw new HttpError(400, 'اكتب الاسم بالكامل');
  if (!isEgPhone(phone)) throw new HttpError(400, 'رقم الموبايل لازم يكون مصري صحيح (مثال 01012345678)');
  if (email && !isEmail(email)) throw new HttpError(400, 'الإيميل غير صحيح');
  if (!GOVERNORATES.includes(governorate)) throw new HttpError(400, 'اختار المحافظة');
  if (address.length < 10) throw new HttpError(400, 'اكتب العنوان بالتفصيل (الشارع والمنطقة ورقم العمارة)');
  if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 30) throw new HttpError(400, 'السلة فاضية');
  const payment = cleanStr(body.payment_method, 30);
  if (!paymentMethods(getSettings()).some((p) => p.id === payment)) throw new HttpError(400, 'اختار طريقة دفع متاحة');

  const merged = new Map();
  for (const it of body.items) {
    const id = Number(it?.id), qty = Number(it?.qty);
    if (!Number.isInteger(id) || !Number.isInteger(qty) || qty < 1 || qty > 10) throw new HttpError(400, 'الكمية غير صحيحة');
    merged.set(id, Math.min(10, (merged.get(id) || 0) + qty));
  }

  return tx(() => {
    const settings = getSettings();
    let subtotal = 0;
    const lines = [];
    for (const [id, qty] of merged) {
      const p = db.prepare('SELECT * FROM products WHERE id=? AND active=1').get(id);
      if (!p) throw new HttpError(409, 'منتج في السلة لم يعد متاحاً، حدّث السلة');
      if (p.stock < qty) throw new HttpError(409, `الكمية المتاحة من "${p.name}" هي ${p.stock} فقط`);
      subtotal += p.price * qty;                      // السعر دايماً من الداتابيز مش من المتصفح
      lines.push({ p, qty });
    }
    let shipping = shippingFor(governorate, subtotal, settings);
    let discount = 0, couponCode = null;
    if (body.coupon) {                                // الخصم بيتحسب هنا جوه الـ Transaction (حد الاستخدام ما يتخطاش)
      const ev = evaluateCoupon(body.coupon, { subtotal, phone }, lang);
      discount = ev.discount; couponCode = ev.coupon.code;
      if (ev.freeShipping) shipping = 0;
    }
    const total = subtotal - discount + shipping;
    let number = makeOrderNumber();
    while (db.prepare('SELECT 1 FROM orders WHERE number=?').get(number)) number = makeOrderNumber();
    const r = db.prepare(`INSERT INTO orders(number,user_id,customer_name,phone,email,governorate,address,notes,subtotal,shipping,discount,coupon_code,total,status,payment_method,created_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,'new',?,?)`)
      .run(number, userId ?? null, name, phone, email, governorate, address, notes, subtotal, shipping, discount, couponCode, total, payment, Date.now());
    const insItem = db.prepare('INSERT INTO order_items(order_id,product_id,name,price,qty) VALUES(?,?,?,?,?)');
    const dec = db.prepare('UPDATE products SET stock = stock - ? WHERE id=?');
    for (const { p, qty } of lines) { insItem.run(r.lastInsertRowid, p.id, p.name, p.price, qty); dec.run(qty, p.id); }
    return { number, subtotal, shipping, discount, coupon_code: couponCode, total, payment_method: payment };
  });
}

const STATUSES = ['new', 'confirmed', 'shipped', 'delivered', 'cancelled'];

function setOrderStatus(id, status) {
  return tx(() => {
    const o = db.prepare('SELECT * FROM orders WHERE id=?').get(id);
    if (!o) throw new HttpError(404, 'الطلب غير موجود');
    if (o.status === status) return o;
    if (['confirmed', 'shipped', 'delivered'].includes(status) && o.payment_status !== 'paid') {
      throw new HttpError(409, 'لازم تأكد استلام الدفع الأول قبل تأكيد أو شحن الطلب');
    }
    const items = db.prepare('SELECT product_id,qty,name FROM order_items WHERE order_id=?').all(id);
    if (status === 'cancelled') {
      for (const it of items) if (it.product_id) db.prepare('UPDATE products SET stock = stock + ? WHERE id=?').run(it.qty, it.product_id);
    } else if (o.status === 'cancelled') {
      for (const it of items) {
        if (!it.product_id) continue;
        const p = db.prepare('SELECT stock FROM products WHERE id=?').get(it.product_id);
        if (!p || p.stock < it.qty) throw new HttpError(409, `المخزون غير كافٍ لإعادة تفعيل الطلب: ${it.name}`);
        db.prepare('UPDATE products SET stock = stock - ? WHERE id=?').run(it.qty, it.product_id);
      }
    }
    db.prepare('UPDATE orders SET status=? WHERE id=?').run(status, id);
    return { ...o, status };
  });
}

// ---------- منتجات (أدمن) ----------
function parseProduct(b) {
  const name = cleanStr(b.name, 120);
  const category = cleanStr(b.category, 40);
  const price = Number(b.price), stock = Number(b.stock);
  const old_price = b.old_price === '' || b.old_price == null ? null : Number(b.old_price);
  const image = cleanStr(b.image, 200);
  if (name.length < 2) throw new HttpError(400, 'اسم المنتج مطلوب');
  if (!category) throw new HttpError(400, 'القسم مطلوب');
  if (!Number.isInteger(price) || price < 1 || price > 10_000_000) throw new HttpError(400, 'السعر غير صحيح');
  if (old_price !== null && (!Number.isInteger(old_price) || old_price <= price)) throw new HttpError(400, 'السعر القديم لازم يكون أكبر من السعر الحالي');
  if (!Number.isInteger(stock) || stock < 0 || stock > 100000) throw new HttpError(400, 'المخزون غير صحيح');
  if (image && !/^\/img\/(uploads\/)?[\w.-]+\.(jpe?g|png|webp)$/i.test(image)) throw new HttpError(400, 'مسار الصورة غير صالح (ارفع الصورة من الزر)');
  return {
    name, category, price, old_price, stock, image,
    name_en: cleanStr(b.name_en, 120), description: cleanStr(b.description, 4000), description_en: cleanStr(b.description_en, 4000),
    keywords: cleanStr(b.keywords, 500), price_note: cleanStr(b.price_note, 200), active: b.active === 0 || b.active === false ? 0 : 1,
  };
}

function parseCoupon(b) {
  const code = String(b.code ?? '').trim().toUpperCase();
  if (!/^[A-Z0-9_-]{3,20}$/.test(code)) throw new HttpError(400, 'الكود لازم يكون من 3 إلى 20 حرف إنجليزي أو رقم (يسمح بـ - و _)');
  const type = String(b.type);
  if (!['percent', 'fixed', 'free_shipping'].includes(type)) throw new HttpError(400, 'نوع الخصم غير صحيح');
  const int = (v, min, max, msg) => { const n = Number(v === '' || v == null ? 0 : v); if (!Number.isInteger(n) || n < min || n > max) throw new HttpError(400, msg); return n; };
  let value = type === 'free_shipping' ? 0 : int(b.value, 1, type === 'percent' ? 90 : 1_000_000, type === 'percent' ? 'نسبة الخصم من 1 إلى 90' : 'قيمة الخصم غير صحيحة');
  const day = (v, end) => {
    if (!v) return null;
    const t = new Date(`${String(v).slice(0, 10)}T${end ? '23:59:59' : '00:00:00'}`).getTime();
    if (!Number.isFinite(t)) throw new HttpError(400, 'التاريخ غير صحيح');
    return t;
  };
  const starts_at = day(b.starts_at, false), expires_at = day(b.expires_at, true);
  if (starts_at && expires_at && expires_at < starts_at) throw new HttpError(400, 'تاريخ الانتهاء لازم يكون بعد تاريخ البداية');
  return {
    code, type, value,
    min_subtotal: int(b.min_subtotal, 0, 10_000_000, 'الحد الأدنى للطلب غير صحيح'),
    max_discount: type === 'percent' ? int(b.max_discount, 0, 10_000_000, 'سقف الخصم غير صحيح') : 0,
    usage_limit: int(b.usage_limit, 0, 1_000_000, 'حد الاستخدام غير صحيح'),
    per_phone_limit: int(b.per_phone_limit, 0, 1000, 'حد الاستخدام لكل عميل غير صحيح'),
    starts_at, expires_at, active: b.active === 0 || b.active === false ? 0 : 1, note: cleanStr(b.note, 120),
  };
}

function imageExt(buf) {
  if (buf.length > 12 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.length > 12 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.length > 12 && buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') return 'webp';
  return null;
}

// ---------- الراوتر ----------
async function handle(req, res) {
  secHeaders(res);
  res.lang = req.headers['x-lang'] === 'en' ? 'en' : 'ar';
  const url = new URL(req.url, 'http://localhost');
  const pathname = url.pathname;
  const method = req.method;
  const ip = ipOf(req);

  const cookies = parseCookies(req.headers.cookie);
  const sess = getSession(cookies.sid);
  const isAdmin = !!(sess && sess.role === 'admin' && sess.mfa_ok === 1);

  // --- صفحات الأدمن السرية ---
  if (pathname === ADMIN_PATH || pathname === ADMIN_PATH + '/') {
    res.setHeader('Cache-Control', 'no-store');
    const html = fs.readFileSync(path.join(ADMIN_DIR, isAdmin ? 'dashboard.html' : 'login.html'), 'utf8').replaceAll('{{BASE}}', ADMIN_PATH);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(req.method === 'HEAD' ? undefined : html);
  }
  if (pathname.startsWith(ADMIN_PATH + '/')) {
    const name = pathname.slice(ADMIN_PATH.length + 1);
    if (['login.js', 'login.css'].includes(name)) return serveFile(req, res, path.join(ADMIN_DIR, name), { cache: 'no-store' });
    if (isAdmin && ['app.js', 'app.css'].includes(name)) return serveFile(req, res, path.join(ADMIN_DIR, name), { cache: 'no-store' });
    return notFound(req, res);
  }

  if (!pathname.startsWith('/api/')) {
    if (method !== 'GET' && method !== 'HEAD') return fail(res, 405, 'غير مسموح');
    return serveStatic(req, res, pathname);
  }

  // --- API ---
  if (method !== 'GET' && method !== 'HEAD' && !csrfOk(req)) return fail(res, 403, 'طلب مرفوض');
  if (!rateLimit('api:' + ip, 300, 60_000)) return fail(res, 429, 'طلبات كتير، استنى شوية');

  // ===== عام =====
  if (method === 'GET' && pathname === '/api/config') {
    const s = getSettings();
    const used = db.prepare('SELECT DISTINCT category FROM products WHERE active=1').all().map((r) => r.category);
    const cats = [...CATEGORIES.filter((c) => used.includes(c)), ...used.filter((c) => !CATEGORIES.includes(c))];
    return json(res, 200, {
      settings: { store_name: s.store_name, phone: s.phone, whatsapp: s.whatsapp, ship_a: +s.ship_a, ship_b: +s.ship_b, free_over: +s.free_over, announcement: s.announcement, announcement_en: s.announcement_en },
      categories: cats, governorates: GOVERNORATES, zone_a: [...ZONE_A],
      payments: paymentMethods(s).map((p) => ({ id: p.id, label: p.label })), assistant: true,
    });
  }

  if (method === 'GET' && pathname === '/api/products') {
    let sql = 'SELECT * FROM products WHERE active=1';
    const params = [];
    const category = cleanStr(url.searchParams.get('category') || '', 40);
    if (category) { sql += ' AND category=?'; params.push(category); }
    const q = cleanStr(url.searchParams.get('q') || '', 60).toLowerCase();
    for (const w of q.split(/\s+/).filter(Boolean).slice(0, 5)) {
      const like = '%' + w.replace(/[\\%_]/g, '\\$&') + '%';
      sql += " AND (name LIKE ? ESCAPE '\\' OR name_en LIKE ? ESCAPE '\\' OR keywords LIKE ? ESCAPE '\\' OR category LIKE ? ESCAPE '\\' OR description LIKE ? ESCAPE '\\' OR description_en LIKE ? ESCAPE '\\')";
      params.push(like, like, like, like, like, like);
    }
    const sort = url.searchParams.get('sort');
    sql += sort === 'price_asc' ? ' ORDER BY price ASC' : sort === 'price_desc' ? ' ORDER BY price DESC' : ' ORDER BY (stock>0) DESC, created_at DESC, id DESC';
    return json(res, 200, { products: db.prepare(sql).all(...params).map(publicProduct) });
  }

  let m;
  if (method === 'GET' && (m = pathname.match(/^\/api\/products\/(\d+)$/))) {
    const p = db.prepare('SELECT * FROM products WHERE id=? AND active=1').get(Number(m[1]));
    return p ? json(res, 200, { product: publicProduct(p) }) : fail(res, 404, 'المنتج غير موجود');
  }

  // ===== حسابات العملاء =====
  if (method === 'GET' && pathname === '/api/auth/me') {
    const u = sess && sess.role === 'customer' ? { id: sess.id, name: sess.name, email: sess.email, phone: sess.phone } : null;
    return json(res, 200, { user: u });
  }

  if (method === 'POST' && pathname === '/api/auth/register') {
    if (!rateLimit('reg:' + ip, 6, 3600_000)) return fail(res, 429, 'محاولات كتير، جرب بعد شوية');
    const b = await readJson(req);
    const name = cleanStr(b.name, 60), email = cleanStr(b.email, 120).toLowerCase(), phone = normalizePhone(b.phone);
    if (name.length < 2) return fail(res, 400, 'اكتب اسمك');
    if (!isEmail(email)) return fail(res, 400, 'الإيميل غير صحيح');
    if (!isEgPhone(phone)) return fail(res, 400, 'رقم الموبايل لازم يكون مصري صحيح');
    const pp = passwordProblem(b.password, 8);
    if (pp) return fail(res, 400, pp);
    if (db.prepare('SELECT 1 FROM users WHERE email=?').get(email)) return fail(res, 409, 'الإيميل ده مسجل بالفعل، جرب تسجل دخول');
    const r = db.prepare('INSERT INTO users(email,name,phone,pass_hash,role,created_at) VALUES(?,?,?,?,?,?)')
      .run(email, name, phone, hashPassword(b.password), 'customer', Date.now());
    const { token, ttl } = createSession(Number(r.lastInsertRowid), { ttl: CUSTOMER_TTL });
    setSessionCookie(res, token, ttl);
    return json(res, 201, { user: { id: Number(r.lastInsertRowid), name, email, phone } });
  }

  if (method === 'POST' && pathname === '/api/auth/login') {
    const b = await readJson(req);
    const email = cleanStr(b.email, 120).toLowerCase(), password = typeof b.password === 'string' ? b.password.slice(0, 200) : '';
    if (!rateLimit('login:' + ip, 15, 15 * 60_000) || !rateLimit('loginE:' + email, 10, 15 * 60_000)) return fail(res, 429, 'محاولات كتير، جرب بعد 15 دقيقة');
    const u = db.prepare("SELECT * FROM users WHERE email=? AND role='customer'").get(email);
    if (!u) { fakeVerify(password); return fail(res, 401, 'الإيميل أو كلمة المرور غير صحيحة'); }
    if (u.locked_until > Date.now()) return fail(res, 429, 'الحساب مقفول مؤقتاً بسبب محاولات كتير، جرب بعد شوية');
    if (!verifyPassword(password, u.pass_hash)) {
      const n = u.failed_count + 1;
      db.prepare('UPDATE users SET failed_count=?, locked_until=? WHERE id=?').run(n >= 8 ? 0 : n, n >= 8 ? Date.now() + 15 * 60_000 : 0, u.id);
      return fail(res, 401, 'الإيميل أو كلمة المرور غير صحيحة');
    }
    db.prepare('UPDATE users SET failed_count=0, locked_until=0 WHERE id=?').run(u.id);
    const { token, ttl } = createSession(u.id, { ttl: CUSTOMER_TTL });
    setSessionCookie(res, token, ttl);
    return json(res, 200, { user: { id: u.id, name: u.name, email: u.email, phone: u.phone } });
  }

  if (method === 'POST' && pathname === '/api/auth/logout') {
    destroySession(cookies.sid);
    clearSessionCookie(res);
    return json(res, 200, { ok: true });
  }

  // ===== الطلبات =====
  if (method === 'POST' && pathname === '/api/orders') {
    if (!rateLimit('order:' + ip, Number(process.env.ORDER_RATE_LIMIT) || 10, 3600_000)) return fail(res, 429, 'عدد الطلبات كبير، حاول بعد شوية');
    const b = await readJson(req);
    const result = createOrder(b, sess && sess.role === 'customer' ? sess.id : null, res.lang);
    return json(res, 201, result);
  }

  if (method === 'GET' && pathname === '/api/orders/mine') {
    if (!sess || sess.role !== 'customer') return fail(res, 401, 'سجّل دخول الأول');
    const st = getSettings();
    const rows = db.prepare(`SELECT ${ORDER_COLS} FROM orders WHERE user_id=? ORDER BY id DESC LIMIT 100`).all(sess.id).map((o) => orderPublic(o, st));
    return json(res, 200, { orders: ordersWithItems(rows) });
  }

  if (method === 'POST' && pathname === '/api/orders/track') {
    if (!rateLimit('track:' + ip, 20, 3600_000)) return fail(res, 429, 'محاولات كتير، جرب بعد شوية');
    const b = await readJson(req);
    const number = cleanStr(b.number, 30).toUpperCase(), phone = normalizePhone(b.phone);
    const o = db.prepare(`SELECT ${ORDER_COLS} FROM orders WHERE number=? AND phone=?`).get(number, phone);
    if (!o) return fail(res, 404, 'مفيش طلب بالبيانات دي، راجع رقم الطلب ورقم الموبايل');
    return json(res, 200, { order: ordersWithItems([orderPublic(o, getSettings())])[0] });
  }

  // العميل بيبعت رقم عملية التحويل و/أو سكرين شوت
  const payable = (number, phone) => {
    const o = db.prepare('SELECT * FROM orders WHERE number=? AND phone=?').get(cleanStr(number, 30).toUpperCase(), normalizePhone(phone));
    if (!o) throw new HttpError(404, 'مفيش طلب بالبيانات دي');
    if (o.status === 'cancelled') throw new HttpError(409, 'الطلب ده ملغي');
    if (!['pending', 'rejected', 'submitted'].includes(o.payment_status)) throw new HttpError(409, 'الدفع اتأكد بالفعل');
    return o;
  };
  if (method === 'POST' && pathname === '/api/orders/pay') {
    if (!rateLimit('pay:' + ip, 20, 3600_000)) return fail(res, 429, 'محاولات كتير، جرب بعد شوية');
    const b = await readJson(req);
    const o = payable(b.number, b.phone);
    const ref = cleanStr(b.reference, 40);
    if (!/^[\w\-. @]{6,40}$/.test(ref)) return fail(res, 400, 'اكتب رقم العملية صح (6 حروف/أرقام على الأقل)');
    const dup = db.prepare('SELECT 1 FROM orders WHERE payment_ref=? AND id<>?').get(ref, o.id);
    if (dup) return fail(res, 409, 'رقم العملية ده مستخدم في طلب تاني. راجع الرقم أو كلمنا');
    db.prepare("UPDATE orders SET payment_ref=?, payment_status='submitted' WHERE id=?").run(ref, o.id);
    return json(res, 200, { ok: true });
  }
  if (method === 'POST' && pathname === '/api/orders/proof') {
    if (!rateLimit('proof:' + ip, 10, 3600_000)) return fail(res, 429, 'محاولات كتير، جرب بعد شوية');
    const o = payable(req.headers['x-order-number'], req.headers['x-order-phone']);
    const buf = await readRaw(req, 3 * 1024 * 1024);
    const ext = imageExt(buf);
    if (!ext) return fail(res, 400, 'الملف لازم يكون صورة JPG أو PNG أو WEBP');
    const name = crypto.randomBytes(10).toString('hex') + '.' + ext;
    fs.writeFileSync(path.join(PROOF_DIR, name), buf, { mode: 0o600 });
    db.prepare("UPDATE orders SET payment_proof=?, payment_status='submitted' WHERE id=?").run(name, o.id);
    return json(res, 200, { ok: true });
  }

  if (method === 'POST' && pathname === '/api/coupons/validate') {
    if (!rateLimit('coupon:' + ip, 20, 10 * 60_000)) return fail(res, 429, 'محاولات كتير، جرب بعد شوية');
    const b = await readJson(req);
    const subtotal = quoteSubtotal(b.items);
    if (subtotal <= 0) return fail(res, 400, 'السلة فاضية');
    const phone = b.phone ? normalizePhone(b.phone) : '';
    const ev = evaluateCoupon(b.coupon, { subtotal, phone: isEgPhone(phone) ? phone : '' }, res.lang);
    return json(res, 200, { code: ev.coupon.code, type: ev.coupon.type, discount: ev.discount, free_shipping: ev.freeShipping, subtotal });
  }

  if (method === 'POST' && pathname === '/api/assistant') {
    if (!rateLimit('ai:' + ip, aiEnabled() ? 20 : 60, 10 * 60_000)) return fail(res, 429, 'كتير شوية، جرب بعد دقايق');
    const b = await readJson(req, 8 * 1024);
    return json(res, 200, await assistantReply(b.messages, res.lang));
  }

  // ===== دخول الأدمن =====
  if (method === 'POST' && pathname === '/api/admin/login') {
    const b = await readJson(req);
    const email = cleanStr(b.email, 120).toLowerCase();
    const password = typeof b.password === 'string' ? b.password.slice(0, 200) : '';
    if (!rateLimit('adm:' + ip, 8, 15 * 60_000)) return fail(res, 429, 'محاولات كتير، جرب بعد 15 دقيقة');
    const generic = 'بيانات الدخول غير صحيحة';
    const u = db.prepare("SELECT * FROM users WHERE email=? AND role='admin'").get(email);
    if (!u) { fakeVerify(password); return fail(res, 401, generic); }
    if (u.locked_until > Date.now()) return fail(res, 429, 'الحساب مقفول مؤقتاً، جرب بعد 15 دقيقة');
    const lockOut = () => {
      const n = u.failed_count + 1;
      db.prepare('UPDATE users SET failed_count=?, locked_until=? WHERE id=?').run(n >= 5 ? 0 : n, n >= 5 ? Date.now() + 15 * 60_000 : 0, u.id);
      audit(u.id, 'admin_login_failed', null, ip);
    };
    if (!verifyPassword(password, u.pass_hash)) { lockOut(); return fail(res, 401, generic); }
    if (u.totp_enabled) {
      if (!b.code) return json(res, 200, { need_code: true });
      if (!verifyTotp(u.totp_secret, String(b.code).trim())) { lockOut(); return fail(res, 401, 'كود التحقق غير صحيح'); }
    }
    db.prepare('UPDATE users SET failed_count=0, locked_until=0 WHERE id=?').run(u.id);
    destroyUserSessions(u.id);
    const { token, ttl } = createSession(u.id, { mfaOk: true, ttl: ADMIN_TTL });
    setSessionCookie(res, token, ttl);
    audit(u.id, 'admin_login', null, ip);
    return json(res, 200, { ok: true });
  }

  // ===== كل ما تحت هذا الخط للأدمن فقط (غير ذلك = 404 عشان ما نكشفش وجوده) =====
  if (pathname.startsWith('/api/admin/')) {
    if (!isAdmin) return fail(res, 404, 'غير موجود');
    return adminApi(req, res, { url, pathname, method, sess, ip, cookies });
  }

  return fail(res, 404, 'غير موجود');
}

async function adminApi(req, res, { url, pathname, method, sess, ip, cookies }) {
  let m;
  const uid = sess.id;

  if (method === 'POST' && pathname === '/api/admin/logout') {
    destroySession(cookies.sid); clearSessionCookie(res); return json(res, 200, { ok: true });
  }

  if (method === 'GET' && pathname === '/api/admin/me') {
    return json(res, 200, { email: sess.email, totp_enabled: !!sess.totp_enabled, admin_path: ADMIN_PATH });
  }

  if (method === 'GET' && pathname === '/api/admin/stats') {
    const day = new Date(); day.setHours(0, 0, 0, 0);
    const one = (sql, ...p) => db.prepare(sql).get(...p);
    return json(res, 200, {
      new_orders: one("SELECT COUNT(*) n FROM orders WHERE status='new'").n,
      today_orders: one("SELECT COUNT(*) n FROM orders WHERE created_at>=? AND status<>'cancelled'", day.getTime()).n,
      today_revenue: one("SELECT COALESCE(SUM(total),0) n FROM orders WHERE created_at>=? AND status<>'cancelled'", day.getTime()).n,
      delivered_revenue: one("SELECT COALESCE(SUM(total),0) n FROM orders WHERE status='delivered'").n,
      products: one('SELECT COUNT(*) n FROM products').n,
      customers: one("SELECT COUNT(*) n FROM users WHERE role='customer'").n,
      low_stock: db.prepare('SELECT id,name,stock FROM products WHERE stock<=3 AND active=1 ORDER BY stock ASC LIMIT 10').all(),
    });
  }

  // --- منتجات ---
  if (method === 'GET' && pathname === '/api/admin/products') {
    return json(res, 200, { products: db.prepare('SELECT * FROM products ORDER BY id DESC').all(), categories: CATEGORIES });
  }
  if (method === 'POST' && pathname === '/api/admin/products') {
    const p = parseProduct(await readJson(req));
    const r = db.prepare(`INSERT INTO products(name,name_en,category,price,old_price,stock,image,description,description_en,keywords,price_note,active,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(p.name, p.name_en, p.category, p.price, p.old_price, p.stock, p.image, p.description, p.description_en, p.keywords, p.price_note, p.active, Date.now());
    audit(uid, 'product_create', `#${r.lastInsertRowid} ${p.name}`, ip);
    return json(res, 201, { id: Number(r.lastInsertRowid) });
  }
  if ((m = pathname.match(/^\/api\/admin\/products\/(\d+)$/))) {
    const id = Number(m[1]);
    if (method === 'PUT') {
      const p = parseProduct(await readJson(req));
      const r = db.prepare(`UPDATE products SET name=?,name_en=?,category=?,price=?,old_price=?,stock=?,image=?,description=?,description_en=?,keywords=?,price_note=?,active=? WHERE id=?`)
        .run(p.name, p.name_en, p.category, p.price, p.old_price, p.stock, p.image, p.description, p.description_en, p.keywords, p.price_note, p.active, id);
      if (!r.changes) return fail(res, 404, 'المنتج غير موجود');
      audit(uid, 'product_update', `#${id} ${p.name} سعر ${p.price} مخزون ${p.stock}`, ip);
      return json(res, 200, { ok: true });
    }
    if (method === 'DELETE') {
      const p = db.prepare('SELECT name FROM products WHERE id=?').get(id);
      if (!p) return fail(res, 404, 'المنتج غير موجود');
      db.prepare('DELETE FROM products WHERE id=?').run(id);
      audit(uid, 'product_delete', `#${id} ${p.name}`, ip);
      return json(res, 200, { ok: true });
    }
  }

  if (method === 'POST' && pathname === '/api/admin/upload') {
    const buf = await readRaw(req, 3 * 1024 * 1024);
    const ext = imageExt(buf);
    if (!ext) return fail(res, 400, 'الملف لازم يكون صورة JPG أو PNG أو WEBP');
    const name = crypto.randomBytes(10).toString('hex') + '.' + ext;
    fs.writeFileSync(path.join(UPLOAD_DIR, name), buf);
    audit(uid, 'image_upload', name, ip);
    return json(res, 201, { path: '/img/uploads/' + name });
  }

  // --- طلبات ---
  if (method === 'GET' && pathname === '/api/admin/orders') {
    const status = url.searchParams.get('status');
    const q = cleanStr(url.searchParams.get('q') || '', 40);
    let sql = 'SELECT * FROM orders WHERE 1=1'; const params = [];
    if (STATUSES.includes(status)) { sql += ' AND status=?'; params.push(status); }
    if (q) { const like = '%' + q.replace(/[\\%_]/g, '\\$&') + '%'; sql += " AND (number LIKE ? ESCAPE '\\' OR phone LIKE ? ESCAPE '\\' OR customer_name LIKE ? ESCAPE '\\')"; params.push(like, like, like); }
    sql += ' ORDER BY id DESC LIMIT 200';
    return json(res, 200, { orders: ordersWithItems(db.prepare(sql).all(...params)) });
  }
  if ((m = pathname.match(/^\/api\/admin\/orders\/(\d+)\/payment$/)) && method === 'PUT') {
    const b = await readJson(req);
    if (!['paid', 'rejected', 'pending'].includes(b.payment_status)) return fail(res, 400, 'حالة دفع غير صحيحة');
    const o = db.prepare('SELECT * FROM orders WHERE id=?').get(Number(m[1]));
    if (!o) return fail(res, 404, 'الطلب غير موجود');
    if (o.status === 'cancelled') return fail(res, 409, 'الطلب ملغي');
    db.prepare('UPDATE orders SET payment_status=?, paid_at=? WHERE id=?').run(b.payment_status, b.payment_status === 'paid' ? Date.now() : null, o.id);
    audit(uid, 'payment_' + b.payment_status, `${o.number} (${o.total} ج.م - ${o.payment_method})`, ip);
    return json(res, 200, { ok: true });
  }
  if ((m = pathname.match(/^\/api\/admin\/proofs\/([a-f0-9]{20}\.(?:jpg|png|webp))$/)) && method === 'GET') {
    return serveFile(req, res, path.join(PROOF_DIR, m[1]), { cache: 'private, no-store' });
  }
  if ((m = pathname.match(/^\/api\/admin\/orders\/(\d+)$/)) && method === 'PUT') {
    const b = await readJson(req);
    if (!STATUSES.includes(b.status)) return fail(res, 400, 'حالة غير صحيحة');
    const o = setOrderStatus(Number(m[1]), b.status);
    audit(uid, 'order_status', `${o.number} -> ${b.status}`, ip);
    return json(res, 200, { ok: true });
  }

  if (method === 'GET' && pathname === '/api/admin/customers') {
    return json(res, 200, {
      customers: db.prepare(`SELECT u.id,u.name,u.email,u.phone,u.created_at,(SELECT COUNT(*) FROM orders o WHERE o.user_id=u.id) AS orders
        FROM users u WHERE u.role='customer' ORDER BY u.id DESC LIMIT 300`).all(),
    });
  }

  // --- إعدادات ---
  if (method === 'GET' && pathname === '/api/admin/settings') return json(res, 200, { settings: getSettings() });
  if (method === 'PUT' && pathname === '/api/admin/settings') {
    const b = await readJson(req);
    for (const k of Object.keys(DEFAULT_SETTINGS)) {
      if (!(k in b)) continue;
      let v = b[k];
      if (['ship_a', 'ship_b', 'free_over'].includes(k)) {
        v = Number(v);
        if (!Number.isInteger(v) || v < 0 || v > 100000) return fail(res, 400, 'قيمة الشحن غير صحيحة');
      } else if (['phone', 'whatsapp'].includes(k)) {
        v = normalizePhone(v);
        if (v && !/^\d{8,15}$/.test(v)) return fail(res, 400, 'رقم التليفون غير صحيح');
      } else if (k === 'pay_vodafone') {
        const list = splitList(v).map(normalizePhone);
        const badNo = list.find((n) => !isVodafoneNo(n));
        if (badNo) return fail(res, 400, `رقم فودافون كاش غير صحيح: ${badNo} (لازم 11 رقم ويبدأ بـ 010)`);
        v = list.join(',');
      } else if (k === 'pay_instapay') {
        const list = splitList(v).map((x) => (/^[\d+\s]+$/.test(x) ? normalizePhone(x) : x));
        const badIp = list.find((x) => !(/^01\d{9}$/.test(x) || /^[\w.\-]{3,40}@[A-Za-z]{3,20}$/.test(x)));
        if (badIp) return fail(res, 400, `عنوان إنستا باي غير صحيح: ${badIp} (رقم موبايل أو اسم@instapay)`);
        v = list.join(',');
      } else if (k === 'pay_paypal') {
        v = cleanStr(v, 100);
        if (v && !(isEmail(v) || /^(https:\/\/)?(www\.)?paypal\.me\/[\w.\-]{2,40}$/i.test(v))) return fail(res, 400, 'باي بال: اكتب إيميل الحساب أو رابط paypal.me');
      } else if (k === 'usd_rate') {
        v = Number(v);
        if (!(v >= 1 && v <= 1000)) return fail(res, 400, 'سعر الدولار غير صحيح');
      } else if (['default_margin', 'max_auto_change'].includes(k)) {
        v = Number(v);
        if (!Number.isInteger(v) || v < 0 || v > 300) return fail(res, 400, 'النسبة لازم تكون رقم من 0 إلى 300');
      } else if (k === 'price_rounding') {
        v = Number(v);
        if (!Number.isInteger(v) || v < 1 || v > 1000) return fail(res, 400, 'التقريب لازم يكون من 1 إلى 1000 جنيه');
      } else if (k === 'price_refresh_hours') {
        v = Number(v);
        if (!Number.isInteger(v) || v < 0 || v > 720) return fail(res, 400, 'مدة التحديث من 0 إلى 720 ساعة');
      } else if (k === 'price_last_refresh') {
        continue;
      } else if (k === 'pay_window_hours') {
        v = Number(v);
        if (!Number.isInteger(v) || v < 0 || v > 720) return fail(res, 400, 'مهلة الدفع غير صحيحة (0 إلى 720 ساعة)');
      } else v = cleanStr(v, 120);
      setSetting(k, v);
    }
    audit(uid, 'settings_update', null, ip);
    return json(res, 200, { ok: true });
  }

  // --- أمان الحساب ---
  if (method === 'POST' && pathname === '/api/admin/password') {
    const b = await readJson(req);
    const u = db.prepare('SELECT * FROM users WHERE id=?').get(uid);
    if (!verifyPassword(String(b.current || ''), u.pass_hash)) return fail(res, 400, 'كلمة المرور الحالية غير صحيحة');
    const pp = passwordProblem(b.next, 12);
    if (pp) return fail(res, 400, pp);
    db.prepare('UPDATE users SET pass_hash=? WHERE id=?').run(hashPassword(b.next), uid);
    destroyUserSessions(uid, cookies.sid);
    audit(uid, 'password_change', null, ip);
    return json(res, 200, { ok: true });
  }

  if (method === 'POST' && pathname === '/api/admin/2fa/setup') {
    const secret = newTotpSecret();
    db.prepare('UPDATE users SET totp_secret=?, totp_enabled=0 WHERE id=?').run(secret, uid);
    return json(res, 200, { secret, uri: totpUri(secret, sess.email) });
  }
  if (method === 'POST' && pathname === '/api/admin/2fa/enable') {
    const b = await readJson(req);
    const u = db.prepare('SELECT totp_secret FROM users WHERE id=?').get(uid);
    if (!u.totp_secret || !verifyTotp(u.totp_secret, String(b.code || '').trim())) return fail(res, 400, 'الكود غير صحيح');
    db.prepare('UPDATE users SET totp_enabled=1 WHERE id=?').run(uid);
    audit(uid, '2fa_enabled', null, ip);
    return json(res, 200, { ok: true });
  }
  if (method === 'POST' && pathname === '/api/admin/2fa/disable') {
    const b = await readJson(req);
    const u = db.prepare('SELECT * FROM users WHERE id=?').get(uid);
    if (!verifyPassword(String(b.password || ''), u.pass_hash) || !verifyTotp(u.totp_secret, String(b.code || '').trim())) return fail(res, 400, 'كلمة المرور أو الكود غير صحيح');
    db.prepare('UPDATE users SET totp_enabled=0, totp_secret=NULL WHERE id=?').run(uid);
    audit(uid, '2fa_disabled', null, ip);
    return json(res, 200, { ok: true });
  }

  // --- التسعير ---
  if (method === 'GET' && pathname === '/api/admin/pricing') {
    const st = getSettings();
    const rows = db.prepare('SELECT * FROM products ORDER BY id DESC').all().map((p) => ({
      id: p.id, name: p.name, image: p.image, price: p.price, active: p.active, cost_price: p.cost_price, margin_pct: p.margin_pct,
      market_price: p.market_price, market_checked_at: p.market_checked_at, market_note: p.market_note, auto_price: p.auto_price, ...priceInfo(p, st),
    }));
    const history = db.prepare('SELECT h.old_price,h.new_price,h.reason,h.created_at,p.name FROM price_history h LEFT JOIN products p ON p.id=h.product_id ORDER BY h.id DESC LIMIT 25').all();
    return json(res, 200, { products: rows, history, ai: pricingAiEnabled(), settings: { default_margin: +st.default_margin, price_rounding: +st.price_rounding, max_auto_change: +st.max_auto_change, price_refresh_hours: +st.price_refresh_hours, price_last_refresh: +st.price_last_refresh } });
  }
  if ((m = pathname.match(/^\/api\/admin\/pricing\/(\d+)$/)) && method === 'PUT') {
    const b = await readJson(req);
    const id = Number(m[1]);
    if (!db.prepare('SELECT 1 FROM products WHERE id=?').get(id)) return fail(res, 404, 'المنتج غير موجود');
    const int = (v, min, max, msg) => { const n = Number(v === '' || v == null ? 0 : v); if (!Number.isInteger(n) || n < min || n > max) throw new HttpError(400, msg); return n; };
    const cost = int(b.cost_price, 0, 10_000_000, 'التكلفة غير صحيحة');
    const margin = int(b.margin_pct, 0, 300, 'الهامش من 0 إلى 300%');
    const market = int(b.market_price, 0, 10_000_000, 'سعر السوق غير صحيح');
    const auto = b.auto_price ? 1 : 0;
    if (auto && cost <= 0) return fail(res, 400, 'لازم تكتب تكلفة المنتج عشان تفعّل التسعير التلقائي');
    const cur = db.prepare('SELECT market_price FROM products WHERE id=?').get(id);
    const marketChanged = market !== cur.market_price;
    db.prepare("UPDATE products SET cost_price=?, margin_pct=?, market_price=?, auto_price=?, market_checked_at=CASE WHEN ? THEN ? ELSE market_checked_at END, market_note=CASE WHEN ? THEN 'مُدخل يدوي' ELSE market_note END WHERE id=?")
      .run(cost, margin, market, auto, marketChanged ? 1 : 0, Date.now(), marketChanged ? 1 : 0, id);
    audit(uid, 'pricing_update', `#${id} تكلفة ${cost} هامش ${margin}% سوق ${market} تلقائي ${auto}`, ip);
    return json(res, 200, { ok: true });
  }
  if (method === 'POST' && pathname === '/api/admin/pricing/apply') {
    const b = await readJson(req);
    const st = getSettings();
    const ids = Array.isArray(b.ids) ? b.ids.map(Number).filter(Number.isInteger) : null;
    let n = 0;
    for (const p of db.prepare('SELECT * FROM products').all()) {
      if (ids && !ids.includes(p.id)) continue;
      const info = priceInfo(p, st);
      if (info.suggested && setPrice(p, info.suggested, 'manual')) { n++; audit(uid, 'price_apply', `#${p.id} ${p.name}: ${p.price} -> ${info.suggested}`, ip); }
    }
    return json(res, 200, { changed: n });
  }
  if (method === 'POST' && pathname === '/api/admin/pricing/refresh') {
    if (!pricingAiEnabled()) return fail(res, 400, 'تحديث السوق بالذكاء الاصطناعي محتاج ANTHROPIC_API_KEY في ملف التشغيل');
    if (!rateLimit('pricing-refresh', 6, 3600_000)) return fail(res, 429, 'كتير شوية، جرب بعد شوية');
    const b = await readJson(req);
    const ids = Array.isArray(b.ids) ? b.ids.map(Number).filter(Number.isInteger) : null;
    const r = await refreshMarketPrices(ids && ids.length ? ids : null);
    audit(uid, 'market_refresh', `ok=${r.ok} failed=${r.failed}`, ip);
    return json(res, 200, r);
  }

  // --- كوبونات الخصم ---
  if (method === 'GET' && pathname === '/api/admin/coupons') {
    const rows = db.prepare('SELECT * FROM coupons ORDER BY id DESC').all().map((c) => ({ ...c, used: couponUses(c.code) }));
    return json(res, 200, { coupons: rows });
  }
  if (method === 'POST' && pathname === '/api/admin/coupons') {
    const c = parseCoupon(await readJson(req));
    if (db.prepare('SELECT 1 FROM coupons WHERE code=?').get(c.code)) return fail(res, 409, 'الكود ده موجود بالفعل');
    const r = db.prepare(`INSERT INTO coupons(code,type,value,min_subtotal,max_discount,usage_limit,per_phone_limit,starts_at,expires_at,active,note,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(c.code, c.type, c.value, c.min_subtotal, c.max_discount, c.usage_limit, c.per_phone_limit, c.starts_at, c.expires_at, c.active, c.note, Date.now());
    audit(uid, 'coupon_create', `${c.code} (${c.type} ${c.value})`, ip);
    return json(res, 201, { id: Number(r.lastInsertRowid) });
  }
  if ((m = pathname.match(/^\/api\/admin\/coupons\/(\d+)$/))) {
    const id = Number(m[1]);
    const cur = db.prepare('SELECT * FROM coupons WHERE id=?').get(id);
    if (!cur) return fail(res, 404, 'الكوبون غير موجود');
    if (method === 'PUT') {
      const c = parseCoupon(await readJson(req));
      if (db.prepare('SELECT 1 FROM coupons WHERE code=? AND id<>?').get(c.code, id)) return fail(res, 409, 'الكود ده موجود بالفعل');
      db.prepare(`UPDATE coupons SET code=?,type=?,value=?,min_subtotal=?,max_discount=?,usage_limit=?,per_phone_limit=?,starts_at=?,expires_at=?,active=?,note=? WHERE id=?`)
        .run(c.code, c.type, c.value, c.min_subtotal, c.max_discount, c.usage_limit, c.per_phone_limit, c.starts_at, c.expires_at, c.active, c.note, id);
      audit(uid, 'coupon_update', `${c.code} (${c.type} ${c.value})`, ip);
      return json(res, 200, { ok: true });
    }
    if (method === 'DELETE') {
      db.prepare('DELETE FROM coupons WHERE id=?').run(id);
      audit(uid, 'coupon_delete', cur.code, ip);
      return json(res, 200, { ok: true });
    }
  }

  if (method === 'GET' && pathname === '/api/admin/audit') {
    return json(res, 200, { log: db.prepare('SELECT action,detail,ip,created_at FROM audit_log ORDER BY id DESC LIMIT 80').all() });
  }

  return fail(res, 404, 'غير موجود');
}

// الطلبات غير المدفوعة بتتلغي لوحدها بعد مهلة الدفع ويرجع المخزون
function expireUnpaid() {
  const hours = Number(getSettings().pay_window_hours) || 0;
  if (hours <= 0) return;
  const rows = db.prepare("SELECT id,number FROM orders WHERE status='new' AND payment_status='pending' AND created_at<?").all(Date.now() - hours * 3600_000);
  for (const r of rows) {
    try { setOrderStatus(r.id, 'cancelled'); audit(null, 'auto_cancel_unpaid', r.number, null); } catch (e) { console.error('[expire]', e.message); }
  }
}
export { expireUnpaid };

// ---------- تشغيل ----------
seedProducts();
backfillEnglish();
expireUnpaid();
startPricingScheduler();
setInterval(expireUnpaid, Number(process.env.EXPIRE_INTERVAL_MS) || 10 * 60_000).unref();
ensureAdmin();
cleanupSessions();
setInterval(cleanupSessions, 3600_000).unref();

const server = http.createServer((req, res) => {
  handle(req, res).catch((e) => {
    if (e instanceof HttpError) return fail(res, e.status, e.message);
    if (e instanceof CouponError) return json(res, 400, { error: e.message });
    console.error('[error]', e);
    if (!res.headersSent) fail(res, 500, 'حصل خطأ في السيرفر');
    else res.end();
  });
});
server.headersTimeout = 15_000;
server.requestTimeout = 30_000;
server.listen(PORT, HOST, () => {
  console.log(`Xeno Store شغال على http://${HOST}:${PORT}`);
  console.log(`لوحة التحكم (سرية): http://${HOST}:${PORT}${ADMIN_PATH}`);
});
