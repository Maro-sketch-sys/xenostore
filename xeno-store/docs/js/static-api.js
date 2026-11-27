// النسخة التجريبية (GitHub Pages): مفيش سيرفر، فالملف ده بيرد على طلبات /api/* من بيانات المنتجات المحفوظة،
// والطلب بيتجهز كرسالة واتساب بدل ما يتسجل على سيرفر.
(function () {
  var D = window.XENO_DATA, S = window.XENO_SITE || {};
  var realFetch = window.fetch.bind(window);
  var ZONE_A = D.zone_a;
  var digits = function (t) { return String(t || '').replace(/[\u0660-\u0669]/g, function (d) { return d.charCodeAt(0) - 0x660; }); };
  var normPhone = function (s) { return digits(s).replace(/[\s\-()]/g, '').replace(/^(\+20|0020)/, '0'); };
  var json = function (status, data) { return Promise.resolve(new Response(JSON.stringify(data), { status: status, headers: { 'Content-Type': 'application/json' } })); };
  var langOf = function (init) { var h = (init && init.headers) || {}; return h['X-Lang'] === 'en' ? 'en' : 'ar'; };
  var Err = function (msg) { var e = new Error(msg); e.status = 400; return e; };
  var settings = function () {
    return { store_name: D.settings.store_name, phone: S.phone || D.settings.phone || '', whatsapp: S.whatsapp || D.settings.whatsapp || '', ship_a: +D.settings.ship_a, ship_b: +D.settings.ship_b, free_over: +D.settings.free_over, announcement: D.settings.announcement, announcement_en: D.settings.announcement_en };
  };
  var prod = function (id) { return D.products.find(function (p) { return p.id === id; }); };
  var pub = function (p) { return { id: p.id, name: p.name, name_en: p.name_en, category: p.category, price: p.price, old_price: p.old_price, stock: p.stock, image: p.image, description: p.description, description_en: p.description_en }; };
  var norm = function (t) { return digits(String(t).toLowerCase()).replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه'); };

  function list(u) {
    var q = (u.searchParams.get('q') || '').toLowerCase().trim().slice(0, 60), cat = u.searchParams.get('category') || '', sort = u.searchParams.get('sort');
    var out = D.products.filter(function (p) {
      if (cat && p.category !== cat) return false;
      var hay = [p.name, p.name_en, p.keywords, p.category, p.description, p.description_en].join(' ').toLowerCase();
      return q.split(/\s+/).filter(Boolean).slice(0, 5).every(function (w) { return hay.indexOf(w) > -1; });
    });
    if (sort === 'price_asc') out.sort(function (a, b) { return a.price - b.price; });
    else if (sort === 'price_desc') out.sort(function (a, b) { return b.price - a.price; });
    else out.sort(function (a, b) { return (b.stock > 0) - (a.stock > 0) || b.created_at - a.created_at || b.id - a.id; });
    return out.map(pub);
  }

  function subtotalOf(items) {
    var merged = {}, sum = 0;
    (Array.isArray(items) ? items : []).slice(0, 30).forEach(function (it) { var id = +it.id, q = +it.qty; if (id > 0 && q >= 1) merged[id] = Math.min(10, (merged[id] || 0) + q); });
    Object.keys(merged).forEach(function (id) { var p = prod(+id); if (p) sum += p.price * merged[id]; });
    return sum;
  }

  function coupon(code, subtotal, lang) {
    var m = function (ar, en) { return lang === 'en' ? en : ar; };
    code = String(code || '').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 20);
    if (!code) throw Err(m('اكتب كود الخصم', 'Enter a coupon code'));
    var c = (S.coupons || []).filter(function (x) { return x.code === code && x.active !== false; })[0];
    if (!c) throw Err(m('كود الخصم غير صحيح', 'Invalid coupon code'));
    if (c.min && subtotal < c.min) throw Err(m('الكود ده للطلبات من ' + c.min.toLocaleString('en-US') + ' ج.م فأكتر', 'This coupon needs an order of at least EGP ' + c.min.toLocaleString('en-US')));
    var d = 0;
    if (c.type === 'percent') { d = Math.floor(subtotal * c.value / 100); if (c.max > 0) d = Math.min(d, c.max); }
    else if (c.type === 'fixed') d = c.value;
    return { code: code, discount: Math.max(0, Math.min(d, subtotal)), free_shipping: c.type === 'free_shipping' };
  }

  function placeOrder(b, lang) {
    var m = function (ar, en) { return lang === 'en' ? en : ar; };
    var name = String(b.name || '').trim().slice(0, 80), phone = normPhone(b.phone), gov = String(b.governorate || ''), addr = String(b.address || '').trim().slice(0, 300);
    if (name.length < 3) throw Err(m('اكتب الاسم بالكامل', 'Please enter your full name'));
    if (!/^01[0125]\d{8}$/.test(phone)) throw Err(m('رقم الموبايل لازم يكون مصري صحيح (مثال 01012345678)', 'Please enter a valid Egyptian mobile number (e.g. 01012345678)'));
    if (D.governorates.indexOf(gov) < 0) throw Err(m('اختار المحافظة', 'Please choose your governorate'));
    if (addr.length < 10) throw Err(m('اكتب العنوان بالتفصيل (الشارع والمنطقة ورقم العمارة)', 'Please enter your full address (street, area, building number)'));
    var pay = (D.payments || []).filter(function (p) { return p.id === b.payment_method; })[0];
    if (!pay) throw Err(m('اختار طريقة دفع متاحة', 'Please choose an available payment method'));
    var merged = {};
    (Array.isArray(b.items) ? b.items : []).slice(0, 30).forEach(function (it) { var id = +it.id, q = +it.qty; if (id > 0 && q >= 1) merged[id] = Math.min(10, (merged[id] || 0) + q); });
    var ids = Object.keys(merged);
    if (!ids.length) throw Err(m('السلة فاضية', 'Your cart is empty'));
    var items = [], subtotal = 0;
    ids.forEach(function (id) {
      var p = prod(+id);
      if (!p) throw Err(m('منتج في السلة لم يعد متاحاً، حدّث السلة', 'A product in your cart is no longer available. Please refresh your cart'));
      if (merged[id] > p.stock) throw Err(m('الكمية المتاحة من "' + p.name + '" هي ' + p.stock + ' فقط', 'Only ' + p.stock + ' of "' + (p.name_en || p.name) + '" available'));
      items.push({ name: p.name, qty: merged[id], price: p.price }); subtotal += p.price * merged[id];
    });
    var s = settings(), shipping = (s.free_over > 0 && subtotal >= s.free_over) ? 0 : (ZONE_A.indexOf(gov) > -1 ? s.ship_a : s.ship_b);
    var discount = 0, code = null;
    if (b.coupon) { var c = coupon(b.coupon, subtotal, lang); discount = c.discount; code = c.code; if (c.free_shipping) shipping = 0; }
    var d = new Date(), pad = function (n) { return ('0' + n).slice(-2); };
    var number = 'XN-' + pad(d.getFullYear() % 100) + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + String(1000 + Math.floor(Math.random() * 9000));
    var order = { number: number, name: name, phone: phone, email: String(b.email || '').trim().slice(0, 120), governorate: gov, address: addr, notes: String(b.notes || '').trim().slice(0, 300),
      items: items, subtotal: subtotal, shipping: shipping, discount: discount, coupon_code: code, total: subtotal - discount + shipping, payment_method: pay.id, payment_label: pay.label, created_at: Date.now() };
    try { localStorage.setItem('xeno_demo_order', JSON.stringify(order)); } catch (e) { /* ignore */ }
    return { number: number, subtotal: subtotal, shipping: shipping, discount: discount, coupon_code: code, total: order.total, payment_method: pay.id };
  }

  // ---------- مساعد محلي ----------
  var STOP = ('عايز عاوز عايزه محتاج ممكن لو سمحت ازاي فين كام سعر اسعار عندكم عندك ايه إيه اي أي من في على علي الي اللي ده دي دا هو هي مع او أو بس تحت اقل أقل حوالي جنيه جنية لل ' +
    'i want need looking for a an the under below less than around about with me please budget egp pounds pound price cheap best good do you have any some show buy get').split(' ');
  function assistant(msgs, lang) {
    var en = lang === 'en', s = settings();
    var last = (Array.isArray(msgs) && msgs.length ? String(msgs[msgs.length - 1].content || '') : '').slice(0, 400);
    if (!last.trim()) return { reply: en ? 'Ask me about any product, payment or shipping.' : 'اسألني عن أي منتج أو عن الدفع والشحن.', products: [], mode: 'local' };
    var q = norm(last), free = s.free_over > 0;
    if (/(دفع|ادفع|فودافون|انستا|بايبال|تحويل|كاش|\bpay|payment|vodafone|instapay|paypal|transfer)/.test(q)) return { reply: en ? 'We accept Vodafone Cash, InstaPay and PayPal (prepaid transfer). After you place the order you send it on WhatsApp, we confirm it, you transfer the amount and send us the screenshot, then we ship.' : 'بنقبل فودافون كاش وإنستا باي وباي بال (تحويل مسبق). بعد ما تجهز الطلب بتبعته على واتساب ونأكده معاك، وتحوّل المبلغ وتبعتلنا سكرين شوت التحويل، وبعدها بنشحن.', products: [], mode: 'local' };
    if (/(كوبون|خصم|coupon|discount|promo|voucher)/.test(q)) return { reply: en ? 'If you have a discount coupon, type it in the "Coupon code" box in your cart before confirming the order.' : 'لو معاك كوبون خصم، اكتبه في خانة "كود الخصم" في السلة قبل ما تأكد الطلب.', products: [], mode: 'local' };
    if (/(شحن|توصيل|يوصل|توصل|ship|delivery|deliver)/.test(q)) return { reply: en ? 'Shipping: EGP ' + s.ship_a + ' for Cairo and Giza and EGP ' + s.ship_b + ' for other governorates' + (free ? ', free for orders over EGP ' + s.free_over : '') + '.' : 'الشحن: ' + s.ship_a + ' ج.م للقاهرة والجيزة و' + s.ship_b + ' ج.م لباقي المحافظات' + (free ? '، ومجاني للطلبات فوق ' + s.free_over + ' ج.م' : '') + '.', products: [], mode: 'local' };
    var bm = q.match(/(\d[\d,]{2,7})/), budget = bm ? Number(bm[1].replace(/,/g, '')) : null;
    var tokens = q.split(/[^\p{L}\p{N}]+/u).filter(function (t) { return t.length >= 2 && STOP.indexOf(t) < 0 && !/^\d+$/.test(t); });
    var scored = D.products.filter(function (p) { return p.stock > 0; }).map(function (p) {
      var hay = norm([p.name, p.name_en, p.category, p.description, p.description_en, p.keywords].join(' ')), sc = 0;
      tokens.forEach(function (t) { if (hay.indexOf(t) > -1) sc += 2; else if (t.length > 3 && hay.indexOf(t.slice(0, -1)) > -1) sc += 1; });
      if (budget && p.price <= budget) sc += 1;
      return { p: p, sc: sc };
    }).filter(function (x) { return x.sc > 0 && (!budget || x.p.price <= budget); }).sort(function (a, b) { return b.sc - a.sc || a.p.price - b.p.price; }).slice(0, 4);
    if (scored.length) return { reply: en ? 'Here are the best matches' + (budget ? ' within EGP ' + budget.toLocaleString('en-US') : '') + '. Tap any product to see the details and add it to your cart.' : 'دي أنسب اختيارات عندنا' + (budget ? ' في حدود ' + budget.toLocaleString('en-US') + ' ج.م' : '') + '. اضغط على أي منتج تشوف تفاصيله وتضيفه للسلة.',
      products: scored.map(function (x) { return { id: x.p.id, name: en && x.p.name_en ? x.p.name_en : x.p.name, price: x.p.price, stock: x.p.stock, image: x.p.image }; }), mode: 'local' };
    return { reply: en ? 'I could not find an exact match. Try typing the product name (for example: keyboard, monitor, headset) or your budget.' : 'ماقدرتش ألاقي حاجة مطابقة بالظبط. جرب تكتب اسم المنتج (مثلاً: كيبورد، شاشة، سماعة) أو ميزانيتك.', products: [], mode: 'local' };
  }

  // ---------- الراوتر ----------
  function route(u, init) {
    var path = u.pathname.replace(/^.*?(\/api\/)/, '/api/'), method = ((init && init.method) || 'GET').toUpperCase(), lang = langOf(init), body = {}, mm;
    try { body = init && init.body ? JSON.parse(init.body) : {}; } catch (e) { /* ignore */ }
    try {
      if (path === '/api/config') return json(200, { settings: settings(), categories: D.categories, governorates: D.governorates, zone_a: ZONE_A, payments: D.payments, assistant: true });
      if (path === '/api/auth/me') return json(200, { user: null });
      if (path === '/api/products') return json(200, { products: list(u) });
      if ((mm = path.match(/^\/api\/products\/(\d+)$/))) { var p = prod(+mm[1]); return p ? json(200, { product: pub(p) }) : json(404, { error: lang === 'en' ? 'Product not found' : 'المنتج غير موجود' }); }
      if (path === '/api/coupons/validate' && method === 'POST') { var sub = subtotalOf(body.items); if (sub <= 0) throw Err(lang === 'en' ? 'Your cart is empty' : 'السلة فاضية'); var c = coupon(body.coupon, sub, lang); return json(200, { code: c.code, type: 'x', discount: c.discount, free_shipping: c.free_shipping, subtotal: sub }); }
      if (path === '/api/orders' && method === 'POST') return json(201, placeOrder(body, lang));
      if (path === '/api/assistant' && method === 'POST') return json(200, assistant(body.messages, lang));
    } catch (e) { return json(e.status || 400, { error: e.message }); }
    return json(404, { error: lang === 'en' ? 'Not available in the demo version' : 'غير متاح في النسخة التجريبية' });
  }

  window.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : (input && input.url) || '';
    var u = new URL(url, location.href);
    if (u.origin === location.origin && /^\/api\//.test(u.pathname)) return route(u, init);
    return realFetch(input, init);
  };

  // رسالة الواتساب (بالعربي دايماً عشان صاحب المتجر)
  window.XENO_DEMO = {
    waNumber: function () { var n = String(S.whatsapp || D.settings.whatsapp || '').replace(/\D/g, ''); if (!n) return ''; return n.replace(/^00/, '').replace(/^0/, '20'); },
    orderMessage: function (o) {
      var L = ['طلب جديد من متجر ' + D.settings.store_name, 'رقم الطلب: ' + o.number, '', 'الاسم: ' + o.name, 'الموبايل: ' + o.phone, 'المحافظة: ' + o.governorate, 'العنوان: ' + o.address];
      if (o.notes) L.push('ملاحظات: ' + o.notes);
      L.push('', 'المنتجات:');
      o.items.forEach(function (i) { L.push('- ' + i.name + ' × ' + i.qty + ' = ' + (i.price * i.qty).toLocaleString('en-US') + ' ج.م'); });
      L.push('');
      if (o.discount > 0) L.push('الخصم (' + o.coupon_code + '): -' + o.discount.toLocaleString('en-US') + ' ج.م');
      L.push('الشحن: ' + (o.shipping ? o.shipping.toLocaleString('en-US') + ' ج.م' : 'مجاني'), 'الإجمالي: ' + o.total.toLocaleString('en-US') + ' ج.م', 'طريقة الدفع: ' + o.payment_label);
      return L.join('\n');
    },
  };
})();
