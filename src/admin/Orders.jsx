import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, money, fmtDate, fmtDateTime, countryName, sizeLabel, COUNTRIES } from '../lib/api.js';
import { Page, Status, Pay, useLoad, Modal, Empty, toCents, AiButton, Tabs, downloadCsv, ListToolbar, Pagination, RowActions, CheckAll } from './ui.jsx';

const TABS = [['', 'All'], ['to_fulfil', 'To ship'], ['pending', 'Awaiting payment'], ['shipped', 'Shipped'], ['delivered', 'Delivered'], ['cancelled', 'Cancelled'], ['refunded', 'Refunded']];
const PAY_NAME = { stripe: 'Card', cod: 'Cash on delivery', bank: 'Bank transfer', manual: 'Manual' };
const payName = (m) => PAY_NAME[m] || (m ? m[0].toUpperCase() + m.slice(1) : '—');
const BULK = [['processing', 'Change status to packing'], ['shipped', 'Change status to shipped'], ['delivered', 'Change status to delivered'], ['pick', 'Print pick list']];

export function Orders() {
  const [sp, setSp] = useSearchParams();
  const nav = useNavigate();
  const status = sp.get('status') || '', q = sp.get('q') || '', page = Number(sp.get('page') || 1), pay = sp.get('pay') || '';
  const [sel, setSel] = useState([]);
  const [msg, setMsg] = useState(null);
  const [d, reload] = useLoad(`/admin/orders?status=${status}&pay=${encodeURIComponent(pay)}&q=${encodeURIComponent(q)}&page=${page}`);
  const set = (k, v) => { const n = new URLSearchParams(sp); v ? n.set(k, v) : n.delete(k); if (k !== 'page') n.delete('page'); setSp(n); setSel([]); };
  const count = (k) => !d ? '' : k === 'to_fulfil' ? (d.counts.paid || 0) + (d.counts.processing || 0) : k ? d.counts[k] || 0 : Object.values(d.counts).reduce((a, b) => a + b, 0);
  const pages = d ? Math.max(1, Math.ceil(d.total / d.per)) : 1;
  const toggle = (n) => setSel(sel.includes(n) ? sel.filter((x) => x !== n) : [...sel, n]);
  const run = async (action, numbers) => {
    if (action === 'pick') return nav('/admin/delivery?pick=' + numbers.join(','));
    try {
      const r = await api('/admin/orders/bulk', { body: { numbers, action } });
      setMsg({ ok: true, t: `${r.done.length} order${r.done.length === 1 ? '' : 's'} updated.${r.skipped.length ? ` ${r.skipped.length} skipped because their status doesn't allow that step.` : ''}` });
    } catch (e) { setMsg({ ok: false, t: e.message }); }
    setSel([]); reload();
  };
  const pager = (cls) => d && <div className={cls}><Pagination total={d.total} page={page} pages={pages} onPage={(n) => set('page', String(n))} /></div>;
  return (
    <Page title="Orders" actions={<>
      <Link className="btn btn-ghost btn-sm" to="/admin/delivery">Delivery & pick lists</Link>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => downloadCsv('/orders.csv')}>Export CSV</button>
    </>}>
      <Tabs tabs={TABS.map(([k, l]) => [k, l, count(k)])} value={status} onChange={(k) => set('status', k)} />
      {msg && <div className={`notice ${msg.ok ? 'notice-ok' : 'notice-warn'} notice-x`}><span>{msg.t}</span><button type="button" className="icon-btn" aria-label="Dismiss" onClick={() => setMsg(null)}>✕</button></div>}
      <ListToolbar
        bulk={BULK} selected={sel.length} onBulk={(a) => run(a, sel)}
        filters={<select aria-label="Payment method" value={pay} onChange={(e) => set('pay', e.target.value)}>
          <option value="">All payment methods</option>
          {(d?.methods || []).map((m) => <option key={m} value={m}>{payName(m)}</option>)}
        </select>}
        search={q} onSearch={(v) => set('q', v)} searchLabel="Search Orders" placeholder="Search orders…" />
      {pager('')}
      <div className="card table-wrap">
        {!d ? <p className="muted ad-box-pad">Loading…</p> : d.orders.length === 0 ? <Empty>{q || pay ? 'No orders match these filters.' : 'No orders found.'}</Empty> : (
          <table className="tbl wp-list">
            <thead><tr>
              <th className="chk"><CheckAll rows={d.orders} sel={sel} setSel={setSel} id={(o) => o.number} /></th>
              <th>Order</th><th>Date</th><th>Status</th><th className="hide-sm">Ship to</th><th>Payment</th><th className="num">Total</th>
            </tr></thead>
            <tbody>{d.orders.map((o) => (
              <tr key={o.number}>
                <td className="chk"><input type="checkbox" aria-label={'Select order ' + o.number} checked={sel.includes(o.number)} onChange={() => toggle(o.number)} /></td>
                <td className="col-title">
                  <Link className="rowtitle" to={'/admin/orders/' + o.number}>#{o.number} {o.name}</Link>
                  <RowActions items={[
                    ['View', '/admin/orders/' + o.number],
                    o.status === 'paid' && ['Start packing', () => run('processing', [o.number])],
                    ['paid', 'processing'].includes(o.status) && ['Ship…', '/admin/orders/' + o.number],
                    o.status === 'shipped' && ['Mark delivered', () => run('delivered', [o.number])],
                    ['paid', 'processing'].includes(o.status) && ['Pick list', () => run('pick', [o.number])],
                  ]} />
                </td>
                <td className="small">{fmtDate(o.created_at)}<div className="sub">{new Date(o.created_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</div></td>
                <td><Status s={o.status} />{o.tracking_number && <div className="sub">{o.tracking_number}</div>}</td>
                <td className="small hide-sm">{o.name}<div className="sub">{[o.city, o.country && countryName(o.country)].filter(Boolean).join(', ')}{o.shipping_method ? ' · ' + o.shipping_method : ''}</div></td>
                <td><Pay s={o.payment_status} /><div className="sub">{payName(o.payment_method)}</div></td>
                <td className="num"><strong>{money(o.total, o.currency)}</strong><div className="sub">{o.item_count || 0} item{o.item_count === 1 ? '' : 's'}</div></td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
      {d && d.total > 0 && pager('wp-bottom')}
    </Page>
  );
}

export function OrderDetail() {
  const { number } = useParams();
  const [o, reload, setO] = useLoad('/admin/orders/' + number, [number]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [modal, setModal] = useState('');
  const [note, setNote] = useState('');

  const act = async (fn) => { setBusy(true); setErr(''); try { setO(await fn()); } catch (e) { setErr(e.message); } setBusy(false); };
  const patch = (body) => act(() => api('/admin/orders/' + number, { method: 'PATCH', body }));

  if (!o) return <Page title={'Order #' + number}><p className="muted">Loading…</p></Page>;
  const a = o.address || {};
  const paid = o.payment_status === 'paid';
  const open = !['cancelled', 'refunded'].includes(o.status);

  return (
    <Page
      title={<>Order #{o.number} <Status s={o.status} /> <Pay s={o.payment_status} /></>}
      sub={`Placed ${fmtDateTime(o.created_at)} · ${o.items.reduce((s, i) => s + i.qty, 0)} items · ${money(o.total, o.currency)}`}
      actions={<>
        <Link to="/admin/orders" className="btn btn-ghost btn-sm">← Orders</Link>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setModal('email')}>Email customer</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => window.print()}>Print packing slip</button>
      </>}>
      {err && <p className="notice notice-warn">{err}</p>}

      <div className="ad-flow card">
        <div className="flow-steps">
          {['pending', 'paid', 'processing', 'shipped', 'delivered'].map((s, i, arr) => {
            const cur = arr.indexOf(o.status);
            return <div key={s} className={`flow-step ${i <= cur ? 'done' : ''} ${s === o.status ? 'cur' : ''}`}>{s === 'processing' ? 'packing' : s}</div>;
          })}
        </div>
        <div className="flow-actions">
          {o.status === 'pending' && <>
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => act(() => api(`/admin/orders/${number}/sync`, { body: {} }))}>Check payment with Stripe</button>
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => confirm('Mark as paid? Only do this if you received payment another way.') && patch({ status: 'paid' })}>Mark as paid</button>
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => confirm('Cancel this unpaid order and return its stock?') && patch({ status: 'cancelled', reason: 'Cancelled by staff (unpaid).' })}>Cancel order</button>
          </>}
          {o.status === 'paid' && <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => patch({ status: 'processing' })}>Start packing</button>}
          {['paid', 'processing'].includes(o.status) && <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => setModal('ship')}>Mark as shipped…</button>}
          {o.status === 'shipped' && <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => patch({ status: 'delivered' })}>Mark as delivered</button>}
          {open && paid && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setModal('refund')}>Refund…</button>}
          {open && paid && ['paid', 'processing'].includes(o.status) && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => confirm('Cancel without refunding? Use Refund if the customer should get money back.') && patch({ status: 'cancelled' })}>Cancel</button>}
        </div>
      </div>

      <div className="ad-grid2 ad-grid-detail">
        <div className="stack">
          <section className="card">
            <h2 className="h3">Items</h2>
            <table className="tbl">
              <tbody>{o.items.map((i) => (
                <tr key={i.id}>
                  <td style={{ width: 56 }}><img className="ad-thumb" src={i.image} alt="" /></td>
                  <td><strong>{i.name}</strong><div className="muted small">{[i.color, sizeLabel(i.size)].filter(Boolean).join(' · ')} · SKU {i.sku}</div></td>
                  <td className="num">{money(i.price, o.currency)} × {i.qty}</td>
                  <td className="num"><strong>{money(i.price * i.qty, o.currency)}</strong></td>
                </tr>
              ))}</tbody>
            </table>
            <div className="ad-totals">
              <div><span>Subtotal</span><span>{money(o.subtotal, o.currency)}</span></div>
              {o.discount > 0 && <div><span>Discount ({o.coupon_code})</span><span>−{money(o.discount, o.currency)}</span></div>}
              <div><span>Shipping · {o.shipping_method}</span><span>{money(o.shipping, o.currency)}</span></div>
              {o.tax > 0 && <div><span>Tax</span><span>{money(o.tax, o.currency)}</span></div>}
              <div className="tot"><span>Total</span><span>{money(o.total, o.currency)}</span></div>
            </div>
          </section>

          <section className="card">
            <h2 className="h3">Timeline</h2>
            <form className="ad-note" onSubmit={(e) => { e.preventDefault(); if (note.trim()) { patch({ note }); setNote(''); } }}>
              <input placeholder="Add an internal note…" value={note} onChange={(e) => setNote(e.target.value)} />
              <button className="btn btn-ghost btn-sm" disabled={!note.trim()}>Add</button>
            </form>
            <ul className="ad-timeline">{o.events.map((e) => (
              <li key={e.id} className={`ev-${e.type}`}><div>{e.message}</div><span className="muted small">{fmtDateTime(e.created_at)} · {e.actor}</span></li>
            ))}</ul>
          </section>

          <OrderEmails number={o.number} onSend={() => setModal('email')} key={o.updated_at} />
        </div>

        <div className="stack">
          <section className="card">
            <div className="row-between"><h2 className="h3">Customer</h2><button type="button" className="txtlink small" onClick={() => setModal('contact')}>Edit</button></div>
            <p><strong>{o.name}</strong><br /><a className="txtlink" href={'mailto:' + o.email}>{o.email}</a>{o.phone && <><br />{o.phone}</>}</p>
            {o.customer_id && <Link className="txtlink small" to={'/admin/customers/' + o.customer_id}>Customer profile</Link>}
            {o.notes && <div className="ad-custnote"><span className="eyebrow">Customer note</span><p>{o.notes}</p></div>}
          </section>
          <section className="card">
            <div className="row-between"><h2 className="h3">Shipping address</h2>
              <span className="row" style={{ gap: 10 }}>
                <button type="button" className="txtlink small" onClick={() => navigator.clipboard && navigator.clipboard.writeText([o.name, a.line1, a.line2, `${a.city}${a.state ? ', ' + a.state : ''} ${a.postal}`, countryName(a.country)].filter(Boolean).join('\n'))}>Copy</button>
                <button type="button" className="txtlink small" onClick={() => setModal('contact')}>Edit</button>
              </span></div>
            <p className="addr">{o.name}<br />{a.line1}{a.line2 && <><br />{a.line2}</>}<br />{a.city}{a.state && `, ${a.state}`} {a.postal}<br />{countryName(a.country)}</p>
            <p className="muted small">Method: <strong>{o.shipping_method}</strong></p>
          </section>
          <section className="card">
            <h2 className="h3">Fulfilment</h2>
            {o.tracking_number ? (
              <p>{o.carrier} · <strong>{o.tracking_number}</strong><br />{o.tracking_url && <a className="txtlink small" href={o.tracking_url} target="_blank" rel="noreferrer">Open tracking</a>}</p>
            ) : <p className="muted">No tracking yet.</p>}
            {open && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setModal('ship')}>{o.tracking_number ? 'Edit tracking' : 'Add tracking'}</button>}
          </section>
          <section className="card">
            <h2 className="h3">Payment</h2>
            <p className="small">Stripe · <Pay s={o.payment_status} /></p>
            {o.stripe_payment_intent && <p className="small muted">Payment: <code>{o.stripe_payment_intent}</code></p>}
            {o.stripe_session && <p className="small muted">Session: <code>{o.stripe_session.slice(0, 24)}…</code></p>}
          </section>
        </div>
      </div>

      <PackingSlip o={o} />
      {modal === 'ship' && <ShipModal o={o} onClose={() => setModal('')} onSave={(b) => { setModal(''); patch(b); }} />}
      {modal === 'refund' && <RefundModal o={o} onClose={() => setModal('')} onDone={(x) => { setModal(''); setO(x); }} />}
      {modal === 'contact' && <ContactModal o={o} onClose={() => setModal('')} onSave={(contact) => { setModal(''); patch({ contact }); }} />}
      {modal === 'email' && <EmailModal o={o} onClose={() => setModal('')} onSent={() => { setModal(''); reload(); }} />}
    </Page>
  );
}

function OrderEmails({ number, onSend }) {
  const [d] = useLoad(`/admin/orders/${number}/emails`, [number]);
  return (
    <section className="card">
      <div className="row-between"><h2 className="h3">Emails</h2><button type="button" className="btn btn-ghost btn-sm" onClick={onSend}>Send email</button></div>
      {!d ? <p className="muted">Loading…</p> : d.log.length === 0 && d.scheduled.length === 0 ? <p className="muted small">No emails yet.</p> : (
        <table className="tbl"><tbody>
          {d.scheduled.filter((j) => j.status === 'scheduled').map((j) => <tr key={'j' + j.id}><td>⏱ {j.template.replace(/_/g, ' ')}</td><td className="muted small">scheduled {fmtDateTime(j.send_at)}</td><td></td></tr>)}
          {d.log.map((e) => <tr key={e.id}><td>{e.subject}{e.ai ? <span className="tagmini">AI</span> : null}</td><td className="muted small">{fmtDateTime(e.created_at)}</td><td><span className={`pay pay-${e.status === 'sent' ? 'paid' : e.status === 'failed' ? 'failed' : 'unpaid'}`}>{e.status.replace('_', ' ')}</span></td></tr>)}
        </tbody></table>
      )}
    </section>
  );
}

function EmailModal({ o, onClose, onSent }) {
  const [mode, setMode] = useState('template');
  const [tpl, setTpl] = useState('order_confirmation');
  const [f, setF] = useState({ subject: '', body: '' });
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const send = async (e) => {
    e.preventDefault(); setBusy(true);
    try { const r = await api(`/admin/orders/${o.number}/email`, { body: mode === 'template' ? { template: tpl } : f }); setRes(r); if (r.status === 'sent') setTimeout(onSent, 900); }
    catch (e2) { setRes({ status: 'failed', error: e2.message }); }
    setBusy(false);
  };
  return (
    <Modal title={`Email ${o.name}`} onClose={onClose} wide>
      <Tabs tabs={[['template', 'Resend an automatic email'], ['custom', 'Write a message']]} value={mode} onChange={setMode} />
      <form onSubmit={send}>
        {mode === 'template' ? (
          <div className="field"><label>Email</label>
            <select value={tpl} onChange={(e) => setTpl(e.target.value)}>
              {[['order_confirmation', 'Order confirmation'], ['order_shipped', 'Order shipped (with tracking)'], ['order_delivered', 'Order delivered'], ['review_request', 'Review request'], ['refund_issued', 'Refund issued'], ['order_cancelled', 'Order cancelled']].map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select></div>
        ) : <>
          <div className="row-between" style={{ marginBottom: 8 }}><span className="muted small">To {o.email}</span>
            <AiButton endpoint="/admin/ai/customer-email" body={{ order_number: o.number }} brief briefPlaceholder="e.g. apologise that the hoodie is delayed by 3 days" onResult={(r) => setF(r)} /></div>
          <div className="field"><label>Subject</label><input required value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} /></div>
          <div className="field"><label>Message</label><textarea rows="8" required value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></div>
        </>}
        {res && <p className={res.status === 'sent' ? 'ok' : 'err'}>{res.status === 'sent' ? 'Sent ✓' : res.status === 'not_sent' ? 'Saved to the email log, but not sent — set up an email provider in Email & automation.' : res.error || 'Not sent'}</p>}
        <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Sending…' : 'Send email'}</button>
      </form>
    </Modal>
  );
}

function ContactModal({ o, onClose, onSave }) {
  const [f, setF] = useState({ name: o.name, email: o.email, phone: o.phone || '', address: { ...o.address } });
  const sa = (k) => (e) => setF({ ...f, address: { ...f.address, [k]: e.target.value } });
  return (
    <Modal title="Edit customer & address" onClose={onClose} wide>
      <form onSubmit={(e) => { e.preventDefault(); onSave(f); }}>
        <div className="field-row">
          <div className="field"><label>Name</label><input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
          <div className="field"><label>Email</label><input type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
          <div className="field"><label>Phone</label><input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></div>
        </div>
        <div className="field"><label>Address</label><input required value={f.address.line1 || ''} onChange={sa('line1')} /></div>
        <div className="field"><label>Apartment, suite</label><input value={f.address.line2 || ''} onChange={sa('line2')} /></div>
        <div className="field-row">
          <div className="field"><label>City</label><input required value={f.address.city || ''} onChange={sa('city')} /></div>
          <div className="field"><label>State / region</label><input value={f.address.state || ''} onChange={sa('state')} /></div>
          <div className="field"><label>Postcode</label><input required value={f.address.postal || ''} onChange={sa('postal')} /></div>
        </div>
        <div className="field"><label>Country</label><select value={f.address.country} onChange={sa('country')}>{COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}{!COUNTRIES.find((c) => c[0] === f.address.country) && <option value={f.address.country}>{f.address.country}</option>}</select></div>
        <p className="muted small">Shipping cost isn’t recalculated when you change the address.</p>
        <button className="btn btn-primary btn-block">Save</button>
      </form>
    </Modal>
  );
}

function ShipModal({ o, onClose, onSave }) {
  const [carriers] = useLoad('/admin/carriers');
  const [carrier, setCarrier] = useState(o.carrier || '');
  const [num, setNum] = useState(o.tracking_number || '');
  const [url, setUrl] = useState(o.tracking_url || '');
  const [touched, setTouched] = useState(!!o.tracking_url);
  const [silent, setSilent] = useState(false);
  useEffect(() => { if (carriers && !carrier && carriers[0]) setCarrier(carriers[0].name); }, [carriers]);
  useEffect(() => {
    if (touched || !carriers) return;
    const c = carriers.find((x) => x.name === carrier);
    setUrl(c && c.tracking_url && num ? c.tracking_url.replace('{tracking}', encodeURIComponent(num)) : '');
  }, [carrier, num, touched, carriers]);
  const markShipped = ['paid', 'processing'].includes(o.status);
  return (
    <Modal title={markShipped ? 'Mark as shipped' : 'Tracking details'} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); onSave({ carrier, tracking_number: num.trim(), tracking_url: url.trim(), ...(markShipped ? { status: 'shipped', silent } : {}) }); }}>
        <div className="field"><label>Carrier</label><select value={carrier} onChange={(e) => setCarrier(e.target.value)}>{(carriers || []).filter((c) => c.active).map((c) => <option key={c.id}>{c.name}</option>)}</select></div>
        <div className="field"><label>Tracking number</label><input value={num} onChange={(e) => setNum(e.target.value)} placeholder="Optional but recommended" /></div>
        <div className="field"><label>Tracking link</label><input value={url} onChange={(e) => { setTouched(true); setUrl(e.target.value); }} placeholder="https://…" /></div>
        {markShipped && <label className="radio"><input type="checkbox" checked={!silent} onChange={(e) => setSilent(!e.target.checked)} /> Email the customer that it’s on its way</label>}
        <button className="btn btn-primary btn-block">{markShipped ? 'Mark as shipped' : 'Save tracking'}</button>
      </form>
    </Modal>
  );
}

function RefundModal({ o, onClose, onDone }) {
  const [full, setFull] = useState(true);
  const [amt, setAmt] = useState('');
  const [restock, setRestock] = useState(true);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try { onDone(await api(`/admin/orders/${o.number}/refund`, { body: { amount: full ? null : toCents(amt), restock } })); }
    catch (e2) { setErr(e2.message); setBusy(false); }
  };
  return (
    <Modal title={`Refund order #${o.number}`} onClose={onClose}>
      <form onSubmit={go}>
        <label className="radio"><input type="radio" checked={full} onChange={() => setFull(true)} /> Full refund · {money(o.total, o.currency)}</label>
        <label className="radio"><input type="radio" checked={!full} onChange={() => setFull(false)} /> Partial refund</label>
        {!full && <div className="field"><label>Amount</label><input inputMode="decimal" value={amt} onChange={(e) => setAmt(e.target.value)} placeholder="0.00" required /></div>}
        {full && !['shipped', 'delivered'].includes(o.status) && <label className="radio"><input type="checkbox" checked={restock} onChange={(e) => setRestock(e.target.checked)} /> Put items back into stock</label>}
        <p className="muted small">The money goes back to the customer’s card through Stripe, and they get the “Refund issued” email. This can’t be undone.</p>
        {err && <p className="err">{err}</p>}
        <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Refunding…' : 'Issue refund'}</button>
      </form>
    </Modal>
  );
}

export function PackingSlip({ o }) {
  const a = o.address || {};
  return (
    <div className="print-slip" aria-hidden="true">
      <h1>Packing slip · Order #{o.number}</h1>
      <p>{fmtDate(o.created_at)} · {o.shipping_method}</p>
      <div className="slip-cols">
        <div><strong>Ship to</strong><br />{o.name}<br />{a.line1}{a.line2 && <><br />{a.line2}</>}<br />{a.city}{a.state && `, ${a.state}`} {a.postal}<br />{countryName(a.country)}{o.phone && <><br />{o.phone}</>}</div>
        {o.notes && <div><strong>Note</strong><br />{o.notes}</div>}
      </div>
      <table><thead><tr><th>✓</th><th>Item</th><th>SKU</th><th>Qty</th></tr></thead>
        <tbody>{o.items.map((i) => <tr key={i.id}><td>☐</td><td>{i.name} — {i.color} · {sizeLabel(i.size)}</td><td>{i.sku}</td><td>{i.qty}</td></tr>)}</tbody></table>
      <p>Thank you for shopping with us! 💛</p>
    </div>
  );
}
