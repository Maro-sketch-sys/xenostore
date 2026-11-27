// Xeno Store - واجهة المتجر (عربي/English). كل المحتوى الديناميكي بيتهرّب (esc) قبل ما يدخل الصفحة.
const I = window.I18N;
const { t, lang } = I;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => new Intl.NumberFormat('en-US').format(n);
const money = (n) => (lang === 'en' ? `${t('egp')} <span class="num">${fmt(n)}</span>` : `<span class="num">${fmt(n)}</span> ${t('egp')}`);
const pname = (p) => (lang === 'en' && p.name_en ? p.name_en : p.name);
const pdesc = (p) => (lang === 'en' && p.description_en ? p.description_en : p.description);
const cname = (c) => I.cat(c);

async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(path, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'xeno', 'X-Lang': lang },
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  });
  let data = {};
  try { data = await res.json(); } catch { /* ignore */ }
  if (!res.ok) { const e = new Error(data.error || t('err.generic')); e.status = res.status; throw e; }
  return data;
}

const BG = ['linear-gradient(120deg,#162330,#1f3a5c)', 'linear-gradient(120deg,#1b2a3a,#33205c)', 'linear-gradient(120deg,#12303a,#1b5b52)'];
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
function go(url) { if (reduced) { location.href = url; return; } document.body.classList.add('page-out'); setTimeout(() => { location.href = url; }, 190); }
const ICON = { 'ماوس وكيبورد': '🖱️', 'صوتيات وستريم': '🎧', 'شاشات ولابتوب': '🖥️', 'مكونات PC': '🧩', 'كراسي ومكاتب': '🪑', 'كونسول وVR': '🎮' };
const icon = (c) => ICON[c] || '🛒';
const LOGO = `<svg viewBox="0 0 200 200" role="img" aria-label="Xeno" fill="none" stroke-linejoin="miter"><defs><linearGradient id="g1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2f6fdc"/><stop offset="1" stop-color="#ffffff"/></linearGradient><linearGradient id="g2" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#2f6fdc"/></linearGradient></defs><path d="M30 30 L100 100 L170 30" stroke="url(#g2)" stroke-width="10"/><path d="M30 170 L100 100 L170 170" stroke="url(#g1)" stroke-width="10"/><path d="M86 100 L100 86 L114 100 L100 114 Z" stroke="#3cc8f0" stroke-width="5"/><rect x="18" y="18" width="16" height="16" fill="#3cc8f0"/><rect x="166" y="18" width="16" height="16" fill="#3cc8f0"/><rect x="18" y="166" width="16" height="16" fill="#3cc8f0"/><rect x="166" y="166" width="16" height="16" fill="#3cc8f0"/></svg>`;

function toast(msg) {
  let el = $('#toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; el.setAttribute('role', 'status'); document.body.append(el); }
  el.textContent = msg; el.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 2200);
}

// ---------- السلة (id + كمية فقط، الأسعار دايماً من السيرفر) ----------
const Cart = {
  get() {
    try { const v = JSON.parse(localStorage.getItem('xeno_cart') || '[]'); return Array.isArray(v) ? v.filter((i) => Number.isInteger(i.id) && Number.isInteger(i.qty) && i.qty > 0) : []; }
    catch { return []; }
  },
  set(items) { try { localStorage.setItem('xeno_cart', JSON.stringify(items)); } catch { /* ignore */ } Cart.badge(); },
  add(id, qty = 1, max = 10) {
    const items = Cart.get(); const it = items.find((i) => i.id === id);
    if (it) it.qty = Math.min(max, it.qty + qty); else items.push({ id, qty: Math.min(max, qty) });
    Cart.set(items);
  },
  setQty(id, qty, max = 10) { Cart.set(Cart.get().map((i) => (i.id === id ? { ...i, qty: Math.max(1, Math.min(max, qty)) } : i))); },
  remove(id) { Cart.set(Cart.get().filter((i) => i.id !== id)); },
  clear() { Cart.set([]); },
  count() { return Cart.get().reduce((n, i) => n + i.qty, 0); },
  badge() { const b = $('#cartCount'); if (b) { const n = Cart.count(); const grew = n > (Cart._n || 0); Cart._n = n; b.textContent = n; b.hidden = n === 0; if (grew) { b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); } } },
};
addEventListener('storage', (e) => { if (e.key === 'xeno_cart') Cart.badge(); });   // تحديث العدّاد لو السلة اتغيرت في تاب تاني

// ---------- الهيكل المشترك ----------
let config = null;
let me = null;

async function shell() {
  const [cfg, who] = await Promise.all([api('/api/config'), api('/api/auth/me').catch(() => ({ user: null }))]);
  config = cfg; me = who.user;
  const s = config.settings;
  const page = document.body.dataset.page;
  const curCat = new URLSearchParams(location.search).get('category') || '';
  const announce = lang === 'en' ? (s.announcement_en || s.announcement) : s.announcement;
  document.body.insertAdjacentHTML('afterbegin', `
    <div class="announce">${esc(announce)}</div>
    <header class="site"><div class="wrap bar">
      <a class="brand" href="./"><img src="img/logo-mark.png" alt="" width="44" height="44"><span>${esc(s.store_name).toUpperCase()}</span></a>
      <div class="search"><form id="sForm" role="search" autocomplete="off"><input id="sInput" type="search" placeholder="${esc(t('hdr.search'))}" aria-label="${esc(t('aria.search'))}"><button type="submit">${t('hero.search')}</button></form><div class="suggest" id="sugg" hidden></div></div>
      <span class="sp"></span>
      <button class="hbtn" id="langBtn" type="button" lang="${lang === 'ar' ? 'en' : 'ar'}" aria-label="${esc(t('lang.switch'))}">🌐 ${lang === 'ar' ? 'English' : 'العربية'}</button>
      <a class="hbtn" href="cart.html" aria-label="${esc(t('hdr.cart'))}">🛒 ${t('hdr.cart')} <span class="badge" id="cartCount" hidden>0</span></a>
    </div>
    <nav class="catbar" aria-label="${esc(t('nav.main'))}"><div class="wrap">
      <a href="products.html" class="${page === 'products' && !curCat ? 'on' : ''}">${t('nav.products')}</a>
      ${config.categories.map((c) => `<a href="products.html?category=${encodeURIComponent(c)}" class="${curCat === c ? 'on' : ''}">${icon(c)} ${esc(cname(c))}</a>`).join('')}
    </div></nav></header>`);
  const wa = s.whatsapp ? `<a href="https://wa.me/${esc(s.whatsapp.replace(/^0/, '20'))}" rel="noopener">${t('ft.whatsapp')}: <span class="num">${esc(s.whatsapp)}</span></a>` : '';
  const ph = s.phone ? `<span class="ln">${t('ft.phone')}: <span class="num">${esc(s.phone)}</span></span>` : '';
  const pays = config.payments.map((p) => `<span>${esc(t('pm.' + p.id))}</span>`).join('');
  document.body.insertAdjacentHTML('beforeend', `
    <footer class="site"><div class="wrap cols">
      <div><div class="brand"><img src="img/logo-mark.png" alt="" width="40" height="40"><span>${esc(s.store_name).toUpperCase()}</span></div><p class="muted mt8">${t('ft.about')}</p></div>
      <div><h4>${t('ft.shop')}</h4>${config.categories.slice(0, 6).map((c) => `<a href="products.html?category=${encodeURIComponent(c)}">${esc(cname(c))}</a>`).join('')}</div>
      <div><h4>${t('ft.help')}</h4><a href="cart.html">${t('hdr.cart')}</a></div>
      <div><h4>${t('ft.contact')}</h4>${ph}${wa}<div class="pays">${pays}</div></div>
    </div><div class="copy">© ${new Date().getFullYear()} ${esc(s.store_name)} Store. ${t('ft.rights')}</div></footer>`);
  $('#langBtn').addEventListener('click', () => I.set(lang === 'ar' ? 'en' : 'ar'));
  // بحث مباشر مع اقتراحات
  const sf = $('#sForm'), si = $('#sInput'), sg = $('#sugg'); let st;
  if (page === 'products') si.value = new URLSearchParams(location.search).get('q') || '';
  sf.addEventListener('submit', (e) => { e.preventDefault(); go('products.html?q=' + encodeURIComponent(si.value.trim())); });
  si.addEventListener('input', () => {
    clearTimeout(st); const v = si.value.trim();
    if (v.length < 2) { sg.hidden = true; return; }
    st = setTimeout(async () => {
      try {
        const { products } = await api('/api/products?q=' + encodeURIComponent(v));
        sg.innerHTML = products.length ? products.slice(0, 5).map((p) => `<a href="product.html?id=${p.id}"><img src="${esc(p.image)}" alt=""><span>${esc(pname(p))}<br><b>${money(p.price)}</b></span></a>`).join('') : `<div class="muted pad">${t('list.none')}</div>`;
        sg.hidden = false;
      } catch { sg.hidden = true; }
    }, 220);
  });
  document.addEventListener('click', (e) => { if (!e.target.closest('.search')) sg.hidden = true; });
  si.addEventListener('keydown', (e) => { if (e.key === 'Escape') sg.hidden = true; });
  Cart.badge();
}

// ---------- كارت المنتج ----------
function card(p, i = 0) {
  const out = p.stock <= 0;
  const sale = p.old_price && p.old_price > p.price ? Math.round((1 - p.price / p.old_price) * 100) : 0;
  const tag = out ? `<span class="tagline out">${t('p.out')}</span>` : p.stock <= 3 ? `<span class="tagline">${t('p.left', { n: p.stock })}</span>` : sale ? `<span class="tagline off">−${sale}%</span>` : '';
  return `<article class="card rv" data-i="${i % 8}">${tag}
    <a href="product.html?id=${p.id}"><div class="shot"><img loading="lazy" src="${esc(p.image)}" alt="${esc(pname(p))}"></div>
    <div class="meta"><div class="cat-name">${esc(cname(p.category))}</div><h3>${esc(pname(p))}</h3>
    <div class="price"><b>${money(p.price)}</b>${p.old_price && sale ? `<s class="num">${fmt(p.old_price)}</s>` : ''}</div></div></a>
    <div class="act"><button class="btn" type="button" data-add="${p.id}" data-max="${Math.min(10, p.stock)}" ${out ? 'disabled' : ''}>${out ? t('p.unavailable') : '🛒 ' + t('p.add')}</button></div></article>`;
}
const skeleton = (n = 8) => Array.from({ length: n }, () => '<article class="card sk"><div class="shot"></div><div class="l"></div><div class="l s"></div></article>').join('');

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-add]');
  if (b && !b.disabled) {
    const id = Number(b.dataset.add), max = Number(b.dataset.max) || 10;
    const cur = Cart.get().find((i) => i.id === id)?.qty || 0;
    if (cur >= max) { toast(t('cart.maxReached', { n: max })); return; }
    Cart.add(id, 1, max); toast(t('cart.added'));
  }
});

const dateFmt = (ts) => new Date(ts).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { year: 'numeric', month: 'long', day: 'numeric' });
const dateTimeFmt = (ts) => new Date(ts).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' });

function orderHtml(o) {
  const idx = ['new', 'confirmed', 'shipped', 'delivered'].indexOf(o.status);
  const steps = o.status === 'cancelled' ? '' : `<div class="steps">${['new', 'confirmed', 'shipped', 'delivered'].map((k, i) => `<div class="${i <= idx ? 'done' : ''}">${t('step.' + k)}</div>`).join('')}</div>`;
  return `<div class="order"><div class="top"><div><b class="num">${esc(o.number)}</b> <span class="muted">· ${dateFmt(o.created_at)} · ${esc(o.governorate)}</span></div>
    <span class="pill ${esc(o.status)}">${t('st.' + o.status)}</span></div>${steps}
    ${o.items.map((i) => `<div class="sum"><span>${esc(i.name)} × <span class="num">${i.qty}</span></span><span>${money(i.price * i.qty)}</span></div>`).join('')}
    ${o.discount > 0 ? `<div class="sum disc"><span>${t('cart.discount')} <span class="num">(${esc(o.coupon_code || '')})</span></span><span>− ${money(o.discount)}</span></div>` : ''}
    <div class="sum"><span class="muted">${t('cart.shipping')}</span><span>${o.shipping ? money(o.shipping) : t('cart.free')}</span></div>
    <div class="sum total"><span>${t('cart.total')}</span><span>${money(o.total)}</span></div>
    <div class="sum"><span class="muted">${t('pay.label')}: ${esc(t('pm.' + o.payment_method))}</span><span class="pill pay-${esc(o.payment_status)}">${t('pay.st.' + o.payment_status)}</span></div>
    ${o.status !== 'cancelled' && o.payment_status !== 'paid' ? `<p class="mt14"><a class="btn sm" href="track.html?n=${encodeURIComponent(o.number)}">${o.payment_status === 'pending' ? t('pay.payNow') : t('pay.viewDetails')}</a></p>` : ''}</div>`;
}

const isPaypalLink = (v) => /^(https:\/\/)?(www\.)?paypal\.me\/[\w.\-]+$/i.test(v);

function payBox(o) {
  if (o.status === 'cancelled') return `<div class="msg err">${t('pay.cancelled')}</div>`;
  if (o.payment_status === 'paid') return `<div class="msg ok">${t('pay.confirmed')}</div>`;
  const usd = o.payment_method === 'paypal' && o.amount_usd;
  const amount = usd ? t('pay.usdAmount', { usd: `<span class="num">${fmt(o.amount_usd)}</span>`, egp: money(o.total) }) : money(o.total);
  const how = t('pay.how.' + o.payment_method);
  const targets = o.targets.map((x) => `<div class="target"><b class="num">${esc(x)}</b>
    <button class="btn ghost sm" type="button" data-copy="${esc(x)}">${t('pay.copy')}</button>
    ${o.payment_method === 'paypal' && isPaypalLink(x) ? `<a class="btn sm" rel="noopener" target="_blank" href="https://${esc(x.replace(/^https:\/\//, ''))}">${t('pay.open')}</a>` : ''}</div>`).join('');
  const state = o.payment_status === 'submitted' ? `<div class="msg ok">${t('pay.submitted')}</div>` : o.payment_status === 'rejected' ? `<div class="msg err">${t('pay.rejected')}</div>` : '';
  const exp = o.expires_at ? `<p class="note">${t('pay.expires', { d: dateTimeFmt(o.expires_at) })}</p>` : '';
  return `<div class="panel pay"><h2>${t('pay.transfer')} ${amount}</h2>
    <p class="muted">${how}</p>${targets}${o.holder ? `<p class="note">${t('pay.holder')}: ${esc(o.holder)}</p>` : ''}
    <p class="note">${t('pay.exact')}</p>${state}
    <form id="payForm" class="payform">
      <label class="f" for="payRef">${t('pay.ref')}</label><input class="field" id="payRef" maxlength="40" autocomplete="off">
      <label class="f" for="payFile">${t('pay.file')}</label><input class="field" id="payFile" type="file" accept="image/jpeg,image/png,image/webp">
      <div class="msg err" id="payErr" hidden role="alert"></div>
      <button class="btn block mt14" type="submit">${t('pay.send')}</button></form>${exp}</div>`;
}

function bindPay(box, o, phone, rerender) {
  box.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-copy]'); if (!b) return;
    try { await navigator.clipboard.writeText(b.dataset.copy); toast(t('pay.copied')); } catch { toast(t('pay.copyManual')); }
  });
  const f = $('#payForm', box); if (!f) return;
  f.addEventListener('submit', async (e) => {
    e.preventDefault(); const err = $('#payErr', box); err.hidden = true;
    const ref = $('#payRef', box).value.trim(), file = $('#payFile', box).files[0];
    if (!ref && !file) { err.textContent = t('pay.needOne'); err.hidden = false; return; }
    const btn = $('button[type=submit]', f); btn.disabled = true;
    try {
      if (file) {
        if (file.size > 3 * 1024 * 1024) throw new Error(t('pay.tooBig'));
        const r = await fetch('/api/orders/proof', { method: 'POST', credentials: 'same-origin', body: file,
          headers: { 'X-Requested-With': 'xeno', 'X-Lang': lang, 'Content-Type': 'application/octet-stream', 'X-Order-Number': o.number, 'X-Order-Phone': phone } });
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || t('pay.uploadFail'));
      }
      if (ref) await api('/api/orders/pay', { method: 'POST', body: { number: o.number, phone, reference: ref } });
      toast(t('pay.sent')); await rerender();
    } catch (ex) { err.textContent = ex.message; err.hidden = false; btn.disabled = false; }
  });
}

function safeNext() {
  const n = new URLSearchParams(location.search).get('next') || '';
  return /^\/[A-Za-z0-9_\-./?=&]*$/.test(n) && !n.startsWith('//') ? n : 'account.html';
}

// ---------- الصفحات ----------
const pages = {
  async home() {
    $('#hero').innerHTML = '';
    $('#featured').innerHTML = skeleton(8);
    const { products } = await api('/api/products');
    const counts = {}; products.forEach((p) => { counts[p.category] = (counts[p.category] || 0) + 1; });
    $('#cats').innerHTML = config.categories.map((c, i) => `<a class="cat rv" data-i="${i}" href="products.html?category=${encodeURIComponent(c)}"><span class="ic">${icon(c)}</span>${esc(cname(c))}<small>${t('home.count', { n: counts[c] || 0 })}</small></a>`).join('');

    // ----- السلايدر -----
    const topCats = config.categories.filter((c) => counts[c]).sort((a, b) => counts[b] - counts[a]).slice(0, 3);
        const best = (c) => products.filter((p) => p.category === c && p.stock > 0).sort((a, b) => b.price - a.price)[0] || products.find((p) => p.category === c);
    const slides = [`<div class="slide on"><div class="tx"><span class="tag">XENO · GAMING</span><h1>${t('hero.h1')}</h1><p>${t('hero.p')}</p>
        <form id="heroForm" class="hero-form" role="search"><input id="heroQ" type="search" placeholder="${esc(t('hero.ph'))}" aria-label="${esc(t('aria.search'))}"><button class="btn" type="submit">${t('hero.search')}</button></form>
        <div class="cta"><a class="btn ghost" href="products.html">${t('hero.browse')}</a></div></div><div class="vis">${LOGO}</div></div>`];
    topCats.forEach((c, i) => {
      const p = best(c); const min = Math.min(...products.filter((x) => x.category === c).map((x) => x.price));
      slides.push(`<div class="slide" data-bg="${i % BG.length}"><div class="tx"><span class="tag">${icon(c)} ${esc(cname(c))}</span><h2>${t('hero.catH', { cat: esc(cname(c)) })}</h2><p>${t('hero.catP', { price: fmt(min) })}</p>
        <div class="cta"><a class="btn lg" href="products.html?category=${encodeURIComponent(c)}">${t('hero.shop')}</a>${p ? `<a class="btn ghost lg" href="product.html?id=${p.id}">${esc(pname(p)).slice(0, 28)}</a>` : ''}</div></div>
        <div class="vis">${p ? `<img src="${esc(p.image)}" alt="${esc(pname(p))}">` : ''}</div></div>`);
    });
    const [A, B] = lang === 'ar' ? ['›', '‹'] : ['‹', '›'];
    $('#hero').innerHTML = slides.join('') + `<button class="sl-arrow sl-prev" type="button" aria-label="${esc(t('slide.prev'))}">${A}</button><button class="sl-arrow sl-next" type="button" aria-label="${esc(t('slide.next'))}">${B}</button>
      <div class="sl-nav">${slides.map((_, i) => `<button type="button" class="${i === 0 ? 'on' : ''}" aria-label="${esc(t('slide.go', { n: i + 1 }))}"></button>`).join('')}</div>`;
    const els = $$('.slide', $('#hero')), dots = $$('.sl-nav button', $('#hero')); let cur = 0, timer;
    const show = (n) => { cur = (n + els.length) % els.length; els.forEach((e, i) => e.classList.toggle('on', i === cur)); dots.forEach((d, i) => d.classList.toggle('on', i === cur)); };
    const play = () => { clearInterval(timer); if (!reduced && els.length > 1) timer = setInterval(() => show(cur + 1), 6500); };
    $('.sl-prev', $('#hero')).onclick = () => { show(cur - 1); play(); }; $('.sl-next', $('#hero')).onclick = () => { show(cur + 1); play(); };
    dots.forEach((d, i) => { d.onclick = () => { show(i); play(); }; });
    $('#hero').addEventListener('mouseenter', () => clearInterval(timer)); $('#hero').addEventListener('mouseleave', play); play();
    $('#heroForm').addEventListener('submit', (e) => { e.preventDefault(); go('products.html?q=' + encodeURIComponent($('#heroQ').value.trim())); });

    // ----- عروض + أحدث المنتجات + صفوف الأقسام -----
    const deals = products.filter((p) => p.old_price && p.old_price > p.price && p.stock > 0);
    if (deals.length) { $('#dealsSec').hidden = false; $('#deals').innerHTML = deals.slice(0, 10).map(card).join(''); }
    $('#featured').innerHTML = products.slice(0, 8).map(card).join('');
    $('#catRows').innerHTML = topCats.map((c) => `<section class="section wrap"><div class="sec-head"><h2>${icon(c)} ${esc(cname(c))}</h2><a class="btn ghost sm" href="products.html?category=${encodeURIComponent(c)}">${t('home.all')}</a></div>
      <div class="hscroll">${products.filter((p) => p.category === c).slice(0, 10).map(card).join('')}</div></section>`).join('');
    $('#ctaAi').addEventListener('click', () => $('#aiFab')?.click());
  },

  async products() {
    const params = new URLSearchParams(location.search);
    const q = $('#q'), sort = $('#sort'), pmin = $('#pmin'), pmax = $('#pmax'), stock = $('#instock');
    let cat = params.get('category') || '';
    q.value = params.get('q') || ''; sort.value = params.get('sort') || ''; pmin.value = params.get('min') || ''; pmax.value = params.get('max') || ''; stock.checked = params.get('stock') === '1';
    $('#fBtn').onclick = () => $('#side').classList.toggle('open');
    $('#list').innerHTML = skeleton(8);
    const all = (await api('/api/products')).products;
    const counts = {}; all.forEach((p) => { counts[p.category] = (counts[p.category] || 0) + 1; });
    const drawCats = () => {
      $('#catList').innerHTML = `<a href="#" data-c="" class="${cat ? '' : 'on'}"><span>${t('list.allCats')}</span><span class="num">${all.length}</span></a>` +
        config.categories.map((c) => `<a href="#" data-c="${esc(c)}" class="${cat === c ? 'on' : ''}"><span>${icon(c)} ${esc(cname(c))}</span><span class="num">${counts[c] || 0}</span></a>`).join('');
    };
    const load = async () => {
      const sp = new URLSearchParams();
      if (q.value.trim()) sp.set('q', q.value.trim()); if (cat) sp.set('category', cat); if (sort.value) sp.set('sort', sort.value);
      const url = new URLSearchParams(sp); if (pmin.value) url.set('min', pmin.value); if (pmax.value) url.set('max', pmax.value); if (stock.checked) url.set('stock', '1');
      history.replaceState(null, '', url.toString() ? '?' + url : location.pathname);
      const lo = Number(pmin.value) || 0, hi = Number(pmax.value) || Infinity;
      const products = (await api('/api/products?' + sp)).products.filter((p) => p.price >= lo && p.price <= hi && (!stock.checked || p.stock > 0));
      $('#count').textContent = t('list.count', { n: products.length });
      $('#list').innerHTML = products.length ? products.map(card).join('')
        : `<div class="empty span-all">${t('list.none')}<br><a class="btn ghost" href="products.html">${t('list.showAll')}</a></div>`;
      drawCats(); reveal();
    };
    let timer; const later = () => { clearTimeout(timer); timer = setTimeout(load, 260); };
    q.addEventListener('input', later); pmin.addEventListener('input', later); pmax.addEventListener('input', later);
    sort.addEventListener('change', load); stock.addEventListener('change', load);
    $('#catList').addEventListener('click', (e) => { const a = e.target.closest('[data-c]'); if (!a) return; e.preventDefault(); cat = a.dataset.c; load(); });
    $('#resetF').addEventListener('click', () => { q.value = ''; sort.value = ''; pmin.value = ''; pmax.value = ''; stock.checked = false; cat = ''; load(); });
    await load();
  },

  async product() {
    const id = Number(new URLSearchParams(location.search).get('id'));
    const box = $('#pd');
    let p;
    try { p = (await api('/api/products/' + id)).product; } catch { box.innerHTML = `<div class="empty span-all">${t('pd.notFound')}<br><a class="btn ghost" href="products.html">${t('pd.back')}</a></div>`; return; }
    document.title = `${pname(p)} - ${config.settings.store_name}`;
    const out = p.stock <= 0, s = config.settings;
    const stockCls = out ? 'out' : p.stock <= 3 ? 'low' : 'ok';
    const stockTxt = out ? t('pd.outNow') : p.stock <= 3 ? t('pd.onlyLeft', { n: p.stock }) : t('pd.inStock');
    const specs = pdesc(p).split('\n').map((x) => x.trim()).filter(Boolean);
    const other = lang === 'en' ? p.name : p.name_en;
    const sale = p.old_price && p.old_price > p.price ? Math.round((1 - p.price / p.old_price) * 100) : 0;
    const freeTxt = s.free_over > 0 ? t('pd.perk.free', { n: fmt(s.free_over) }) : '';
    $('#crumbs').innerHTML = `<a href="./">${t('nav.home')}</a><span>/</span><a href="products.html">${t('nav.products')}</a><span>/</span><a href="products.html?category=${encodeURIComponent(p.category)}">${esc(cname(p.category))}</a>`;
    let qty = 1;
    box.innerHTML = `
      <div class="shot">${sale ? `<span class="tagline off">−${sale}%</span>` : ''}<img src="${esc(p.image)}" alt="${esc(pname(p))}"></div>
      <div>
        <div class="cat-name muted">${icon(p.category)} ${esc(cname(p.category))}</div>
        <h1>${esc(pname(p))}</h1>
        ${other ? `<div class="en">${esc(other)}</div>` : ''}
        <div class="price mt14"><b>${money(p.price)}</b>${sale ? `<s class="num">${fmt(p.old_price)}</s><span class="save">−${sale}%</span>` : ''}</div>
        <div class="stock ${stockCls}">${stockTxt}</div>
        <ul class="specs">${specs.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        <div class="buy-row">
          <div class="qty"><button type="button" id="dec" aria-label="${esc(t('cart.dec'))}">−</button><span id="qv" class="num">1</span><button type="button" id="inc" aria-label="${esc(t('cart.inc'))}">+</button></div>
          <button class="btn lg" id="add" ${out ? 'disabled' : ''}>🛒 ${t('p.add')}</button>
          <button class="btn ghost lg" id="now" ${out ? 'disabled' : ''}>${t('pd.buyNow')}</button>
        </div>
        <div class="perks">
          <div class="perk"><i>💳</i><span>${t('pd.perk.pay')}</span></div>
          <div class="perk"><i>🚚</i><span>${t('pd.perk.ship', { a: fmt(s.ship_a), b: fmt(s.ship_b) })}${freeTxt}</span></div>
          <div class="perk"><i>📦</i><span>${t('pd.perk.track')}</span></div>
          <div class="perk"><i>🏷️</i><span>${t('pd.perk.coupon')}</span></div>
        </div>
        <p class="note">${t('pd.note')}</p>
      </div>`;
    const max = Math.max(1, Math.min(10, p.stock));
    const inCart = () => Cart.get().find((i) => i.id === p.id)?.qty || 0;
    $('#inc').onclick = () => { qty = Math.min(max, qty + 1); $('#qv').textContent = qty; };
    $('#dec').onclick = () => { qty = Math.max(1, qty - 1); $('#qv').textContent = qty; };
    $('#add').onclick = () => { if (inCart() + qty > max) { toast(t('cart.maxReached', { n: max })); Cart.add(p.id, 0, max); return; } Cart.add(p.id, qty, max); toast(t('cart.added')); };
    $('#now').onclick = () => { Cart.add(p.id, Math.max(0, Math.min(qty, max - inCart())), max); go('cart.html'); };
    // منتجات مشابهة
    try {
      const rel = (await api('/api/products?category=' + encodeURIComponent(p.category))).products.filter((x) => x.id !== p.id).slice(0, 8);
      if (rel.length) { $('#related').hidden = false; $('#relList').innerHTML = rel.map(card).join(''); }
    } catch { /* ignore */ }
  },

  async cart() {
    const { products } = await api('/api/products');
    const byId = new Map(products.map((p) => [p.id, p]));
    const maxOf = (p) => Math.max(0, Math.min(10, p.stock));
    // نظّف السلة: شيل المنتجات المحذوفة، وقلّل الكميات الأكبر من المخزون
    let adjusted = false;
    let items = Cart.get().filter((i) => byId.has(i.id)).map((i) => {
      const m = maxOf(byId.get(i.id));
      if (m > 0 && i.qty > m) { adjusted = true; return { ...i, qty: m }; }
      return i;
    });
    if (items.length !== Cart.get().length) adjusted = true;
    Cart.set(items);
    if (adjusted) toast(t('cart.adjusted'));

    const s = config.settings, zoneA = new Set(config.zone_a);
    const gov = $('#gov');
    gov.innerHTML = `<option value="">${t('cart.chooseGov')}</option>` + config.governorates.map((g) => `<option value="${esc(g)}">${esc(I.gov(g))}</option>`).join('');
    if (me) { $('#cName').value = me.name; $('#cPhone').value = me.phone || ''; $('#cEmail').value = me.email; }

    // ----- الكوبون -----
    let coupon = null;                                  // { code, discount, free_shipping }
    const cInput = $('#cCoupon'), cBtn = $('#applyCoupon'), cMsg = $('#couponMsg');
    const showMsg = (text, ok) => { cMsg.textContent = text || ''; cMsg.className = 'msg ' + (ok ? 'ok' : 'err'); cMsg.hidden = !text; };
    const lockCoupon = (on) => { cInput.readOnly = on; cBtn.textContent = on ? t('cart.remove') : t('cart.apply'); };
    const inStock = () => Cart.get().filter((i) => byId.has(i.id) && maxOf(byId.get(i.id)) > 0);
    async function validateCoupon(code, quiet) {
      if (!code) { showMsg(t('cart.enterCoupon'), false); return; }
      cBtn.disabled = true;
      try {
        const r = await api('/api/coupons/validate', { method: 'POST', body: { coupon: code, items: inStock(), phone: $('#cPhone').value } });
        coupon = { code: r.code, discount: r.discount, free_shipping: r.free_shipping };
        cInput.value = r.code; lockCoupon(true);
        try { sessionStorage.setItem('xeno_coupon', r.code); } catch { /* ignore */ }
        showMsg(r.free_shipping ? t('cart.couponFree', { code: r.code }) : t('cart.couponOk', { code: r.code }), true);
      } catch (ex) {
        coupon = null; lockCoupon(false);
        try { sessionStorage.removeItem('xeno_coupon'); } catch { /* ignore */ }
        showMsg(ex.message, false);
      }
      cBtn.disabled = false; totals();
    }
    function removeCoupon() { coupon = null; cInput.value = ''; lockCoupon(false); showMsg('', true); try { sessionStorage.removeItem('xeno_coupon'); } catch { /* ignore */ } totals(); }
    cBtn.addEventListener('click', () => (coupon ? removeCoupon() : validateCoupon(cInput.value.trim(), false)));
    cInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (!coupon) validateCoupon(cInput.value.trim(), false); } });

    // ----- الأسطر والإجماليات -----
    function totals() {
      const list = inStock();
      const subtotal = list.reduce((n, i) => n + byId.get(i.id).price * i.qty, 0);
      let ship = null;
      if (gov.value) ship = s.free_over > 0 && subtotal >= s.free_over ? 0 : (zoneA.has(gov.value) ? s.ship_a : s.ship_b);
      const disc = coupon ? Math.min(coupon.discount, subtotal) : 0;
      if (coupon && coupon.free_shipping && ship !== null) ship = 0;
      $('#sumSub').innerHTML = money(subtotal);
      $('#discRow').hidden = !(disc > 0);
      $('#sumDisc').innerHTML = `− ${money(disc)}`;
      $('#sumShip').innerHTML = ship === null ? `<span class="muted">${t('cart.chooseGov')}</span>` : ship === 0 ? t('cart.free') : money(ship);
      $('#sumTotal').innerHTML = money(subtotal - disc + (ship || 0));
    }

    let couponTimer;
    function render() {
      items = Cart.get().filter((i) => byId.has(i.id));
      if (!items.length) {
        $('#cartBox').innerHTML = `<div class="empty">${t('cart.empty')}<br><a class="btn" href="products.html">${t('cart.browse')}</a></div>`;
        $('#checkout').hidden = true; return;
      }
      $('#checkout').hidden = false;
      const subNow = items.reduce((n, i) => (maxOf(byId.get(i.id)) > 0 ? n + byId.get(i.id).price * i.qty : n), 0);
      const fb = s.free_over > 0 ? `<div class="freebar">${subNow >= s.free_over ? '🎉 ' + t('cart.freeDone') : '🚚 ' + t('cart.freeLeft', { n: money(s.free_over - subNow) })}<div class="tr"><i data-w="${Math.min(100, Math.round((subNow / s.free_over) * 100))}"></i></div></div>` : '';
      $('#cartBox').innerHTML = '<div class="panel">' + fb + items.map((i) => {
        const p = byId.get(i.id), m = maxOf(p), out = m === 0;
        return `<div class="line ${out ? 'is-out' : ''}"><div class="shot"><img src="${esc(p.image)}" alt=""></div>
          <div><h4><a href="product.html?id=${p.id}">${esc(pname(p))}</a></h4><div class="muted">${money(p.price)}</div>
          ${out ? `<div class="stock out">${t('pd.outNow')}</div>` : i.qty >= m ? `<div class="stock low">${t('cart.maxReached', { n: m })}</div>` : ''}
          <button class="rm" type="button" data-rm="${p.id}">${t('cart.delete')}</button></div>
          ${out ? '' : `<div class="qty"><button type="button" data-q="${p.id}" data-d="-1" aria-label="${esc(t('cart.dec'))}">−</button><span class="num">${i.qty}</span><button type="button" data-q="${p.id}" data-d="1" aria-label="${esc(t('cart.inc'))}" ${i.qty >= m ? 'disabled' : ''}>+</button></div>`}</div>`;
      }).join('') + '</div>';
      const hasOut = items.some((i) => maxOf(byId.get(i.id)) === 0);
      $('#stockWarn').hidden = !hasOut; $('#stockWarn').textContent = hasOut ? t('cart.outWarn') : '';
      $('#placeBtn').disabled = hasOut || !config.payments.length;
      totals();
      if (coupon) { clearTimeout(couponTimer); couponTimer = setTimeout(() => validateCoupon(coupon.code, true), 250); }   // الخصم بيتحسب من جديد لما السلة تتغير
    }
    $('#cartBox').addEventListener('click', (e) => {
      const rm = e.target.closest('[data-rm]'), q = e.target.closest('[data-q]');
      if (rm) Cart.remove(Number(rm.dataset.rm));
      if (q) { const id = Number(q.dataset.q); const cur = Cart.get().find((i) => i.id === id); Cart.setQty(id, (cur?.qty || 1) + Number(q.dataset.d), maxOf(byId.get(id))); }
      render();
    });
    gov.addEventListener('change', totals);
    $('#payOpts').innerHTML = config.payments.length
      ? config.payments.map((p, i) => `<label class="payopt"><input type="radio" name="pay" value="${esc(p.id)}" ${i === 0 ? 'checked' : ''}><span>${esc(t('pm.' + p.id))}</span></label>`).join('')
      : `<div class="msg err">${t('cart.noPay')}</div>`;
    render();
    try { const saved = sessionStorage.getItem('xeno_coupon'); if (saved && items.length) { cInput.value = saved; await validateCoupon(saved, true); } } catch { /* ignore */ }

    $('#checkout').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = $('#placeBtn'), err = $('#orderErr');
      err.hidden = true; btn.disabled = true; btn.textContent = t('cart.sending');
      try {
        const r = await api('/api/orders', { method: 'POST', body: {
          name: $('#cName').value, phone: $('#cPhone').value, email: $('#cEmail').value, governorate: gov.value,
          address: $('#cAddr').value, notes: $('#cNotes').value, items: inStock().map(({ id, qty }) => ({ id, qty })),
          payment_method: $('input[name=pay]:checked')?.value, coupon: coupon ? coupon.code : undefined,
        } });
        sessionStorage.setItem('xeno_last', JSON.stringify({ n: r.number, p: $('#cPhone').value }));
        try { sessionStorage.removeItem('xeno_coupon'); } catch { /* ignore */ }
        Cart.clear();
        go('order-success.html?n=' + encodeURIComponent(r.number));
      } catch (ex) { err.textContent = ex.message; err.hidden = false; btn.disabled = false; btn.textContent = t('cart.place'); }
    });
  },

  async success() {
    const n = new URLSearchParams(location.search).get('n') || '';
    let o = null; try { o = JSON.parse(localStorage.getItem('xeno_demo_order') || 'null'); } catch { /* ignore */ }
    const box = $('#done');
    if (!o || o.number !== n) { location.replace('./'); return; }
    const demo = window.XENO_DEMO, text = demo.orderMessage(o), wa = demo.waNumber();
    const link = wa ? 'https://wa.me/' + wa + '?text=' + encodeURIComponent(text) : '';
    const lines = o.items.map((i) => `<div class="sum"><span>${esc(i.name)} × <span class="num">${i.qty}</span></span><span>${money(i.price * i.qty)}</span></div>`).join('');
    box.innerHTML = `<div class="success"><h1>${t('demo.title')}</h1><div class="code num">${esc(o.number)}</div><p class="muted">${t('demo.sub')}</p></div>
      <div class="panel pay">${lines}${o.discount > 0 ? `<div class="sum disc"><span>${t('cart.discount')} <span class="num">(${esc(o.coupon_code || '')})</span></span><span>− ${money(o.discount)}</span></div>` : ''}
      <div class="sum"><span class="muted">${t('cart.shipping')}</span><span>${o.shipping ? money(o.shipping) : t('cart.free')}</span></div>
      <div class="sum total"><span>${t('cart.total')}</span><span>${money(o.total)}</span></div>
      ${link ? `<a class="btn lg block mt14" href="${esc(link)}" target="_blank" rel="noopener">💬 ${t('demo.send')}</a>` : `<div class="msg err">${t('demo.nowa')}</div>`}
      <button class="btn ghost block mt14" id="copyOrder" type="button">${t('demo.copy')}</button>
      <p class="note">${t('demo.pay')}</p><p class="note">${t('demo.note')}</p></div>
      <p class="center mt14"><a class="btn ghost" href="products.html">${t('ok.keepShopping')}</a></p>`;
    $('#copyOrder').addEventListener('click', async () => { try { await navigator.clipboard.writeText(text); toast(t('pay.copied')); } catch { toast(t('pay.copyManual')); } });
  },

  login() {
    const tabs = $$('.tabs button');
    const show = (k) => { tabs.forEach((b) => b.classList.toggle('on', b.dataset.t === k)); $('#fLogin').hidden = k !== 'login'; $('#fReg').hidden = k !== 'reg'; };
    tabs.forEach((b) => b.addEventListener('click', () => show(b.dataset.t)));
    if (location.hash === '#register') show('reg');
    const bind = (form, path, errEl, fields) => form.addEventListener('submit', async (e) => {
      e.preventDefault(); errEl.hidden = true;
      const btn = $('button[type=submit]', form); btn.disabled = true;
      try { await api(path, { method: 'POST', body: Object.fromEntries(fields.map((f) => [f, $('[name=' + f + ']', form).value])) }); location.href = safeNext(); }
      catch (ex) { errEl.textContent = ex.message; errEl.hidden = false; btn.disabled = false; }
    });
    bind($('#fLogin'), '/api/auth/login', $('#errLogin'), ['email', 'password']);
    bind($('#fReg'), '/api/auth/register', $('#errReg'), ['name', 'email', 'phone', 'password']);
    if (me) location.replace('account.html');
  },

  async account() {
    if (!me) { location.replace('login.html?next=/account.html'); return; }
    $('#hello').textContent = t('acc.hello', { name: me.name });
    $('#meInfo').innerHTML = `${esc(me.email)} · <span class="num">${esc(me.phone || '')}</span>`;
    const { orders } = await api('/api/orders/mine');
    $('#orders').innerHTML = orders.length ? orders.map(orderHtml).join('') : `<div class="empty">${t('acc.none')}<br><a class="btn" href="products.html">${t('acc.start')}</a></div>`;
    $('#logout').addEventListener('click', async () => { await api('/api/auth/logout', { method: 'POST' }); location.href = '/'; });
  },

  track() {
    const n0 = new URLSearchParams(location.search).get('n'); if (n0) $('#tNum').value = n0;
    $('#trackForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = $('#trackErr'); err.hidden = true;
      const number = $('#tNum').value, phone = $('#tPhone').value;
      const draw = async () => {
        const { order } = await api('/api/orders/track', { method: 'POST', body: { number, phone } });
        const out = $('#trackOut'); out.innerHTML = orderHtml(order) + payBox(order);
        $('.btn.sm[href^="/track"]', out)?.closest('p')?.remove();
        bindPay(out, order, phone, draw);
      };
      try { await draw(); } catch (ex) { err.textContent = ex.message; err.hidden = false; $('#trackOut').innerHTML = ''; }
    });
  },
};

function initAssistant() {
  document.body.insertAdjacentHTML('beforeend', `<button class="ai-fab" id="aiFab" type="button">${t('ai.fab')}</button>
    <section class="ai-panel" id="aiPanel" hidden aria-label="${esc(t('ai.title'))}"><header><b>${t('ai.title')}</b><button type="button" id="aiClose" aria-label="${esc(t('ai.close'))}">×</button></header>
    <div class="ai-log" id="aiLog" aria-live="polite"></div>
    <form id="aiForm"><input id="aiIn" maxlength="400" placeholder="${esc(t('ai.ph'))}" autocomplete="off" aria-label="${esc(t('ai.ask'))}"><button class="btn sm" type="submit">${t('ai.send')}</button></form></section>`);
  const log = $('#aiLog'), history = [];
  const add = (role, text, prods = []) => {
    const d = document.createElement('div'); d.className = 'ai-msg ' + role; d.textContent = text;
    prods.forEach((p) => { d.insertAdjacentHTML('beforeend', `<a class="ai-p" href="product.html?id=${p.id}"><img src="${esc(p.image)}" alt=""><span>${esc(p.name)}<br><b class="num">${fmt(p.price)}</b> ${t('egp')}${p.stock <= 0 ? ' · ' + t('p.out') : ''}</span></a>`); });
    log.append(d); log.scrollTop = log.scrollHeight; return d;
  };
  add('bot', t('ai.hello'));
  const open = (v) => { $('#aiPanel').hidden = !v; $('#aiFab').hidden = v; if (v) $('#aiIn').focus(); };
  $('#aiFab').addEventListener('click', () => open(true)); $('#aiClose').addEventListener('click', () => open(false));
  $('#aiForm').addEventListener('submit', async (e) => {
    e.preventDefault(); const inp = $('#aiIn'); const text = inp.value.trim(); if (!text) return;
    inp.value = ''; add('user', text); history.push({ role: 'user', content: text });
    const typing = add('bot', '...'); inp.disabled = true;
    try {
      const r = await api('/api/assistant', { method: 'POST', body: { messages: history } });
      typing.remove(); add('bot', r.reply, r.products); history.push({ role: 'assistant', content: r.reply });
    } catch (ex) { typing.remove(); add('bot', ex.message); }
    inp.disabled = false; inp.focus();
  });
}

// الـ CSP بيمنع style="..." جوه الـ HTML، فالقيم الديناميكية بتتحط من هنا عن طريق CSSOM (مسموح)
function styleize() {
  $$('[data-i]:not([data-ok])').forEach((e) => { e.style.setProperty('--i', e.dataset.i); e.dataset.ok = 1; });
  $$('[data-bg]:not([data-ok])').forEach((e) => { e.style.setProperty('--s-bg', BG[e.dataset.bg]); e.dataset.ok = 1; });
  $$('[data-w]').forEach((e) => { e.style.width = e.dataset.w + '%'; });
}
new MutationObserver(() => requestAnimationFrame(styleize)).observe(document.documentElement, { childList: true, subtree: true });

// انتقالات بين الصفحات + ظهور العناصر تدريجياً أثناء التمرير (بتتعطل لو الجهاز طالب تقليل الحركة)
let io;
function reveal() {
  const els = $$('.rv:not(.in)');
  if (reduced || !('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('in')); return; }
  io = io || new IntersectionObserver((entries) => entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }), { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
  els.forEach((e) => io.observe(e));
}
function transitions() {
  document.body.classList.add('page-in');
  addEventListener('pageshow', (e) => { if (e.persisted) document.body.classList.remove('page-out'); });
  if (reduced) return;
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]');
    if (!a || e.defaultPrevented || a.target || a.hasAttribute('download') || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
    const u = new URL(a.href, location.href);
    if (u.origin !== location.origin || /^(mailto|tel):/.test(a.getAttribute('href')) || (u.pathname === location.pathname && u.search === location.search)) return;
    e.preventDefault(); go(a.href);
  });
}

(async () => {
  try { await shell(); initAssistant(); transitions(); await pages[document.body.dataset.page]?.(); reveal(); }
  catch (e) { console.error(e); const m = $('main'); if (m) m.innerHTML = `<div class="empty wrap">${t('err.load')}</div>`; }
})();
