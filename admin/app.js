const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => new Intl.NumberFormat('en-US').format(n);
const egp = (n) => `<span class="num">${fmt(n)}</span> ج.م`;
const when = (t) => new Date(t).toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short' });
const PAYL = { vodafone_cash: 'فودافون كاش', instapay: 'إنستا باي', paypal: 'باي بال', cod: 'كاش (قديم)' };
const PAYST = { pending: 'في انتظار التحويل', submitted: 'بيانات تحويل تحتاج مراجعة', paid: 'تم الدفع', rejected: 'مرفوض' };
const STATUS = { new: 'جديد', confirmed: 'مؤكد', shipped: 'تم الشحن', delivered: 'تم التسليم', cancelled: 'ملغي' };

async function api(path, { method = 'GET', body, raw } = {}) {
  const headers = { 'X-Requested-With': 'xeno' };
  if (!raw) headers['Content-Type'] = 'application/json';
  const res = await fetch(path, { method, headers, body: raw ? body : body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  const d = await res.json().catch(() => ({}));
  if (res.status === 404 && path.startsWith('/api/admin/')) { location.reload(); throw new Error('انتهت الجلسة'); }
  if (!res.ok) throw new Error(d.error || 'حصل خطأ');
  return d;
}
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2200); }
const view = $('#view');
let categories = [];

const tabs = {
  async overview() {
    const s = await api('/api/admin/stats');
    view.innerHTML = `<h1>نظرة عامة</h1>
      <div class="stats">
        <div class="stat"><b>${s.new_orders}</b><span>طلبات جديدة تحتاج تأكيد</span></div>
        <div class="stat"><b>${s.today_orders}</b><span>طلبات اليوم</span></div>
        <div class="stat"><b>${egp(s.today_revenue)}</b><span>إجمالي طلبات اليوم</span></div>
        <div class="stat"><b>${egp(s.delivered_revenue)}</b><span>إجمالي الطلبات المسلّمة</span></div>
        <div class="stat"><b>${s.products}</b><span>منتجات</span></div>
        <div class="stat"><b>${s.customers}</b><span>عملاء مسجلين</span></div>
      </div>
      <h2>مخزون منخفض (3 أو أقل)</h2>
      <div class="tw"><table><tbody>${s.low_stock.length ? s.low_stock.map((p) => `<tr><td>${esc(p.name)}</td><td>${p.stock === 0 ? '<span class="pill cancelled">نفد</span>' : `باقي ${p.stock}`}</td></tr>`).join('') : '<tr><td class="muted">كل المنتجات مخزونها كويس</td></tr>'}</tbody></table></div>`;
  },

  async orders() {
    view.innerHTML = `<h1>الطلبات</h1>
      <div class="row"><select id="fs"><option value="">كل الحالات</option>${Object.entries(STATUS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
      <input id="fq" class="grow" placeholder="بحث برقم الطلب أو الموبايل أو الاسم"></div><div id="ol"></div>`;
    const load = async () => {
      const p = new URLSearchParams({ status: $('#fs').value, q: $('#fq').value.trim() });
      const { orders } = await api('/api/admin/orders?' + p);
      $('#ol').innerHTML = orders.length ? orders.map((o) => `
        <div class="order" data-id="${o.id}">
          <div class="top"><div><b class="num">${esc(o.number)}</b> <span class="muted small">${when(o.created_at)}</span></div>
          <div><select data-st>${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${o.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div></div>
          <div class="cols">
            <div><b>${esc(o.customer_name)}</b><br>
              <a class="num" href="tel:${esc(o.phone)}">${esc(o.phone)}</a> ·
              <a href="https://wa.me/${esc(o.phone.replace(/^0/, '20'))}" rel="noopener" target="_blank">واتساب</a><br>
              ${esc(o.governorate)} - ${esc(o.address)}
              ${o.notes ? `<br><span class="muted">ملاحظات: ${esc(o.notes)}</span>` : ''}</div>
            <div>${o.items.map((i) => `<div>${esc(i.name)} × <span class="num">${i.qty}</span> — ${egp(i.price * i.qty)}</div>`).join('')}
              ${o.discount > 0 ? `<div class="muted small">خصم كوبون <code>${esc(o.coupon_code || '')}</code>: − ${egp(o.discount)}</div>` : ''}
              <div class="muted small">شحن: ${o.shipping ? egp(o.shipping) : 'مجاني'}</div>
              <div><b>الإجمالي: ${egp(o.total)}</b></div></div>
          </div>
          <div class="payrow"><span>الدفع: <b>${esc(PAYL[o.payment_method] || o.payment_method)}</b> <span class="pill pay-${esc(o.payment_status)}">${PAYST[o.payment_status] || ''}</span></span>
            ${o.payment_ref ? `<span>رقم العملية: <code>${esc(o.payment_ref)}</code></span>` : ''}
            ${o.payment_proof ? `<a href="/api/admin/proofs/${esc(o.payment_proof)}" target="_blank" rel="noopener"><img class="thumb" src="/api/admin/proofs/${esc(o.payment_proof)}" alt="إيصال التحويل"></a>` : ''}
            ${o.status !== 'cancelled' && o.payment_status !== 'paid' ? `<button class="btn sm" data-pay="paid" type="button">تأكيد استلام الدفع (${egp(o.total)})</button><button class="btn red sm" data-pay="rejected" type="button">رفض</button>` : ''}</div></div>`).join('') : '<div class="panel muted">مفيش طلبات.</div>';
    };
    $('#fs').onchange = load; let t; $('#fq').oninput = () => { clearTimeout(t); t = setTimeout(load, 300); };
    $('#ol').addEventListener('click', async (e) => {
      const b = e.target.closest('[data-pay]'); if (!b) return;
      if (b.dataset.pay === 'paid' && !confirm('اتأكدت إن الفلوس وصلت فعلاً على الرقم/الحساب؟')) return;
      try { await api('/api/admin/orders/' + b.closest('.order').dataset.id + '/payment', { method: 'PUT', body: { payment_status: b.dataset.pay } }); toast('تم تحديث حالة الدفع'); load(); }
      catch (ex) { toast(ex.message); }
    });
    $('#ol').addEventListener('change', async (e) => {
      const sel = e.target.closest('[data-st]'); if (!sel) return;
      const id = sel.closest('.order').dataset.id;
      try { await api('/api/admin/orders/' + id, { method: 'PUT', body: { status: sel.value } }); toast('تم تحديث حالة الطلب'); }
      catch (ex) { toast(ex.message); load(); }
    });
    await load();
  },

  async products() {
    const { products, categories: cats } = await api('/api/admin/products');
    categories = [...new Set([...cats, ...products.map((p) => p.category)])];
    view.innerHTML = `<h1>المنتجات</h1><div class="row"><button class="btn" id="addP" type="button">+ إضافة منتج</button>
      <span class="muted small">الأسعار بالجنيه. عمود "مصدر السعر" بيوضح لو السعر محتاج مراجعتك.</span></div>
      <div class="tw"><table><thead><tr><th></th><th>المنتج</th><th>القسم</th><th>السعر</th><th>المخزون</th><th>الحالة</th><th>مصدر السعر</th><th></th></tr></thead><tbody>
      ${products.map((p) => `<tr><td><img class="thumb" src="${esc(p.image)}" alt=""></td><td>${esc(p.name)}</td><td>${esc(p.category)}</td>
        <td>${egp(p.price)}</td><td>${p.stock}</td><td><span class="pill ${p.active ? 'on' : 'off'}">${p.active ? 'ظاهر' : 'مخفي'}</span></td>
        <td class="small ${p.price_note.startsWith('تقدير') ? '' : 'muted'}">${esc(p.price_note)}</td>
        <td><button class="btn ghost sm" data-edit="${p.id}" type="button">تعديل</button></td></tr>`).join('')}</tbody></table></div>`;
    const byId = new Map(products.map((p) => [p.id, p]));
    $('#addP').onclick = () => productForm(null);
    view.onclick = (e) => { const b = e.target.closest('[data-edit]'); if (b) productForm(byId.get(Number(b.dataset.edit))); };
  },

  async pricing() {
    const d = await api('/api/admin/pricing');
    const S = d.settings;
    const last = S.price_last_refresh ? when(S.price_last_refresh) : 'لسه محصلش';
    const rows = d.products.map((p) => {
      const flag = p.below_floor ? '<span class="pill off">تحت الحد الأدنى</span>' : p.needs_review ? '<span class="pill new">يحتاج مراجعة</span>' : '';
      const mk = p.market_checked_at ? `<div class="muted small">${esc(p.market_note || '')} · ${when(p.market_checked_at)}</div>` : '';
      return `<tr data-id="${p.id}"><td><div class="row nm nw"><img class="thumb" src="${esc(p.image)}" alt=""><div><b>${esc(p.name)}</b>${p.active ? '' : ' <span class="pill off">مخفي</span>'}<div>${flag}</div></div></div></td>
        <td>${egp(p.price)}${p.profit_pct === null ? '' : `<div class="muted small">ربح ${egp(p.profit)} (${p.profit_pct}%)</div>`}</td>
        <td><input class="c w110" type="number" min="0" value="${p.cost_price || ''}" placeholder="التكلفة"></td>
        <td><input class="m w100" type="number" min="0" max="300" value="${p.margin_pct || ''}" placeholder="${p.margin}% (افتراضي)"></td>
        <td><input class="k w120" type="number" min="0" value="${p.market_price || ''}" placeholder="سعر السوق">${mk}</td>
        <td>${p.suggested ? `<b>${egp(p.suggested)}</b>${p.suggested !== p.price ? `<div class="muted small">${p.diff_pct > 0 ? '+' : ''}${p.diff_pct}%</div>` : '<div class="muted small">نفس السعر</div>'}` : '<span class="muted">—</span>'}${p.floor ? `<div class="muted small">أقل سعر: ${egp(p.floor)}</div>` : ''}</td>
        <td><label class="nm"><input class="a" type="checkbox" ${p.auto_price ? 'checked' : ''}> تلقائي</label></td>
        <td><button class="btn ghost sm sv" type="button">حفظ</button> ${p.suggested && p.suggested !== p.price ? '<button class="btn sm ap" type="button">طبّق المقترح</button>' : ''}</td></tr>`;
    }).join('');
    view.innerHTML = `<h1>التسعير والهامش</h1>
      <div class="panel"><p class="muted small">السعر المقترح = الأعلى بين <b>سعر السوق</b> و<b>التكلفة + هامش الربح</b>، فمفيش بيع بأقل من التكلفة + الهامش. المنتجات المفعّل عليها "تلقائي" بتتحدث لوحدها بس لو التغيير في حدود النسبة المسموحة، وأي تغيير أكبر بيستنى موافقتك.</p>
        <form id="pf" class="grid3">
          <div><label>هامش الربح الافتراضي %</label><input name="default_margin" type="number" min="0" max="300" value="${S.default_margin}"></div>
          <div><label>تقريب السعر لأقرب (ج.م)</label><input name="price_rounding" type="number" min="1" max="1000" value="${S.price_rounding}"></div>
          <div><label>أقصى تغيير تلقائي %</label><input name="max_auto_change" type="number" min="0" max="300" value="${S.max_auto_change}"></div>
          <div><label>تحديث أسعار السوق بالـ AI كل (ساعة) — 0 = يدوي</label><input name="price_refresh_hours" type="number" min="0" max="720" value="${S.price_refresh_hours}" ${d.ai ? '' : 'disabled'}></div>
        </form>
        <div class="row mt12"><button class="btn" id="psave" type="button">حفظ الإعدادات</button>
          <button class="btn ghost" id="pai" type="button" ${d.ai ? '' : 'disabled'}>تحديث أسعار السوق الآن (AI)</button>
          <button class="btn ghost" id="pall" type="button">طبّق كل المقترحات</button>
          <span class="muted small">${d.ai ? `آخر تحديث بالـ AI: ${last}` : 'تحديث السوق بالـ AI يحتاج ANTHROPIC_API_KEY (اختياري). تقدر تكتب سعر السوق بإيدك.'}</span></div>
        <div class="msg ok" id="pm" hidden></div></div>
      <div class="tw"><table><thead><tr><th>المنتج</th><th>السعر الحالي</th><th>التكلفة</th><th>الهامش %</th><th>سعر السوق</th><th>المقترح</th><th></th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
      <h2>آخر تغييرات الأسعار</h2><div class="tw"><table><tbody>${d.history.length ? d.history.map((h) => `<tr><td>${esc(h.name || '—')}</td><td>${egp(h.old_price)} ← ${egp(h.new_price)}</td><td>${{ auto: 'تلقائي', manual: 'يدوي' }[h.reason] || esc(h.reason)}</td><td class="muted small">${when(h.created_at)}</td></tr>`).join('') : '<tr><td class="muted">لسه مفيش تغييرات.</td></tr>'}</tbody></table></div>`;
    const msg = (t, ok = true) => { const m = $('#pm'); m.textContent = t; m.className = 'msg ' + (ok ? 'ok' : 'err'); m.hidden = false; };
    $('#psave').onclick = async () => {
      try { await api('/api/admin/settings', { method: 'PUT', body: Object.fromEntries(new FormData($('#pf'))) }); toast('تم الحفظ'); tabs.pricing(); } catch (ex) { msg(ex.message, false); }
    };
    $('#pall').onclick = async () => {
      if (!confirm('هتتغير أسعار كل المنتجات اللي ليها سعر مقترح. متأكد؟')) return;
      try { const r = await api('/api/admin/pricing/apply', { method: 'POST', body: {} }); toast(`اتغير سعر ${r.changed} منتج`); tabs.pricing(); } catch (ex) { msg(ex.message, false); }
    };
    $('#pai').onclick = async () => {
      $('#pai').disabled = true; msg('جاري البحث عن الأسعار... ممكن ياخد دقايق.');
      try { const r = await api('/api/admin/pricing/refresh', { method: 'POST', body: {} }); toast(`تم: ${r.ok} منتج، تعذّر: ${r.failed}`); tabs.pricing(); } catch (ex) { msg(ex.message, false); $('#pai').disabled = false; }
    };
    $('tbody', view).addEventListener('click', async (e) => {
      const tr = e.target.closest('tr[data-id]'); if (!tr) return;
      const id = tr.dataset.id;
      const save = () => api('/api/admin/pricing/' + id, { method: 'PUT', body: { cost_price: $('.c', tr).value, margin_pct: $('.m', tr).value, market_price: $('.k', tr).value, auto_price: $('.a', tr).checked } });
      try {
        if (e.target.closest('.sv')) { await save(); toast('تم الحفظ'); tabs.pricing(); }
        if (e.target.closest('.ap')) { await save(); const r = await api('/api/admin/pricing/apply', { method: 'POST', body: { ids: [Number(id)] } }); toast(r.changed ? 'تم تغيير السعر' : 'السعر زي ما هو'); tabs.pricing(); }
      } catch (ex) { toast(ex.message); }
    });
  },

  async coupons() {
    const { coupons } = await api('/api/admin/coupons');
    const TYPE = { percent: 'نسبة %', fixed: 'مبلغ ثابت', free_shipping: 'شحن مجاني' };
    const day = (t) => (t ? new Date(t).toLocaleDateString('ar-EG') : '—');
    const valueOf = (c) => (c.type === 'percent' ? `<span class="num">${c.value}%</span>${c.max_discount ? ` <span class="muted small">(حتى ${egp(c.max_discount)})</span>` : ''}` : c.type === 'fixed' ? egp(c.value) : 'شحن مجاني');
    const state = (c) => {
      const now = Date.now();
      if (!c.active) return '<span class="pill off">متوقف</span>';
      if (c.expires_at && now > c.expires_at) return '<span class="pill off">منتهي</span>';
      if (c.starts_at && now < c.starts_at) return '<span class="pill new">لسه مبدأش</span>';
      if (c.usage_limit && c.used >= c.usage_limit) return '<span class="pill off">استُهلك</span>';
      return '<span class="pill on">شغال</span>';
    };
    view.innerHTML = `<h1>كوبونات الخصم</h1><div class="row"><button class="btn" id="addC" type="button">+ كوبون جديد</button>
      <span class="muted small">الخصم بيتحسب على سعر المنتجات (من غير الشحن). العميل بيكتب الكود في السلة.</span></div>
      <div class="tw"><table><thead><tr><th>الكود</th><th>النوع</th><th>القيمة</th><th>الحد الأدنى</th><th>الاستخدام</th><th>من</th><th>إلى</th><th>الحالة</th><th></th></tr></thead><tbody>
      ${coupons.length ? coupons.map((c) => `<tr><td><code>${esc(c.code)}</code>${c.note ? `<div class="muted small">${esc(c.note)}</div>` : ''}</td><td>${TYPE[c.type]}</td><td>${valueOf(c)}</td>
        <td>${c.min_subtotal ? egp(c.min_subtotal) : '—'}</td><td><span class="num">${c.used}${c.usage_limit ? ' / ' + c.usage_limit : ''}</span>${c.per_phone_limit ? `<div class="muted small">${c.per_phone_limit} لكل رقم</div>` : ''}</td>
        <td class="small">${day(c.starts_at)}</td><td class="small">${day(c.expires_at)}</td><td>${state(c)}</td>
        <td><button class="btn ghost sm" data-ec="${c.id}" type="button">تعديل</button></td></tr>`).join('') : '<tr><td class="muted" colspan="9">لسه مفيش كوبونات.</td></tr>'}</tbody></table></div>`;
    const byId = new Map(coupons.map((c) => [c.id, c]));
    $('#addC').onclick = () => couponForm(null);
    view.onclick = (e) => { const b = e.target.closest('[data-ec]'); if (b) couponForm(byId.get(Number(b.dataset.ec))); };
  },

  async customers() {
    const { customers } = await api('/api/admin/customers');
    view.innerHTML = `<h1>العملاء</h1><div class="tw"><table><thead><tr><th>الاسم</th><th>الإيميل</th><th>الموبايل</th><th>الطلبات</th><th>تاريخ التسجيل</th></tr></thead><tbody>
      ${customers.length ? customers.map((c) => `<tr><td>${esc(c.name)}</td><td>${esc(c.email)}</td><td class="num">${esc(c.phone || '')}</td><td>${c.orders}</td><td>${when(c.created_at)}</td></tr>`).join('') : '<tr><td class="muted">لسه مفيش عملاء مسجلين</td></tr>'}</tbody></table></div>`;
  },

  async settings() {
    const { settings: s } = await api('/api/admin/settings');
    view.innerHTML = `<h1>الإعدادات</h1><form class="panel" id="sf">
      <div class="grid2"><div><label>اسم المتجر</label><input name="store_name" value="${esc(s.store_name)}" maxlength="40"></div>
      <div><label>رسالة الشريط العلوي</label><input name="announcement" value="${esc(s.announcement)}" maxlength="120"></div>
      <div><label>رسالة الشريط العلوي (English)</label><input name="announcement_en" value="${esc(s.announcement_en)}" maxlength="120" dir="ltr"></div>
      <div><label>رقم التليفون (يظهر في الفوتر)</label><input name="phone" value="${esc(s.phone)}" inputmode="numeric"></div>
      <div><label>رقم واتساب</label><input name="whatsapp" value="${esc(s.whatsapp)}" inputmode="numeric" placeholder="01012345678"></div></div>
      <h2>الدفع</h2>
      <div class="grid2"><div><label>أرقام فودافون كاش (افصل بفاصلة، كل رقم 11 رقم يبدأ بـ 010)</label><input name="pay_vodafone" value="${esc(s.pay_vodafone)}" inputmode="numeric"></div>
      <div><label>إنستا باي (رقم موبايل أو اسم@instapay، افصل بفاصلة)</label><input name="pay_instapay" value="${esc(s.pay_instapay)}"></div>
      <div><label>باي بال (إيميل الحساب أو رابط paypal.me) — فاضي = غير مفعّل</label><input name="pay_paypal" value="${esc(s.pay_paypal)}"></div>
      <div><label>سعر الدولار بالجنيه (لحساب مبلغ باي بال، حدّثه دايماً)</label><input name="usd_rate" type="number" step="0.01" min="1" value="${esc(s.usd_rate)}"></div>
      <div><label>اسم صاحب الحساب (اختياري)</label><input name="pay_holder" value="${esc(s.pay_holder)}" maxlength="60"></div>
      <div><label>إلغاء الطلب غير المدفوع تلقائياً بعد (ساعات، 0 = لا يلغي)</label><input name="pay_window_hours" type="number" min="0" value="${esc(s.pay_window_hours)}"></div></div>
      <h2>الشحن (ج.م)</h2>
      <div class="grid3"><div><label>القاهرة والجيزة</label><input name="ship_a" type="number" min="0" value="${esc(s.ship_a)}"></div>
      <div><label>باقي المحافظات</label><input name="ship_b" type="number" min="0" value="${esc(s.ship_b)}"></div>
      <div><label>شحن مجاني للطلبات فوق (0 = غير مفعّل)</label><input name="free_over" type="number" min="0" value="${esc(s.free_over)}"></div></div>
      <div class="msg err" id="se" hidden></div><div class="row"><button class="btn" type="submit">حفظ</button></div>
      <p class="muted small">أسعار الشحن الافتراضية مجرد أرقام مبدئية، ظبطها حسب شركة الشحن اللي هتتعامل معاها.</p></form>`;
    $('#sf').onsubmit = async (e) => {
      e.preventDefault(); $('#se').hidden = true;
      try { await api('/api/admin/settings', { method: 'PUT', body: Object.fromEntries(new FormData(e.target)) }); toast('تم الحفظ'); }
      catch (ex) { $('#se').textContent = ex.message; $('#se').hidden = false; }
    };
  },

  async security() {
    const me = await api('/api/admin/me');
    const { log } = await api('/api/admin/audit');
    view.innerHTML = `<h1>الأمان</h1>
      <div class="panel"><b>الدخول بخطوتين (2FA)</b>: ${me.totp_enabled ? '<span class="pill on">مفعّل</span>' : '<span class="pill off">غير مفعّل - فعّله</span>'}
        <div id="tfa"></div></div>
      <form class="panel" id="pf"><b>تغيير كلمة المرور</b>
        <div class="grid2"><div><label>الحالية</label><input name="current" type="password" autocomplete="current-password" required></div>
        <div><label>الجديدة (12 حرف على الأقل، حروف وأرقام)</label><input name="next" type="password" autocomplete="new-password" required></div></div>
        <div class="msg" id="pm" hidden></div><div class="row"><button class="btn" type="submit">تغيير</button></div></form>
      <div class="panel"><b>رابط لوحة التحكم السري</b><p class="muted small">متشاركش الرابط ده مع حد. محفوظ في <code>data/admin-path.txt</code> على السيرفر.</p><code>${esc(location.pathname)}</code></div>
      <h2>سجل النشاط</h2><div class="tw"><table><tbody>${log.map((l) => `<tr><td class="small">${when(l.created_at)}</td><td>${esc(l.action)}</td><td class="small muted">${esc(l.detail || '')}</td><td class="small num muted">${esc(l.ip || '')}</td></tr>`).join('')}</tbody></table></div>`;
    const tfa = $('#tfa');
    if (!me.totp_enabled) {
      tfa.innerHTML = '<div class="row"><button class="btn sm" id="t1" type="button">تفعيل</button></div>';
      $('#t1').onclick = async () => {
        const r = await api('/api/admin/2fa/setup', { method: 'POST' });
        tfa.innerHTML = `<p class="small">1) افتح Google Authenticator أو Authy واختار إضافة حساب بمفتاح يدوي.<br>2) اكتب المفتاح ده: <code>${esc(r.secret)}</code><br>3) اكتب الكود المكوّن من 6 أرقام هنا:</p>
          <div class="row"><input id="tc" inputmode="numeric" maxlength="6" placeholder="123456"><button class="btn sm" id="t2" type="button">تأكيد</button></div><div class="msg err" id="te" hidden></div>`;
        $('#t2').onclick = async () => { try { await api('/api/admin/2fa/enable', { method: 'POST', body: { code: $('#tc').value } }); toast('تم تفعيل الدخول بخطوتين'); tabs.security(); } catch (ex) { $('#te').textContent = ex.message; $('#te').hidden = false; } };
      };
    } else {
      tfa.innerHTML = '<div class="row"><button class="btn red sm" id="t3" type="button">إيقاف</button></div>';
      $('#t3').onclick = async () => {
        const password = prompt('اكتب كلمة المرور'); if (!password) return;
        const code = prompt('اكتب كود التحقق الحالي'); if (!code) return;
        try { await api('/api/admin/2fa/disable', { method: 'POST', body: { password, code } }); toast('تم الإيقاف'); tabs.security(); } catch (ex) { toast(ex.message); }
      };
    }
    $('#pf').onsubmit = async (e) => {
      e.preventDefault(); const m = $('#pm'); const f = new FormData(e.target);
      try { await api('/api/admin/password', { method: 'POST', body: { current: f.get('current'), next: f.get('next') } }); m.className = 'msg ok'; m.textContent = 'تم تغيير كلمة المرور'; e.target.reset(); }
      catch (ex) { m.className = 'msg err'; m.textContent = ex.message; }
      m.hidden = false;
    };
  },
};

function couponForm(c) {
  const d = $('#dlg'), f = $('#pform');
  const v = c || { code: '', type: 'percent', value: 10, min_subtotal: 0, max_discount: 0, usage_limit: 0, per_phone_limit: 1, starts_at: null, expires_at: null, active: 1, note: '' };
  const iso = (t) => (t ? new Date(t - new Date(t).getTimezoneOffset() * 60000).toISOString().slice(0, 10) : '');
  f.innerHTML = `<h2>${c ? 'تعديل كوبون' : 'كوبون جديد'}</h2>
    <label>الكود (حروف إنجليزي وأرقام، 3 إلى 20)</label><input name="code" value="${esc(v.code)}" required maxlength="20" dir="ltr" class="up">
    <div class="grid2"><div><label>نوع الخصم</label><select name="type"><option value="percent">نسبة مئوية %</option><option value="fixed">مبلغ ثابت (ج.م)</option><option value="free_shipping">شحن مجاني</option></select></div>
    <div id="vbox"><label id="vlabel">القيمة</label><input name="value" type="number" min="1" value="${esc(v.value)}"></div>
    <div id="mbox"><label>أقصى خصم (ج.م) — 0 = بدون سقف</label><input name="max_discount" type="number" min="0" value="${esc(v.max_discount)}"></div>
    <div><label>أقل قيمة للطلب (ج.م)</label><input name="min_subtotal" type="number" min="0" value="${esc(v.min_subtotal)}"></div>
    <div><label>إجمالي مرات الاستخدام — 0 = بلا حد</label><input name="usage_limit" type="number" min="0" value="${esc(v.usage_limit)}"></div>
    <div><label>لكل رقم موبايل — 0 = بلا حد</label><input name="per_phone_limit" type="number" min="0" value="${esc(v.per_phone_limit)}"></div>
    <div><label>يبدأ من (اختياري)</label><input name="starts_at" type="date" value="${iso(v.starts_at)}"></div>
    <div><label>ينتهي في (اختياري)</label><input name="expires_at" type="date" value="${iso(v.expires_at)}"></div></div>
    <label>ملاحظة (للأدمن فقط)</label><input name="note" value="${esc(v.note)}" maxlength="120">
    <label><input type="checkbox" name="active" ${v.active ? 'checked' : ''}> شغّال</label>
    <div class="msg err" id="ce" hidden></div>
    <div class="row"><button class="btn" type="submit">حفظ</button><button class="btn ghost" type="button" id="cx">إلغاء</button>${c ? '<button class="btn red" type="button" id="delc">حذف</button>' : ''}</div>`;
  const typeSel = f.type; typeSel.value = v.type;
  const sync = () => {
    const t = typeSel.value;
    $('#vbox').hidden = t === 'free_shipping'; $('#mbox').hidden = t !== 'percent';
    $('#vlabel').textContent = t === 'percent' ? 'نسبة الخصم % (1 إلى 90)' : 'قيمة الخصم (ج.م)';
  };
  typeSel.onchange = sync; sync();
  $('#cx').onclick = () => d.close();
  f.onsubmit = async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(f)); fd.active = f.active.checked ? 1 : 0;
    try {
      await api(c ? '/api/admin/coupons/' + c.id : '/api/admin/coupons', { method: c ? 'PUT' : 'POST', body: fd });
      d.close(); toast('تم الحفظ'); tabs.coupons();
    } catch (ex) { $('#ce').textContent = ex.message; $('#ce').hidden = false; }
  };
  if (c) $('#delc').onclick = async () => { if (!confirm('متأكد من حذف الكوبون؟ (ممكن توقفه بدل الحذف)')) return; await api('/api/admin/coupons/' + c.id, { method: 'DELETE' }); d.close(); toast('تم الحذف'); tabs.coupons(); };
  d.showModal();
}

function productForm(p) {
  const d = $('#dlg'), f = $('#pform'); const v = p || { name: '', name_en: '', category: categories[0] || '', price: '', old_price: '', stock: 0, image: '', description: '', description_en: '', keywords: '', price_note: '', active: 1 };
  f.innerHTML = `<h2>${p ? 'تعديل منتج' : 'إضافة منتج'}</h2>
    <label>اسم المنتج (عربي)</label><input name="name" value="${esc(v.name)}" required maxlength="120">
    <label>الاسم بالإنجليزي (اختياري)</label><input name="name_en" value="${esc(v.name_en)}" maxlength="120">
    <div class="grid2"><div><label>القسم</label><input name="category" list="cl" value="${esc(v.category)}" required maxlength="40"><datalist id="cl">${categories.map((c) => `<option value="${esc(c)}">`).join('')}</datalist></div>
    <div><label>المخزون</label><input name="stock" type="number" min="0" value="${esc(v.stock)}" required></div>
    <div><label>السعر (ج.م)</label><input name="price" type="number" min="1" value="${esc(v.price)}" required></div>
    <div><label>السعر قبل الخصم (اختياري)</label><input name="old_price" type="number" min="1" value="${esc(v.old_price ?? '')}"></div></div>
    <label>الصورة</label><div class="row"><img class="thumb" id="pv" src="${esc(v.image)}" alt=""><input type="file" id="pfile" accept="image/jpeg,image/png,image/webp"></div><input type="hidden" name="image" value="${esc(v.image)}">
    <label>المواصفات (كل سطر نقطة)</label><textarea name="description" rows="5" maxlength="4000">${esc(v.description)}</textarea>
    <label>المواصفات بالإنجليزي (تظهر لما الزائر يختار English، كل سطر نقطة)</label><textarea name="description_en" rows="4" maxlength="4000" dir="ltr">${esc(v.description_en || '')}</textarea>
    <label>كلمات بحث (عربي وإنجليزي)</label><input name="keywords" value="${esc(v.keywords)}" maxlength="500">
    <label>ملاحظة السعر (للأدمن فقط)</label><input name="price_note" value="${esc(v.price_note)}" maxlength="200">
    <label><input type="checkbox" name="active" ${v.active ? 'checked' : ''}> ظاهر في المتجر</label>
    <div class="msg err" id="pe" hidden></div>
    <div class="row"><button class="btn" type="submit">حفظ</button><button class="btn ghost" type="button" id="cx">إلغاء</button>${p ? '<button class="btn red" type="button" id="del">حذف</button>' : ''}</div>`;
  $('#cx').onclick = () => d.close();
  $("#pfile").onchange = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    if (file.size > 3 * 1024 * 1024) { toast('الصورة أكبر من 3MB'); return; }
    try { const r = await api('/api/admin/upload', { method: 'POST', raw: true, body: file }); f.image.value = r.path; $('#pv').src = r.path; toast('تم رفع الصورة'); } catch (ex) { toast(ex.message); }
  };
  f.onsubmit = async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(f)); fd.active = f.active.checked ? 1 : 0;
    try {
      await api(p ? '/api/admin/products/' + p.id : '/api/admin/products', { method: p ? 'PUT' : 'POST', body: fd });
      d.close(); toast('تم الحفظ'); tabs.products();
    } catch (ex) { $('#pe').textContent = ex.message; $('#pe').hidden = false; }
  };
  if (p) $('#del').onclick = async () => { if (!confirm('متأكد من حذف المنتج؟ (ممكن تخفيه بدل الحذف)')) return; await api('/api/admin/products/' + p.id, { method: 'DELETE' }); d.close(); toast('تم الحذف'); tabs.products(); };
  d.showModal();
}

$('#tabs').addEventListener('click', (e) => {
  const b = e.target.closest('[data-t]'); if (!b) return;
  $$('#tabs button').forEach((x) => x.classList.toggle('on', x === b));
  view.onclick = null;
  tabs[b.dataset.t]().catch((ex) => { view.innerHTML = `<div class="panel">${esc(ex.message)}</div>`; });
});
$('#out').addEventListener('click', async () => { await api('/api/admin/logout', { method: 'POST' }).catch(() => {}); location.reload(); });
tabs.overview();
