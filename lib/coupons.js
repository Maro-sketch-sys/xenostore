// كوبونات الخصم: التحقق والحساب بيتم دايماً على السيرفر (المتصفح مجرد عرض).
import { db } from './db.js';

export class CouponError extends Error {}

export const normCode = (v) => String(v ?? '').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 20);

export function couponUses(code) {
  return db.prepare("SELECT COUNT(*) n FROM orders WHERE coupon_code=? AND status<>'cancelled'").get(code).n;
}
function usesByPhone(code, phone) {
  return db.prepare("SELECT COUNT(*) n FROM orders WHERE coupon_code=? AND phone=? AND status<>'cancelled'").get(code, phone).n;
}

// يرجع { coupon, discount, freeShipping } أو يرمي CouponError برسالة مفهومة
export function evaluateCoupon(rawCode, { subtotal, phone }, lang = 'ar') {
  const m = (ar, en) => (lang === 'en' ? en : ar);
  const code = normCode(rawCode);
  if (!code) throw new CouponError(m('اكتب كود الخصم', 'Enter a coupon code'));
  const c = db.prepare('SELECT * FROM coupons WHERE code=?').get(code);
  const now = Date.now();
  if (!c || !c.active) throw new CouponError(m('كود الخصم غير صحيح', 'Invalid coupon code'));
  if (c.starts_at && now < c.starts_at) throw new CouponError(m('كود الخصم لسه مبدأش', 'This coupon is not active yet'));
  if (c.expires_at && now > c.expires_at) throw new CouponError(m('كود الخصم انتهت صلاحيته', 'This coupon has expired'));
  if (subtotal < c.min_subtotal) {
    throw new CouponError(m(`الكود ده للطلبات من ${c.min_subtotal.toLocaleString('en-US')} ج.م فأكتر`, `This coupon needs an order of at least EGP ${c.min_subtotal.toLocaleString('en-US')}`));
  }
  if (c.usage_limit > 0 && couponUses(code) >= c.usage_limit) throw new CouponError(m('كود الخصم وصل للحد الأقصى من الاستخدام', 'This coupon has reached its usage limit'));
  if (phone && c.per_phone_limit > 0 && usesByPhone(code, phone) >= c.per_phone_limit) throw new CouponError(m('انت استخدمت الكود ده قبل كده', 'You have already used this coupon'));
  let discount = 0;
  if (c.type === 'percent') {
    discount = Math.floor((subtotal * c.value) / 100);
    if (c.max_discount > 0) discount = Math.min(discount, c.max_discount);
  } else if (c.type === 'fixed') discount = c.value;
  discount = Math.max(0, Math.min(discount, subtotal));
  return { coupon: c, discount, freeShipping: c.type === 'free_shipping' };
}
