import express from 'express';
import { all, get, run, now, getSettings } from './db.js';
import { hashPassword, checkPassword, startSession, endSession, sessionUser } from './auth.js';
import { getHome, seoSettings, metaFor } from './content.js';
import { trigger, sendTemplate, cancelJobs, sendRaw, customHtml } from './email.js';
import { blogPublic } from './blog.js';
import { HttpError, listProducts, findProduct, quote, createOrder, orderOut, createCheckoutSession, syncStripe, stripeEnabled, cancelOrder, addEvent } from './shop.js';

const r = express.Router();
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const originOf = (req) => process.env.PUBLIC_URL || `${req.headers['x-forwarded-proto'] || req.protocol}://${req.headers['x-forwarded-host'] || req.get('host')}`;

r.get('/settings', (req, res) => {
  const s = getSettings();
  res.json({ store_name: s.store_name, brand_word: s.brand_word, currency: s.currency, tax_rate: parseFloat(s.tax_rate) || 0,
    announcement: s.announcement, support_email: s.support_email, return_policy: s.return_policy, stripe: stripeEnabled() });
});

// Public, read-only list of active delivery options for the Shipping & returns page (same rates checkout uses)
r.get('/shipping/rates', (req, res) => {
  res.json(all(`SELECT z.name AS zone, z.countries, r.name, r.price, r.free_over, r.min_days, r.max_days
    FROM shipping_rates r JOIN shipping_zones z ON z.id = r.zone_id WHERE r.active = 1 ORDER BY z.id, r.price`)
    .map((x) => ({ ...x, countries: (() => { try { return JSON.parse(x.countries); } catch { return []; } })() })));
});

r.get('/content', (req, res) => {
  const seo = seoSettings();
  res.json({
    home: getHome(),
    pages: all(`SELECT slug, title FROM pages WHERE status = 'published' AND show_in_footer = 1 ORDER BY sort, title`),
    menu: all(`SELECT name, slug FROM categories WHERE show_in_menu = 1 AND EXISTS (SELECT 1 FROM products p WHERE p.category_id = categories.id AND p.status = 'active') ORDER BY sort, name`),
    social: { instagram: seo.social_instagram, facebook: seo.social_facebook, tiktok: seo.social_tiktok, pinterest: seo.social_pinterest },
    ga: seo.ga_measurement_id || ''
  });
});

r.get('/pages/:slug', (req, res) => {
  const p = get(`SELECT slug, title, body, seo_title, seo_description, updated_at FROM pages WHERE slug = ? AND status = 'published'`, req.params.slug);
  if (!p) return res.status(404).json({ error: 'Page not found' });
  res.json(p);
});

r.get('/meta', (req, res) => res.json(metaFor(String(req.query.path || '/'), originOf(req))));

r.get('/categories', (req, res) => {
  res.json(all(`SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id AND p.status = 'active') AS count FROM categories c ORDER BY sort, name`));
});

r.get('/products', (req, res) => {
  const { category, q, age, size, color, sort, featured } = req.query;
  res.json(listProducts({ category, q, age, size, color, sort, featured: featured === '1' }));
});

r.get('/products/:slug', (req, res) => {
  const p = findProduct(req.params.slug);
  if (!p) return res.status(404).json({ error: 'Product not found' });
  const related = listProducts({ category: p.category_slug }).filter((x) => x.id !== p.id).slice(0, 4);
  res.json({ ...p, related });
});


r.post('/cart/quote', (req, res) => res.json(quote(req.body || {})));

r.post('/checkout', wrap(async (req, res) => {
  // No payment provider yet: stop before creating an order, holding stock or scheduling emails.
  if (!stripeEnabled()) throw new HttpError(503, 'Payments are not switched on yet — please try again soon.');
  const customer = sessionUser(req, 'customer');
  const { order } = createOrder(req.body || {}, customer);
  try {
    const s = await createCheckoutSession(order, null, originOf(req));
    res.json({ number: order.number, token: order.token, url: s.url });
  } catch (e) {
    // Payment page couldn't be created: free the stock and drop the follow-up emails straight away.
    cancelJobs(order.id);
    cancelOrder(order, 'Could not start Stripe checkout: ' + e.message, 'system');
    throw e;
  }
}));

function findOrderFor(req) {
  const o = get('SELECT * FROM orders WHERE number = ?', Number(req.params.number));
  if (!o) return null;
  const c = sessionUser(req, 'customer');
  if (req.query.t === o.token || (c && c.id === o.customer_id)) return o;
  return null;
}

r.get('/orders/:number', wrap(async (req, res) => {
  let o = findOrderFor(req);
  if (!o) return res.status(404).json({ error: 'Order not found' });
  if (o.payment_status !== 'paid' && o.stripe_session) { try { o = await syncStripe(o); } catch (e) { /* keep showing pending */ } }
  res.json(orderOut(o));
}));

// Resume payment for a still-pending order (e.g. after "back" on Stripe)
r.post('/orders/:number/pay', wrap(async (req, res) => {
  const o = findOrderFor(req);
  if (!o) return res.status(404).json({ error: 'Order not found' });
  if (o.status !== 'pending' || o.payment_status === 'paid') throw new HttpError(409, 'This order can no longer be paid.');
  const s = await createCheckoutSession(o, null, originOf(req));
  res.json({ url: s.url });
}));

r.post('/orders/:number/cancel', wrap(async (req, res) => {
  const o = findOrderFor(req);
  if (!o) return res.status(404).json({ error: 'Order not found' });
  if (o.status === 'pending' && o.payment_status === 'unpaid') cancelOrder(o, 'Customer left Stripe checkout without paying.', 'customer');
  res.json({ ok: true });
}));

// "Return to my bag" link in the abandoned-checkout email
r.get('/orders/:number/restore', (req, res) => {
  const o = findOrderFor(req);
  if (!o) return res.status(404).json({ error: 'Order not found' });
  const items = all('SELECT variant_id AS variantId, qty FROM order_items WHERE order_id = ?', o.id);
  const q = quote({ items, country: JSON.parse(o.address).country });
  res.json({ lines: q.lines, email: o.email });
});

r.post('/track', (req, res) => {
  const { number, email } = req.body || {};
  const o = get('SELECT * FROM orders WHERE number = ? AND email = ? COLLATE NOCASE', Number(String(number || '').replace(/\D/g, '')), String(email || '').trim());
  if (!o) return res.status(404).json({ error: 'We could not find an order with those details.' });
  res.json({ ...orderOut(o), token: o.token });
});

r.use('/blog', blogPublic);

// ---------- Contact us form ----------
const contactHits = new Map(); // ip -> recent timestamps (simple flood guard: 5 messages per 10 minutes)
const TOPICS = ['Order question', 'Sizing help', 'Returns & refunds', 'Product question', 'Something else'];
r.post('/contact', (req, res) => {
  const b = req.body || {};
  if (b.website) return res.json({ ok: true }); // honeypot field: bots fill it, people never see it
  const name = String(b.name || '').trim().slice(0, 100);
  const email = String(b.email || '').trim().toLowerCase().slice(0, 200);
  const topic = TOPICS.includes(b.topic) ? b.topic : 'Something else';
  const orderNo = String(b.order || '').replace(/[^\w-]/g, '').slice(0, 30);
  const message = String(b.message || '').trim().slice(0, 4000);
  if (!name) return res.status(400).json({ error: 'Please tell us your name.' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Please enter a valid email so we can reply.' });
  if (message.length < 10) return res.status(400).json({ error: 'Please write a little more so we can help.' });
  const ip = req.ip || '', t = Date.now();
  const hits = (contactHits.get(ip) || []).filter((x) => t - x < 10 * 60 * 1000);
  if (hits.length >= 5) return res.status(429).json({ error: 'You’ve sent a few messages already — please wait a little before sending another.' });
  hits.push(t); contactHits.set(ip, hits);
  run('INSERT INTO contact_messages (name, email, topic, order_number, message, created_at) VALUES (?, ?, ?, ?, ?, ?)', name, email, topic, orderNo, message, now());
  const to = getSettings().support_email;
  if (to) {
    const esc = (x) => x.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    const body = `**From:** ${esc(name)} (${esc(email)})\n\n**Topic:** ${topic}${orderNo ? `\n\n**Order:** #${esc(orderNo)}` : ''}\n\n${esc(message)}`;
    sendRaw({ to, subject: `Contact form: ${topic} — ${name}`, html: customHtml('New message from the website', body), template: 'contact_form' }).catch(() => {});
  }
  res.json({ ok: true });
});

r.post('/newsletter', (req, res) => {
  const email = String((req.body || {}).email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Please enter a valid email.' });
  const r2 = run('INSERT OR IGNORE INTO subscribers (email, created_at) VALUES (?, ?)', email, now());
  if (Number(r2.changes)) sendTemplate('welcome_subscriber', { to: email }).catch(() => {});
  res.json({ ok: true });
});

// ---------- customer accounts ----------
r.post('/account/register', (req, res) => {
  const { email, password, name } = req.body || {};
  const e = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return res.status(400).json({ error: 'Please enter a valid email.' });
  if (String(password || '').length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters.' });
  const existing = get('SELECT * FROM customers WHERE email = ?', e);
  if (existing && existing.password_hash) return res.status(409).json({ error: 'An account with this email already exists.' });
  let id;
  if (existing) { run('UPDATE customers SET password_hash = ?, name = ? WHERE id = ?', hashPassword(password), name || existing.name, existing.id); id = existing.id; }
  else id = Number(run('INSERT INTO customers (email, name, password_hash, created_at) VALUES (?, ?, ?, ?)', e, String(name || ''), hashPassword(password), now()).lastInsertRowid);
  // attach earlier guest orders placed with this email
  run('UPDATE orders SET customer_id = ? WHERE email = ? AND customer_id IS NULL', id, e);
  startSession(res, 'customer', id);
  const cu = get('SELECT * FROM customers WHERE id = ?', id);
  sendTemplate('welcome_account', { to: e, extra: { first_name: (cu.name || 'there').split(' ')[0], customer_name: cu.name } }).catch(() => {});
  res.json(get('SELECT id, email, name, phone FROM customers WHERE id = ?', id));
});

r.post('/account/login', (req, res) => {
  const { email, password } = req.body || {};
  const c = get('SELECT * FROM customers WHERE email = ?', String(email || '').trim().toLowerCase());
  if (!c || !checkPassword(password, c.password_hash)) return res.status(401).json({ error: 'Email or password is incorrect.' });
  if (c.blocked) return res.status(403).json({ error: 'This account has been disabled. Please contact us.' });
  startSession(res, 'customer', c.id);
  res.json({ id: c.id, email: c.email, name: c.name, phone: c.phone });
});

r.post('/account/logout', (req, res) => { endSession(req, res, 'customer'); res.json({ ok: true }); });

r.get('/account/me', (req, res) => res.json(sessionUser(req, 'customer')));

r.get('/account/orders', (req, res) => {
  const c = sessionUser(req, 'customer');
  if (!c) return res.status(401).json({ error: 'Not signed in' });
  res.json(all('SELECT * FROM orders WHERE customer_id = ? ORDER BY id DESC', c.id).map((o) => ({ ...orderOut(o), token: o.token })));
});

export default r;
export { addEvent };
