// Back-office dashboard report: every number on the Dashboard for a chosen date range,
// compared with the period of the same length right before it.
//   GET /api/admin/dashboard/report?from=YYYY-MM-DD&to=YYYY-MM-DD&tz=<minutes east of UTC>
import { get, all, getSettings } from './db.js';

const PAID = `payment_status = 'paid' AND status NOT IN ('cancelled','refunded')`;
const DAY = 864e5;
const safe = (fn, d) => { try { return fn(); } catch { return d; } };

// local calendar day (YYYY-MM-DD) -> UTC ISO instant of its midnight
const startIso = (day, tz) => new Date(Date.parse(day + 'T00:00:00Z') - tz * 60e3).toISOString();
const addDays = (day, n) => new Date(Date.parse(day + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
const span = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / DAY) + 1;

function periodStats(from, to, tz) {
  const a = startIso(from, tz), b = startIso(addDays(to, 1), tz);
  const mod = `${tz >= 0 ? '+' : ''}${tz} minutes`;
  const sales = get(`SELECT COALESCE(SUM(total),0) AS net, COUNT(*) AS orders FROM orders WHERE ${PAID} AND created_at >= ? AND created_at < ?`, a, b);
  const items = get(`SELECT COALESCE(SUM(i.qty),0) AS v FROM order_items i JOIN orders o ON o.id = i.order_id
    WHERE o.payment_status = 'paid' AND o.status NOT IN ('cancelled','refunded') AND o.created_at >= ? AND o.created_at < ?`, a, b).v;
  const refunds = get(`SELECT COALESCE(SUM(total),0) AS v, COUNT(*) AS n FROM orders WHERE status = 'refunded' AND COALESCE(updated_at, created_at) >= ? AND COALESCE(updated_at, created_at) < ?`, a, b);
  // customers whose first paid order falls in the period
  const firsts = all(`SELECT lower(email) AS e, MIN(created_at) AS first FROM orders WHERE payment_status = 'paid' GROUP BY lower(email)`);
  const buyers = all(`SELECT DISTINCT lower(email) AS e FROM orders WHERE ${PAID} AND created_at >= ? AND created_at < ?`, a, b).map((r) => r.e);
  const firstOf = new Map(firsts.map((r) => [r.e, r.first]));
  const newBuyers = buyers.filter((e) => (firstOf.get(e) || '') >= a).length;

  // daily series
  const byDay = new Map(all(`SELECT substr(datetime(created_at, '${mod}'),1,10) AS d, SUM(total) AS net, COUNT(*) AS orders FROM orders
    WHERE ${PAID} AND created_at >= ? AND created_at < ? GROUP BY d`, a, b).map((r) => [r.d, r]));
  const itemsByDay = new Map(all(`SELECT substr(datetime(o.created_at, '${mod}'),1,10) AS d, SUM(i.qty) AS v FROM order_items i JOIN orders o ON o.id = i.order_id
    WHERE o.payment_status = 'paid' AND o.status NOT IN ('cancelled','refunded') AND o.created_at >= ? AND o.created_at < ? GROUP BY d`, a, b).map((r) => [r.d, r.v]));
  const refByDay = new Map(all(`SELECT substr(datetime(COALESCE(updated_at, created_at), '${mod}'),1,10) AS d, SUM(total) AS v FROM orders
    WHERE status = 'refunded' AND COALESCE(updated_at, created_at) >= ? AND COALESCE(updated_at, created_at) < ? GROUP BY d`, a, b).map((r) => [r.d, r.v]));
  const newByDay = new Map();
  for (const e of buyers) { const f = firstOf.get(e); if (f && f >= a) { const d = new Date(Date.parse(f) + tz * 60e3).toISOString().slice(0, 10); newByDay.set(d, (newByDay.get(d) || 0) + 1); } }
  const days = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const r = byDay.get(d) || {};
    days.push({ date: d, net: r.net || 0, orders: r.orders || 0, items: itemsByDay.get(d) || 0, refunds: refByDay.get(d) || 0, newCustomers: newByDay.get(d) || 0 });
  }
  return {
    from, to, net: sales.net, orders: sales.orders, aov: sales.orders ? Math.round(sales.net / sales.orders) : 0,
    items, newCustomers: newBuyers, buyers: buyers.length, refunds: refunds.v, refundCount: refunds.n, days, a, b
  };
}

export function dashboardReport(q) {
  const tz = Math.max(-840, Math.min(840, parseInt(q.tz, 10) || 0));
  const today = new Date(Date.now() + tz * 60e3).toISOString().slice(0, 10);
  const ok = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
  let to = ok(q.to) ? q.to : today, from = ok(q.from) ? q.from : addDays(to, -29);
  if (from > to) [from, to] = [to, from];
  if (span(from, to) > 400) from = addDays(to, -399);
  const len = span(from, to);
  const cur = periodStats(from, to, tz);
  const prev = periodStats(addDays(from, -len), addDays(from, -1), tz);
  const low = parseInt(getSettings().low_stock || '3', 10);

  const topCur = all(`SELECT COALESCE(i.product_id, 0) AS pid, i.name, SUM(i.qty) AS units, SUM(i.qty * i.price) AS net FROM order_items i JOIN orders o ON o.id = i.order_id
    WHERE o.payment_status = 'paid' AND o.status NOT IN ('cancelled','refunded') AND o.created_at >= ? AND o.created_at < ? GROUP BY i.name ORDER BY net DESC LIMIT 6`, cur.a, cur.b);
  const prevNet = new Map(all(`SELECT i.name, SUM(i.qty * i.price) AS net FROM order_items i JOIN orders o ON o.id = i.order_id
    WHERE o.payment_status = 'paid' AND o.status NOT IN ('cancelled','refunded') AND o.created_at >= ? AND o.created_at < ? GROUP BY i.name`, prev.a, prev.b).map((r) => [r.name, r.net]));

  const payMix = all(`SELECT COALESCE(NULLIF(payment_method,''),'other') AS method, COUNT(*) AS orders, SUM(total) AS net FROM orders
    WHERE ${PAID} AND created_at >= ? AND created_at < ? GROUP BY method ORDER BY net DESC`, cur.a, cur.b);
  const byStatus = Object.fromEntries(all('SELECT status, COUNT(*) AS n FROM orders GROUP BY status').map((r) => [r.status, r.n]));

  // checkouts started in the period that were never paid
  const started = get('SELECT COUNT(*) AS v FROM orders WHERE created_at >= ? AND created_at < ?', cur.a, cur.b).v;
  const abandoned = get(`SELECT COUNT(*) AS n, COALESCE(SUM(total),0) AS v FROM orders WHERE payment_status <> 'paid' AND status IN ('pending','cancelled') AND created_at >= ? AND created_at < ?`, cur.a, cur.b);
  const reminded = safe(() => get(`SELECT COUNT(DISTINCT j.order_id) AS v FROM email_jobs j JOIN orders o ON o.id = j.order_id
    WHERE j.template = 'abandoned_checkout' AND j.status = 'sent' AND o.created_at >= ? AND o.created_at < ?`, cur.a, cur.b).v, 0);
  const recovered = safe(() => get(`SELECT COUNT(DISTINCT o.id) AS n, COALESCE(SUM(o.total),0) AS v FROM orders o JOIN email_jobs j ON j.order_id = o.id
    WHERE j.template = 'abandoned_checkout' AND j.status = 'sent' AND o.payment_status = 'paid' AND o.created_at >= ? AND o.created_at < ?`, cur.a, cur.b), { n: 0, v: 0 });

  const totalCustomers = get('SELECT COUNT(*) AS v FROM customers').v;
  const newAccounts = get('SELECT COUNT(*) AS v FROM customers WHERE created_at >= ? AND created_at < ?', cur.a, cur.b).v;

  const strip = ({ a, b, ...rest }) => rest;
  return {
    range: { from, to, days: len, prevFrom: prev.from, prevTo: prev.to, today },
    cur: strip(cur), prev: strip(prev),
    topProducts: topCur.map((p) => ({ ...p, prev: prevNet.get(p.name) || 0 })),
    recent: all('SELECT number, name, total, currency, status, payment_status, payment_method, created_at FROM orders ORDER BY id DESC LIMIT 6'),
    totalOrders: get('SELECT COUNT(*) AS v FROM orders').v,
    payMix, byStatus,
    carts: { started, abandoned: abandoned.n, abandonedValue: abandoned.v, reminded, recovered: recovered.n, recoveredValue: recovered.v },
    customers: { newBuyers: cur.newCustomers, returning: Math.max(0, cur.buyers - cur.newCustomers), buyers: cur.buyers, newAccounts, total: totalCustomers },
    attention: attention(low)
  };
}

// The "Needs your attention" queue (also used by the notifications bell)
export function attention(low) {
  low = low ?? parseInt(getSettings().low_stock || '3', 10);
  const c = (sql, ...p) => safe(() => get(sql, ...p).v, 0);
  return [
    { key: 'to_pack', label: 'Orders waiting to be packed', sub: 'Paid, not packed yet', n: c(`SELECT COUNT(*) AS v FROM orders WHERE status = 'paid'`), to: '/admin/orders?status=to_fulfil', tone: 'warn' },
    { key: 'no_tracking', label: 'Packed with no tracking number', sub: 'Add tracking so the customer can follow it', n: c(`SELECT COUNT(*) AS v FROM orders WHERE status = 'processing' AND COALESCE(tracking_number,'') = ''`), to: '/admin/orders?status=to_fulfil', tone: 'warn' },
    { key: 'pending', label: 'Awaiting payment', sub: 'Checkout started, not paid yet', n: c(`SELECT COUNT(*) AS v FROM orders WHERE status = 'pending'`), to: '/admin/orders?status=pending', tone: 'info' },
    { key: 'messages', label: 'New contact messages', sub: 'From the Contact page', n: c(`SELECT COUNT(*) AS v FROM contact_messages WHERE status = 'new'`), to: '/admin/messages', tone: 'warn' },
    { key: 'low', label: 'Low stock', sub: `${low} or fewer left`, n: c(`SELECT COUNT(*) AS v FROM variants v JOIN products p ON p.id = v.product_id WHERE p.status = 'active' AND v.stock > 0 AND v.stock <= ?`, low), to: '/admin/inventory', tone: 'warn' },
    { key: 'out', label: 'Out of stock', sub: 'Sizes customers can’t buy', n: c(`SELECT COUNT(*) AS v FROM variants v JOIN products p ON p.id = v.product_id WHERE p.status = 'active' AND v.stock <= 0`), to: '/admin/inventory', tone: 'warn' },
    { key: 'drafts', label: 'Draft products', sub: 'Not visible in the shop yet', n: c(`SELECT COUNT(*) AS v FROM products WHERE status = 'draft'`), to: '/admin/products', tone: 'info' }
  ];
}
