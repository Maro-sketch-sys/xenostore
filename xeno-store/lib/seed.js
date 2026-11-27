import { db } from './db.js';

// price_note: "سوق مصر (متوسط)" = السعر مبني على أسعار متاجر مصرية فعلية وقت البحث.
// "تقدير - راجعه" = لم أجد سعراً موثوقاً لنفس الموديل، لازم تحدده من تكلفة المورد + هامش ربحك.
const M = 'سوق مصر (متوسط)';
const E = 'تقدير - راجعه قبل البيع';

export const SEED = [
  {
    name: 'دراع بلايستيشن 5 DualSense', name_en: 'Sony DualSense PS5 Controller', category: 'كونسول وVR',
    price: 4500, stock: 10, image: '/img/controller.jpg', price_note: `${M}: 4,199 – 5,200 ج.م`,
    keywords: 'controller gamepad joystick ps5 playstation sony dualsense دراع جيمباد بلايستيشن',
    description: 'دراع سوني الأصلي لجهاز PS5\nاتصال لاسلكي بلوتوث\nاهتزاز لمسي وأزرار تكيفية\nمايك مدمج وبطارية قابلة للشحن\nشحن عبر USB-C',
  },
  {
    name: 'نظارة الواقع الافتراضي Meta Quest 3 (512GB)', name_en: 'Meta Quest 3 512GB', category: 'كونسول وVR',
    price: 39000, stock: 2, image: '/img/vr.jpg', price_note: `${M}: 39,000 ج.م (متجر واحد فقط - راجعه)`,
    keywords: 'vr quest meta oculus virtual reality واقع افتراضي نظارة',
    description: 'جهاز VR مستقل بدون الحاجة لكمبيوتر\nسعة تخزين 512GB\nمعالج Snapdragon XR2 Gen 2\nيشمل دراعين Touch Plus\nيدعم الواقع المختلط',
  },
  {
    name: 'كارت شاشة ASUS Dual RTX 5060 OC 8GB', name_en: 'ASUS Dual GeForce RTX 5060 8GB GDDR7', category: 'مكونات PC',
    price: 18700, stock: 3, image: '/img/rtx.jpg', price_note: `${M}: 16,500 – 20,500 ج.م`,
    keywords: 'gpu graphics card rtx nvidia 5060 vga كارت شاشة كارت رسومات',
    description: 'ذاكرة 8GB GDDR7\nمعمارية NVIDIA Blackwell وتقنية DLSS 4\nمروحتين بتصميم Dual\nمناسب لألعاب 1080p وقوي في 1440p\nمدخل طاقة واحد 8-pin',
  },
  {
    name: 'هارد SSD كينجستون NV3 سعة 1 تيرا NVMe', name_en: 'Kingston NV3 1TB PCIe 4.0 NVMe', category: 'مكونات PC',
    price: 6500, stock: 8, image: '/img/ssd.jpg', price_note: `${E} (أسعار الذاكرة والـSSD متقلبة جداً حالياً)`,
    keywords: 'ssd nvme m2 storage kingston هارد تخزين',
    description: 'سعة 1TB بواجهة PCIe 4.0 NVMe\nسرعة قراءة حتى 6000MB/s\nمقاس M.2 2280\nمناسب للابتوب والـ PC',
  },
  {
    name: 'رامات كورسير Vengeance LPX DDR4 (كيت 2 قطعة)', name_en: 'Corsair Vengeance LPX DDR4 Kit', category: 'مكونات PC',
    price: 5500, stock: 6, image: '/img/ram.jpg', price_note: `${E} - حدد السعة (مثلاً 16GB) من الصندوق الفعلي`,
    keywords: 'ram memory ddr4 corsair vengeance رامات ذاكرة',
    description: 'ذاكرة DDR4 من كورسير بتصميم منخفض LPX\nكيت من قطعتين لوضع Dual Channel\nمبرد حراري من الألومنيوم\nأضف السعة وسرعة التردد في وصف المنتج',
  },
  {
    name: 'لابتوب ASUS TUF Gaming', name_en: 'ASUS TUF Gaming Laptop', category: 'شاشات ولابتوب',
    price: 38000, stock: 2, image: '/img/laptop.jpg', price_note: `${E} - السعر حسب المواصفات (كارت الشاشة والمعالج)`,
    keywords: 'laptop notebook asus tuf لابتوب لاب توب كمبيوتر محمول',
    description: 'لابتوب جيمنج من سلسلة ASUS TUF المعروفة بالمتانة\nأضف المعالج وكارت الشاشة والرامات والشاشة في الوصف حسب الموديل اللي عندك',
  },
  {
    name: 'شاشة Lenovo Legion 24.5 بوصة 165Hz', name_en: 'Lenovo Legion R25i-30 24.5" FHD 165Hz', category: 'شاشات ولابتوب',
    price: 8500, stock: 5, image: '/img/monitor.jpg', price_note: `${M}: 7,799 – 9,200 ج.م`,
    keywords: 'monitor screen display 165hz lenovo legion شاشة',
    description: 'مقاس 24.5 بوصة Full HD\nمعدل تحديث 165Hz وزمن استجابة 0.5ms MPRT\nتقنية AMD FreeSync Premium\nحماية Eyesafe للعين\nمنافذ HDMI وDisplayPort',
  },
  {
    name: 'كرسي جيمنج Furgle أحمر وأسود', name_en: 'Furgle Racing Gaming Chair', category: 'كراسي ومكاتب',
    price: 7500, stock: 4, image: '/img/chair.jpg', price_note: E,
    keywords: 'chair seat gaming furgle كرسي',
    description: 'كرسي جيمنج بتصميم رياسنج\nمخدة رقبة وسادة أسفل الظهر\nمساند ذراع قابلة للتعديل\nقاعدة بعجل متحرك',
  },
  {
    name: 'مكتب جيمنج أبيض بأرفف جانبية', name_en: 'Gaming Desk with Side Shelves', category: 'كراسي ومكاتب',
    price: 4500, stock: 3, image: '/img/desk.jpg', price_note: E,
    keywords: 'desk table مكتب ترابيزة',
    description: 'مكتب واسع يتسع لشاشة وكيبورد وسماعات\nأرفف جانبية للعب والإكسسوارات\nمساحة جانبية لكيس الكمبيوتر\nلون أبيض',
  },
  {
    name: 'ماوس جيمنج لاسلكي RGB', name_en: 'Wireless RGB Gaming Mouse', category: 'ماوس وكيبورد',
    price: 450, stock: 15, image: '/img/mouse.jpg', price_note: E,
    keywords: 'mouse wireless rgb ماوس',
    description: 'ماوس لاسلكي بإضاءة RGB\nيعمل بمستقبل USB\nبطارية قابلة للشحن\nتصميم مريح للألعاب السريعة',
  },
  {
    name: 'كيبورد جيمنج RGB', name_en: 'RGB Gaming Keyboard', category: 'ماوس وكيبورد',
    price: 550, stock: 12, image: '/img/keyboard.jpg', price_note: E,
    keywords: 'keyboard rgb keys كيبورد لوحة مفاتيح',
    description: 'كيبورد بإضاءة RGB متعددة الألوان\nاتصال سلكي USB\nأزرار مريحة للكتابة واللعب',
  },
  {
    name: 'ماوس باد جيمنج RGB كبير', name_en: 'Extended RGB Mouse Pad', category: 'ماوس وكيبورد',
    price: 450, stock: 15, image: '/img/pad.jpg', price_note: E,
    keywords: 'mouse pad mousepad rgb ماوس باد',
    description: 'مساحة كبيرة تغطي الماوس والكيبورد\nإضاءة RGB على الحواف\nقاعدة مطاطية مانعة للانزلاق\nتوصيل USB للإضاءة',
  },
  {
    name: 'سماعة جيمنج بمايك', name_en: 'Gaming Headset with Mic', category: 'صوتيات وستريم',
    price: 650, stock: 10, image: '/img/headset.jpg', price_note: E,
    keywords: 'headset headphone audio mic سماعة سماعات',
    description: 'سماعة جيمنج فوق الأذن\nمايك مدمج بذراع\nوسادات مريحة للجلسات الطويلة\nكابل صوت سلكي',
  },
  {
    name: 'ميكروفون ستريمنج BM-800 مع كارت صوت V8', name_en: 'BM-800 Studio Mic Kit + V8 Sound Card', category: 'صوتيات وستريم',
    price: 1800, stock: 6, image: '/img/mic.jpg', price_note: E,
    keywords: 'microphone mic streaming bm800 studio ميكروفون مايك ستريم',
    description: 'ميكروفون كوندنسر BM-800\nكارت صوت V8 بمؤثرات صوتية\nذراع مايك قابل للتعديل وشبكة حماية Pop Filter\nمناسب للستريم والبودكاست',
  },
  {
    name: 'سماعات كمبيوتر Kisonli RGB', name_en: 'Kisonli RGB Speakers', category: 'صوتيات وستريم',
    price: 800, stock: 8, image: '/img/speaker.jpg', price_note: E,
    keywords: 'speaker speakers audio سبيكر سماعات',
    description: 'سبيكر ستيريو للكمبيوتر\nإضاءة RGB جانبية\nتصميم عصري يناسب سيتاب الجيمنج',
  },
  {
    name: 'كاميرا ويب USB للستريم والاجتماعات', name_en: 'USB Webcam', category: 'صوتيات وستريم',
    price: 900, stock: 10, image: '/img/webcam.jpg', price_note: E,
    keywords: 'webcam camera stream كاميرا ويب',
    description: 'كاميرا ويب بتوصيل USB\nحامل قابل للتعديل يركب على الشاشة\nمناسبة للاجتماعات والستريم',
  },
];

// المواصفات بالإنجليزي (بتتعرض لما الزائر يختار English). المفتاح = name_en
const EN_DESC = {
  'Sony DualSense PS5 Controller': 'Original Sony controller for PS5\nWireless Bluetooth connection\nHaptic feedback and adaptive triggers\nBuilt-in mic and rechargeable battery\nUSB-C charging',
  'Meta Quest 3 512GB': 'Standalone VR headset, no PC needed\n512GB storage\nSnapdragon XR2 Gen 2 processor\nIncludes two Touch Plus controllers\nSupports mixed reality',
  'ASUS Dual GeForce RTX 5060 8GB GDDR7': '8GB GDDR7 memory\nNVIDIA Blackwell architecture with DLSS 4\nDual-fan cooling design\nGreat for 1080p and strong at 1440p\nSingle 8-pin power connector',
  'Kingston NV3 1TB PCIe 4.0 NVMe': '1TB capacity, PCIe 4.0 NVMe interface\nRead speeds up to 6000MB/s\nM.2 2280 form factor\nSuitable for laptops and desktop PCs',
  'Corsair Vengeance LPX DDR4 Kit': 'Corsair DDR4 memory with a low-profile LPX design\nTwo-module kit for dual channel\nAluminum heat spreader\nCheck the product listing for capacity and speed',
  'ASUS TUF Gaming Laptop': 'Gaming laptop from the durable ASUS TUF series\nSee the listing for the processor, graphics card, RAM and display of your model',
  'Lenovo Legion R25i-30 24.5" FHD 165Hz': '24.5-inch Full HD display\n165Hz refresh rate and 0.5ms MPRT response time\nAMD FreeSync Premium\nEyesafe eye protection\nHDMI and DisplayPort inputs',
  'Furgle Racing Gaming Chair': 'Racing-style gaming chair\nNeck pillow and lumbar cushion\nAdjustable armrests\nBase with smooth-rolling casters',
  'Gaming Desk with Side Shelves': 'Spacious desk that fits a monitor, keyboard and speakers\nSide shelves for collectibles and accessories\nSide space for the PC case\nWhite finish',
  'Wireless RGB Gaming Mouse': 'Wireless mouse with RGB lighting\nWorks with a USB receiver\nRechargeable battery\nComfortable design for fast-paced games',
  'RGB Gaming Keyboard': 'Keyboard with multi-color RGB lighting\nWired USB connection\nComfortable keys for typing and gaming',
  'Extended RGB Mouse Pad': 'Large surface covering mouse and keyboard\nRGB lighting around the edges\nNon-slip rubber base\nUSB connection for the lighting',
  'Gaming Headset with Mic': 'Over-ear gaming headset\nBuilt-in boom microphone\nComfortable ear cushions for long sessions\nWired audio cable',
  'BM-800 Studio Mic Kit + V8 Sound Card': 'BM-800 condenser microphone\nV8 sound card with sound effects\nAdjustable mic arm and pop filter\nGreat for streaming and podcasts',
  'Kisonli RGB Speakers': 'Stereo PC speakers\nSide RGB lighting\nModern design that suits a gaming setup',
  'USB Webcam': 'USB webcam\nAdjustable clip that mounts on a monitor\nSuitable for meetings and streaming',
};

// للداتابيز القديمة: يملا المواصفات الإنجليزي للمنتجات الأصلية اللي لسه فاضية
export function backfillEnglish() {
  const q = db.prepare("UPDATE products SET description_en=? WHERE name_en=? AND description_en=''");
  for (const [nameEn, d] of Object.entries(EN_DESC)) q.run(d, nameEn);
}

export function seedProducts() {
  const n = db.prepare('SELECT COUNT(*) AS n FROM products').get().n;
  if (n > 0) return false;
  const ins = db.prepare(`INSERT INTO products(name,name_en,category,price,old_price,stock,image,description,description_en,keywords,price_note,active,created_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,1,?)`);
  const now = Date.now();
  SEED.forEach((p, i) => ins.run(p.name, p.name_en, p.category, p.price, null, p.stock, p.image, p.description, EN_DESC[p.name_en] || '', p.keywords, p.price_note, now - i * 1000));
  // كوبون تجريبي في أول تشغيل فقط (عدّله أو احذفه من لوحة التحكم > الكوبونات)
  db.prepare("INSERT OR IGNORE INTO coupons(code,type,value,min_subtotal,max_discount,usage_limit,per_phone_limit,active,note,created_at) VALUES('XENO10','percent',10,1000,500,0,1,1,'كوبون تجريبي',?)").run(now);
  return true;
}
