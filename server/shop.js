// Catalogue serialisation, cart pricing, order creation and Stripe.
import crypto from 'node:crypto';
import { all, get, run, tx, now, getSettings, setSetting } from './db.js';

import { HttpError } from './errors.js';
import { getSecret } from './secrets.js';
import { trigger, schedule, cancelJobs } from './email.js';
export { HttpError };

const J = (s, d) => { try { return JSON.parse(s); } catch { return d; } };

// ---------- automatic promotions ----------
let _promoCache = { at: 0, rows: [] };
export function activePromos() {
  if (Date.now() - _promoCache.at < 5000) return _promoCache.rows;
  const t = now();
  const rows = all(`SELECT * FROM promotions WHERE active = 1 AND (starts_at IS NULL OR starts_at = '' OR starts_at <= ?) AND (ends_at IS NULL OR ends_at = '' OR ends_at >= ?)`, t, t)
    .map((p) => ({ ...p, target_ids: J(p.target_ids, []).map(Number) }));
  _promoCache = { at: Date.now(), rows };
  return rows;
}
export const clearPromoCache = () => { _promoCache.at = 0; };

// Best promotion for one product at a base price → { price, promo }
export function promoPrice(productId, categoryId, base) {
  let best = { price: base, promo: null };
  for (const p of activePromos()) {
    const hit = p.scope === 'all' || (p.scope === 'category' && p.target_ids.includes(Number(categoryId))) || (p.scope === 'product' && p.target_ids.includes(Number(productId)));
    if (!hit) continue;
    const price = Math.max(0, p.type === 'percent' ? Math.round(base * (100 - Math.min(100, p.value)) / 100) : base - p.value);
    if (price < best.price) best = { price, promo: p };
  }
  return best;
}

// ---------- catalogue ----------
export function productOut(p, variants) {
  const raw = variants || all('SELECT * FROM variants WHERE product_id = ? ORDER BY sort, id', p.id);
  let promo = null;
  const v = raw.map((x) => { const b = x.price ?? p.price; const r = promoPrice(p.id, p.category_id, b); if (r.promo) promo = r.promo; return { ...x, own_price: x.price, price: r.price, base_price: b }; });
  const base = promoPrice(p.id, p.category_id, p.price);
  const colors = [];
  for (const x of v) if (x.color && !colors.find((c) => c.name === x.color)) colors.push({ name: x.color, hex: x.color_hex, image: x.image });
  const sizes = [];
  for (const x of v) if (!sizes.includes(x.size)) sizes.push(x.size);
  const prices = v.map((x) => x.price);
  const compare = base.promo ? Math.max(p.compare_at || 0, p.price) : p.compare_at;
  return {
    id: p.id, name: p.name, slug: p.slug, description: p.description, details: p.details,
    category_id: p.category_id, category: p.category_name || null, category_slug: p.category_slug || null,
    price: base.price, base_price: p.price, compare_at: compare, raw_compare_at: p.compare_at, price_min: prices.length ? Math.min(...prices) : base.price,
    promo: base.promo ? { name: base.promo.name, badge: base.promo.badge, ends_at: base.promo.ends_at } : null,
    images: J(p.images, []), status: p.status, featured: !!p.featured, rack_slot: p.rack_slot,
    badge: base.promo && base.promo.badge ? base.promo.badge : p.badge,
    own_badge: p.badge, seo_title: p.seo_title || '', seo_description: p.seo_description || '', tags: p.tags || '',
    colors, sizes, stock: v.reduce((a, x) => a + x.stock, 0),
    variants: v.map((x) => ({ id: x.id, sku: x.sku, size: x.size, color: x.color, color_hex: x.color_hex, image: x.image, price: x.price, base_price: x.base_price, own_price: x.own_price, stock: x.stock })),
    created_at: p.created_at
  };
}

const PRODUCT_SQL = `SELECT p.*, c.name AS category_name, c.slug AS category_slug FROM products p LEFT JOIN categories c ON c.id = p.category_id`;

export function listProducts({ category, q, age, size, color, sort, featured, includeDrafts } = {}) {
  const where = [], args = [];
  if (!includeDrafts) where.push(`p.status = 'active'`);
  if (category) { where.push('c.slug = ?'); args.push(category); }
  if (featured) where.push('p.featured = 1');
  if (q) { where.push('(p.name LIKE ? OR p.description LIKE ? OR c.name LIKE ?)'); args.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  const order = { 'price-asc': 'p.price ASC', 'price-desc': 'p.price DESC', newest: 'p.created_at DESC, p.id DESC' }[sort] || 'COALESCE(p.rack_slot, 999), p.id';
  let rows = all(`${PRODUCT_SQL} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY ${order}`, ...args).map((p) => productOut(p));
  const BABY = ['0-3M', '3-6M', '6-12M', '12-18M', '18-24M'];
  if (age === 'baby') rows = rows.filter((p) => p.sizes.some((s) => BABY.includes(s)));
  if (age === 'toddler') rows = rows.filter((p) => p.sizes.some((s) => !BABY.includes(s)));
  if (size) rows = rows.filter((p) => p.variants.some((v) => v.size === size && v.stock > 0));
  if (color) rows = rows.filter((p) => p.colors.some((c) => c.name.toLowerCase() === String(color).toLowerCase()));
  return rows;
}

export function findProduct(slugOrId, includeDrafts) {
  const p = get(`${PRODUCT_SQL} WHERE ${typeof slugOrId === 'number' ? 'p.id' : 'p.slug'} = ?${includeDrafts ? '' : ` AND p.status = 'active'`}`, slugOrId);
  return p ? productOut(p) : null;
}

// ---------- pricing ----------
function zoneFor(country) {
  const zones = all('SELECT * FROM shipping_zones ORDER BY id');
  const c = String(country || '').toUpperCase();
  return zones.find((z) => J(z.countries, []).map((x) => String(x).toUpperCase()).includes(c))
    || zones.find((z) => J(z.countries, []).includes('*')) || null;
}

export function findCoupon(code) {
  if (!code) return null;
  const c = get('SELECT * FROM coupons WHERE code = ? COLLATE NOCASE AND active = 1', String(code).trim());
  if (!c) return null;
  if (c.expires_at && c.expires_at < now()) return null;
  if (c.usage_limit != null && c.used_count >= c.usage_limit) return null;
  return c;
}

export function quote({ items = [], country = 'US', couponCode = '', shippingRateId = null, email = '' }) {
  const settings = getSettings();
  const lines = [], errors = [];
  for (const it of items) {
    const qty = Math.max(1, Math.min(20, parseInt(it.qty, 10) || 1));
    const v = get(`SELECT v.*, p.name AS pname, p.price AS pprice, p.slug, p.status, p.images, p.category_id FROM variants v JOIN products p ON p.id = v.product_id WHERE v.id = ?`, Number(it.variantId));
    if (!v || v.status !== 'active') { errors.push({ variantId: it.variantId, error: 'This item is no longer available.' }); continue; }
    const price = promoPrice(v.product_id, v.category_id, v.price ?? v.pprice).price;
    if (v.stock < qty) errors.push({ variantId: v.id, error: v.stock ? `Only ${v.stock} left in this size.` : 'Sold out in this size.' });
    lines.push({ variantId: v.id, productId: v.product_id, slug: v.slug, name: v.pname, sku: v.sku, size: v.size, color: v.color,
      image: v.image || J(v.images, [])[0] || '', price, qty, stock: v.stock, lineTotal: price * qty });
  }
  const subtotal = lines.reduce((a, l) => a + l.lineTotal, 0);

  let discount = 0, freeShip = false, coupon = null, couponError = '';
  if (couponCode) {
    const c = findCoupon(couponCode);
    if (!c) couponError = 'That code is not valid.';
    else if (subtotal < (c.min_subtotal || 0)) couponError = 'Your bag does not meet the minimum for this code.';
    else if (c.once_per_customer && email && get(`SELECT 1 FROM orders WHERE coupon_code = ? COLLATE NOCASE AND email = ? COLLATE NOCASE AND payment_status = 'paid' LIMIT 1`, c.code, String(email).trim())) couponError = 'You’ve already used this code.';
    else {
      coupon = { code: c.code, type: c.type, value: c.value };
      if (c.type === 'percent') discount = Math.round(subtotal * Math.min(100, c.value) / 100);
      else if (c.type === 'fixed') discount = Math.min(c.value, subtotal);
      else if (c.type === 'free_shipping') freeShip = true;
    }
  }

  const zone = zoneFor(country);
  const rates = zone ? all('SELECT * FROM shipping_rates WHERE zone_id = ? AND active = 1 ORDER BY price', zone.id) : [];
  const shippingOptions = rates.map((r) => ({
    id: r.id, name: r.name, min_days: r.min_days, max_days: r.max_days,
    price: (freeShip || (r.free_over != null && subtotal - discount >= r.free_over)) ? 0 : r.price,
    base_price: r.price, free_over: r.free_over
  }));
  const shipping = shippingOptions.find((o) => o.id === Number(shippingRateId)) || shippingOptions[0] || null;
  if (!shipping && lines.length) errors.push({ error: 'We do not ship to this country yet.' });

  const taxRate = parseFloat(settings.tax_rate) || 0;
  const tax = Math.round((subtotal - discount) * taxRate / 100);
  const shippingCost = shipping ? shipping.price : 0;
  return { lines, subtotal, discount, coupon, couponError, shippingOptions, shipping, tax, taxRate,
    total: subtotal - discount + shippingCost + tax, currency: settings.currency || 'usd', errors };
}

// ---------- orders ----------
export function addEvent(orderId, type, message, actor = 'system') {
  run('INSERT INTO order_events (order_id, type, message, actor, created_at) VALUES (?, ?, ?, ?, ?)', orderId, type, message, actor, now());
}

const required = (v, name) => { if (!v || !String(v).trim()) throw new HttpError(400, `${name} is required.`); return String(v).trim(); };

export function createOrder(body, customer) {
  const email = required(body.email, 'Email').toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Please enter a valid email.');
  const a = body.address || {};
  const address = {
    line1: required(a.line1, 'Address'), line2: String(a.line2 || '').trim(), city: required(a.city, 'City'),
    state: String(a.state || '').trim(), postal: required(a.postal, 'Postcode'), country: required(a.country, 'Country').toUpperCase()
  };
  const name = required(body.name, 'Full name');
  const q = quote({ items: body.items, country: address.country, couponCode: body.couponCode, shippingRateId: body.shippingRateId, email });
  if (!q.lines.length) throw new HttpError(400, 'Your bag is empty.');
  if (q.errors.length) throw new HttpError(409, q.errors[0].error);
  if (q.couponError) throw new HttpError(400, q.couponError);

  const out = tx(() => {
    // every buyer gets a customer record (guests have no password) so the back office can keep notes/tags on them
    let custId = customer ? customer.id : null;
    if (!custId) {
      const c = get('SELECT id FROM customers WHERE email = ?', email);
      custId = c ? c.id : Number(run('INSERT INTO customers (email, name, phone, created_at) VALUES (?, ?, ?, ?)', email, name, String(body.phone || '').trim(), now()).lastInsertRowid);
    }
    customer = { id: custId };
    const seq = parseInt(getSettings().order_seq || '1000', 10) + 1;
    setSetting('order_seq', seq);
    for (const l of q.lines) {
      const r = run('UPDATE variants SET stock = stock - ? WHERE id = ? AND stock >= ?', l.qty, l.variantId, l.qty);
      if (!Number(r.changes)) throw new HttpError(409, `${l.name} (${l.size}) just sold out.`);
    }
    if (q.coupon) run('UPDATE coupons SET used_count = used_count + 1 WHERE code = ?', q.coupon.code);
    const token = crypto.randomBytes(16).toString('hex');
    const r = run(`INSERT INTO orders (number, token, customer_id, email, phone, name, address, subtotal, discount, shipping, tax, total, currency,
      status, payment_status, payment_method, shipping_method, shipping_rate_id, coupon_code, notes, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'unpaid', 'stripe', ?, ?, ?, ?, ?, ?)`,
      seq, token, customer ? customer.id : null, email, String(body.phone || '').trim(), name, JSON.stringify(address),
      q.subtotal, q.discount, q.shipping.price, q.tax, q.total, q.currency, q.shipping.name, q.shipping.id,
      q.coupon ? q.coupon.code : '', String(body.notes || '').slice(0, 1000), now(), now());
    const orderId = Number(r.lastInsertRowid);
    for (const l of q.lines) {
      run('INSERT INTO order_items (order_id, product_id, variant_id, name, sku, size, color, image, price, qty) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        orderId, l.productId, l.variantId, l.name, l.sku, l.size, l.color, l.image, l.price, l.qty);
    }
    addEvent(orderId, 'created', `Order placed by ${name} — awaiting Stripe payment.`, 'customer');
    return { order: get('SELECT * FROM orders WHERE id = ?', orderId), quote: q };
  });
  schedule('abandoned_checkout', out.order); // skipped automatically if they pay
  return out;
}

export function orderOut(o, { admin } = {}) {
  if (!o) return null;
  const items = all('SELECT * FROM order_items WHERE order_id = ? ORDER BY id', o.id);
  const out = {
    number: o.number, email: o.email, phone: o.phone, name: o.name, address: J(o.address, {}),
    subtotal: o.subtotal, discount: o.discount, shipping: o.shipping, tax: o.tax, total: o.total, currency: o.currency,
    status: o.status, payment_status: o.payment_status, shipping_method: o.shipping_method,
    carrier: o.carrier, tracking_number: o.tracking_number, tracking_url: o.tracking_url,
    coupon_code: o.coupon_code, notes: o.notes, created_at: o.created_at, updated_at: o.updated_at,
    items: items.map((i) => ({ id: i.id, product_id: i.product_id, variant_id: i.variant_id, name: i.name, sku: i.sku, size: i.size, color: i.color, image: i.image, price: i.price, qty: i.qty }))
  };
  if (admin) {
    Object.assign(out, { id: o.id, token: o.token, customer_id: o.customer_id, stripe_session: o.stripe_session, stripe_payment_intent: o.stripe_payment_intent,
      events: all('SELECT * FROM order_events WHERE order_id = ? ORDER BY id DESC', o.id) });
  } else {
    out.timeline = all(`SELECT type, message, created_at FROM order_events WHERE order_id = ? AND type IN ('created','paid','processing','shipped','delivered','cancelled','refunded') ORDER BY id`, o.id);
  }
  return out;
}

export function releaseStock(o, reason, actor) {
  if (o.stock_released) return;
  for (const i of all('SELECT * FROM order_items WHERE order_id = ?', o.id)) {
    if (i.variant_id) run('UPDATE variants SET stock = stock + ? WHERE id = ?', i.qty, i.variant_id);
  }
  run('UPDATE orders SET stock_released = 1 WHERE id = ?', o.id);
  addEvent(o.id, 'stock', `Stock returned to inventory (${reason}).`, actor);
}

export function markPaid(o, paymentIntent, actor = 'stripe') {
  if (o.payment_status === 'paid') return false;
  run(`UPDATE orders SET payment_status = 'paid', status = CASE WHEN status = 'pending' THEN 'paid' ELSE status END,
    stripe_payment_intent = COALESCE(?, stripe_payment_intent), paid_at = ?, updated_at = ? WHERE id = ?`, paymentIntent || null, now(), now(), o.id);
  addEvent(o.id, 'paid', actor === 'stripe' || actor === 'stripe webhook' ? 'Payment received via Stripe.' : 'Marked as paid.', actor);
  cancelJobs(o.id, 'abandoned_checkout');
  const fresh = get('SELECT * FROM orders WHERE id = ?', o.id);
  trigger('order_confirmation', fresh);
  trigger('admin_new_order', fresh);
  return true;
}

export function cancelOrder(o, reason, actor) {
  if (['cancelled', 'refunded'].includes(o.status)) return;
  run(`UPDATE orders SET status = 'cancelled', updated_at = ? WHERE id = ?`, now(), o.id);
  addEvent(o.id, 'cancelled', reason, actor);
  if (o.payment_status === 'paid') { cancelJobs(o.id); trigger('order_cancelled', get('SELECT * FROM orders WHERE id = ?', o.id)); }
  // never paid → the discount code wasn't really used
  if (o.payment_status !== 'paid' && o.coupon_code) run('UPDATE coupons SET used_count = MAX(0, used_count - 1) WHERE code = ?', o.coupon_code);
  if (!['shipped', 'delivered'].includes(o.status)) releaseStock(get('SELECT * FROM orders WHERE id = ?', o.id), 'cancelled', actor);
}

// ---------- Stripe (REST API, no SDK) ----------
export const stripeEnabled = () => !!getSecret('STRIPE_SECRET_KEY');

function form(obj, prefix = '', out = []) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === 'object') form(v, key, out);
    else out.push(encodeURIComponent(key) + '=' + encodeURIComponent(String(v)));
  }
  return out.join('&');
}

export async function stripe(method, pathName, params) {
  if (!stripeEnabled()) throw new HttpError(503, 'Payments are not switched on yet: add the Stripe secret key in Back office → Settings → Keys & integrations.');
  const base = process.env.STRIPE_API_BASE || 'https://api.stripe.com'; // override only for stripe-mock / tests
  const res = await fetch(base + '/v1' + pathName, {
    method,
    headers: { Authorization: 'Bearer ' + getSecret('STRIPE_SECRET_KEY'), 'Content-Type': 'application/x-www-form-urlencoded' },
    body: method === 'GET' ? undefined : form(params || {})
  });
  const data = await res.json();
  if (!res.ok) throw new HttpError(502, 'Stripe: ' + (data.error && data.error.message || res.status));
  return data;
}

const abs = (origin, u) => (/^https?:/.test(u) ? u : origin + u);

export async function createCheckoutSession(order, q, origin) {
  const items = all('SELECT * FROM order_items WHERE order_id = ?', order.id);
  const line_items = items.map((i) => ({
    quantity: i.qty,
    price_data: {
      currency: order.currency, unit_amount: i.price,
      product_data: { name: i.name, description: [i.color, 'Size ' + i.size].filter(Boolean).join(' · '),
        // Stripe only shows images reachable over https
        ...(origin.startsWith('https') && i.image ? { images: [abs(origin, i.image)] } : {}) }
    }
  }));
  if (order.tax > 0) line_items.push({ quantity: 1, price_data: { currency: order.currency, unit_amount: order.tax, product_data: { name: 'Tax' } } });

  const params = {
    mode: 'payment',
    customer_email: order.email,
    client_reference_id: String(order.number),
    metadata: { order_id: order.id, order_number: order.number },
    payment_intent_data: { metadata: { order_id: order.id, order_number: order.number } },
    line_items,
    shipping_options: [{ shipping_rate_data: { type: 'fixed_amount', display_name: order.shipping_method || 'Shipping',
      fixed_amount: { amount: order.shipping, currency: order.currency } } }],
    expires_at: Math.floor(Date.now() / 1000) + 60 * 60,
    success_url: `${origin}/order/${order.number}?t=${order.token}&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/checkout?cancelled=${order.number}&t=${order.token}`
  };
  if (order.discount > 0) {
    const c = await stripe('POST', '/coupons', { amount_off: order.discount, currency: order.currency, duration: 'once', name: order.coupon_code || 'Discount', max_redemptions: 1 });
    params.discounts = [{ coupon: c.id }];
  }
  const s = await stripe('POST', '/checkout/sessions', params);
  run('UPDATE orders SET stripe_session = ?, updated_at = ? WHERE id = ?', s.id, now(), order.id);
  return s;
}

// Called on the success page and by the sweeper: asks Stripe for the truth.
export async function syncStripe(order) {
  if (!order.stripe_session || order.payment_status === 'paid' || !stripeEnabled()) return order;
  const s = await stripe('GET', '/checkout/sessions/' + order.stripe_session);
  if (s.payment_status === 'paid') markPaid(order, s.payment_intent);
  else if (s.status === 'expired') cancelOrder(order, 'Stripe checkout expired without payment.', 'stripe');
  return get('SELECT * FROM orders WHERE id = ?', order.id);
}

export function verifyWebhook(raw, header, secret) {
  const parts = Object.fromEntries(String(header || '').split(',').map((kv) => kv.split('=')));
  if (!parts.t || !parts.v1) return false;
  if (Math.abs(Date.now() / 1000 - Number(parts.t)) > 300) return false;
  const sig = crypto.createHmac('sha256', secret).update(parts.t + '.' + raw).digest('hex');
  const a = Buffer.from(sig), b = Buffer.from(parts.v1);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Unpaid checkouts hold stock for at most ~70 minutes.
export async function sweepAbandoned() {
  const cutoff = new Date(Date.now() - 70 * 60 * 1000).toISOString();
  for (const o of all(`SELECT * FROM orders WHERE status = 'pending' AND payment_status = 'unpaid' AND created_at < ?`, cutoff)) {
    try {
      const o2 = await syncStripe(o);
      if (o2.payment_status !== 'paid' && o2.status === 'pending') cancelOrder(o2, 'Checkout abandoned — payment never completed.', 'system');
    } catch (e) { console.error('[sweep]', o.number, e.message); }
  }
}
