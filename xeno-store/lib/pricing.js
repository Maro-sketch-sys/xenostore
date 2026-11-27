// نظام التسعير: السعر = الأعلى بين (سعر السوق) و (التكلفة + هامش الربح). مفيش بيع بأقل من التكلفة + الهامش أبداً.
// تحديث سعر السوق: يدوي، أو بالذكاء الاصطناعي (بحث ويب) لو فيه ANTHROPIC_API_KEY. أي تغيير كبير بيستنى موافقتك.
import { db, getSettings, setSetting, audit } from './db.js';

const API_URL = process.env.ANTHROPIC_API_URL || 'https://api.anthropic.com/v1/messages';
const MODEL = process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5';
const KEY = process.env.ANTHROPIC_API_KEY || '';
export const pricingAiEnabled = () => !!KEY;

const num = (v, d) => { const n = Number(v); return Number.isFinite(n) ? n : d; };

export function priceInfo(p, s = getSettings()) {
  const step = Math.max(1, num(s.price_rounding, 10));
  const margin = p.margin_pct > 0 ? p.margin_pct : num(s.default_margin, 15);
  const floor = p.cost_price > 0 ? Math.ceil((p.cost_price * (1 + margin / 100)) / step) * step : 0;
  let suggested = 0;
  if (p.market_price > 0) suggested = Math.max(floor, Math.round(p.market_price / step) * step);
  else if (floor > 0) suggested = floor;
  const diffPct = suggested > 0 && p.price > 0 ? ((suggested - p.price) / p.price) * 100 : 0;
  const limit = num(s.max_auto_change, 10);
  const flagged = String(p.market_note || '').startsWith('⚠');
  return {
    margin, floor, suggested,
    profit: p.cost_price > 0 ? p.price - p.cost_price : null,
    profit_pct: p.cost_price > 0 ? Math.round(((p.price - p.cost_price) / p.cost_price) * 1000) / 10 : null,
    below_floor: floor > 0 && p.price < floor,
    diff_pct: Math.round(diffPct * 10) / 10,
    needs_review: suggested > 0 && suggested !== p.price && (Math.abs(diffPct) > limit || flagged),
  };
}

export function setPrice(p, newPrice, reason) {
  if (!Number.isInteger(newPrice) || newPrice < 1) return false;
  if (newPrice === p.price) return false;
  db.prepare('UPDATE products SET price=?, old_price=CASE WHEN old_price IS NOT NULL AND old_price<=? THEN NULL ELSE old_price END WHERE id=?').run(newPrice, newPrice, p.id);
  db.prepare('INSERT INTO price_history(product_id,old_price,new_price,reason,created_at) VALUES(?,?,?,?,?)').run(p.id, p.price, newPrice, reason, Date.now());
  return true;
}

// تسعير تلقائي: للمنتجات المفعّل عليها "تلقائي" وليها تكلفة، وبتغيّر أقل من الحد المسموح
export function runAutoPricing() {
  const s = getSettings();
  let changed = 0;
  for (const p of db.prepare('SELECT * FROM products WHERE auto_price=1 AND cost_price>0 AND active=1').all()) {
    const info = priceInfo(p, s);
    if (!info.suggested || info.suggested === p.price) continue;
    if (info.needs_review) continue;                          // التغيير الكبير أو المشكوك فيه بيستنى موافقتك
    if (setPrice(p, info.suggested, 'auto')) { changed++; audit(null, 'auto_price', `#${p.id} ${p.name}: ${p.price} -> ${info.suggested}`, null); }
  }
  return changed;
}

// ---------- سعر السوق بالذكاء الاصطناعي ----------
const median = (a) => { const b = [...a].sort((x, y) => x - y); const m = Math.floor(b.length / 2); return b.length % 2 ? b[m] : Math.round((b[m - 1] + b[m]) / 2); };

async function askMarket(p) {
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': KEY, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({
      model: MODEL, max_tokens: 1024,
      tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 3 }],
      messages: [{ role: 'user', content: `Find the current retail price in Egyptian pounds (EGP) of this exact product at Egyptian online stores: "${p.name_en || p.name}" (${p.name}). Use only Egyptian retailers priced in EGP and the same model/specification. Reply with ONLY compact JSON like {"prices":[1200,1250],"sources":["site1.com","site2.com"]}, or {"prices":[]} if you cannot find reliable prices.` }],
    }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error('AI HTTP ' + res.status);
  const data = await res.json();
  const text = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return { prices: [], sources: [] };
  const j = JSON.parse(m[0]);
  const prices = (Array.isArray(j.prices) ? j.prices : []).map(Number).filter((n) => Number.isFinite(n) && n >= 10 && n <= 5_000_000);
  return { prices, sources: (Array.isArray(j.sources) ? j.sources : []).map((x) => String(x).slice(0, 40)).slice(0, 4) };
}

export async function refreshMarketPrices(ids = null) {
  if (!KEY) throw new Error('AI_DISABLED');
  const all = db.prepare('SELECT * FROM products WHERE active=1').all().filter((p) => !ids || ids.includes(p.id));
  const out = { ok: 0, failed: 0 };
  for (const p of all) {
    try {
      const { prices, sources } = await askMarket(p);
      if (prices.length < 2) { db.prepare("UPDATE products SET market_checked_at=?, market_note=? WHERE id=?").run(Date.now(), '⚠ مفيش أسعار كفاية من المصادر (راجع يدوي)', p.id); out.failed++; continue; }
      const mid = median(prices);
      const far = p.price > 0 && (mid < p.price * 0.4 || mid > p.price * 2.5);
      const note = (far ? '⚠ بعيد جداً عن سعرك الحالي، راجعه. ' : '') + `متوسط ${prices.length} أسعار` + (sources.length ? ` (${sources.join('، ')})` : '');
      db.prepare('UPDATE products SET market_price=?, market_checked_at=?, market_note=? WHERE id=?').run(mid, Date.now(), note, p.id);
      out.ok++;
    } catch (e) { console.error('[pricing]', p.id, e.message); out.failed++; }
  }
  setSetting('price_last_refresh', String(Date.now()));
  return out;
}

// مجدول: كل 30 دقيقة نشوف لو حان وقت تحديث الأسعار، ونطبّق التسعير التلقائي
export function startPricingScheduler() {
  const tick = async () => {
    try {
      const s = getSettings();
      const hours = num(s.price_refresh_hours, 0);
      if (KEY && hours > 0 && Date.now() - num(s.price_last_refresh, 0) >= hours * 3600_000) {
        const r = await refreshMarketPrices();
        audit(null, 'market_refresh', `ok=${r.ok} failed=${r.failed}`, null);
      }
      runAutoPricing();
    } catch (e) { console.error('[pricing tick]', e.message); }
  };
  setInterval(tick, Number(process.env.PRICING_INTERVAL_MS) || 30 * 60_000).unref();
}
