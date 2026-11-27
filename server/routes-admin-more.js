// Back office: content & SEO, promotions, delivery, customers, email automation, AI, keys, staff, settings.
import express from 'express';
import { all, get, run, tx, now, getSettings, setSetting } from './db.js';
import { requireAdmin, requireOwner, hashPassword } from './auth.js';
import { HttpError } from './errors.js';
import { getHome, saveHome, SEO_KEYS, seoSettings, metaFor } from './content.js';
import { findProduct, orderOut, addEvent, clearPromoCache, stripe, stripeEnabled } from './shop.js';
import { TEMPLATES, preview, sendTemplate, sendRaw, customHtml, emailConfig, trigger, schedule } from './email.js';
import { KEYS, describeSecrets, setSecret, getSecret } from './secrets.js';
import * as ai from './ai.js';
import { slugify } from './seed.js';

const r = express.Router();
r.use(requireAdmin);
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const J = (s, d) => { try { return JSON.parse(s); } catch { return d; } };
const csv = (rows, cols) => [cols.join(','), ...rows.map((r) => cols.map((c) => { const v = r[c] ?? ''; return /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v; }).join(','))].join('\n');
const sendCsv = (res, name, body) => { res.setHeader('Content-Type', 'text/csv'); res.setHeader('Content-Disposition', `attachment; filename="${name}"`); res.send(body); };
const origin = (req) => process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`;

// =============== CONTENT & SEO ===============
r.get('/content/home', (req, res) => res.json(getHome()));
r.put('/content/home', (req, res) => res.json(saveHome(req.body || {})));

r.get('/pages', (req, res) => res.json(all('SELECT * FROM pages ORDER BY sort, title')));
const pageVals = (b) => {
  if (!String(b.title || '').trim()) throw new HttpError(400, 'Title is required.');
  return [String(b.title).trim(), slugify(b.slug || b.title), String(b.body || ''), String(b.seo_title || ''), String(b.seo_description || ''),
    b.status === 'draft' ? 'draft' : 'published', b.show_in_footer ? 1 : 0, Number(b.sort) || 0, now()];
};
r.post('/pages', (req, res) => {
  try { const id = run('INSERT INTO pages (title, slug, body, seo_title, seo_description, status, show_in_footer, sort, updated_at) VALUES (?,?,?,?,?,?,?,?,?)', ...pageVals(req.body || {})).lastInsertRowid; res.json(get('SELECT * FROM pages WHERE id = ?', id)); }
  catch (e) { if (/UNIQUE/.test(e.message)) throw new HttpError(409, 'A page with that URL already exists.'); throw e; }
});
r.put('/pages/:id', (req, res) => {
  try { run('UPDATE pages SET title=?, slug=?, body=?, seo_title=?, seo_description=?, status=?, show_in_footer=?, sort=?, updated_at=? WHERE id=?', ...pageVals(req.body || {}), Number(req.params.id)); }
  catch (e) { if (/UNIQUE/.test(e.message)) throw new HttpError(409, 'A page with that URL already exists.'); throw e; }
  res.json(get('SELECT * FROM pages WHERE id = ?', Number(req.params.id)));
});
r.delete('/pages/:id', (req, res) => { run('DELETE FROM pages WHERE id = ?', Number(req.params.id)); res.json({ ok: true }); });

r.get('/seo', (req, res) => {
  const products = all(`SELECT id, name, slug, seo_title, seo_description, description FROM products WHERE status = 'active' ORDER BY name`);
  const cats = all('SELECT id, name, slug, seo_title, seo_description, description FROM categories ORDER BY sort');
  const pages = all(`SELECT id, title AS name, slug, seo_title, seo_description FROM pages WHERE status = 'published'`);
  const audit = [];
  const check = (kind, x, url, title, desc) => {
    const issues = [];
    if (!x.seo_title) issues.push('No custom SEO title'); else if (x.seo_title.length > 60) issues.push('SEO title over 60 characters');
    if (!x.seo_description) issues.push('No meta description'); else if (x.seo_description.length > 160) issues.push('Meta description over 160 characters');
    audit.push({ kind, id: x.id, name: x.name, url, issues, title, description: desc });
  };
  const o = origin(req);
  products.forEach((p) => { const m = metaFor('/product/' + p.slug, o); check('product', p, '/product/' + p.slug, m.title, m.description); });
  cats.forEach((c) => { const m = metaFor('/shop/' + c.slug, o); check('category', c, '/shop/' + c.slug, m.title, m.description); });
  pages.forEach((p) => { const m = metaFor('/pages/' + p.slug, o); check('page', p, '/pages/' + p.slug, m.title, m.description); });
  res.json({ settings: seoSettings(), audit, home: metaFor('/', o), sitemap: o + '/sitemap.xml', robots: o + '/robots.txt' });
});
r.put('/seo', (req, res) => { const b = req.body || {}; for (const k of SEO_KEYS) if (b[k] !== undefined) setSetting(k, b[k]); res.json(seoSettings()); });
r.put('/seo/item', (req, res) => {
  const { kind, id, seo_title = '', seo_description = '' } = req.body || {};
  const table = { product: 'products', category: 'categories', page: 'pages' }[kind];
  if (!table) throw new HttpError(400, 'Unknown item');
  run(`UPDATE ${table} SET seo_title = ?, seo_description = ? WHERE id = ?`, String(seo_title), String(seo_description), Number(id));
  res.json({ ok: true });
});

// =============== PROMOTIONS ===============
r.get('/promotions', (req, res) => res.json(all('SELECT * FROM promotions ORDER BY id DESC').map((p) => ({ ...p, target_ids: J(p.target_ids, []) }))));
const promoVals = (b) => {
  if (!String(b.name || '').trim()) throw new HttpError(400, 'Give the promotion a name.');
  if (!['percent', 'fixed'].includes(b.type)) throw new HttpError(400, 'Pick a discount type.');
  if (!['all', 'category', 'product'].includes(b.scope)) throw new HttpError(400, 'Pick what it applies to.');
  return [String(b.name).trim(), b.type, Math.max(0, Math.round(Number(b.value) || 0)), b.scope, JSON.stringify((b.target_ids || []).map(Number)), String(b.badge || ''), b.starts_at || null, b.ends_at || null, b.active === false || b.active === 0 ? 0 : 1];
};
r.post('/promotions', (req, res) => { run('INSERT INTO promotions (name, type, value, scope, target_ids, badge, starts_at, ends_at, active, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)', ...promoVals(req.body || {}), now()); clearPromoCache(); res.json({ ok: true }); });
r.put('/promotions/:id', (req, res) => { run('UPDATE promotions SET name=?, type=?, value=?, scope=?, target_ids=?, badge=?, starts_at=?, ends_at=?, active=? WHERE id=?', ...promoVals(req.body || {}), Number(req.params.id)); clearPromoCache(); res.json({ ok: true }); });
r.delete('/promotions/:id', (req, res) => { run('DELETE FROM promotions WHERE id = ?', Number(req.params.id)); clearPromoCache(); res.json({ ok: true }); });

// =============== DELIVERY ===============
r.get('/carriers', (req, res) => res.json(all('SELECT * FROM carriers ORDER BY sort, name')));
r.post('/carriers', (req, res) => { const b = req.body || {}; if (!b.name) throw new HttpError(400, 'Name is required.'); run('INSERT INTO carriers (name, tracking_url, active, sort) VALUES (?, ?, 1, 99)', b.name, b.tracking_url || ''); res.json({ ok: true }); });
r.put('/carriers/:id', (req, res) => { const b = req.body || {}; run('UPDATE carriers SET name = ?, tracking_url = ?, active = ? WHERE id = ?', b.name, b.tracking_url || '', b.active === false ? 0 : 1, Number(req.params.id)); res.json({ ok: true }); });
r.delete('/carriers/:id', (req, res) => { run('DELETE FROM carriers WHERE id = ?', Number(req.params.id)); res.json({ ok: true }); });

const STAGES = { to_pack: `status = 'paid'`, packing: `status = 'processing'`, in_transit: `status = 'shipped'`, delivered: `status = 'delivered'` };
r.get('/delivery', (req, res) => {
  const stage = STAGES[req.query.stage] ? req.query.stage : 'to_pack';
  const counts = Object.fromEntries(Object.entries(STAGES).map(([k, w]) => [k, get(`SELECT COUNT(*) AS n FROM orders WHERE ${w}`).n]));
  const rows = all(`SELECT o.*, (SELECT SUM(qty) FROM order_items WHERE order_id = o.id) AS item_count FROM orders o WHERE ${STAGES[stage]} ORDER BY COALESCE(paid_at, created_at) ${stage === 'delivered' ? 'DESC' : 'ASC'} LIMIT 300`);
  const ageDays = (t) => (t ? Math.floor((Date.now() - new Date(t).getTime()) / 864e5) : null);
  const stats = get(`SELECT AVG((julianday(shipped_at) - julianday(COALESCE(paid_at, created_at)))) AS ship_days, AVG(julianday(delivered_at) - julianday(shipped_at)) AS transit_days FROM orders WHERE shipped_at IS NOT NULL`);
  res.json({ stage, counts, stats, orders: rows.map((o) => {
    const a = J(o.address, {});
    return { number: o.number, name: o.name, email: o.email, item_count: o.item_count, total: o.total, currency: o.currency, shipping_method: o.shipping_method,
      city: a.city, country: a.country, carrier: o.carrier, tracking_number: o.tracking_number, tracking_url: o.tracking_url,
      paid_at: o.paid_at || o.created_at, shipped_at: o.shipped_at, delivered_at: o.delivered_at,
      waiting_days: stage === 'to_pack' || stage === 'packing' ? ageDays(o.paid_at || o.created_at) : stage === 'in_transit' ? ageDays(o.shipped_at) : null };
  }) });
});

r.post('/orders/bulk', (req, res) => {
  const { numbers = [], action, carrier } = req.body || {};
  const FLOW = { processing: ['paid'], shipped: ['paid', 'processing'], delivered: ['shipped'] };
  if (!FLOW[action]) throw new HttpError(400, 'Unknown action');
  const done = [], skipped = [];
  const stamp = { processing: 'packed_at', shipped: 'shipped_at', delivered: 'delivered_at' }[action];
  for (const n of numbers) {
    const o = get('SELECT * FROM orders WHERE number = ?', Number(n));
    if (!o || !FLOW[action].includes(o.status)) { skipped.push(n); continue; }
    run(`UPDATE orders SET status = ?, ${stamp} = ?, carrier = CASE WHEN ? != '' THEN ? ELSE carrier END, updated_at = ? WHERE id = ?`, action, now(), carrier || '', carrier || '', now(), o.id);
    addEvent(o.id, action, { processing: 'Marked as packing.', shipped: 'Marked as shipped.', delivered: 'Marked as delivered.' }[action] + ' (bulk)', req.admin.email);
    const fresh = get('SELECT * FROM orders WHERE id = ?', o.id);
    if (action === 'shipped') trigger('order_shipped', fresh);
    if (action === 'delivered') { trigger('order_delivered', fresh); schedule('review_request', fresh); }
    done.push(n);
  }
  res.json({ done, skipped });
});

r.post('/orders/picklist', (req, res) => {
  const nums = (req.body && req.body.numbers || []).map(Number);
  if (!nums.length) throw new HttpError(400, 'Select some orders first.');
  const ph = nums.map(() => '?').join(',');
  const items = all(`SELECT i.sku, i.name, i.size, i.color, i.image, SUM(i.qty) AS qty, GROUP_CONCAT(o.number) AS orders FROM order_items i JOIN orders o ON o.id = i.order_id
    WHERE o.number IN (${ph}) GROUP BY i.variant_id ORDER BY i.name, i.size`, ...nums);
  const orders = all(`SELECT * FROM orders WHERE number IN (${ph}) ORDER BY number`, ...nums).map((o) => orderOut(o));
  res.json({ items, orders });
});

r.get('/orders.csv', (req, res) => {
  const rows = all('SELECT * FROM orders ORDER BY id DESC').map((o) => {
    const a = J(o.address, {});
    return { number: o.number, date: o.created_at, status: o.status, payment: o.payment_status, name: o.name, email: o.email, phone: o.phone,
      address: [a.line1, a.line2].filter(Boolean).join(' '), city: a.city, state: a.state, postcode: a.postal, country: a.country,
      items: all('SELECT name, size, color, qty FROM order_items WHERE order_id = ?', o.id).map((i) => `${i.qty}x ${i.name} (${i.color} ${i.size})`).join('; '),
      subtotal: (o.subtotal / 100).toFixed(2), discount: (o.discount / 100).toFixed(2), shipping: (o.shipping / 100).toFixed(2), tax: (o.tax / 100).toFixed(2), total: (o.total / 100).toFixed(2),
      currency: o.currency, coupon: o.coupon_code, shipping_method: o.shipping_method, carrier: o.carrier, tracking: o.tracking_number };
  });
  sendCsv(res, 'orders.csv', csv(rows, ['number', 'date', 'status', 'payment', 'name', 'email', 'phone', 'address', 'city', 'state', 'postcode', 'country', 'items', 'subtotal', 'discount', 'shipping', 'tax', 'total', 'currency', 'coupon', 'shipping_method', 'carrier', 'tracking']));
});

r.get('/orders/:number/emails', (req, res) => {
  const o = get('SELECT id FROM orders WHERE number = ?', Number(req.params.number));
  if (!o) throw new HttpError(404, 'Order not found');
  res.json({ log: all('SELECT id, to_email, subject, template, status, error, ai, created_at FROM email_log WHERE order_id = ? ORDER BY id DESC', o.id),
    scheduled: all(`SELECT * FROM email_jobs WHERE order_id = ? ORDER BY send_at`, o.id) });
});
r.post('/orders/:number/email', wrap(async (req, res) => {
  const o = get('SELECT * FROM orders WHERE number = ?', Number(req.params.number));
  if (!o) throw new HttpError(404, 'Order not found');
  const { template, subject, body } = req.body || {};
  let result;
  if (template) result = await sendTemplate(template, { order: o, force: true });
  else {
    if (!subject || !body) throw new HttpError(400, 'Write a subject and message.');
    result = await sendRaw({ to: o.email, subject, html: customHtml(subject, body), template: 'custom', orderId: o.id, customerId: o.customer_id });
  }
  addEvent(o.id, 'email', `Email “${template ? TEMPLATES[template][0] : subject}” → ${result ? result.status.replace('_', ' ') : 'skipped'}.`, req.admin.email);
  res.json(result || { status: 'skipped' });
}));

// =============== PRODUCTS (extras) ===============
r.post('/products/:id/duplicate', (req, res) => {
  const p = get('SELECT * FROM products WHERE id = ?', Number(req.params.id));
  if (!p) throw new HttpError(404, 'Not found');
  const id = tx(() => {
    let slug = p.slug + '-copy', n = 2; while (get('SELECT 1 FROM products WHERE slug = ?', slug)) slug = `${p.slug}-copy-${n++}`;
    const nid = Number(run(`INSERT INTO products (name, slug, description, details, category_id, price, compare_at, images, status, featured, rack_slot, badge, seo_title, seo_description, tags, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'draft', 0, NULL, ?, '', '', ?, ?, ?)`, p.name + ' (copy)', slug, p.description, p.details, p.category_id, p.price, p.compare_at, p.images, p.badge, p.tags || '', now(), now()).lastInsertRowid);
    for (const v of all('SELECT * FROM variants WHERE product_id = ?', p.id)) run('INSERT INTO variants (product_id, sku, size, color, color_hex, image, price, stock, sort) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)', nid, v.sku ? v.sku + '-C' : '', v.size, v.color, v.color_hex, v.image, v.price, v.sort);
    return nid;
  });
  res.json({ id });
});
r.post('/products/bulk', (req, res) => {
  const { ids = [], action, category_id } = req.body || {};
  const set = { active: `status = 'active'`, draft: `status = 'draft'`, archive: `status = 'archived', rack_slot = NULL`, feature: 'featured = 1', unfeature: 'featured = 0', category: 'category_id = ?' }[action];
  if (!set) throw new HttpError(400, 'Unknown action');
  for (const id of ids) run(`UPDATE products SET ${set}, updated_at = ? WHERE id = ?`, ...(action === 'category' ? [category_id || null] : []), now(), Number(id));
  res.json({ ok: true, count: ids.length });
});
r.get('/products.csv', (req, res) => {
  const rows = [];
  for (const p of all(`SELECT p.*, c.name AS cat FROM products p LEFT JOIN categories c ON c.id = p.category_id ORDER BY p.name`))
    for (const v of all('SELECT * FROM variants WHERE product_id = ? ORDER BY sort', p.id))
      rows.push({ product: p.name, slug: p.slug, status: p.status, category: p.cat, sku: v.sku, colour: v.color, size: v.size, price: ((v.price ?? p.price) / 100).toFixed(2), stock: v.stock });
  sendCsv(res, 'products.csv', csv(rows, ['product', 'slug', 'status', 'category', 'sku', 'colour', 'size', 'price', 'stock']));
});

// =============== CUSTOMERS ===============
const custStats = `(SELECT COUNT(*) FROM orders o WHERE o.customer_id = c.id AND o.payment_status IN ('paid','refunded')) AS orders,
  (SELECT COALESCE(SUM(total),0) FROM orders o WHERE o.customer_id = c.id AND o.payment_status = 'paid' AND o.status NOT IN ('cancelled','refunded')) AS spent,
  (SELECT MAX(created_at) FROM orders o WHERE o.customer_id = c.id) AS last_order,
  EXISTS(SELECT 1 FROM subscribers s WHERE s.email = c.email) AS subscribed`;
r.get('/customers', (req, res) => {
  const q = `%${req.query.q || ''}%`;
  let rows = all(`SELECT c.id, c.email, c.name, c.phone, c.tags, c.blocked, c.created_at, c.password_hash IS NOT NULL AS has_account, ${custStats}
    FROM customers c WHERE (c.email LIKE ? OR c.name LIKE ? OR c.tags LIKE ?) ORDER BY COALESCE(last_order, c.created_at) DESC`, q, q, q);
  const seg = req.query.segment;
  if (seg === 'repeat') rows = rows.filter((c) => c.orders > 1);
  if (seg === 'accounts') rows = rows.filter((c) => c.has_account);
  if (seg === 'subscribed') rows = rows.filter((c) => c.subscribed);
  if (seg === 'no_orders') rows = rows.filter((c) => !c.orders);
  if (seg === 'vip') rows = rows.filter((c) => c.spent >= 20000);
  if (req.query.format === 'csv') return sendCsv(res, 'customers.csv', csv(rows.map((c) => ({ ...c, spent: (c.spent / 100).toFixed(2), has_account: c.has_account ? 'yes' : 'no', subscribed: c.subscribed ? 'yes' : 'no' })), ['email', 'name', 'phone', 'orders', 'spent', 'last_order', 'has_account', 'subscribed', 'tags', 'created_at']));
  res.json(rows);
});
r.get('/customers/:id', (req, res) => {
  const c = get(`SELECT c.id, c.email, c.name, c.phone, c.notes, c.tags, c.blocked, c.created_at, c.password_hash IS NOT NULL AS has_account, ${custStats} FROM customers c WHERE c.id = ?`, Number(req.params.id));
  if (!c) throw new HttpError(404, 'Customer not found');
  const orders = all('SELECT * FROM orders WHERE customer_id = ? ORDER BY id DESC', c.id);
  const seen = new Set(), addresses = [];
  for (const o of orders) { const a = J(o.address, {}); const k = [a.line1, a.postal, a.country].join('|'); if (!seen.has(k)) { seen.add(k); addresses.push(a); } }
  res.json({ ...c, addresses,
    order_list: orders.map((o) => ({ number: o.number, total: o.total, currency: o.currency, status: o.status, payment_status: o.payment_status, created_at: o.created_at })),
    emails: all('SELECT id, subject, template, status, created_at FROM email_log WHERE customer_id = ? OR to_email = ? ORDER BY id DESC LIMIT 30', c.id, c.email) });
});
r.put('/customers/:id', (req, res) => {
  const c = get('SELECT * FROM customers WHERE id = ?', Number(req.params.id));
  if (!c) throw new HttpError(404, 'Customer not found');
  const b = req.body || {};
  run('UPDATE customers SET name = ?, phone = ?, notes = ?, tags = ?, blocked = ? WHERE id = ?', String(b.name ?? c.name), String(b.phone ?? c.phone), String(b.notes ?? c.notes), String(b.tags ?? c.tags), b.blocked ? 1 : 0, c.id);
  if (b.blocked) run(`DELETE FROM sessions WHERE kind = 'customer' AND user_id = ?`, c.id);
  if (b.subscribed === true) run('INSERT OR IGNORE INTO subscribers (email, created_at) VALUES (?, ?)', c.email, now());
  if (b.subscribed === false) run('DELETE FROM subscribers WHERE email = ?', c.email);
  res.json({ ok: true });
});
r.post('/customers/:id/email', wrap(async (req, res) => {
  const c = get('SELECT * FROM customers WHERE id = ?', Number(req.params.id));
  if (!c) throw new HttpError(404, 'Customer not found');
  const { subject, body } = req.body || {};
  if (!subject || !body) throw new HttpError(400, 'Write a subject and message.');
  res.json(await sendRaw({ to: c.email, subject, html: customHtml(subject, body), template: 'custom', customerId: c.id }));
}));

// =============== EMAIL & AUTOMATION ===============
r.get('/email', (req, res) => {
  const tpls = all('SELECT * FROM email_templates').map((t) => ({ ...t, trigger: (TEMPLATES[t.key] || [])[1] || '',
    sent_30d: get(`SELECT COUNT(*) AS n FROM email_log WHERE template = ? AND status = 'sent' AND created_at >= ?`, t.key, new Date(Date.now() - 30 * 864e5).toISOString()).n }));
  tpls.sort((a, b) => Object.keys(TEMPLATES).indexOf(a.key) - Object.keys(TEMPLATES).indexOf(b.key));
  const s = getSettings();
  res.json({ templates: tpls, config: { ...emailConfig(), smtp_host: s.smtp_host || '', smtp_port: s.smtp_port || '587', smtp_user: s.smtp_user || '', email_provider: s.email_provider || '', resend: !!getSecret('RESEND_API_KEY'), smtp_pass: !!getSecret('SMTP_PASS') },
    ai: ai.aiEnabled(), brand_voice: s.ai_brand_voice || '',
    scheduled: get(`SELECT COUNT(*) AS n FROM email_jobs WHERE status = 'scheduled'`).n });
});
r.get('/email/templates/:key', (req, res) => {
  const t = get('SELECT * FROM email_templates WHERE key = ?', req.params.key);
  if (!t) throw new HttpError(404, 'Not found');
  res.json({ ...t, trigger: TEMPLATES[t.key][1], defaults: { subject: TEMPLATES[t.key][3], body: TEMPLATES[t.key][4] } });
});
r.put('/email/templates/:key', (req, res) => {
  const b = req.body || {};
  if (!get('SELECT 1 FROM email_templates WHERE key = ?', req.params.key)) throw new HttpError(404, 'Not found');
  run('UPDATE email_templates SET subject = ?, body = ?, enabled = ?, delay_hours = ?, ai_personalize = ?, updated_at = ? WHERE key = ?',
    String(b.subject || ''), String(b.body || ''), b.enabled ? 1 : 0, Math.max(0, Number(b.delay_hours) || 0), b.ai_personalize ? 1 : 0, now(), req.params.key);
  res.json({ ok: true });
});
r.post('/email/preview', (req, res) => { const b = req.body || {}; res.json(preview(b.key, b.subject !== undefined ? { subject: b.subject, body: b.body } : null)); });
r.post('/email/test', wrap(async (req, res) => {
  const to = (req.body && req.body.to) || req.admin.email;
  const b = req.body || {};
  const p = preview(b.key || 'order_confirmation', b.subject !== undefined ? { subject: b.subject, body: b.body } : null);
  res.json(await sendRaw({ to, subject: '[Test] ' + p.subject, html: p.html, template: 'test' }));
}));
r.put('/email/settings', (req, res) => {
  const b = req.body || {};
  for (const k of ['email_provider', 'email_from', 'smtp_host', 'smtp_port', 'smtp_user', 'ai_brand_voice']) if (b[k] !== undefined) setSetting(k, b[k]);
  res.json({ ok: true });
});
r.get('/email/log', (req, res) => {
  const where = req.query.status ? 'WHERE status = ?' : '';
  res.json({ log: all(`SELECT l.id, l.to_email, l.subject, l.template, l.status, l.error, l.ai, l.created_at, o.number AS order_number FROM email_log l LEFT JOIN orders o ON o.id = l.order_id ${where} ORDER BY l.id DESC LIMIT 200`, ...(req.query.status ? [req.query.status] : [])),
    jobs: all(`SELECT j.*, o.number AS order_number FROM email_jobs j LEFT JOIN orders o ON o.id = j.order_id WHERE j.status = 'scheduled' ORDER BY send_at LIMIT 100`) });
});
r.get('/email/log/:id', (req, res) => { const e = get('SELECT * FROM email_log WHERE id = ?', Number(req.params.id)); if (!e) throw new HttpError(404, 'Not found'); res.json(e); });
r.delete('/email/jobs/:id', (req, res) => { run(`UPDATE email_jobs SET status = 'cancelled' WHERE id = ?`, Number(req.params.id)); res.json({ ok: true }); });

// =============== AI WRITING ===============
r.get('/ai/status', (req, res) => res.json({ enabled: ai.aiEnabled(), model: ai.MODEL }));
r.post('/ai/email', wrap(async (req, res) => {
  const { key, subject, body, brief } = req.body || {};
  const t = TEMPLATES[key];
  res.json(await ai.writeEmail({ purpose: t ? `${t[0]} — sent ${t[1].toLowerCase()}` : 'a customer email', current: subject || body ? { subject, body } : null, brief }));
}));
r.post('/ai/customer-email', wrap(async (req, res) => {
  const { customer_id, order_number, brief } = req.body || {};
  const c = customer_id ? get('SELECT name, email FROM customers WHERE id = ?', Number(customer_id)) : get('SELECT name, email FROM orders WHERE number = ?', Number(order_number));
  if (!c) throw new HttpError(404, 'Customer not found');
  res.json(await ai.writeCustomerEmail({ brief, customer: c }));
}));
r.post('/ai/product', wrap(async (req, res) => res.json(await ai.writeProduct(req.body || {}))));
r.post('/ai/seo', wrap(async (req, res) => res.json(await ai.writeSeo(req.body || {}))));
r.post('/ai/page', wrap(async (req, res) => res.json(await ai.writePage(req.body || {}))));

// =============== OWNER ONLY: KEYS, STAFF, SETTINGS ===============
r.get('/keys', requireOwner, (req, res) => res.json({ keys: describeSecrets(), webhook_url: origin(req) + '/api/stripe/webhook' }));
r.put('/keys/:name', requireOwner, (req, res) => {
  if (!KEYS[req.params.name]) throw new HttpError(404, 'Unknown key');
  setSecret(req.params.name, String((req.body && req.body.value) || '').trim());
  res.json({ keys: describeSecrets() });
});
r.post('/keys/:name/test', requireOwner, wrap(async (req, res) => {
  const n = req.params.name;
  if (n === 'STRIPE_SECRET_KEY') { const b = await stripe('GET', '/balance'); return res.json({ ok: true, message: `Connected to Stripe (${b.livemode ? 'LIVE' : 'test'} mode).` }); }
  if (n === 'ANTHROPIC_API_KEY') { await ai.testKey(); return res.json({ ok: true, message: `Claude is connected (${ai.MODEL}).` }); }
  if (n === 'OPENAI_API_KEY') {
    const rr = await fetch('https://api.openai.com/v1/models', { headers: { Authorization: 'Bearer ' + getSecret('OPENAI_API_KEY') } });
    if (!rr.ok) throw new HttpError(400, 'OpenAI rejected the key.');
    return res.json({ ok: true, message: 'OpenAI connected. Check the try-on model in Fit & try-on.' });
  }
  if (n === 'RESEND_API_KEY') {
    const k = getSecret('RESEND_API_KEY'); if (!k) throw new HttpError(400, 'No Resend key saved.');
    const rr = await fetch('https://api.resend.com/domains', { headers: { Authorization: 'Bearer ' + k } });
    if (!rr.ok) throw new HttpError(400, 'Resend rejected the key.');
    const d = await rr.json(); return res.json({ ok: true, message: `Resend connected · ${(d.data || []).length} domain(s).` });
  }
  throw new HttpError(400, 'This key has no automatic test — send a test email instead.');
}));

r.get('/staff', requireOwner, (req, res) => res.json(all(`SELECT id, email, name, COALESCE(role, 'owner') AS role, created_at FROM admins ORDER BY id`)));
r.post('/staff', requireOwner, (req, res) => {
  const { email, name, password, role } = req.body || {};
  const e = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new HttpError(400, 'Enter a valid email.');
  if (String(password || '').length < 10) throw new HttpError(400, 'Password must be at least 10 characters.');
  if (get('SELECT 1 FROM admins WHERE email = ?', e)) throw new HttpError(409, 'That person already has access.');
  run('INSERT INTO admins (email, name, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)', e, String(name || ''), hashPassword(password), role === 'owner' ? 'owner' : 'staff', now());
  res.json({ ok: true });
});
r.put('/staff/:id', requireOwner, (req, res) => {
  const id = Number(req.params.id), role = req.body && req.body.role === 'owner' ? 'owner' : 'staff';
  if (role === 'staff' && get(`SELECT COUNT(*) AS n FROM admins WHERE role = 'owner' AND id != ?`, id).n === 0) throw new HttpError(409, 'There must be at least one owner.');
  run('UPDATE admins SET role = ? WHERE id = ?', role, id);
  res.json({ ok: true });
});
r.delete('/staff/:id', requireOwner, (req, res) => {
  const id = Number(req.params.id);
  if (id === req.admin.id) throw new HttpError(409, 'You can’t remove yourself.');
  if (get(`SELECT role FROM admins WHERE id = ?`, id)?.role === 'owner' && get(`SELECT COUNT(*) AS n FROM admins WHERE role = 'owner'`).n <= 1) throw new HttpError(409, 'There must be at least one owner.');
  run('DELETE FROM sessions WHERE kind = ? AND user_id = ?', 'admin', id);
  run('DELETE FROM admins WHERE id = ?', id);
  res.json({ ok: true });
});

const EDITABLE = ['store_name', 'brand_word', 'currency', 'tax_rate', 'low_stock', 'announcement', 'support_email', 'return_policy'];
r.get('/settings', (req, res) => {
  const s = getSettings(), key = getSecret('STRIPE_SECRET_KEY');
  res.json({ ...Object.fromEntries(EDITABLE.map((k) => [k, s[k] ?? ''])), stripe: stripeEnabled(), stripe_mode: key.startsWith('sk_live') || key.startsWith('rk_live') ? 'live' : 'test', webhook: !!getSecret('STRIPE_WEBHOOK_SECRET') });
});
r.put('/settings', requireOwner, (req, res) => {
  const b = req.body || {};
  for (const k of EDITABLE) if (b[k] !== undefined) setSetting(k, k === 'currency' ? String(b[k]).toLowerCase() : b[k]);
  res.json({ ok: true });
});

export default r;
