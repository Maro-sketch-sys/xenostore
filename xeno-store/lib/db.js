import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

export const db = new DatabaseSync(path.join(DATA_DIR, 'xeno.db'));
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  phone TEXT,
  pass_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'customer',
  totp_secret TEXT,
  totp_enabled INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mfa_ok INTEGER NOT NULL DEFAULT 0,
  ttl INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  name_en TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL,
  price INTEGER NOT NULL,
  old_price INTEGER,
  stock INTEGER NOT NULL DEFAULT 0,
  image TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  keywords TEXT NOT NULL DEFAULT '',
  price_note TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  number TEXT NOT NULL UNIQUE,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  governorate TEXT NOT NULL,
  address TEXT NOT NULL,
  notes TEXT,
  subtotal INTEGER NOT NULL,
  shipping INTEGER NOT NULL,
  total INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'new',
  payment_method TEXT NOT NULL DEFAULT 'cod',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER,
  name TEXT NOT NULL,
  price INTEGER NOT NULL,
  qty INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  action TEXT NOT NULL,
  detail TEXT,
  ip TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_items_order ON order_items(order_id);
`);

function addCol(table, col, def) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
  if (!cols.includes(col)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
}
addCol('orders', 'payment_status', "TEXT NOT NULL DEFAULT 'pending'"); // pending | submitted | paid | rejected
addCol('orders', 'payment_ref', 'TEXT');
addCol('orders', 'payment_proof', 'TEXT');
addCol('orders', 'paid_at', 'INTEGER');
addCol('orders', 'discount', 'INTEGER NOT NULL DEFAULT 0');   // قيمة خصم الكوبون (subtotal يفضل قبل الخصم)
addCol('orders', 'coupon_code', 'TEXT');
addCol('products', 'description_en', "TEXT NOT NULL DEFAULT ''");
// التسعير: تكلفة المورد + هامش الربح + سعر السوق (المتوسط) + تسعير تلقائي
addCol('products', 'cost_price', 'INTEGER NOT NULL DEFAULT 0');
addCol('products', 'margin_pct', 'INTEGER NOT NULL DEFAULT 0');        // 0 = استخدم الهامش الافتراضي
addCol('products', 'market_price', 'INTEGER NOT NULL DEFAULT 0');
addCol('products', 'market_checked_at', 'INTEGER');
addCol('products', 'market_note', "TEXT NOT NULL DEFAULT ''");
addCol('products', 'auto_price', 'INTEGER NOT NULL DEFAULT 0');
db.exec(`CREATE TABLE IF NOT EXISTS price_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL,
  old_price INTEGER NOT NULL,
  new_price INTEGER NOT NULL,
  reason TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_price_history_product ON price_history(product_id);`);

db.exec(`
CREATE TABLE IF NOT EXISTS coupons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL,                          -- percent | fixed | free_shipping
  value INTEGER NOT NULL DEFAULT 0,
  min_subtotal INTEGER NOT NULL DEFAULT 0,
  max_discount INTEGER NOT NULL DEFAULT 0,     -- سقف الخصم للنسبة (0 = بدون سقف)
  usage_limit INTEGER NOT NULL DEFAULT 0,      -- إجمالي مرات الاستخدام (0 = بلا حد)
  per_phone_limit INTEGER NOT NULL DEFAULT 1,  -- لكل رقم موبايل (0 = بلا حد)
  starts_at INTEGER,
  expires_at INTEGER,
  active INTEGER NOT NULL DEFAULT 1,
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_orders_coupon ON orders(coupon_code);
`);

export function tx(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

export const DEFAULT_SETTINGS = {
  store_name: 'Xeno',
  phone: '',
  whatsapp: '',
  ship_a: '60',      // القاهرة والجيزة
  ship_b: '90',      // باقي المحافظات
  free_over: '0',    // 0 = بدون شحن مجاني
  announcement: 'ادفع بفودافون كاش أو إنستا باي وتأكيد الطلب بيتم بعد التحويل',
  announcement_en: 'Pay with Vodafone Cash, InstaPay or PayPal. Orders are confirmed after your transfer',
  pay_vodafone: '01003466171,01055259248',   // أرقام فودافون كاش (مفصولة بفاصلة)
  pay_instapay: '01003466171,01055259248',   // رقم/عنوان إنستا باي (راجعه)
  pay_paypal: '',                // إيميل أو رابط paypal.me (فاضي = غير مفعّل)
  usd_rate: '50',                // سعر الدولار بالجنيه لحساب مبلغ باي بال (حدّثه)
  pay_window_hours: '24',        // الطلب غير المدفوع بيتلغي تلقائياً بعد كام ساعة (0 = لا)
  pay_holder: '',                // اسم صاحب الحساب (اختياري)
  default_margin: '15',          // هامش الربح الافتراضي % على التكلفة
  price_rounding: '10',          // تقريب السعر لأقرب كام جنيه
  max_auto_change: '10',         // أقصى تغيير تلقائي للسعر % (أكتر من كده بيستنى مراجعتك)
  price_refresh_hours: '0',      // تحديث أسعار السوق بالذكاء الاصطناعي كل كام ساعة (0 = يدوي فقط)
  price_last_refresh: '0',
};

export function getSettings() {
  const out = { ...DEFAULT_SETTINGS };
  for (const r of db.prepare('SELECT key, value FROM settings').all()) out[r.key] = r.value;
  return out;
}

export function setSetting(key, value) {
  if (!(key in DEFAULT_SETTINGS)) return;
  db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value')
    .run(key, String(value));
}

export function audit(userId, action, detail, ip) {
  db.prepare('INSERT INTO audit_log(user_id,action,detail,ip,created_at) VALUES(?,?,?,?,?)')
    .run(userId ?? null, action, detail ?? null, ip ?? null, Date.now());
}

export const CATEGORIES = [
  'ماوس وكيبورد',
  'صوتيات وستريم',
  'شاشات ولابتوب',
  'مكونات PC',
  'كراسي ومكاتب',
  'كونسول وVR',
];

export const GOVERNORATES = [
  'القاهرة', 'الجيزة', 'الإسكندرية', 'القليوبية', 'الشرقية', 'الدقهلية', 'الغربية', 'المنوفية',
  'البحيرة', 'كفر الشيخ', 'دمياط', 'بورسعيد', 'الإسماعيلية', 'السويس', 'الفيوم', 'بني سويف',
  'المنيا', 'أسيوط', 'سوهاج', 'قنا', 'الأقصر', 'أسوان', 'البحر الأحمر', 'مطروح',
  'شمال سيناء', 'جنوب سيناء', 'الوادي الجديد',
];
