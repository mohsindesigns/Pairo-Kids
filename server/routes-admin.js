import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { all, get, run, tx, now, getSettings, setSetting, DATA_DIR } from './db.js';
import { checkPassword, hashPassword, startSession, endSession, sessionUser, requireAdmin } from './auth.js';
import { HttpError, listProducts, findProduct, orderOut, addEvent, cancelOrder, releaseStock, markPaid, stripe, stripeEnabled, syncStripe } from './shop.js';
import { slugify } from './seed.js';
import { trigger, schedule, cancelJobs } from './email.js';

export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const r = express.Router();
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const cents = (v) => (v === '' || v == null ? null : Math.round(Number(v)));
const actor = (req) => req.admin.email;

// ---------- auth ----------
r.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  const a = get('SELECT * FROM admins WHERE email = ?', String(email || '').trim().toLowerCase());
  if (!a || !checkPassword(password, a.password_hash)) return res.status(401).json({ error: 'Email or password is incorrect.' });
  startSession(res, 'admin', a.id);
  res.json({ id: a.id, email: a.email, name: a.name, role: a.role || 'owner' });
});
r.post('/logout', (req, res) => { endSession(req, res, 'admin'); res.json({ ok: true }); });
r.get('/me', (req, res) => res.json(sessionUser(req, 'admin')));

r.use(requireAdmin);

r.post('/password', (req, res) => {
  const { current, next: nw } = req.body || {};
  const a = get('SELECT * FROM admins WHERE id = ?', req.admin.id);
  if (!checkPassword(current, a.password_hash)) return res.status(400).json({ error: 'Current password is incorrect.' });
  if (String(nw || '').length < 10) return res.status(400).json({ error: 'New password must be at least 10 characters.' });
  run('UPDATE admins SET password_hash = ? WHERE id = ?', hashPassword(nw), a.id);
  res.json({ ok: true });
});

// ---------- dashboard ----------
r.get('/dashboard', (req, res) => {
  const since30 = new Date(Date.now() - 30 * 864e5).toISOString();
  const paid = `payment_status = 'paid' AND status NOT IN ('cancelled','refunded')`;
  const low = parseInt(getSettings().low_stock || '3', 10);
  const days = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10);
    const row = get(`SELECT COALESCE(SUM(total),0) AS revenue, COUNT(*) AS orders FROM orders WHERE ${paid} AND substr(created_at,1,10) = ?`, d);
    days.push({ date: d, ...row });
  }
  res.json({
    revenue30: get(`SELECT COALESCE(SUM(total),0) AS v FROM orders WHERE ${paid} AND created_at >= ?`, since30).v,
    orders30: get(`SELECT COUNT(*) AS v FROM orders WHERE ${paid} AND created_at >= ?`, since30).v,
    toFulfil: get(`SELECT COUNT(*) AS v FROM orders WHERE status IN ('paid','processing')`).v,
    pendingPayment: get(`SELECT COUNT(*) AS v FROM orders WHERE status = 'pending'`).v,
    customers: get(`SELECT COUNT(DISTINCT email) AS v FROM orders`).v,
    avgOrder: get(`SELECT COALESCE(AVG(total),0) AS v FROM orders WHERE ${paid}`).v,
    days,
    lowStock: all(`SELECT v.id, v.sku, v.size, v.color, v.stock, p.name, p.id AS product_id FROM variants v JOIN products p ON p.id = v.product_id
      WHERE p.status = 'active' AND v.stock <= ? ORDER BY v.stock, p.name LIMIT 12`, low),
    recent: all('SELECT * FROM orders ORDER BY id DESC LIMIT 8').map((o) => ({ number: o.number, name: o.name, total: o.total, status: o.status, payment_status: o.payment_status, created_at: o.created_at })),
    topProducts: all(`SELECT i.name, SUM(i.qty) AS qty, SUM(i.qty * i.price) AS revenue FROM order_items i JOIN orders o ON o.id = i.order_id
      WHERE o.${paid.replace(/ AND status/, ' AND o.status')} GROUP BY i.name ORDER BY qty DESC LIMIT 5`),
    stripe: stripeEnabled()
  });
});

// ---------- orders ----------
r.get('/orders', (req, res) => {
  const { status, q } = req.query;
  const page = Math.max(1, parseInt(req.query.page, 10) || 1), per = 25;
  const where = [], args = [];
  if (status === 'to_fulfil') where.push(`status IN ('paid','processing')`);
  else if (status) { where.push('status = ?'); args.push(status); }
  if (q) { where.push('(CAST(number AS TEXT) LIKE ? OR name LIKE ? OR email LIKE ? OR tracking_number LIKE ?)'); args.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`); }
  const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const total = get(`SELECT COUNT(*) AS n FROM orders ${w}`, ...args).n;
  const rows = all(`SELECT o.*, (SELECT SUM(qty) FROM order_items WHERE order_id = o.id) AS item_count FROM orders o ${w} ORDER BY id DESC LIMIT ? OFFSET ?`, ...args, per, (page - 1) * per);
  const counts = Object.fromEntries(all('SELECT status, COUNT(*) AS n FROM orders GROUP BY status').map((x) => [x.status, x.n]));
  res.json({ total, page, per, counts, orders: rows.map((o) => ({ number: o.number, name: o.name, email: o.email, total: o.total, currency: o.currency, status: o.status,
    payment_status: o.payment_status, shipping_method: o.shipping_method, country: JSON.parse(o.address || '{}').country, item_count: o.item_count, tracking_number: o.tracking_number, created_at: o.created_at })) });
});

const loadOrder = (n) => { const o = get('SELECT * FROM orders WHERE number = ?', Number(n)); if (!o) throw new HttpError(404, 'Order not found'); return o; };

r.get('/orders/:number', (req, res) => res.json(orderOut(loadOrder(req.params.number), { admin: true })));

const FLOW = ['pending', 'paid', 'processing', 'shipped', 'delivered'];
const LABEL = { processing: 'Marked as processing (packing).', shipped: 'Marked as shipped.', delivered: 'Marked as delivered.', paid: 'Marked as paid manually.' };

r.patch('/orders/:number', wrap(async (req, res) => {
  const o = loadOrder(req.params.number), b = req.body || {}, who = actor(req);
  if (b.contact) {
    const c = b.contact, a = c.address || JSON.parse(o.address);
    run('UPDATE orders SET name = ?, email = ?, phone = ?, address = ?, updated_at = ? WHERE id = ?',
      String(c.name ?? o.name), String(c.email ?? o.email).toLowerCase(), String(c.phone ?? o.phone), JSON.stringify(a), now(), o.id);
    addEvent(o.id, 'note', 'Customer details / shipping address edited.', who);
  }
  if (b.carrier !== undefined || b.tracking_number !== undefined || b.tracking_url !== undefined) {
    run('UPDATE orders SET carrier = ?, tracking_number = ?, tracking_url = ?, updated_at = ? WHERE id = ?',
      String(b.carrier ?? o.carrier), String(b.tracking_number ?? o.tracking_number), String(b.tracking_url ?? o.tracking_url), now(), o.id);
    if ((b.tracking_number ?? o.tracking_number) !== o.tracking_number) addEvent(o.id, 'tracking', `Tracking set: ${b.carrier || o.carrier || ''} ${b.tracking_number}`.trim(), who);
  }
  if (b.status && b.status !== o.status) {
    if (b.status === 'cancelled') cancelOrder(o, b.reason || 'Cancelled by staff.', who);
    else if (FLOW.includes(b.status)) {
      if (['cancelled', 'refunded'].includes(o.status)) throw new HttpError(409, 'Cancelled or refunded orders cannot be reopened.');
      if (b.status !== 'pending' && o.payment_status !== 'paid' && b.status !== 'paid') throw new HttpError(409, 'This order has not been paid yet.');
      if (b.status === 'paid') markPaid(o, null, who);
      const stamp = { processing: 'packed_at', shipped: 'shipped_at', delivered: 'delivered_at' }[b.status];
      run(`UPDATE orders SET status = ?, ${stamp ? stamp + ' = ?, ' : ''}updated_at = ? WHERE id = ?`, ...(stamp ? [b.status, now(), now(), o.id] : [b.status, now(), o.id]));
      if (b.status !== 'paid') addEvent(o.id, b.status, LABEL[b.status] || `Status changed to ${b.status}.`, who);
      const fresh = get('SELECT * FROM orders WHERE id = ?', o.id);
      if (b.status === 'shipped' && !b.silent) trigger('order_shipped', fresh);
      if (b.status === 'delivered' && !b.silent) { trigger('order_delivered', fresh); schedule('review_request', fresh); }
    } else throw new HttpError(400, 'Unknown status');
  }
  if (b.note) addEvent(o.id, 'note', String(b.note).slice(0, 2000), who);
  res.json(orderOut(get('SELECT * FROM orders WHERE id = ?', o.id), { admin: true }));
}));

r.post('/orders/:number/refund', wrap(async (req, res) => {
  const o = loadOrder(req.params.number), who = actor(req);
  if (o.payment_status !== 'paid') throw new HttpError(409, 'Only paid orders can be refunded.');
  const amount = req.body && req.body.amount ? Math.round(Number(req.body.amount)) : null;
  if (o.stripe_payment_intent) {
    await stripe('POST', '/refunds', { payment_intent: o.stripe_payment_intent, ...(amount ? { amount } : {}), metadata: { order_number: o.number } });
  } else throw new HttpError(409, 'No Stripe payment is attached to this order.');
  const full = !amount || amount >= o.total;
  if (full) {
    run(`UPDATE orders SET status = 'refunded', payment_status = 'refunded', updated_at = ? WHERE id = ?`, now(), o.id);
    if (req.body && req.body.restock && !['shipped', 'delivered'].includes(o.status)) releaseStock(o, 'refunded', who);
  }
  addEvent(o.id, 'refunded', full ? 'Full refund issued via Stripe.' : `Partial refund of ${(amount / 100).toFixed(2)} issued via Stripe.`, who);
  if (full) cancelJobs(o.id);
  trigger('refund_issued', get('SELECT * FROM orders WHERE id = ?', o.id), { refund_amount: new Intl.NumberFormat('en', { style: 'currency', currency: o.currency.toUpperCase() }).format((amount || o.total) / 100) });
  res.json(orderOut(get('SELECT * FROM orders WHERE id = ?', o.id), { admin: true }));
}));

r.post('/orders/:number/sync', wrap(async (req, res) => {
  const o = await syncStripe(loadOrder(req.params.number));
  res.json(orderOut(o, { admin: true }));
}));

// ---------- products ----------
r.get('/products', (req, res) => res.json(listProducts({ includeDrafts: true, q: req.query.q, category: req.query.category })));
r.get('/products/:id', (req, res) => {
  const p = findProduct(Number(req.params.id), true);
  if (!p) return res.status(404).json({ error: 'Not found' });
  res.json(p);
});

function saveProduct(id, b) {
  const name = String(b.name || '').trim();
  if (!name) throw new HttpError(400, 'Name is required.');
  if (!(Number(b.price) >= 0)) throw new HttpError(400, 'Price is required.');
  let slug = slugify(b.slug || name);
  const clash = get('SELECT id FROM products WHERE slug = ? AND id != ?', slug, id || 0);
  if (clash) slug += '-' + crypto.randomBytes(2).toString('hex');
  const rackSlot = id ? (get('SELECT rack_slot FROM products WHERE id = ?', id) || {}).rack_slot ?? null : null; // the rack is arranged in 3D rack
  const vals = [name, slug, String(b.description || ''), String(b.details || ''), b.category_id ? Number(b.category_id) : null, cents(b.price), cents(b.compare_at),
    JSON.stringify(Array.isArray(b.images) ? b.images : []), ['active', 'draft', 'archived'].includes(b.status) ? b.status : 'draft', b.featured ? 1 : 0, rackSlot, String(b.badge || ''),
    String(b.seo_title || ''), String(b.seo_description || ''), String(b.tags || ''), now()];
  return tx(() => {
    if (id) run(`UPDATE products SET name=?, slug=?, description=?, details=?, category_id=?, price=?, compare_at=?, images=?, status=?, featured=?, rack_slot=?, badge=?, seo_title=?, seo_description=?, tags=?, updated_at=? WHERE id=?`, ...vals, id);
    else id = Number(run(`INSERT INTO products (name, slug, description, details, category_id, price, compare_at, images, status, featured, rack_slot, badge, seo_title, seo_description, tags, updated_at, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, ...vals, now()).lastInsertRowid);
    if (Array.isArray(b.variants)) {
      const keep = [];
      b.variants.forEach((v, i) => {
        if (!String(v.size || '').trim()) return;
        const row = [String(v.sku || ''), String(v.size).trim(), String(v.color || ''), String(v.color_hex || ''), String(v.image || ''), cents(v.price), Math.max(0, parseInt(v.stock, 10) || 0), i];
        if (v.id && get('SELECT id FROM variants WHERE id = ? AND product_id = ?', v.id, id)) {
          run('UPDATE variants SET sku=?, size=?, color=?, color_hex=?, image=?, price=?, stock=?, sort=? WHERE id=?', ...row, v.id); keep.push(Number(v.id));
        } else keep.push(Number(run('INSERT INTO variants (sku, size, color, color_hex, image, price, stock, sort, product_id) VALUES (?,?,?,?,?,?,?,?,?)', ...row, id).lastInsertRowid));
      });
      const ids = all('SELECT id FROM variants WHERE product_id = ?', id).map((x) => x.id);
      ids.filter((x) => !keep.includes(x)).forEach((x) => run('DELETE FROM variants WHERE id = ?', x));
    }
    return findProduct(id, true);
  });
}

r.post('/products', (req, res) => res.json(saveProduct(null, req.body || {})));
r.put('/products/:id', (req, res) => res.json(saveProduct(Number(req.params.id), req.body || {})));
r.delete('/products/:id', (req, res) => {
  const id = Number(req.params.id);
  const used = get('SELECT 1 FROM order_items WHERE product_id = ? LIMIT 1', id);
  if (used) { run(`UPDATE products SET status = 'archived', rack_slot = NULL WHERE id = ?`, id); return res.json({ archived: true }); }
  run('DELETE FROM products WHERE id = ?', id);
  res.json({ deleted: true });
});

// Raw image upload: body is the file, ?name= the original filename
r.post('/upload', express.raw({ type: 'image/*', limit: '8mb' }), (req, res) => {
  const ext = ({ 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif', 'image/avif': '.avif' })[req.headers['content-type']];
  if (!ext || !req.body || !req.body.length) return res.status(400).json({ error: 'Upload a JPG, PNG, WebP, GIF or AVIF image.' });
  const base = slugify(path.parse(String(req.query.name || 'image')).name).slice(0, 40) || 'image';
  const file = `${base}-${crypto.randomBytes(4).toString('hex')}${ext}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, file), req.body);
  res.json({ url: '/uploads/' + file });
});

// ---------- inventory ----------
r.get('/inventory', (req, res) => {
  res.json(all(`SELECT v.*, p.name AS product_name, p.status AS product_status FROM variants v JOIN products p ON p.id = v.product_id
    WHERE p.status != 'archived' ORDER BY p.name, v.sort, v.id`));
});
r.patch('/inventory/:id', (req, res) => {
  const v = get('SELECT * FROM variants WHERE id = ?', Number(req.params.id));
  if (!v) return res.status(404).json({ error: 'Not found' });
  const b = req.body || {};
  const stock = b.adjust != null ? Math.max(0, v.stock + parseInt(b.adjust, 10)) : Math.max(0, parseInt(b.stock, 10) || 0);
  run('UPDATE variants SET stock = ? WHERE id = ?', stock, v.id);
  res.json({ ...v, stock });
});

// ---------- categories ----------
r.get('/categories', (req, res) => res.json(all(`SELECT c.*, (SELECT COUNT(*) FROM products WHERE category_id = c.id) AS count FROM categories c ORDER BY sort, name`)));
const catVals = (b) => [String(b.name).trim(), slugify(b.slug || b.name), b.description || '', Number(b.sort) || 0, b.image || '', b.seo_title || '', b.seo_description || '', b.show_in_menu === false || b.show_in_menu === 0 ? 0 : 1];
r.post('/categories', (req, res) => {
  const b = req.body || {};
  if (!b.name) return res.status(400).json({ error: 'Name is required.' });
  const id = run('INSERT INTO categories (name, slug, description, sort, image, seo_title, seo_description, show_in_menu) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', ...catVals(b)).lastInsertRowid;
  res.json(get('SELECT * FROM categories WHERE id = ?', id));
});
r.put('/categories/:id', (req, res) => {
  const b = req.body || {};
  if (!b.name) return res.status(400).json({ error: 'Name is required.' });
  run('UPDATE categories SET name = ?, slug = ?, description = ?, sort = ?, image = ?, seo_title = ?, seo_description = ?, show_in_menu = ? WHERE id = ?', ...catVals(b), Number(req.params.id));
  res.json(get('SELECT * FROM categories WHERE id = ?', Number(req.params.id)));
});
r.delete('/categories/:id', (req, res) => { run('DELETE FROM categories WHERE id = ?', Number(req.params.id)); res.json({ ok: true }); });

// ---------- shipping ----------
r.get('/shipping', (req, res) => {
  res.json(all('SELECT * FROM shipping_zones ORDER BY id').map((z) => ({ ...z, countries: JSON.parse(z.countries), rates: all('SELECT * FROM shipping_rates WHERE zone_id = ? ORDER BY price', z.id) })));
});
const countriesIn = (c) => (Array.isArray(c) ? c : String(c || '').split(',')).map((x) => String(x).trim().toUpperCase()).filter(Boolean);
r.post('/shipping/zones', (req, res) => {
  const id = run('INSERT INTO shipping_zones (name, countries) VALUES (?, ?)', req.body.name || 'New zone', JSON.stringify(countriesIn(req.body.countries))).lastInsertRowid;
  res.json({ id: Number(id) });
});
r.put('/shipping/zones/:id', (req, res) => { run('UPDATE shipping_zones SET name = ?, countries = ? WHERE id = ?', req.body.name, JSON.stringify(countriesIn(req.body.countries)), Number(req.params.id)); res.json({ ok: true }); });
r.delete('/shipping/zones/:id', (req, res) => { run('DELETE FROM shipping_zones WHERE id = ?', Number(req.params.id)); res.json({ ok: true }); });
const rateVals = (b) => [String(b.name || 'Shipping'), cents(b.price) || 0, cents(b.free_over), b.min_days === '' || b.min_days == null ? null : Number(b.min_days), b.max_days === '' || b.max_days == null ? null : Number(b.max_days), b.active === false || b.active === 0 ? 0 : 1];
r.post('/shipping/rates', (req, res) => { run('INSERT INTO shipping_rates (name, price, free_over, min_days, max_days, active, zone_id) VALUES (?,?,?,?,?,?,?)', ...rateVals(req.body), Number(req.body.zone_id)); res.json({ ok: true }); });
r.put('/shipping/rates/:id', (req, res) => { run('UPDATE shipping_rates SET name=?, price=?, free_over=?, min_days=?, max_days=?, active=? WHERE id=?', ...rateVals(req.body), Number(req.params.id)); res.json({ ok: true }); });
r.delete('/shipping/rates/:id', (req, res) => { run('DELETE FROM shipping_rates WHERE id = ?', Number(req.params.id)); res.json({ ok: true }); });

// ---------- discounts ----------
r.get('/coupons', (req, res) => res.json(all('SELECT * FROM coupons ORDER BY id DESC')));
const couponVals = (b) => {
  const code = String(b.code || '').trim().toUpperCase();
  if (!code) throw new HttpError(400, 'Code is required.');
  if (!['percent', 'fixed', 'free_shipping'].includes(b.type)) throw new HttpError(400, 'Pick a discount type.');
  return [code, b.type, Math.round(Number(b.value) || 0), cents(b.min_subtotal) || 0, b.usage_limit === '' || b.usage_limit == null ? null : Number(b.usage_limit), b.expires_at || null, b.active === false || b.active === 0 ? 0 : 1,
    b.once_per_customer ? 1 : 0, String(b.description || '')];
};
r.post('/coupons', (req, res) => {
  try { run('INSERT INTO coupons (code, type, value, min_subtotal, usage_limit, expires_at, active, once_per_customer, description) VALUES (?,?,?,?,?,?,?,?,?)', ...couponVals(req.body || {})); }
  catch (e) { if (/UNIQUE/.test(e.message)) throw new HttpError(409, 'That code already exists.'); throw e; }
  res.json({ ok: true });
});
r.put('/coupons/:id', (req, res) => {
  try { run('UPDATE coupons SET code=?, type=?, value=?, min_subtotal=?, usage_limit=?, expires_at=?, active=?, once_per_customer=?, description=? WHERE id=?', ...couponVals(req.body || {}), Number(req.params.id)); }
  catch (e) { if (/UNIQUE/.test(e.message)) throw new HttpError(409, 'That code already exists.'); throw e; }
  res.json({ ok: true });
});
r.delete('/coupons/:id', (req, res) => { run('DELETE FROM coupons WHERE id = ?', Number(req.params.id)); res.json({ ok: true }); });

// ---------- subscribers ----------
r.get('/subscribers', (req, res) => {
  const rows = all('SELECT * FROM subscribers ORDER BY created_at DESC');
  if (req.query.format === 'csv') {
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="subscribers.csv"');
    return res.send('email,subscribed_at\n' + rows.map((x) => `${x.email},${x.created_at}`).join('\n'));
  }
  res.json(rows);
});
r.delete('/subscribers/:email', (req, res) => { run('DELETE FROM subscribers WHERE email = ?', req.params.email); res.json({ ok: true }); });

export default r;
