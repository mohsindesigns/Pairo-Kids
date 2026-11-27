import React, { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useStore } from '../store/StoreContext.jsx';
import { api, money, sizeLabel, countryName, fmtDate, fmtDateTime } from '../lib/api.js';
import { IconCheck, IconTruck } from '../components/Icons.jsx';

const STEPS = [['paid', 'Paid'], ['processing', 'Packing'], ['shipped', 'Shipped'], ['delivered', 'Delivered']];

export function OrderView({ o }) {
  const a = o.address || {};
  const idx = STEPS.findIndex((s) => s[0] === o.status);
  const closed = ['cancelled', 'refunded'].includes(o.status);
  return (
    <>
      {!closed && o.status !== 'pending' && (
        <ol className="steps" aria-label="Order progress">
          {STEPS.map(([k, l], i) => <li key={k} className={i <= idx ? 'done' : ''}><span className="step-dot">{i <= idx ? <IconCheck size={14} /> : i + 1}</span>{l}</li>)}
        </ol>
      )}
      {closed && <p className="notice notice-warn">This order was {o.status}.</p>}
      {o.tracking_number && (
        <div className="card track-card">
          <IconTruck />
          <div className="grow"><strong>{o.carrier || 'Tracking'}</strong><div className="muted small">{o.tracking_number}</div></div>
          {o.tracking_url && <a className="btn btn-primary btn-sm" href={o.tracking_url} target="_blank" rel="noreferrer">Track parcel</a>}
        </div>
      )}
      <div className="cart-layout">
        <div className="card">
          <ul className="sum-items">
            {o.items.map((i) => (
              <li key={i.id}>
                <span className="sum-thumb"><img src={i.image} alt="" /><b>{i.qty}</b></span>
                <span className="grow"><span className="block">{i.name}</span><span className="muted small">{[i.color, sizeLabel(i.size)].filter(Boolean).join(' · ')}</span></span>
                <span>{money(i.price * i.qty, o.currency)}</span>
              </li>
            ))}
          </ul>
          <div className="sum-totals">
            <div className="sum-row"><span>Subtotal</span><span>{money(o.subtotal, o.currency)}</span></div>
            {o.discount > 0 && <div className="sum-row ok"><span>Discount {o.coupon_code && `(${o.coupon_code})`}</span><span>−{money(o.discount, o.currency)}</span></div>}
            <div className="sum-row"><span>Shipping · {o.shipping_method}</span><span>{o.shipping ? money(o.shipping, o.currency) : 'Free'}</span></div>
            {o.tax > 0 && <div className="sum-row"><span>Tax</span><span>{money(o.tax, o.currency)}</span></div>}
            <div className="sum-row sum-total"><span>Total</span><strong>{money(o.total, o.currency)}</strong></div>
          </div>
        </div>
        <aside className="card">
          <h2 className="h3">Delivering to</h2>
          <p className="addr">{o.name}<br />{a.line1}{a.line2 && <>, {a.line2}</>}<br />{a.city}{a.state && `, ${a.state}`} {a.postal}<br />{countryName(a.country)}</p>
          <p className="muted small">Confirmation sent to {o.email}</p>
          {o.timeline && o.timeline.length > 0 && (
            <>
              <h2 className="h3" style={{ marginTop: 20 }}>Updates</h2>
              <ul className="timeline">{o.timeline.slice().reverse().map((e, i) => <li key={i}><span className="muted small">{fmtDateTime(e.created_at)}</span><span>{e.message}</span></li>)}</ul>
            </>
          )}
        </aside>
      </div>
    </>
  );
}

export default function OrderPage() {
  const { number } = useParams();
  const [sp] = useSearchParams();
  const t = sp.get('t') || '';
  const { clearCart } = useStore();
  const [o, setO] = useState(undefined);
  const [err, setErr] = useState('');
  const tries = useRef(0), cleared = useRef(false);

  useEffect(() => {
    let timer;
    const load = () => api(`/orders/${number}?t=${encodeURIComponent(t)}`).then((d) => {
      setO(d);
      if (d.payment_status === 'paid' && !cleared.current) { cleared.current = true; clearCart(); }
      if (d.status === 'pending' && tries.current++ < 10) timer = setTimeout(load, 2500);
    }).catch((e) => { setErr(e.message); setO(null); });
    load();
    return () => clearTimeout(timer);
  }, [number, t]);

  const pay = async () => {
    try { const r = await api(`/orders/${number}/pay?t=${encodeURIComponent(t)}`, { body: {} }); window.location.href = r.url; }
    catch (e) { setErr(e.message); }
  };

  if (o === undefined) return <div className="wrap page"><p className="muted">Loading your order…</p></div>;
  if (o === null) return (
    <div className="wrap page empty"><h1 className="h1">Order not found</h1><p className="muted">{err}</p><Link to="/track" className="btn btn-primary">Track an order</Link></div>
  );
  const paid = o.payment_status === 'paid';
  return (
    <div className="wrap page narrow">
      <div className="order-hero">
        <div className={`order-badge ${paid ? 'ok' : ''}`}>{paid ? <IconCheck size={30} /> : '…'}</div>
        <div>
          <div className="eyebrow muted">Order #{o.number} · {fmtDate(o.created_at)}</div>
          <h1 className="h1">{paid ? `Thank you, ${o.name.split(' ')[0]}!` : o.status === 'pending' ? 'Confirming your payment…' : `Order ${o.status}`}</h1>
          <p className="muted">{paid ? 'Your order is confirmed. We’ll email you when it ships.' : o.status === 'pending' ? 'This usually takes a few seconds. Keep this page open.' : ''}</p>
          {o.status === 'pending' && tries.current > 9 && <button className="btn btn-primary" onClick={pay}>Complete payment</button>}
        </div>
      </div>
      <OrderView o={o} />
      <p className="center" style={{ marginTop: 30 }}><Link to="/shop" className="btn btn-ghost">Keep shopping</Link></p>
    </div>
  );
}
