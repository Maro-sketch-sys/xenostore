// نظام اللغات (عربي / English). بيتحمّل في <head> قبل أي سكربت تاني عشان يظبط اتجاه الصفحة بدري.
// عشان تضيف لغة جديدة: انسخ كائن EN، ترجم القيم، وضيفه في LANGS تحت.
(function () {
  var AR = {
    'egp': 'ج.م', 'lang.switch': 'تغيير اللغة', 'err.generic': 'حصل خطأ، حاول تاني', 'err.load': 'حصل خطأ في تحميل الصفحة، حدّث الصفحة وجرب تاني.',
    'nav.main': 'القائمة الرئيسية', 'nav.home': 'الرئيسية', 'nav.products': 'المنتجات', 'nav.track': 'تتبع طلبك',
    'hdr.login': 'دخول / تسجيل', 'hdr.cart': 'السلة', 'hdr.menu': 'القائمة',
    'ft.whatsapp': 'واتساب', 'ft.phone': 'تليفون', 'ft.rights': 'جميع الحقوق محفوظة.',
    'p.out': 'نفد', 'p.left': 'متبقي {n}', 'p.unavailable': 'غير متوفر', 'p.add': 'أضف للسلة',
    'cart.added': 'اتضاف للسلة', 'cart.maxReached': 'أقصى كمية متاحة: {n}', 'cart.adjusted': 'عدّلنا السلة حسب المتاح في المخزون',
    'cart.dec': 'تقليل', 'cart.inc': 'زيادة', 'cart.delete': 'حذف', 'cart.empty': 'السلة فاضية.', 'cart.browse': 'تصفح المنتجات',
    'cart.chooseGov': 'اختار المحافظة', 'cart.noPay': 'الدفع غير متاح حالياً، كلمنا على واتساب.', 'cart.sending': 'جاري إرسال الطلب...', 'cart.place': 'تأكيد الطلب',
    'cart.outWarn': 'في منتج نفد من المخزون. احذفه من السلة عشان تكمّل الطلب.',
    'cart.apply': 'تطبيق', 'cart.remove': 'إزالة', 'cart.enterCoupon': 'اكتب كود الخصم', 'cart.couponOk': 'تم تطبيق الكود {code}', 'cart.couponFree': 'تم تطبيق الكود {code}: شحن مجاني',
    'cart.discount': 'الخصم', 'cart.shipping': 'الشحن', 'cart.free': 'مجاني', 'cart.total': 'الإجمالي',
    'step.new': 'استلمنا الطلب', 'step.confirmed': 'تم التأكيد', 'step.shipped': 'خرج للشحن', 'step.delivered': 'تم التسليم',
    'st.new': 'تم استلام الطلب', 'st.confirmed': 'تم التأكيد', 'st.shipped': 'خرج للشحن', 'st.delivered': 'تم التسليم', 'st.cancelled': 'ملغي',
    'pm.vodafone_cash': 'فودافون كاش', 'pm.instapay': 'إنستا باي', 'pm.paypal': 'باي بال', 'pm.cod': 'كاش',
    'pay.label': 'الدفع', 'pay.st.pending': 'في انتظار التحويل', 'pay.st.submitted': 'قيد المراجعة', 'pay.st.paid': 'تم الدفع', 'pay.st.rejected': 'لم يتأكد',
    'pay.payNow': 'ادفع وابعت بيانات التحويل', 'pay.viewDetails': 'عرض بيانات الدفع',
    'pay.cancelled': 'الطلب ده اتلغى. لو حولت فلوس كلمنا.', 'pay.confirmed': 'تم تأكيد استلام الدفع. بنجهّز طلبك للشحن.',
    'pay.usdAmount': '{usd} دولار (يعادل {egp})', 'pay.transfer': 'حوّل المبلغ',
    'pay.how.vodafone_cash': 'من فودافون كاش حوّل المبلغ على أحد الأرقام دي:', 'pay.how.instapay': 'من تطبيق إنستا باي حوّل المبلغ على:', 'pay.how.paypal': 'من باي بال ابعت المبلغ على:',
    'pay.copy': 'نسخ', 'pay.open': 'فتح', 'pay.copied': 'اتنسخ', 'pay.copyManual': 'انسخه يدوي',
    'pay.submitted': 'استلمنا بيانات التحويل وبنراجعها وهنأكد الطلب. تقدر تعدّلها لو غلطت.',
    'pay.rejected': 'مقدرناش نتأكد من التحويل. راجع الرقم والمبلغ وابعت البيانات تاني أو كلمنا.',
    'pay.expires': 'الطلب هيتلغي تلقائياً لو الدفع متأكدش قبل {d}.', 'pay.holder': 'اسم صاحب الحساب',
    'pay.exact': 'لازم تحوّل المبلغ بالظبط. وبعد التحويل املا البيانات دي:', 'pay.ref': 'رقم العملية (من رسالة التحويل)', 'pay.file': 'أو سكرين شوت للتحويل (JPG/PNG حتى 3MB)',
    'pay.send': 'إرسال بيانات التحويل', 'pay.needOne': 'اكتب رقم العملية أو ارفع سكرين شوت', 'pay.tooBig': 'الصورة أكبر من 3MB', 'pay.uploadFail': 'فشل رفع الصورة', 'pay.sent': 'تم الإرسال',
    'home.count': '{n} منتج', 'list.allCats': 'كل الأقسام', 'list.count': '{n} منتج', 'list.none': 'مفيش منتجات مطابقة للبحث.', 'list.showAll': 'عرض كل المنتجات',
    'pd.notFound': 'المنتج غير موجود.', 'pd.back': 'رجوع للمنتجات', 'pd.outNow': 'غير متوفر حالياً', 'pd.onlyLeft': 'متبقي {n} قطعة فقط', 'pd.inStock': 'متوفر', 'pd.buyNow': 'اشتري الآن',
    'pd.note': 'الدفع مقدماً بفودافون كاش أو إنستا باي أو باي بال. بنجهّز الطلب ونشحنه بعد ما نتأكد من التحويل.',
    'ok.title': 'تم استلام طلبك', 'ok.sub': 'احفظ رقم الطلب. الخطوة الأخيرة هي التحويل وإرسال بياناته:', 'ok.continuePay': 'كمّل الدفع من صفحة التتبع', 'ok.keepShopping': 'كمّل التسوق',
    'acc.hello': 'أهلاً {name}', 'acc.none': 'لسه معملتش أي طلب.', 'acc.start': 'ابدأ التسوق',
    'ai.fab': 'اسأل مساعد Xeno', 'ai.title': 'مساعد Xeno', 'ai.close': 'إغلاق', 'ai.ph': 'مثلاً: عايز كيبورد تحت 700 جنيه', 'ai.ask': 'اكتب سؤالك', 'ai.send': 'إرسال',
    'ai.hello': 'أهلاً! قولي محتاج إيه وميزانيتك كام وأنا أرشحلك المنتج المناسب، وأجاوب كمان عن الدفع والشحن.',
    // ----- نصوص الصفحات الثابتة -----
    'home.deals': 'عروض وخصومات', 'cta.h': 'مش عارف تختار؟', 'cta.p': 'قول للمساعد ميزانيتك واستخدامك وهو يرشحلك المنتج المناسب.',
    'hero.shop': 'تسوّق الآن', 'hero.catH': 'أفضل اختيارات {cat}', 'hero.catP': 'منتجات متنوعة تبدأ من {price} ج.م', 'slide.prev': 'السابق', 'slide.next': 'التالي', 'slide.go': 'الشريحة {n}',
    'hdr.search': 'ابحث عن منتج...', 'ft.about': 'متجر مستلزمات الجيمنج: كيبورد، ماوس، شاشات، كروت شاشة وسيتاب كامل. الدفع بفودافون كاش وإنستا باي وباي بال.', 'ft.shop': 'تسوّق', 'ft.help': 'المساعدة', 'ft.contact': 'تواصل معنا', 'ft.account': 'حسابي',
    'list.cats': 'الأقسام', 'list.price': 'السعر (ج.م)', 'list.from': 'من', 'list.to': 'إلى', 'list.instock': 'المتوفر فقط', 'list.reset': 'مسح الفلاتر', 'list.filters': 'الفلاتر',
    'pd.related': 'منتجات مشابهة', 'pd.perk.pay': 'ادفع بفودافون كاش أو إنستا باي أو باي بال', 'pd.perk.ship': 'الشحن {a} ج.م للقاهرة والجيزة و{b} ج.م لباقي المحافظات', 'pd.perk.free': ' · مجاني للطلبات فوق {n} ج.م',
    'pd.perk.track': 'بنأكد طلبك معاك على واتساب قبل الشحن', 'pd.perk.coupon': 'عندك كوبون خصم؟ اكتبه في السلة قبل تأكيد الطلب',
    'cart.freeLeft': 'ضيف {n} كمان واحصل على شحن مجاني', 'cart.freeDone': 'مبروك! طلبك بشحن مجاني',
    'demo.title': 'طلبك جاهز للإرسال', 'demo.sub': 'الخطوة الأخيرة: ابعت الطلب على واتساب علشان نأكده معاك.', 'demo.send': 'إرسال الطلب على واتساب', 'demo.copy': 'نسخ نص الطلب',
    'demo.nowa': 'رقم واتساب المتجر لسه متضبطش. انسخ نص الطلب وابعته للمتجر.', 'demo.pay': 'بعد ما نرد عليك ونأكد الطلب، حوّل المبلغ بالطريقة اللي اخترتها وابعت سكرين شوت التحويل على نفس المحادثة.', 'demo.note': 'الطلب مش مؤكد لحد ما نرد عليك على واتساب.',
    'm.title.home': 'Xeno | متجر مستلزمات الجيمنج', 'm.desc.home': 'كيبورد، ماوس، شاشات، كروت شاشة، لابتوبات وسيتاب جيمنج كامل. ادفع بفودافون كاش أو إنستا باي أو باي بال.',
    'm.title.products': 'المنتجات | Xeno', 'm.desc.products': 'تصفح كل منتجات الجيمنج في Xeno.',
    'm.title.product': 'تفاصيل المنتج | Xeno', 'm.title.cart': 'السلة | Xeno', 'm.desc.cart': 'سلة المشتريات وإتمام الطلب',
    'm.title.login': 'تسجيل الدخول | Xeno', 'm.desc.login': 'سجّل دخولك أو أنشئ حساب جديد',
    'm.title.account': 'حسابي | Xeno', 'm.desc.account': 'حسابي وطلباتي', 'm.title.track': 'تتبع الطلب | Xeno', 'm.desc.track': 'تتبع حالة طلبك',
    'm.title.success': 'تم استلام طلبك | Xeno', 'm.desc.success': 'تم استلام الطلب', 'm.title.404': 'الصفحة غير موجودة | Xeno',
    'hero.h1': 'كل اللي سيتاب الجيمنج محتاجه في مكان واحد', 'hero.p': 'من الماوس والكيبورد لحد كارت الشاشة واللابتوب. اطلب أونلاين وادفع بفودافون كاش أو إنستا باي أو باي بال.',
    'hero.ph': 'ابحث: كيبورد، سماعة، شاشة...', 'hero.search': 'ابحث', 'hero.browse': 'تصفح كل المنتجات', 'aria.search': 'بحث',
    'trust.1.b': 'فودافون كاش · إنستا باي · باي بال', 'trust.1.s': 'حوّل وابعت رقم العملية', 'trust.2.b': 'مساعد ذكي', 'trust.2.s': 'بيرشحلك المنتج المناسب لميزانيتك',
    'trust.3.b': 'تأكيد على واتساب', 'trust.3.s': 'بنراجع طلبك ونرد عليك مباشرة', 'trust.4.b': 'كوبونات خصم', 'trust.4.s': 'اكتب الكود في السلة قبل التأكيد',
    'home.cats': 'الأقسام', 'home.latest': 'أحدث المنتجات', 'home.all': 'عرض الكل',
    'list.h1': 'المنتجات', 'list.q': 'ابحث باسم المنتج...', 'aria.cat': 'القسم', 'aria.sort': 'الترتيب', 'sort.new': 'الأحدث', 'sort.asc': 'السعر: الأقل أولاً', 'sort.desc': 'السعر: الأعلى أولاً',
    'cart.h1': 'السلة', 'cart.deliver': 'بيانات التوصيل', 'cart.name': 'الاسم بالكامل', 'cart.phone': 'رقم الموبايل', 'cart.email': 'الإيميل (اختياري)', 'cart.gov': 'المحافظة',
    'cart.addr': 'العنوان بالتفصيل', 'cart.addr.ph': 'الشارع، المنطقة، رقم العمارة والشقة', 'cart.notes': 'ملاحظات (اختياري)', 'cart.payment': 'طريقة الدفع',
    'cart.coupon': 'كود الخصم (اختياري)', 'cart.sub': 'المنتجات', 'cart.note': 'بعد تأكيد الطلب هتظهرلك بيانات التحويل. الطلب بيتجهز ويتشحن بعد ما نستلم الدفع.',
    'login.login': 'تسجيل دخول', 'login.reg': 'حساب جديد', 'login.email': 'الإيميل', 'login.password': 'كلمة المرور', 'login.btn': 'دخول',
    'reg.name': 'الاسم', 'reg.password': 'كلمة المرور (8 حروف على الأقل، حروف وأرقام)', 'reg.btn': 'إنشاء الحساب',
    'acc.orders': 'طلباتي', 'acc.logout': 'تسجيل خروج',
    'track.h1': 'تتبع طلبك', 'track.sub': 'اكتب رقم الطلب ورقم الموبايل اللي سجلت بيه', 'track.num': 'رقم الطلب', 'track.btn': 'تتبع',
    '404.h1': 'الصفحة دي مش موجودة', '404.p': 'ممكن اللينك اتغير أو اتمسح.', '404.home': 'الرئيسية', 'ok.loading': 'جاري التحميل...',
  };
  var EN = {
    'egp': 'EGP', 'lang.switch': 'Change language', 'err.generic': 'Something went wrong, please try again', 'err.load': 'The page failed to load. Refresh and try again.',
    'nav.main': 'Main menu', 'nav.home': 'Home', 'nav.products': 'Products', 'nav.track': 'Track order',
    'hdr.login': 'Login / Sign up', 'hdr.cart': 'Cart', 'hdr.menu': 'Menu',
    'ft.whatsapp': 'WhatsApp', 'ft.phone': 'Phone', 'ft.rights': 'All rights reserved.',
    'p.out': 'Sold out', 'p.left': '{n} left', 'p.unavailable': 'Unavailable', 'p.add': 'Add to cart',
    'cart.added': 'Added to cart', 'cart.maxReached': 'Maximum available quantity: {n}', 'cart.adjusted': 'We adjusted your cart to the available stock',
    'cart.dec': 'Decrease', 'cart.inc': 'Increase', 'cart.delete': 'Remove', 'cart.empty': 'Your cart is empty.', 'cart.browse': 'Browse products',
    'cart.chooseGov': 'Choose governorate', 'cart.noPay': 'Payment is currently unavailable, contact us on WhatsApp.', 'cart.sending': 'Placing your order...', 'cart.place': 'Place order',
    'cart.outWarn': 'An item in your cart is out of stock. Remove it to continue.',
    'cart.apply': 'Apply', 'cart.remove': 'Remove', 'cart.enterCoupon': 'Enter a coupon code', 'cart.couponOk': 'Coupon {code} applied', 'cart.couponFree': 'Coupon {code} applied: free shipping',
    'cart.discount': 'Discount', 'cart.shipping': 'Shipping', 'cart.free': 'Free', 'cart.total': 'Total',
    'step.new': 'Order received', 'step.confirmed': 'Confirmed', 'step.shipped': 'Shipped', 'step.delivered': 'Delivered',
    'st.new': 'Order received', 'st.confirmed': 'Confirmed', 'st.shipped': 'Shipped', 'st.delivered': 'Delivered', 'st.cancelled': 'Cancelled',
    'pm.vodafone_cash': 'Vodafone Cash', 'pm.instapay': 'InstaPay', 'pm.paypal': 'PayPal', 'pm.cod': 'Cash',
    'pay.label': 'Payment', 'pay.st.pending': 'Awaiting transfer', 'pay.st.submitted': 'Under review', 'pay.st.paid': 'Paid', 'pay.st.rejected': 'Not verified',
    'pay.payNow': 'Pay and send transfer details', 'pay.viewDetails': 'View payment details',
    'pay.cancelled': 'This order was cancelled. If you already transferred money, contact us.', 'pay.confirmed': 'Payment received. We are preparing your order for shipping.',
    'pay.usdAmount': '{usd} USD (≈ {egp})', 'pay.transfer': 'Transfer',
    'pay.how.vodafone_cash': 'From Vodafone Cash, transfer the amount to one of these numbers:', 'pay.how.instapay': 'From the InstaPay app, transfer the amount to:', 'pay.how.paypal': 'From PayPal, send the amount to:',
    'pay.copy': 'Copy', 'pay.open': 'Open', 'pay.copied': 'Copied', 'pay.copyManual': 'Copy it manually',
    'pay.submitted': 'We received your transfer details and are reviewing them. You can edit them if you made a mistake.',
    'pay.rejected': 'We could not verify the transfer. Check the number and amount and send the details again, or contact us.',
    'pay.expires': 'The order will be cancelled automatically if payment is not confirmed before {d}.', 'pay.holder': 'Account holder name',
    'pay.exact': 'Please transfer the exact amount, then fill in the details below:', 'pay.ref': 'Transaction number (from the transfer message)', 'pay.file': 'Or a screenshot of the transfer (JPG/PNG up to 3MB)',
    'pay.send': 'Send transfer details', 'pay.needOne': 'Enter the transaction number or upload a screenshot', 'pay.tooBig': 'The image is larger than 3MB', 'pay.uploadFail': 'Image upload failed', 'pay.sent': 'Sent',
    'home.count': '{n} products', 'list.allCats': 'All categories', 'list.count': '{n} products', 'list.none': 'No products match your search.', 'list.showAll': 'Show all products',
    'pd.notFound': 'Product not found.', 'pd.back': 'Back to products', 'pd.outNow': 'Currently unavailable', 'pd.onlyLeft': 'Only {n} left', 'pd.inStock': 'In stock', 'pd.buyNow': 'Buy now',
    'pd.note': 'Prepaid by Vodafone Cash, InstaPay or PayPal. We prepare and ship your order once we confirm the transfer.',
    'ok.title': 'Your order has been received', 'ok.sub': 'Save your order number. The last step is to transfer the amount and send the details:', 'ok.continuePay': 'Continue payment from the tracking page', 'ok.keepShopping': 'Continue shopping',
    'acc.hello': 'Hello {name}', 'acc.none': 'You have not placed any orders yet.', 'acc.start': 'Start shopping',
    'ai.fab': 'Ask Xeno assistant', 'ai.title': 'Xeno assistant', 'ai.close': 'Close', 'ai.ph': 'e.g. I want a keyboard under 700 EGP', 'ai.ask': 'Type your question', 'ai.send': 'Send',
    'ai.hello': 'Hi! Tell me what you need and your budget and I will recommend the right product. I can also answer questions about payment and shipping.',
    'home.deals': 'Deals & discounts', 'cta.h': 'Not sure what to pick?', 'cta.p': 'Tell the assistant your budget and how you play, and it will recommend the right product.',
    'hero.shop': 'Shop now', 'hero.catH': 'Top picks in {cat}', 'hero.catP': 'A wide range starting from EGP {price}', 'slide.prev': 'Previous', 'slide.next': 'Next', 'slide.go': 'Slide {n}',
    'hdr.search': 'Search for products...', 'ft.about': 'Gaming gear store: keyboards, mice, monitors, graphics cards and complete setups. Pay with Vodafone Cash, InstaPay or PayPal.', 'ft.shop': 'Shop', 'ft.help': 'Help', 'ft.contact': 'Contact us', 'ft.account': 'My account',
    'list.cats': 'Categories', 'list.price': 'Price (EGP)', 'list.from': 'From', 'list.to': 'To', 'list.instock': 'In stock only', 'list.reset': 'Clear filters', 'list.filters': 'Filters',
    'pd.related': 'Related products', 'pd.perk.pay': 'Pay with Vodafone Cash, InstaPay or PayPal', 'pd.perk.ship': 'Shipping EGP {a} to Cairo and Giza, EGP {b} to other governorates', 'pd.perk.free': ' · free over EGP {n}',
    'pd.perk.track': 'We confirm your order with you on WhatsApp before shipping', 'pd.perk.coupon': 'Have a discount coupon? Enter it in the cart before placing the order',
    'cart.freeLeft': 'Add {n} more for free shipping', 'cart.freeDone': 'Great! Your order ships free',
    'demo.title': 'Your order is ready to send', 'demo.sub': 'Last step: send the order on WhatsApp so we can confirm it with you.', 'demo.send': 'Send order on WhatsApp', 'demo.copy': 'Copy order text',
    'demo.nowa': 'The store WhatsApp number is not set yet. Copy the order text and send it to the store.', 'demo.pay': 'After we reply and confirm the order, transfer the amount with your chosen method and send the transfer screenshot in the same chat.', 'demo.note': 'The order is not confirmed until we reply on WhatsApp.',
    'm.title.home': 'Xeno | Gaming Gear Store', 'm.desc.home': 'Keyboards, mice, monitors, graphics cards, laptops and complete gaming setups. Pay with Vodafone Cash, InstaPay or PayPal.',
    'm.title.products': 'Products | Xeno', 'm.desc.products': 'Browse all gaming products at Xeno.',
    'm.title.product': 'Product details | Xeno', 'm.title.cart': 'Cart | Xeno', 'm.desc.cart': 'Shopping cart and checkout',
    'm.title.login': 'Login | Xeno', 'm.desc.login': 'Log in or create a new account',
    'm.title.account': 'My account | Xeno', 'm.desc.account': 'My account and orders', 'm.title.track': 'Track order | Xeno', 'm.desc.track': 'Track your order status',
    'm.title.success': 'Order received | Xeno', 'm.desc.success': 'Order received', 'm.title.404': 'Page not found | Xeno',
    'hero.h1': 'Everything your gaming setup needs, in one place', 'hero.p': 'From mice and keyboards to graphics cards and laptops. Order online and pay with Vodafone Cash, InstaPay or PayPal.',
    'hero.ph': 'Search: keyboard, headset, monitor...', 'hero.search': 'Search', 'hero.browse': 'Browse all products', 'aria.search': 'Search',
    'trust.1.b': 'Vodafone Cash · InstaPay · PayPal', 'trust.1.s': 'Transfer and send the transaction number', 'trust.2.b': 'Smart assistant', 'trust.2.s': 'Recommends the right product for your budget',
    'trust.3.b': 'WhatsApp confirmation', 'trust.3.s': 'We review your order and reply directly', 'trust.4.b': 'Discount coupons', 'trust.4.s': 'Enter the code in your cart before confirming',
    'home.cats': 'Categories', 'home.latest': 'Latest products', 'home.all': 'View all',
    'list.h1': 'Products', 'list.q': 'Search by product name...', 'aria.cat': 'Category', 'aria.sort': 'Sort', 'sort.new': 'Newest', 'sort.asc': 'Price: low to high', 'sort.desc': 'Price: high to low',
    'cart.h1': 'Cart', 'cart.deliver': 'Delivery details', 'cart.name': 'Full name', 'cart.phone': 'Mobile number', 'cart.email': 'Email (optional)', 'cart.gov': 'Governorate',
    'cart.addr': 'Full address', 'cart.addr.ph': 'Street, area, building and apartment number', 'cart.notes': 'Notes (optional)', 'cart.payment': 'Payment method',
    'cart.coupon': 'Coupon code (optional)', 'cart.sub': 'Subtotal', 'cart.note': 'After you place the order you will see the transfer details. We prepare and ship once the payment is received.',
    'login.login': 'Login', 'login.reg': 'New account', 'login.email': 'Email', 'login.password': 'Password', 'login.btn': 'Login',
    'reg.name': 'Name', 'reg.password': 'Password (at least 8 characters, letters and numbers)', 'reg.btn': 'Create account',
    'acc.orders': 'My orders', 'acc.logout': 'Log out',
    'track.h1': 'Track your order', 'track.sub': 'Enter the order number and the phone number you used', 'track.num': 'Order number', 'track.btn': 'Track',
    '404.h1': 'This page does not exist', '404.p': 'The link may have changed or been removed.', '404.home': 'Home', 'ok.loading': 'Loading...',
  };
  var CATS_EN = { 'ماوس وكيبورد': 'Mice & Keyboards', 'صوتيات وستريم': 'Audio & Streaming', 'شاشات ولابتوب': 'Monitors & Laptops', 'مكونات PC': 'PC Components', 'كراسي ومكاتب': 'Chairs & Desks', 'كونسول وVR': 'Consoles & VR' };
  var GOV_EN = { 'القاهرة': 'Cairo', 'الجيزة': 'Giza', 'الإسكندرية': 'Alexandria', 'القليوبية': 'Qalyubia', 'الشرقية': 'Sharqia', 'الدقهلية': 'Dakahlia', 'الغربية': 'Gharbia', 'المنوفية': 'Monufia',
    'البحيرة': 'Beheira', 'كفر الشيخ': 'Kafr El Sheikh', 'دمياط': 'Damietta', 'بورسعيد': 'Port Said', 'الإسماعيلية': 'Ismailia', 'السويس': 'Suez', 'الفيوم': 'Faiyum', 'بني سويف': 'Beni Suef',
    'المنيا': 'Minya', 'أسيوط': 'Asyut', 'سوهاج': 'Sohag', 'قنا': 'Qena', 'الأقصر': 'Luxor', 'أسوان': 'Aswan', 'البحر الأحمر': 'Red Sea', 'مطروح': 'Matrouh',
    'شمال سيناء': 'North Sinai', 'جنوب سيناء': 'South Sinai', 'الوادي الجديد': 'New Valley' };

  var LANGS = { ar: { dict: AR, dir: 'rtl' }, en: { dict: EN, dir: 'ltr' } };
  var stored = null;
  try { stored = localStorage.getItem('xeno_lang'); } catch (e) { /* ignore */ }
  var lang = LANGS[stored] ? stored : 'ar';
  var dict = LANGS[lang].dict;

  function t(key, vars) {
    var s = dict[key];
    if (s === undefined) s = AR[key];
    if (s === undefined) return key;
    if (vars) s = s.replace(/\{(\w+)\}/g, function (_, n) { return vars[n] !== undefined ? vars[n] : ''; });
    return s;
  }
  function apply(root) {
    root = root || document;
    var skipTitle = document.body && document.body.dataset.page === 'product';
    root.querySelectorAll('[data-i18n]').forEach(function (el) { if (skipTitle && el.tagName === 'TITLE') return; el.textContent = t(el.getAttribute('data-i18n')); });
    root.querySelectorAll('[data-i18n-ph]').forEach(function (el) { el.setAttribute('placeholder', t(el.getAttribute('data-i18n-ph'))); });
    root.querySelectorAll('[data-i18n-aria]').forEach(function (el) { el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria'))); });
    root.querySelectorAll('[data-i18n-content]').forEach(function (el) { el.setAttribute('content', t(el.getAttribute('data-i18n-content'))); });
  }
  function set(l) {
    if (!LANGS[l]) return;
    try { localStorage.setItem('xeno_lang', l); } catch (e) { /* ignore */ }
    location.reload();
  }
  document.documentElement.lang = lang;
  document.documentElement.dir = LANGS[lang].dir;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { apply(document); });
  else apply(document);

  window.I18N = {
    lang: lang, t: t, set: set, apply: apply,
    cat: function (c) { return lang === 'en' && CATS_EN[c] ? CATS_EN[c] : c; },
    gov: function (g) { return lang === 'en' && GOV_EN[g] ? GOV_EN[g] : g; },
  };
})();
