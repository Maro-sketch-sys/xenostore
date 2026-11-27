// اختبار شامل للسيرفر: node scripts/smoke-test.js  (بيشغّل سيرفر مؤقت بداتابيز مؤقتة)
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';

const PORT = 3999, BASE = `http://127.0.0.1:${PORT}`;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'xeno-'));
const ADMIN_PW = 'Admin-Test-Pass-123', ADMIN_PATH = '/secret-panel-test';
const srv = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server.js'], {
  env: { ...process.env, PORT, DATA_DIR: dataDir, ADMIN_EMAIL: 'boss@xeno.test', ADMIN_PASSWORD: ADMIN_PW, ADMIN_PATH, EXPIRE_INTERVAL_MS: '400', PRICING_INTERVAL_MS: '300', ORDER_RATE_LIMIT: '200', ANTHROPIC_API_KEY: '' },
  stdio: 'ignore',
});
let pass = 0, failN = 0;
const ok = (c, name) => { c ? pass++ : failN++; console.log(`${c ? 'PASS' : 'FAIL'}  ${name}`); };

class Client {
  cookie = '';
  async req(method, url, body, headers = {}) {
    const h = { 'X-Requested-With': 'xeno', 'Content-Type': 'application/json', ...headers };
    if (this.cookie) h.Cookie = this.cookie;
    const res = await fetch(BASE + url, { method, headers: h, body: body === undefined ? undefined : (body instanceof Buffer ? body : JSON.stringify(body)), redirect: 'manual' });
    const sc = res.headers.get('set-cookie');
    if (sc) this.cookie = sc.split(';')[0].startsWith('sid=;') || sc.includes('Max-Age=0') ? '' : sc.split(';')[0];
    const text = await res.text(); let data = {}; try { data = JSON.parse(text); } catch { data = { _text: text }; }
    return { status: res.status, data, headers: res.headers };
  }
}
function totp(secret) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; let bits = '';
  for (const c of secret) bits += A.indexOf(c).toString(2).padStart(5, '0');
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const buf = Buffer.alloc(8); buf.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const h = crypto.createHmac('sha1', key).update(buf).digest(); const o = h[h.length - 1] & 15;
  return String((((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 1e6).padStart(6, '0');
}

try {
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + '/api/config'); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
  const anon = new Client();
  let r = await anon.req('GET', '/');
  ok(r.status === 200 && r.headers.get('content-security-policy')?.includes("script-src 'self'"), 'الصفحة الرئيسية + CSP');
  ok(r.headers.get('x-frame-options') === 'DENY', 'X-Frame-Options');
  for (const p of ['/../server.js', '/%2e%2e/server.js', '/..%2fserver.js', '/.env', '/css/../../lib/db.js']) {
    r = await anon.req('GET', p); ok(r.status === 404, `path traversal محجوب: ${p}`);
  }
  r = await anon.req('GET', '/data/xeno.db'); ok(r.status === 404, 'الداتابيز مش متاحة');
  r = await anon.req('GET', '/api/products'); const products = r.data.products;
  ok(r.status === 200 && products.length === 16, `16 منتج (${products?.length})`);
  r = await anon.req('GET', '/api/products?q=' + encodeURIComponent('سماعة')); ok(r.data.products.length >= 1, 'بحث عربي');
  r = await anon.req('GET', '/api/products?q=' + encodeURIComponent("' OR 1=1 --")); ok(r.status === 200 && r.data.products.length === 0, 'SQL injection في البحث لا يعمل');
  r = await anon.req('GET', '/api/products/999'); ok(r.status === 404, 'منتج غير موجود 404');

  // CSRF
  r = await fetch(BASE + '/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }); ok(r.status === 403, 'POST بدون هيدر CSRF مرفوض');
  r = await fetch(BASE + '/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'xeno', Origin: 'https://evil.com' }, body: '{}' }); ok(r.status === 403, 'Origin غريب مرفوض');

  // طلب ضيف مع محاولة تلاعب بالسعر
  const mouse = products.find((p) => p.name.includes('ماوس جيمنج'));
  const good = { payment_method: 'vodafone_cash', name: 'أحمد محمد', phone: '01012345678', governorate: 'القاهرة', address: '12 شارع التحرير الدقي', items: [{ id: mouse.id, qty: 2, price: 1 }] };
  r = await anon.req('POST', '/api/orders', good);
  ok(r.status === 201 && r.data.subtotal === mouse.price * 2 && r.data.shipping === 60, `السعر من السيرفر مش من المتصفح (${r.data.subtotal})`);
  const num = r.data.number;
  r = await anon.req('POST', '/api/orders', { ...good, phone: '12345' }); ok(r.status === 400, 'رقم موبايل غلط مرفوض');
  r = await anon.req('POST', '/api/orders', { ...good, items: [{ id: mouse.id, qty: 99 }] }); ok(r.status === 400, 'كمية زيادة مرفوضة');
  const vr = products.find((p) => p.name.includes('Quest'));
  r = await anon.req('POST', '/api/orders', { ...good, items: [{ id: vr.id, qty: 2 }, { id: vr.id, qty: 1 }] }); ok(r.status === 409, 'طلب أكبر من المخزون مرفوض (تجميع الكميات)');
  r = await anon.req('POST', '/api/orders', { ...good, governorate: 'أسوان' }); ok(r.status === 201 && r.data.shipping === 90, 'شحن باقي المحافظات');
  r = await anon.req('POST', '/api/orders/track', { number: num, phone: '01012345678' }); ok(r.status === 200 && r.data.order.number === num, 'تتبع الطلب');
  r = await anon.req('POST', '/api/orders/track', { number: num, phone: '01099999999' }); ok(r.status === 404, 'تتبع برقم موبايل غلط مرفوض');

  // عميل
  const cust = new Client();
  r = await cust.req('POST', '/api/auth/register', { name: 'سارة', email: 'sara@test.com', phone: '01112223334', password: '12345678' }); ok(r.status === 400, 'باسورد ضعيف (أرقام فقط) مرفوض');
  r = await cust.req('POST', '/api/auth/register', { name: 'سارة', email: 'sara@test.com', phone: '01112223334', password: 'Pass1234' }); ok(r.status === 201, 'تسجيل عميل');
  r = await cust.req('GET', '/api/auth/me'); ok(r.data.user?.email === 'sara@test.com', 'me');
  r = await cust.req('POST', '/api/orders', { ...good, items: [{ id: mouse.id, qty: 1 }] }); ok(r.status === 201, 'طلب من عميل مسجل');
  r = await cust.req('GET', '/api/orders/mine'); ok(r.data.orders.length === 1, 'طلباتي');
  r = await cust.req('GET', '/api/admin/stats'); ok(r.status === 404, 'العميل مش بيشوف API الأدمن (404)');
  r = await cust.req('POST', '/api/auth/logout'); r = await cust.req('GET', '/api/auth/me'); ok(r.data.user === null, 'logout');
  const bad = new Client(); let last;
  for (let i = 0; i < 9; i++) last = await bad.req('POST', '/api/auth/login', { email: 'sara@test.com', password: 'wrong' + i });
  ok(last.status === 429 || last.status === 401, 'محاولات دخول غلط متكررة');

  // الأدمن
  const admin = new Client();
  r = await admin.req('GET', ADMIN_PATH); ok(r.status === 200 && r.data._text.includes('login.js') && !r.data._text.includes('app.js'), 'غير المسجل يشوف صفحة الدخول فقط');
  r = await admin.req('GET', ADMIN_PATH + '/app.js'); ok(r.status === 404, 'سكربت لوحة التحكم مخفي عن الغير مسجل');
  r = await admin.req('GET', '/admin'); ok(r.status === 404, '/admin مش موجود');
  r = await admin.req('GET', '/api/admin/stats'); ok(r.status === 404, 'API الأدمن مخفي (404)');
  r = await admin.req('POST', '/api/admin/login', { email: 'sara@test.com', password: 'Pass1234' }); ok(r.status === 401, 'العميل مش بيدخل من بوابة الأدمن');
  r = await admin.req('POST', '/api/admin/login', { email: 'boss@xeno.test', password: 'wrong' }); ok(r.status === 401, 'باسورد أدمن غلط');
  r = await admin.req('POST', '/api/admin/login', { email: 'boss@xeno.test', password: ADMIN_PW }); ok(r.status === 200, 'دخول الأدمن');
  r = await admin.req('GET', ADMIN_PATH); ok(r.data._text.includes('app.js'), 'الأدمن يشوف اللوحة');
  r = await admin.req('GET', ADMIN_PATH + '/app.js'); ok(r.status === 200, 'سكربت اللوحة متاح للأدمن');
  r = await admin.req('GET', '/api/admin/stats'); ok(r.status === 200 && r.data.new_orders >= 3, 'إحصائيات');
  r = await admin.req('GET', '/api/admin/orders'); const orders = r.data.orders; ok(orders.length === 3, 'قائمة الطلبات');
  const before = (await admin.req('GET', '/api/admin/products')).data.products.find((p) => p.id === mouse.id).stock;
  const o1 = orders.find((o) => o.number === num);
  r = await admin.req('PUT', '/api/admin/orders/' + o1.id, { status: 'cancelled' }); ok(r.status === 200, 'إلغاء طلب');
  const after = (await admin.req('GET', '/api/admin/products')).data.products.find((p) => p.id === mouse.id).stock;
  ok(after === before + 2, `الإلغاء بيرجّع المخزون (${before} -> ${after})`);
  r = await admin.req('PUT', '/api/admin/orders/' + o1.id, { status: 'cancelled' }); ok(r.status === 200, 'تكرار الإلغاء لا يزوّد المخزون');
  ok((await admin.req('GET', '/api/admin/products')).data.products.find((p) => p.id === mouse.id).stock === after, 'المخزون ثابت');
  r = await admin.req('PUT', '/api/admin/orders/' + o1.id, { status: 'hacked' }); ok(r.status === 400, 'حالة غير صالحة');

  r = await admin.req('POST', '/api/admin/products', { name: 'منتج <script>alert(1)</script>', category: 'ملحقات', price: 100, stock: 5, image: '/img/mouse.jpg' }); ok(r.status === 201, 'إضافة منتج');
  const pid = r.data.id;
  r = await admin.req('POST', '/api/admin/products', { name: 'x', category: 'y', price: -5, stock: 1 }); ok(r.status === 400, 'سعر سالب مرفوض');
  r = await admin.req('POST', '/api/admin/products', { name: 'منتج', category: 'y', price: 10, stock: 1, image: 'https://evil.com/x.js' }); ok(r.status === 400, 'مسار صورة خارجي مرفوض');
  r = await admin.req('PUT', '/api/admin/products/' + pid, { name: 'منتج معدل', category: 'ملحقات', price: 150, stock: 0, image: '/img/mouse.jpg', active: 0 }); ok(r.status === 200, 'تعديل منتج');
  r = await anon.req('GET', '/api/products/' + pid); ok(r.status === 404, 'المنتج المخفي مش بيظهر للعملاء');
  r = await admin.req('DELETE', '/api/admin/products/' + pid); ok(r.status === 200, 'حذف منتج');

  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40)]);
  r = await admin.req('POST', '/api/admin/upload', png, { 'Content-Type': 'application/octet-stream' }); ok(r.status === 201 && /^\/img\/uploads\/[a-f0-9]+\.png$/.test(r.data.path), 'رفع صورة PNG');
  if (r.data.path) fs.unlinkSync(path.join('public', r.data.path));
  r = await admin.req('POST', '/api/admin/upload', Buffer.from('<?php evil ?>'), { 'Content-Type': 'application/octet-stream' }); ok(r.status === 400, 'رفع ملف غير صورة مرفوض');

  r = await admin.req('PUT', '/api/admin/settings', { ship_a: 50, ship_b: 80, free_over: 20000, announcement: 'عرض' }); ok(r.status === 200, 'تعديل الإعدادات');
  r = await anon.req('GET', '/api/config'); ok(r.data.settings.ship_a === 50 && r.data.settings.free_over === 20000, 'الإعدادات تظهر للمتجر');
  r = await anon.req('POST', '/api/orders', { ...good, items: [{ id: products.find((p) => p.name.includes('ASUS Dual')).id, qty: 2 }] }); ok(r.status === 201 && r.data.shipping === 0, 'شحن مجاني فوق الحد');

  // ===== الدفع =====
  r = await admin.req('PUT', '/api/admin/settings', { pay_vodafone: '01003466171,010555259248' });
  ok(r.status === 400 && r.data.error.includes('010555259248'), 'رقم فودافون من 12 رقم مرفوض');
  r = await admin.req('PUT', '/api/admin/settings', { pay_paypal: 'bad value' }); ok(r.status === 400, 'باي بال غير صالح مرفوض');
  r = await anon.req('GET', '/api/config'); ok(r.data.payments.map((p) => p.id).join() === 'vodafone_cash,instapay', 'باي بال مخفي لحد ما يتفعّل');
  r = await anon.req('POST', '/api/orders', { ...good, payment_method: 'cod' }); ok(r.status === 400, 'الدفع عند الاستلام غير متاح');
  r = await anon.req('POST', '/api/orders', { ...good, payment_method: 'paypal' }); ok(r.status === 400, 'باي بال غير مفعّل مرفوض');
  const kb = products.find((p) => p.name.includes('كيبورد'));
  const mk = async (extra = {}) => (await anon.req('POST', '/api/orders', { ...good, items: [{ id: kb.id, qty: 1 }], ...extra })).data;
  const A = await mk(), B = await mk();
  r = await anon.req('POST', '/api/orders/track', { number: A.number, phone: '01012345678' });
  ok(r.data.order.payment_status === 'pending' && r.data.order.targets.includes('01003466171'), 'بيانات التحويل بتظهر للعميل');
  r = await anon.req('POST', '/api/orders/pay', { number: A.number, phone: '01099999999', reference: 'ABC123456' }); ok(r.status === 404, 'إرسال دفع برقم موبايل غلط مرفوض');
  r = await anon.req('POST', '/api/orders/pay', { number: A.number, phone: '01012345678', reference: '12' }); ok(r.status === 400, 'رقم عملية قصير مرفوض');
  r = await anon.req('POST', '/api/orders/pay', { number: A.number, phone: '01012345678', reference: 'TX99887766' }); ok(r.status === 200, 'إرسال رقم العملية');
  r = await anon.req('POST', '/api/orders/pay', { number: B.number, phone: '01012345678', reference: 'TX99887766' }); ok(r.status === 409, 'رقم عملية مكرر مرفوض');
  r = await anon.req('POST', '/api/orders/track', { number: A.number, phone: '01012345678' }); ok(r.data.order.payment_status === 'submitted', 'الحالة بقت قيد المراجعة');
  const png2 = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40)]);
  r = await anon.req('POST', '/api/orders/proof', png2, { 'Content-Type': 'application/octet-stream', 'X-Order-Number': B.number, 'X-Order-Phone': '01012345678' }); ok(r.status === 200, 'رفع سكرين شوت التحويل');
  r = await anon.req('POST', '/api/orders/proof', Buffer.from('not an image'), { 'Content-Type': 'application/octet-stream', 'X-Order-Number': B.number, 'X-Order-Phone': '01012345678' }); ok(r.status === 400, 'ملف مش صورة مرفوض');
  const list = (await admin.req('GET', '/api/admin/orders')).data.orders;
  const oA = list.find((o) => o.number === A.number), oB = list.find((o) => o.number === B.number);
  ok(!!oB.payment_proof && oA.payment_ref === 'TX99887766', 'الأدمن يشوف رقم العملية والإيصال');
  r = await anon.req('GET', '/api/admin/proofs/' + oB.payment_proof); ok(r.status === 404, 'الإيصال مش متاح للعامة');
  r = await admin.req('GET', '/api/admin/proofs/' + oB.payment_proof); ok(r.status === 200, 'الإيصال متاح للأدمن');
  r = await admin.req('PUT', '/api/admin/orders/' + oA.id, { status: 'confirmed' }); ok(r.status === 409, 'مينفعش تأكيد الطلب قبل تأكيد الدفع');
  r = await admin.req('PUT', '/api/admin/orders/' + oA.id + '/payment', { payment_status: 'paid' }); ok(r.status === 200, 'تأكيد الدفع');
  r = await admin.req('PUT', '/api/admin/orders/' + oA.id, { status: 'shipped' }); ok(r.status === 200, 'شحن بعد الدفع');
  r = await anon.req('POST', '/api/orders/pay', { number: A.number, phone: '01012345678', reference: 'NEWREF12345' }); ok(r.status === 409, 'مفيش تعديل بعد تأكيد الدفع');
  r = await admin.req('PUT', '/api/admin/orders/' + oB.id + '/payment', { payment_status: 'rejected' }); ok(r.status === 200, 'رفض الدفع');
  r = await anon.req('POST', '/api/orders/pay', { number: B.number, phone: '01012345678', reference: 'RETRY998877' }); ok(r.status === 200, 'العميل يعيد الإرسال بعد الرفض');
  r = await admin.req('PUT', '/api/admin/settings', { pay_paypal: 'shop@example.com', usd_rate: 50 }); ok(r.status === 200, 'تفعيل باي بال');
  const P = await mk({ payment_method: 'paypal', governorate: 'القاهرة' });
  r = await anon.req('POST', '/api/orders/track', { number: P.number, phone: '01012345678' });
  ok(r.data.order.amount_usd === Math.ceil(P.total / 50 * 100) / 100 && r.data.order.targets[0] === 'shop@example.com', `مبلغ باي بال بالدولار (${r.data.order.amount_usd})`);
  // إلغاء تلقائي للطلب غير المدفوع
  const C = await mk(); const stockBefore = (await admin.req('GET', '/api/admin/products')).data.products.find((p) => p.id === kb.id).stock;
  const raw = new DatabaseSync(path.join(dataDir, 'xeno.db')); raw.prepare('UPDATE orders SET created_at=? WHERE number=?').run(Date.now() - 30 * 3600_000, C.number); raw.close();
  await new Promise((r2) => setTimeout(r2, 1500));
  r = await anon.req('POST', '/api/orders/track', { number: C.number, phone: '01012345678' });
  const stockAfter = (await admin.req('GET', '/api/admin/products')).data.products.find((p) => p.id === kb.id).stock;
  ok(r.data.order.status === 'cancelled' && stockAfter === stockBefore + 1, 'الطلب غير المدفوع اتلغى تلقائياً والمخزون رجع');
  ok((await admin.req('GET', '/api/admin/orders?status=new')).data.orders.some((o) => o.number === A.number) === false, 'فلتر الحالات');

  // ===== المساعد (بدون AI) =====
  r = await anon.req('POST', '/api/assistant', { messages: [{ role: 'user', content: 'عايز كيبورد' }] }); ok(r.data.mode === 'local' && r.data.products.length >= 1, 'المساعد المحلي يرشح منتجات');
  r = await anon.req('POST', '/api/assistant', { messages: [{ role: 'user', content: 'سماعة تحت 700 جنيه' }] }); ok(r.data.products.length >= 1 && r.data.products.every((p) => p.price <= 700), 'المساعد يحترم الميزانية');
  r = await anon.req('POST', '/api/assistant', { messages: [{ role: 'user', content: 'ازاي ادفع؟' }] }); ok(r.data.reply.includes('فودافون كاش'), 'المساعد يجاوب عن الدفع');
  r = await anon.req('POST', '/api/assistant', { messages: [{ role: 'user', content: 'x'.repeat(5000) }] }); ok(r.status === 200, 'رسالة طويلة بتتقص');

  // 2FA
  r = await admin.req('POST', '/api/admin/2fa/setup'); const secret = r.data.secret; ok(r.status === 200 && secret.length >= 32, '2FA setup');
  r = await admin.req('POST', '/api/admin/2fa/enable', { code: '000000' }); ok(r.status === 400, '2FA كود غلط');
  r = await admin.req('POST', '/api/admin/2fa/enable', { code: totp(secret) }); ok(r.status === 200, '2FA تفعيل');
  const a2 = new Client();
  r = await a2.req('POST', '/api/admin/login', { email: 'boss@xeno.test', password: ADMIN_PW }); ok(r.data.need_code === true && r.status === 200, 'يطلب كود التحقق');
  r = await a2.req('GET', '/api/admin/stats'); ok(r.status === 404, 'بدون كود مفيش جلسة');
  r = await a2.req('POST', '/api/admin/login', { email: 'boss@xeno.test', password: ADMIN_PW, code: '123456' }); ok(r.status === 401, 'كود غلط مرفوض');
  r = await a2.req('POST', '/api/admin/login', { email: 'boss@xeno.test', password: ADMIN_PW, code: totp(secret) }); ok(r.status === 200, 'دخول بالكود');
  r = await a2.req('GET', '/api/admin/stats'); ok(r.status === 200, 'جلسة 2FA شغالة');
  r = await a2.req('POST', '/api/admin/password', { current: ADMIN_PW, next: 'short1' }); ok(r.status === 400, 'باسورد أدمن قصير مرفوض');
  r = await a2.req('POST', '/api/admin/logout'); r = await a2.req('GET', '/api/admin/stats'); ok(r.status === 404, 'تسجيل خروج الأدمن');


  // ===== اللغات + الكوبونات + التسعير =====
  r = await anon.req('GET', '/api/products'); const rtx = r.data.products.find((p) => p.name_en.includes('RTX 5060'));
  ok(rtx.description_en && rtx.description_en.includes('GDDR7'), 'المواصفات الإنجليزي اتملت للمنتجات الأصلية');
  r = await anon.req('POST', '/api/orders', { ...good, phone: '12345' }, { 'X-Lang': 'en' }); ok(r.status === 400 && /valid Egyptian/.test(r.data.error), 'رسالة الخطأ بتترجم للإنجليزي');
  r = await anon.req('POST', '/api/assistant', { messages: [{ role: 'user', content: 'I need a keyboard under 700' }] }, { 'X-Lang': 'en' });
  ok(/best matches/.test(r.data.reply) && r.data.products.length >= 1 && r.data.products.every((p) => p.image) && /[A-Za-z]/.test(r.data.products[0].name), 'المساعد بالإنجليزي + صور الكروت');

  { const d0 = new DatabaseSync(path.join(dataDir, 'xeno.db')); d0.exec(`UPDATE products SET stock=500 WHERE id=${rtx.id}`); d0.close(); }   // مخزون كبير للاختبار
  const boss = new Client();
  r = await boss.req('POST', '/api/admin/login', { email: 'boss@xeno.test', password: ADMIN_PW, code: totp(secret) }); ok(r.status === 200 && !r.data.need_code, 'دخول الأدمن (كوبونات)');
  r = await boss.req('GET', '/api/admin/coupons'); ok(r.data.coupons.some((c) => c.code === 'XENO10'), 'كوبون تجريبي XENO10 موجود');
  const cp = (o) => ({ code: 'T1', type: 'fixed', value: 100, min_subtotal: 0, max_discount: 0, usage_limit: 0, per_phone_limit: 1, active: 1, ...o });
  r = await boss.req('POST', '/api/admin/coupons', cp({ code: 'bad code!' })); ok(r.status === 400, 'كود فيه رموز غلط مرفوض');
  r = await boss.req('POST', '/api/admin/coupons', cp({ code: 'p', type: 'percent', value: 95 })); ok(r.status === 400, 'نسبة أكبر من 90 مرفوضة');
  r = await boss.req('POST', '/api/admin/coupons', cp({ code: 'FIX100', value: 100 })); ok(r.status === 201, 'إنشاء كوبون مبلغ ثابت');
  r = await boss.req('POST', '/api/admin/coupons', cp({ code: 'fix100' })); ok(r.status === 409, 'كود مكرر مرفوض');
  r = await boss.req('POST', '/api/admin/coupons', cp({ code: 'FREESHIP', type: 'free_shipping' })); ok(r.status === 201, 'كوبون شحن مجاني');
  r = await boss.req('POST', '/api/admin/coupons', cp({ code: 'ONCE', value: 50, usage_limit: 1, per_phone_limit: 0 })); ok(r.status === 201, 'كوبون بحد استخدام مرة واحدة');
  r = await boss.req('POST', '/api/admin/coupons', cp({ code: 'OLD', value: 50, starts_at: '2020-01-01', expires_at: '2020-02-01' })); ok(r.status === 201, 'كوبون منتهي');
  r = await boss.req('POST', '/api/admin/coupons', cp({ code: 'OFF', value: 50, active: 0 })); ok(r.status === 201, 'كوبون موقوف');

  const cart = { items: [{ id: rtx.id, qty: 1 }] };                      // 18700
  r = await anon.req('POST', '/api/coupons/validate', { ...cart, coupon: 'xeno10' }); ok(r.status === 200 && r.data.discount === 500 && r.data.code === 'XENO10', 'نسبة 10% بسقف 500 (حروف صغيرة مقبولة)');
  r = await anon.req('POST', '/api/coupons/validate', { items: [{ id: mouse.id, qty: 1 }], coupon: 'XENO10' }); ok(r.status === 400, 'أقل من الحد الأدنى للطلب مرفوض');
  r = await anon.req('POST', '/api/coupons/validate', { ...cart, coupon: 'NOPE' }); ok(r.status === 400, 'كود غير موجود');
  r = await anon.req('POST', '/api/coupons/validate', { ...cart, coupon: 'OLD' }); ok(r.status === 400, 'كود منتهي مرفوض');
  r = await anon.req('POST', '/api/coupons/validate', { ...cart, coupon: 'OFF' }); ok(r.status === 400, 'كود موقوف مرفوض');
  r = await anon.req('POST', '/api/coupons/validate', { ...cart, coupon: 'OFF' }, { 'X-Lang': 'en' }); ok(/Invalid coupon/.test(r.data.error), 'رسائل الكوبون بالإنجليزي');
  r = await anon.req('POST', '/api/coupons/validate', { ...cart, coupon: 'FIX100', price: 1, discount: 99999 }); ok(r.data.discount === 100, 'الخصم من السيرفر مش من المتصفح');

  const c1 = { ...good, phone: '01111111111', items: [{ id: rtx.id, qty: 1 }], coupon: 'XENO10' };
  r = await anon.req('POST', '/api/orders', c1);
  ok(r.status === 201 && r.data.discount === 500 && r.data.total === 18700 - 500 + r.data.shipping && r.data.coupon_code === 'XENO10', `طلب بكوبون: الإجمالي = المنتجات − الخصم + الشحن (${r.data.total})`);
  const cNum = r.data.number;
  r = await anon.req('POST', '/api/orders/track', { number: cNum, phone: '01111111111' }); ok(r.data.order.discount === 500 && r.data.order.coupon_code === 'XENO10', 'التتبع بيعرض الخصم');
  r = await anon.req('POST', '/api/orders', c1); ok(r.status === 400, 'نفس الرقم مينفعش يستخدم الكوبون مرتين');
  r = await anon.req('POST', '/api/orders', { ...c1, phone: '01122222222', coupon: 'FREESHIP' }); ok(r.status === 201 && r.data.shipping === 0 && r.data.total === 18700, 'شحن مجاني بالكوبون');
  r = await anon.req('POST', '/api/orders', { ...c1, phone: '01133333333', coupon: 'ONCE' }); const onceNum = r.data.number; ok(r.status === 201 && r.data.discount === 50, 'استخدام كوبون ONCE');
  r = await anon.req('POST', '/api/orders', { ...c1, phone: '01144444444', coupon: 'ONCE' }); ok(r.status === 400, 'كوبون وصل لحد الاستخدام');
  r = await boss.req('GET', '/api/admin/orders'); const onceOrder = r.data.orders.find((o) => o.number === onceNum);
  r = await boss.req('PUT', '/api/admin/orders/' + onceOrder.id, { status: 'cancelled' }); ok(r.status === 200, 'إلغاء الطلب');
  r = await anon.req('POST', '/api/orders', { ...c1, phone: '01155555555', coupon: 'ONCE' }); ok(r.status === 201, 'إلغاء الطلب بيرجّع الكوبون للاستخدام');
  r = await anon.req('POST', '/api/orders', { ...c1, phone: '01166666666', coupon: 'OLD' }); ok(r.status === 400, 'كوبون منتهي مرفوض عند إنشاء الطلب');
  r = await boss.req('GET', '/api/admin/coupons'); ok(r.data.coupons.find((c) => c.code === 'XENO10').used === 1, 'عداد الاستخدام في اللوحة');
  r = await boss.req('PUT', '/api/admin/coupons/' + r.data.coupons.find((c) => c.code === 'FIX100').id, cp({ code: 'FIX100', value: 150 })); ok(r.status === 200, 'تعديل كوبون');
  r = await anon.req('POST', '/api/coupons/validate', { ...cart, coupon: 'FIX100' }); ok(r.data.discount === 150, 'التعديل اتطبق');

  // التسعير
  r = await boss.req('GET', '/api/admin/pricing'); ok(r.status === 200 && r.data.products.length === 16 && r.data.ai === false, 'لوحة التسعير');
  const padId = r.data.products.find((p) => p.name.includes('ماوس باد')).id, keyId = r.data.products.find((p) => p.name.includes('كيبورد')).id;
  r = await boss.req('PUT', '/api/admin/pricing/' + padId, { cost_price: 300, margin_pct: 20, market_price: 0, auto_price: 1 });
  ok(r.status === 200, 'حفظ التكلفة والهامش');
  r = await boss.req('GET', '/api/admin/pricing'); let pad = r.data.products.find((p) => p.id === padId);
  ok(pad.floor === 360 && pad.suggested === 360, `الحد الأدنى = التكلفة + 20% (${pad.floor})`);
  r = await boss.req('PUT', '/api/admin/pricing/' + padId, { cost_price: 300, margin_pct: 20, market_price: 700, auto_price: 0 });
  r = await boss.req('GET', '/api/admin/pricing'); pad = r.data.products.find((p) => p.id === padId);
  ok(pad.suggested === 700 && pad.needs_review === true, 'سعر السوق الأعلى هو المقترح + تغيير كبير يحتاج مراجعة');
  r = await boss.req('PUT', '/api/admin/pricing/' + padId, { cost_price: 300, margin_pct: 20, market_price: 200, auto_price: 0 });
  r = await boss.req('GET', '/api/admin/pricing'); pad = r.data.products.find((p) => p.id === padId);
  ok(pad.suggested === 360, 'سعر السوق الأقل من التكلفة+الهامش: المقترح بيفضل الحد الأدنى (مفيش خسارة)');
  r = await boss.req('PUT', '/api/admin/pricing/' + keyId, { cost_price: 0, margin_pct: 0, market_price: 600, auto_price: 1 }); ok(r.status === 400, 'التسعير التلقائي من غير تكلفة مرفوض');
  r = await boss.req('POST', '/api/admin/pricing/apply', { ids: [padId] }); ok(r.data.changed === 1, 'تطبيق السعر المقترح');
  r = await anon.req('GET', '/api/products'); ok(r.data.products.find((p) => p.id === padId).price === 360, 'السعر اتغير في المتجر');
  r = await boss.req('PUT', '/api/admin/pricing/' + keyId, { cost_price: 500, margin_pct: 10, market_price: 0, auto_price: 1 });   // السعر 550 = 500 + 10%
  r = await boss.req('PUT', '/api/admin/pricing/' + padId, { cost_price: 300, margin_pct: 20, market_price: 370, auto_price: 1 });       // 360 -> 370 (+2.8%) داخل الحد
  await new Promise((r2) => setTimeout(r2, 1200));
  r = await anon.req('GET', '/api/products'); ok(r.data.products.find((p) => p.id === padId).price === 370, 'التسعير التلقائي بيطبّق التغيير الصغير');
  await boss.req('PUT', '/api/admin/pricing/' + padId, { cost_price: 300, margin_pct: 20, market_price: 2000, auto_price: 1 });
  await new Promise((r2) => setTimeout(r2, 1000));
  r = await anon.req('GET', '/api/products'); ok(r.data.products.find((p) => p.id === padId).price === 370, 'التغيير الكبير مبيتطبقش تلقائي');
  r = await boss.req('POST', '/api/admin/pricing/refresh', {}); ok(r.status === 400, 'تحديث السوق بالـ AI بيرفض من غير مفتاح');
  r = await boss.req('GET', '/api/admin/pricing'); ok(r.data.history.length >= 2, 'سجل تغيير الأسعار');
  r = await boss.req('PUT', '/api/admin/settings', { default_margin: '999' }); ok(r.status === 400, 'هامش افتراضي غير منطقي مرفوض');
  r = await boss.req('POST', '/api/admin/logout');

  for (let i = 0; i < 25; i++) r = await anon.req('POST', '/api/coupons/validate', { ...cart, coupon: 'GUESS' + i });
  ok(r.status === 429, 'تخمين أكواد الخصم بيتحدد (Rate limit)');

  // ===== المساعد بوضع AI (سيرفر Claude وهمي) =====
  let seenKey = '', seenSystem = '';
  const mock = http.createServer((q, w) => {
    let b = ''; q.on('data', (c) => (b += c)); q.on('end', () => {
      const body = JSON.parse(b); seenKey = q.headers['x-api-key']; seenSystem = body.system;
      const last = body.messages[body.messages.length - 1].content;
      if (body.tools) { w.writeHead(200, { 'Content-Type': 'application/json' }); return w.end(JSON.stringify({ content: [{ type: 'server_tool_use' }, { type: 'text', text: 'Here: {"prices":[1000,1100,1200],"sources":["a.eg","b.eg"]}' }] })); }
      if (last.includes('fail')) { w.writeHead(500); return w.end('{}'); }
      w.writeHead(200, { 'Content-Type': 'application/json' });
      w.end(JSON.stringify({ content: [{ type: 'text', text: `رشحتلك [[${last.includes('id') ? 9999 : 1}]] وكمان [[2]]` }] }));
    });
  }).listen(3997);
  const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'xeno2-'));
  const srv2 = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server.js'], {
    env: { ...process.env, PORT: 3998, DATA_DIR: dir2, ADMIN_PASSWORD: ADMIN_PW, ADMIN_PATH: '/x-panel-2', ANTHROPIC_API_KEY: 'test-key', ANTHROPIC_API_URL: 'http://127.0.0.1:3997/v1/messages' }, stdio: 'ignore',
  });
  try {
    for (let i = 0; i < 50; i++) { try { await fetch('http://127.0.0.1:3998/api/config'); break; } catch { await new Promise((r2) => setTimeout(r2, 100)); } }
    const post = (content) => fetch('http://127.0.0.1:3998/api/assistant', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'xeno' }, body: JSON.stringify({ messages: [{ role: 'user', content }] }) }).then((x) => x.json());
    let d = await post('عايز حاجة'); ok(d.mode === 'ai' && d.products.length === 2 && !d.reply.includes('[['), 'وضع AI بيرجع كروت المنتجات ويشيل الوسوم');
    ok(seenKey === 'test-key' && seenSystem.includes('متخترعش') && seenSystem.includes('قائمة المنتجات'), 'مفتاح API وسيستم برومبت فيه القواعد والكتالوج');
    d = await post('id وهمي'); ok(d.products.every((p) => p.id !== 9999), 'رقم منتج مخترع من الموديل بيتفلتر');
    d = await post('fail'); ok(d.mode === 'local', 'لو الـ AI وقع المساعد بيكمل محلياً');
    const adm = new Client(); const B2 = 'http://127.0.0.1:3998';
    const api2 = async (m, u, b) => { const h = { 'X-Requested-With': 'xeno', 'Content-Type': 'application/json' }; if (adm.cookie) h.Cookie = adm.cookie; const x = await fetch(B2 + u, { method: m, headers: h, body: b ? JSON.stringify(b) : undefined }); const c = x.headers.get('set-cookie'); if (c) adm.cookie = c.split(';')[0]; return { status: x.status, data: await x.json().catch(() => ({})) }; };
    let q = await api2('POST', '/api/admin/login', { email: 'admin@xeno.local', password: ADMIN_PW }); ok(q.status === 200, 'دخول الأدمن (سيرفر AI)');
    q = await api2('POST', '/api/admin/pricing/refresh', { ids: [1] }); ok(q.status === 200 && q.data.ok === 1, 'تحديث سعر السوق بالـ AI');
    q = await api2('GET', '/api/admin/pricing'); const p1 = q.data.products.find((p) => p.id === 1);
    ok(p1.market_price === 1100 && p1.market_note.includes('a.eg') && q.data.ai === true, 'سعر السوق = وسيط الأسعار المرجعة + المصادر');
  } finally { srv2.kill(); mock.close(); fs.rmSync(dir2, { recursive: true, force: true }); }
} catch (e) {
  console.error('ERROR', e); failN++;
} finally {
  srv.kill(); fs.rmSync(dataDir, { recursive: true, force: true });
  console.log(`\n${pass} passed, ${failN} failed`);
  process.exit(failN ? 1 : 0);
}
