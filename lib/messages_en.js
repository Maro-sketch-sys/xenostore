// ترجمة رسائل الأخطاء الموجّهة للعميل (الواجهة الإنجليزية). الرسائل الغير موجودة هنا بترجع كما هي.
const EXACT = {
  'الحجم أكبر من المسموح': 'The size exceeds the allowed limit',
  'بيانات غير صالحة': 'Invalid data',
  'غير موجود': 'Not found',
  'طلب مرفوض': 'Request rejected',
  'طلبات كتير، استنى شوية': 'Too many requests, please wait a moment',
  'غير مسموح': 'Not allowed',
  'اكتب الاسم بالكامل': 'Please enter your full name',
  'رقم الموبايل لازم يكون مصري صحيح (مثال 01012345678)': 'Please enter a valid Egyptian mobile number (e.g. 01012345678)',
  'رقم الموبايل لازم يكون مصري صحيح': 'Please enter a valid Egyptian mobile number',
  'الإيميل غير صحيح': 'Invalid email address',
  'اختار المحافظة': 'Please choose your governorate',
  'اكتب العنوان بالتفصيل (الشارع والمنطقة ورقم العمارة)': 'Please enter your full address (street, area, building number)',
  'السلة فاضية': 'Your cart is empty',
  'اختار طريقة دفع متاحة': 'Please choose an available payment method',
  'الكمية غير صحيحة': 'Invalid quantity',
  'منتج في السلة لم يعد متاحاً، حدّث السلة': 'A product in your cart is no longer available. Please refresh your cart',
  'المنتج غير موجود': 'Product not found',
  'محاولات كتير، جرب بعد شوية': 'Too many attempts, please try again later',
  'محاولات كتير، جرب بعد 15 دقيقة': 'Too many attempts, please try again in 15 minutes',
  'اكتب اسمك': 'Please enter your name',
  'كلمة المرور طويلة جداً': 'The password is too long',
  'كلمة المرور لازم تحتوي على حروف وأرقام': 'The password must contain letters and numbers',
  'الإيميل ده مسجل بالفعل، جرب تسجل دخول': 'This email is already registered, try logging in',
  'الإيميل أو كلمة المرور غير صحيحة': 'Incorrect email or password',
  'الحساب مقفول مؤقتاً بسبب محاولات كتير، جرب بعد شوية': 'Account temporarily locked due to too many attempts, try again later',
  'سجّل دخول الأول': 'Please log in first',
  'مفيش طلب بالبيانات دي، راجع رقم الطلب ورقم الموبايل': 'No order found with these details. Check the order number and phone number',
  'مفيش طلب بالبيانات دي': 'No order found with these details',
  'الطلب ده ملغي': 'This order has been cancelled',
  'الدفع اتأكد بالفعل': 'Payment is already confirmed',
  'اكتب رقم العملية صح (6 حروف/أرقام على الأقل)': 'Enter the transaction number correctly (at least 6 characters)',
  'رقم العملية ده مستخدم في طلب تاني. راجع الرقم أو كلمنا': 'This transaction number is used in another order. Check it or contact us',
  'الملف لازم يكون صورة JPG أو PNG أو WEBP': 'The file must be a JPG, PNG or WEBP image',
  'كتير شوية، جرب بعد دقايق': 'Too many messages, try again in a few minutes',
  'عدد الطلبات كبير، حاول بعد شوية': 'Too many orders, please try again later',
  'حصل خطأ في السيرفر': 'Server error',
};
const PATTERNS = [
  [/^الكمية المتاحة من "(.*)" هي (\d+) فقط$/, (m) => `Only ${m[2]} of "${m[1]}" available`],
  [/^كلمة المرور لازم تكون (\d+) حروف على الأقل$/, (m) => `The password must be at least ${m[1]} characters`],
];
export function toEn(msg) {
  if (EXACT[msg]) return EXACT[msg];
  for (const [re, fn] of PATTERNS) { const m = re.exec(msg); if (m) return fn(m); }
  return msg;
}
