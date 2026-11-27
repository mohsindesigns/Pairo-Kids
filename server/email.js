// Email: templates, branded layout, sending (Resend or SMTP), automations and a send log.
import nodemailer from 'nodemailer';
import { all, get, run, now, getSettings } from './db.js';
import { getSecret } from './secrets.js';
import { HttpError } from './errors.js';

// key → [name, trigger description, default delay hours, subject, body]
export const TEMPLATES = {
  order_confirmation: ['Order confirmation', 'When a payment succeeds', 0, 'Thank you! Order #{{order_number}} is confirmed 💛',
    'Hi {{first_name}},\n\nThank you for shopping with {{store_name}}! We’ve received your order and we’re getting it ready.\n\n{{order_items}}\n\n**Total paid:** {{order_total}}\n\n{{order_button}}\n\nWe’ll email you again as soon as it’s on its way.'],
  admin_new_order: ['New order alert (to you)', 'When a payment succeeds — sent to your support email', 0, 'New order #{{order_number}} · {{order_total}}',
    'A new order just came in from {{customer_name}}.\n\n{{order_items}}\n\n**Total:** {{order_total}} · **Shipping:** {{shipping_method}}\n\n{{admin_button}}'],
  order_shipped: ['Order shipped', 'When you mark an order as shipped', 0, 'Your order is on its way! 🚚',
    'Hi {{first_name}},\n\nGood news — order #{{order_number}} has left us and is heading your way with {{carrier}}.\n\n{{tracking_button}}\n\n{{order_items}}'],
  order_delivered: ['Order delivered', 'When you mark an order as delivered', 0, 'Your order has arrived 🎉',
    'Hi {{first_name}},\n\nOrder #{{order_number}} has been delivered. We hope your little one loves their new things!\n\nIf anything isn’t quite right, just reply to this email.'],
  review_request: ['Review request', 'Days after delivery', 72, 'How are the new clothes fitting?',
    'Hi {{first_name}},\n\nIt’s been a few days since your order arrived — we’d love to hear how everything fits and feels.\n\n{{review_button}}\n\nThank you for helping other parents choose!'],
  abandoned_checkout: ['Abandoned checkout', 'Hours after a checkout wasn’t paid', 1, 'You left something in your bag',
    'Hi {{first_name}},\n\nLooks like you didn’t quite finish your order. We’ve saved your bag for you — sizes can sell out, so don’t wait too long!\n\n{{order_items}}\n\n{{restore_button}}'],
  order_cancelled: ['Order cancelled', 'When staff cancel a paid order', 0, 'Order #{{order_number}} has been cancelled',
    'Hi {{first_name}},\n\nYour order #{{order_number}} has been cancelled. If you were charged, your refund is on its way.\n\nQuestions? Just reply to this email.'],
  refund_issued: ['Refund issued', 'When you refund through Stripe', 0, 'Your refund for order #{{order_number}}',
    'Hi {{first_name}},\n\nWe’ve issued a refund of {{refund_amount}} for order #{{order_number}}. It usually shows on your statement within 5–10 working days.'],
  welcome_subscriber: ['Newsletter welcome', 'When someone signs up in the footer', 0, 'Welcome to the {{store_name}} family',
    'Hi there,\n\nThanks for signing up! You’ll be first to hear about new drops and little surprises.\n\n{{shop_button}}'],
  welcome_account: ['Account welcome', 'When a customer creates an account', 0, 'Welcome to {{store_name}}',
    'Hi {{first_name}},\n\nYour account is ready. You can see your orders and track deliveries any time.\n\n{{shop_button}}']
};

export function seedTemplates() {
  for (const [key, [name, , delay, subject, body]] of Object.entries(TEMPLATES)) {
    run('INSERT OR IGNORE INTO email_templates (key, name, subject, body, enabled, delay_hours, updated_at) VALUES (?, ?, ?, ?, 1, ?, ?)', key, name, subject, body, delay, now());
  }
}

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const money = (c, cur) => { try { return new Intl.NumberFormat('en', { style: 'currency', currency: (cur || 'usd').toUpperCase() }).format((c || 0) / 100); } catch { return (c / 100).toFixed(2); } };
const origin = () => process.env.PUBLIC_URL || 'http://localhost:5173';
const abs = (u) => (/^https?:/.test(u || '') ? u : origin() + (u || ''));
const button = (label, href) => `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:18px 0"><tr><td style="background:#FF7B5C;border-radius:999px"><a href="${esc(href)}" style="display:inline-block;padding:13px 26px;color:#fff;font-weight:800;text-decoration:none;font-family:Arial,sans-serif">${esc(label)}</a></td></tr></table>`;

function itemsHtml(items, cur) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:8px 0">${items.map((i) => `
    <tr><td style="padding:8px 0;border-bottom:1px solid #F0E3D3;width:60px"><img src="${esc(abs(i.image))}" width="48" alt="" style="background:#FFE4D3;border-radius:8px;display:block"></td>
    <td style="padding:8px;border-bottom:1px solid #F0E3D3;font-family:Arial,sans-serif;font-size:14px;color:#2F2A44"><strong>${esc(i.name)}</strong><br><span style="color:#5E5874">${esc([i.color, i.size].filter(Boolean).join(' · '))} × ${i.qty}</span></td>
    <td align="right" style="padding:8px 0;border-bottom:1px solid #F0E3D3;font-family:Arial,sans-serif;font-size:14px;color:#2F2A44">${money(i.price * i.qty, cur)}</td></tr>`).join('')}</table>`;
}

// Minimal Markdown → email-safe HTML
function md(text, blocks) {
  const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2" style="color:#E85F3F">$1</a>');
  return String(text).split(/\n{2,}/).map((para) => {
    const t = para.trim();
    const block = t.match(/^\{\{(\w+)\}\}$/);
    if (block && blocks[block[1]] !== undefined) return blocks[block[1]];
    if (/^##\s/.test(t)) return `<h2 style="font-family:Arial,sans-serif;font-size:18px;color:#2F2A44;margin:18px 0 6px">${inline(t.replace(/^##\s*/, ''))}</h2>`;
    if (t.split('\n').every((l) => /^[-*]\s/.test(l))) return `<ul style="padding-left:20px;margin:10px 0">${t.split('\n').map((l) => `<li style="margin:4px 0">${inline(l.replace(/^[-*]\s/, ''))}</li>`).join('')}</ul>`;
    return `<p style="margin:0 0 14px">${inline(t).replace(/\n/g, '<br>')}</p>`;
  }).join('');
}

function layout(inner, preheader = '') {
  const s = getSettings();
  return `<!doctype html><html><body style="margin:0;background:#FFF8EF;padding:24px 12px">
<span style="display:none;opacity:0">${esc(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#fff;border-radius:20px;overflow:hidden">
<tr><td style="background:#FF7B5C;padding:22px 28px;font-family:Arial,sans-serif;font-size:24px;font-weight:800;color:#fff;letter-spacing:.02em">${esc(s.brand_word || s.store_name)} <span style="font-size:13px;background:#fff;color:#FF7B5C;border-radius:99px;padding:2px 9px;vertical-align:middle">kids</span></td></tr>
<tr><td style="padding:28px;font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#2F2A44">${inner}</td></tr>
<tr><td style="padding:18px 28px;background:#FFF1E6;font-family:Arial,sans-serif;font-size:12px;color:#5E5874">${esc(s.store_name)}${s.support_email ? ' · ' + esc(s.support_email) : ''}<br><a href="${esc(origin())}" style="color:#5E5874">${esc(origin().replace(/^https?:\/\//, ''))}</a></td></tr>
</table></td></tr></table></body></html>`;
}

export function buildContext(order, extra = {}) {
  const s = getSettings();
  const ctx = { store_name: s.store_name, support_email: s.support_email || '', ...extra };
  const blocks = { shop_button: button('Shop new arrivals', origin() + '/shop') };
  if (order) {
    const items = all('SELECT * FROM order_items WHERE order_id = ?', order.id);
    Object.assign(ctx, {
      customer_name: order.name, first_name: String(order.name).split(' ')[0], order_number: order.number,
      order_total: money(order.total, order.currency), shipping_method: order.shipping_method || '', carrier: order.carrier || 'our courier',
      tracking_number: order.tracking_number || ''
    });
    Object.assign(blocks, {
      order_items: itemsHtml(items, order.currency),
      order_button: button('View your order', `${origin()}/order/${order.number}?t=${order.token}`),
      tracking_button: order.tracking_url ? button('Track your parcel', order.tracking_url) : button('Track your order', `${origin()}/order/${order.number}?t=${order.token}`),
      restore_button: button('Return to my bag', `${origin()}/cart?restore=${order.number}&t=${order.token}`),
      review_button: button('Share your thoughts', `${origin()}/order/${order.number}?t=${order.token}`),
      admin_button: button('Open in back office', `${origin()}/admin/orders/${order.number}`)
    });
    ctx._items = items.map((i) => ({ name: i.name, size: i.size, color: i.color, qty: i.qty }));
  } else {
    ctx.first_name = ctx.first_name || 'there';
    ctx.customer_name = ctx.customer_name || '';
  }
  return { ctx, blocks };
}

const fill = (str, ctx) => String(str).replace(/\{\{(\w+)\}\}/g, (m, k) => (k in ctx && typeof ctx[k] !== 'object' ? String(ctx[k]) : m));

export function render(tpl, ctx, blocks) {
  const subject = fill(tpl.subject, ctx);
  const body = fill(tpl.body, ctx);
  return { subject, html: layout(md(body, blocks), subject), body };
}

// ---------- sending ----------
export function emailConfig() {
  const s = getSettings();
  const provider = s.email_provider || (getSecret('RESEND_API_KEY') ? 'resend' : s.smtp_host ? 'smtp' : 'none');
  return { provider, from: s.email_from || '', ready: provider === 'resend' ? !!getSecret('RESEND_API_KEY') && !!s.email_from : provider === 'smtp' ? !!s.smtp_host && !!s.email_from : false };
}

async function deliver(to, subject, html) {
  const s = getSettings(), cfg = emailConfig();
  if (!cfg.ready) return { status: 'not_sent', error: 'No email provider set up — saved to the log only.' };
  if (cfg.provider === 'resend') {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST', headers: { Authorization: 'Bearer ' + getSecret('RESEND_API_KEY'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: s.email_from, to: [to], subject, html, ...(s.support_email ? { reply_to: s.support_email } : {}) })
    });
    if (!r.ok) { const j = await r.json().catch(() => ({})); return { status: 'failed', error: 'Resend: ' + (j.message || r.status) }; }
    return { status: 'sent' };
  }
  const t = nodemailer.createTransport({ host: s.smtp_host, port: Number(s.smtp_port) || 587, secure: Number(s.smtp_port) === 465,
    auth: s.smtp_user ? { user: s.smtp_user, pass: getSecret('SMTP_PASS') } : undefined });
  await t.sendMail({ from: s.email_from, to, subject, html, ...(s.support_email ? { replyTo: s.support_email } : {}) });
  return { status: 'sent' };
}

export async function sendRaw({ to, subject, html, template = 'custom', orderId = null, customerId = null, ai = false }) {
  let res;
  try { res = await deliver(to, subject, html); } catch (e) { res = { status: 'failed', error: e.message }; }
  run('INSERT INTO email_log (to_email, subject, html, template, order_id, customer_id, status, error, ai, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    to, subject, html, template, orderId, customerId, res.status, res.error || '', ai ? 1 : 0, now());
  return res;
}

export async function sendTemplate(key, { order = null, to = null, extra = {}, force = false } = {}) {
  const tpl = get('SELECT * FROM email_templates WHERE key = ?', key);
  if (!tpl || (!tpl.enabled && !force)) return null;
  const s = getSettings();
  const recipient = key === 'admin_new_order' ? s.support_email : (to || (order && order.email));
  if (!recipient) return null;
  const { ctx, blocks } = buildContext(order, extra);
  let subject = tpl.subject, body = tpl.body, usedAi = false;
  if (tpl.ai_personalize && key !== 'admin_new_order') {
    try {
      const { personalize, aiEnabled } = await import('./ai.js');
      if (aiEnabled()) {
        const out = await personalize({ subject, body, context: { first_name: ctx.first_name, order_number: ctx.order_number, items: ctx._items, shipping_method: ctx.shipping_method } });
        subject = out.subject; body = out.body; usedAi = true;
      }
    } catch (e) { console.error('[email] AI personalisation skipped:', e.message); }
  }
  const r = render({ subject, body }, ctx, blocks);
  return sendRaw({ to: recipient, subject: r.subject, html: r.html, template: key, orderId: order ? order.id : null, customerId: order ? order.customer_id : null, ai: usedAi });
}

// Fire-and-forget: never let email break checkout or the back office.
export function trigger(key, order, extra) {
  const tpl = get('SELECT delay_hours, enabled FROM email_templates WHERE key = ?', key);
  if (!tpl || !tpl.enabled) return;
  if (tpl.delay_hours > 0) return schedule(key, order, tpl.delay_hours);
  sendTemplate(key, { order, extra }).catch((e) => console.error('[email]', key, e.message));
}

export function schedule(key, order, hours, to) {
  const tpl = get('SELECT delay_hours, enabled FROM email_templates WHERE key = ?', key);
  if (!tpl || !tpl.enabled) return;
  const h = hours ?? tpl.delay_hours;
  run('INSERT INTO email_jobs (template, order_id, to_email, send_at, created_at) VALUES (?, ?, ?, ?, ?)', key, order ? order.id : null, to || (order && order.email) || null,
    new Date(Date.now() + h * 3600e3).toISOString(), now());
}

export function cancelJobs(orderId, key) {
  run(`UPDATE email_jobs SET status = 'cancelled' WHERE order_id = ? AND status = 'scheduled'${key ? ' AND template = ?' : ''}`, ...(key ? [orderId, key] : [orderId]));
}

export async function processJobs() {
  for (const j of all(`SELECT * FROM email_jobs WHERE status = 'scheduled' AND send_at <= ? ORDER BY send_at LIMIT 50`, now())) {
    run(`UPDATE email_jobs SET status = 'sending' WHERE id = ?`, j.id);
    const order = j.order_id ? get('SELECT * FROM orders WHERE id = ?', j.order_id) : null;
    // skip jobs that no longer make sense
    if (j.template === 'abandoned_checkout' && (!order || order.payment_status === 'paid')) { run(`UPDATE email_jobs SET status = 'skipped' WHERE id = ?`, j.id); continue; }
    if (j.template === 'review_request' && (!order || order.status !== 'delivered')) { run(`UPDATE email_jobs SET status = 'skipped' WHERE id = ?`, j.id); continue; }
    try {
      const r = await sendTemplate(j.template, { order, to: j.to_email });
      run(`UPDATE email_jobs SET status = ? WHERE id = ?`, r ? r.status : 'skipped', j.id);
    } catch (e) { run(`UPDATE email_jobs SET status = 'failed' WHERE id = ?`, j.id); console.error('[email job]', e.message); }
  }
}

export function preview(key, body) {
  const tpl = body || get('SELECT * FROM email_templates WHERE key = ?', key);
  if (!tpl) throw new HttpError(404, 'Template not found');
  const sample = get('SELECT * FROM orders ORDER BY id DESC LIMIT 1');
  const { ctx, blocks } = buildContext(sample || null, sample ? { refund_amount: money(sample.total, sample.currency) } : { first_name: 'Sam', customer_name: 'Sam Parent', order_number: '1001', order_total: '$54.00', carrier: 'USPS', refund_amount: '$54.00' });
  if (!sample) Object.assign(blocks, { order_items: '<p style="color:#8C86A0">[order items appear here]</p>', order_button: button('View your order', '#'), tracking_button: button('Track your parcel', '#'), restore_button: button('Return to my bag', '#'), review_button: button('Share your thoughts', '#'), admin_button: button('Open in back office', '#') });
  return render(tpl, ctx, blocks);
}

export function customHtml(subject, body) { return layout(md(body, {}), subject); }
