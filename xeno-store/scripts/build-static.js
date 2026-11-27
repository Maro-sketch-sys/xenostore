// يبني نسخة تجريبية ثابتة من المتجر في فولدر docs/ عشان تتنشر على GitHub Pages (من غير سيرفر).
// التشغيل:  npm run build:static
// المنتجات والأسعار بتتاخد من قاعدة البيانات الحالية (فولدر data). الطلبات بتتبعت على واتساب.
import fs from 'node:fs';
import path from 'node:path';
import { db, ROOT, getSettings, CATEGORIES, GOVERNORATES } from '../lib/db.js';
import { seedProducts, backfillEnglish } from '../lib/seed.js';

seedProducts(); backfillEnglish();
const OUT = path.join(ROOT, 'docs'), PUB = path.join(ROOT, 'public'), TPL = path.join(ROOT, 'scripts', 'static');
fs.mkdirSync(path.join(OUT, 'js'), { recursive: true }); fs.mkdirSync(path.join(OUT, 'css'), { recursive: true });

const rel = (s) => String(s || '').replace(/^\//, '');                 // /img/x.jpg -> img/x.jpg (يشتغل تحت أي مسار فرعي)
const s = getSettings();
const rows = db.prepare('SELECT * FROM products WHERE active=1').all();
const used = [...new Set(rows.map((r) => r.category))];
const splitList = (v) => String(v || '').split(/[,\n،]/).map((x) => x.trim()).filter(Boolean);
const payments = [];
if (splitList(s.pay_vodafone).some((n) => /^010\d{8}$/.test(n))) payments.push({ id: 'vodafone_cash', label: 'فودافون كاش' });
if (splitList(s.pay_instapay).length) payments.push({ id: 'instapay', label: 'إنستا باي' });
if (String(s.pay_paypal || '').trim()) payments.push({ id: 'paypal', label: 'باي بال' });
if (!payments.length) payments.push({ id: 'vodafone_cash', label: 'فودافون كاش' });   // أرقام التحويل بتتبعت على واتساب (مش بتتنشر في الموقع)

const data = {
  settings: { store_name: s.store_name, phone: s.phone, whatsapp: s.whatsapp, ship_a: +s.ship_a, ship_b: +s.ship_b, free_over: +s.free_over, announcement: s.announcement, announcement_en: s.announcement_en },
  categories: [...CATEGORIES.filter((c) => used.includes(c)), ...used.filter((c) => !CATEGORIES.includes(c))],
  governorates: GOVERNORATES, zone_a: ['القاهرة', 'الجيزة'], payments,
  products: rows.map((p) => ({ id: p.id, name: p.name, name_en: p.name_en, category: p.category, price: p.price, old_price: p.old_price, stock: p.stock, image: rel(p.image),
    description: p.description, description_en: p.description_en, keywords: p.keywords, created_at: p.created_at })),
};
fs.writeFileSync(path.join(OUT, 'data.js'), 'window.XENO_DATA = ' + JSON.stringify(data) + ';\n');

// ملف إعدادات المستخدم (واتساب والكوبونات): ما بنكتبش فوقه لو موجود
const cfg = path.join(OUT, 'site-config.js');
if (!fs.existsSync(cfg)) fs.copyFileSync(path.join(TPL, 'site-config.js'), cfg);
fs.copyFileSync(path.join(TPL, 'static-api.js'), path.join(OUT, 'js', 'static-api.js'));
fs.copyFileSync(path.join(PUB, 'css', 'style.css'), path.join(OUT, 'css', 'style.css'));
fs.copyFileSync(path.join(PUB, 'js', 'i18n.js'), path.join(OUT, 'js', 'i18n.js'));
fs.cpSync(path.join(PUB, 'img'), path.join(OUT, 'img'), { recursive: true });
fs.writeFileSync(path.join(OUT, '.nojekyll'), '');

// ---------- الصفحات ----------
const INJECT = '<script src="data.js"></script>\n<script src="site-config.js"></script>\n<script src="js/static-api.js"></script>\n';
for (const f of ['index', 'products', 'product', 'cart', 'order-success', '404']) {
  let h = fs.readFileSync(path.join(PUB, f + '.html'), 'utf8');
  h = h.replace('href="/"', 'href="./"').replace(/(href|src)="\/(?!\/)/g, '$1="');
  h = h.replace('<script type="module" src="js/app.js">', INJECT + '<script type="module" src="js/app.js">');
  fs.writeFileSync(path.join(OUT, f + '.html'), h);
}

// ---------- app.js: شيل الحساب/التتبع (مش موجودين في النسخة التجريبية) وغيّر صفحة النجاح لواتساب ----------
let js = fs.readFileSync(path.join(PUB, 'js', 'app.js'), 'utf8');
const cut = (from, to = '') => { if (!js.includes(from)) throw new Error('build-static: النص ده مش موجود في app.js (اتغيّر؟): ' + from.slice(0, 60)); js = js.replace(from, to); };
cut(`      <a class="hbtn" href="\${me ? '/account.html' : '/login.html'}">👤 \${me ? esc(me.name.split(' ')[0]) : t('hdr.login')}</a>\n`);
cut(`      <a href="/track.html" class="\${page === 'track' ? 'on' : ''}">\${t('nav.track')}</a>\n`);
cut(`<a href="/track.html">\${t('nav.track')}</a><a href="\${me ? '/account.html' : '/login.html'}">\${me ? t('ft.account') : t('hdr.login')}</a>`);
const i = js.indexOf('  async success() {'), j = js.indexOf('  login() {');
if (i < 0 || j < 0) throw new Error('build-static: صفحة success مش موجودة');
const success = `  async success() {
    const n = new URLSearchParams(location.search).get('n') || '';
    let o = null; try { o = JSON.parse(localStorage.getItem('xeno_demo_order') || 'null'); } catch { /* ignore */ }
    const box = $('#done');
    if (!o || o.number !== n) { location.replace('./'); return; }
    const demo = window.XENO_DEMO, text = demo.orderMessage(o), wa = demo.waNumber();
    const link = wa ? 'https://wa.me/' + wa + '?text=' + encodeURIComponent(text) : '';
    const lines = o.items.map((i) => \`<div class="sum"><span>\${esc(i.name)} × <span class="num">\${i.qty}</span></span><span>\${money(i.price * i.qty)}</span></div>\`).join('');
    box.innerHTML = \`<div class="success"><h1>\${t('demo.title')}</h1><div class="code num">\${esc(o.number)}</div><p class="muted">\${t('demo.sub')}</p></div>
      <div class="panel pay">\${lines}\${o.discount > 0 ? \`<div class="sum disc"><span>\${t('cart.discount')} <span class="num">(\${esc(o.coupon_code || '')})</span></span><span>− \${money(o.discount)}</span></div>\` : ''}
      <div class="sum"><span class="muted">\${t('cart.shipping')}</span><span>\${o.shipping ? money(o.shipping) : t('cart.free')}</span></div>
      <div class="sum total"><span>\${t('cart.total')}</span><span>\${money(o.total)}</span></div>
      \${link ? \`<a class="btn lg block mt14" href="\${esc(link)}" target="_blank" rel="noopener">💬 \${t('demo.send')}</a>\` : \`<div class="msg err">\${t('demo.nowa')}</div>\`}
      <button class="btn ghost block mt14" id="copyOrder" type="button">\${t('demo.copy')}</button>
      <p class="note">\${t('demo.pay')}</p><p class="note">\${t('demo.note')}</p></div>
      <p class="center mt14"><a class="btn ghost" href="/products.html">\${t('ok.keepShopping')}</a></p>\`;
    $('#copyOrder').addEventListener('click', async () => { try { await navigator.clipboard.writeText(text); toast(t('pay.copied')); } catch { toast(t('pay.copyManual')); } });
  },

`;
js = js.slice(0, i) + success + js.slice(j);
// المسارات: شيل الشرطة المائلة الأولى عشان تشتغل تحت مسار فرعي (github.io/اسم-الريبو/)
js = js.replace(/(["'`])\/(?=(?:img\/|[a-z-]+\.html))/g, '$1').replace(/location\.replace\('\/'\)/g, "location.replace('./')").replace(/href="\/"/g, 'href="./"');
fs.writeFileSync(path.join(OUT, 'js', 'app.js'), js);
console.log(`تم: ${rows.length} منتج في فولدر docs/ — ارفعه على GitHub وفعّل Pages (Settings > Pages > main /docs).`);
