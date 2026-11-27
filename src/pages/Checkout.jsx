import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useStore } from '../store/StoreContext.jsx';
import { api, money, sizeLabel, COUNTRIES } from '../lib/api.js';
import { IconLock, IconBack } from '../components/Icons.jsx';

const ADDR_KEY = 'oc_checkout_v1';

export default function Checkout() {
  const { cart, customer, settings } = useStore();
  const [sp] = useSearchParams();
  const saved = (() => { try { return JSON.parse(localStorage.getItem(ADDR_KEY)) || {}; } catch { return {}; } })();
  const [f, setF] = useState({ email: '', name: '', phone: '', line1: '', line2: '', city: '', state: '', postal: '', country: 'US', notes: '', ...saved });
  const [coupon, setCoupon] = useState('');
  const [applied, setApplied] = useState('');
  const [rate, setRate] = useState(null);
  const [q, setQ] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [notice, setNotice] = useState('');
  const once = useRef(false);

  useEffect(() => {
    if (customer) setF((x) => ({ ...x, email: x.email || customer.email, name: x.name || customer.name }));
  }, [customer]);

  // Returned from Stripe without paying: release the held stock, keep the bag.
  useEffect(() => {
    const n = sp.get('cancelled'), t = sp.get('t');
    if (n && t && !once.current) {
      once.current = true;
      api(`/orders/${n}/cancel?t=${t}`, { body: {} }).catch(() => {});
      setNotice('Payment was cancelled — nothing was charged. Your bag is still here whenever you are ready.');
    }
  }, [sp]);

  useEffect(() => {
    if (!cart.length) return;
    const t = setTimeout(() => {
      api('/cart/quote', { body: { items: cart.map((l) => ({ variantId: l.variantId, qty: l.qty })), country: f.country, couponCode: applied, shippingRateId: rate, email: f.email } })
        .then((d) => { setQ(d); if (d.shipping && d.shipping.id !== rate) setRate(d.shipping.id); })
        .catch(() => {});
    }, 150);
    return () => clearTimeout(t);
  }, [cart, f.country, applied, rate]);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setErr(''); setBusy(true);
    try {
      const { notes, ...addr } = f;
      localStorage.setItem(ADDR_KEY, JSON.stringify({ ...addr, notes: '' }));
      const r = await api('/checkout', { body: {
        items: cart.map((l) => ({ variantId: l.variantId, qty: l.qty })),
        email: f.email, name: f.name, phone: f.phone, notes: f.notes,
        address: { line1: f.line1, line2: f.line2, city: f.city, state: f.state, postal: f.postal, country: f.country },
        shippingRateId: rate, couponCode: applied
      } });
      window.location.href = r.url; // Stripe Checkout
    } catch (e2) { setErr(e2.message); setBusy(false); }
  };

  if (!cart.length) return (
    <div className="wrap page empty">
      <h1 className="h1">Nothing to check out</h1>
      {notice && <p className="notice">{notice}</p>}
      <Link className="btn btn-primary btn-lg" to="/shop">Back to the shop</Link>
    </div>
  );

  return (
    <div className="wrap page">
      <Link to="/cart" className="txtlink small row" style={{ justifyContent: 'flex-start', gap: 6 }}><IconBack size={14} /> Back to bag</Link>
      <h1 className="h1">Checkout</h1>
      {notice && <p className="notice">{notice}</p>}
      {!settings.stripe && <p className="notice notice-warn">Payments are not switched on yet (Stripe keys missing). Orders can’t be completed until the store owner adds them.</p>}
      <form className="co-layout" onSubmit={submit}>
        <div className="co-form">
          <fieldset className="card">
            <legend>Contact</legend>
            <div className="field"><label htmlFor="co-email">Email</label><input id="co-email" type="email" required autoComplete="email" value={f.email} onChange={set('email')} /></div>
            <div className="field"><label htmlFor="co-phone">Phone <span className="muted">(for delivery updates, optional)</span></label><input id="co-phone" type="tel" autoComplete="tel" value={f.phone} onChange={set('phone')} /></div>
            {!customer && <p className="small muted">Have an account? <Link to="/account" className="txtlink">Sign in</Link> to see this order later.</p>}
          </fieldset>

          <fieldset className="card">
            <legend>Delivery address</legend>
            <div className="field"><label htmlFor="co-name">Full name</label><input id="co-name" required autoComplete="name" value={f.name} onChange={set('name')} /></div>
            <div className="field"><label htmlFor="co-country">Country</label>
              <select id="co-country" autoComplete="country" value={f.country} onChange={(e) => { setRate(null); setF({ ...f, country: e.target.value }); }}>
                {COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
              </select>
            </div>
            <div className="field"><label htmlFor="co-l1">Address</label><input id="co-l1" required autoComplete="address-line1" value={f.line1} onChange={set('line1')} /></div>
            <div className="field"><label htmlFor="co-l2">Apartment, suite <span className="muted">(optional)</span></label><input id="co-l2" autoComplete="address-line2" value={f.line2} onChange={set('line2')} /></div>
            <div className="field-row">
              <div className="field"><label htmlFor="co-city">City</label><input id="co-city" required autoComplete="address-level2" value={f.city} onChange={set('city')} /></div>
              <div className="field"><label htmlFor="co-state">State / region</label><input id="co-state" autoComplete="address-level1" value={f.state} onChange={set('state')} /></div>
              <div className="field"><label htmlFor="co-postal">Postcode</label><input id="co-postal" required autoComplete="postal-code" value={f.postal} onChange={set('postal')} /></div>
            </div>
          </fieldset>

          <fieldset className="card">
            <legend>Delivery method</legend>
            {q && q.shippingOptions.length === 0 && <p className="err">Sorry, we don’t ship to this country yet.</p>}
            {q && q.shippingOptions.map((o) => (
              <label key={o.id} className={`ship-opt ${rate === o.id ? 'on' : ''}`}>
                <input type="radio" name="ship" checked={rate === o.id} onChange={() => setRate(o.id)} />
                <span className="grow"><strong>{o.name}</strong>{o.min_days != null && <span className="muted small"> · {o.min_days}–{o.max_days} working days</span>}
                  {o.free_over != null && o.price > 0 && <span className="muted small block">Free over {money(o.free_over)}</span>}</span>
                <strong>{o.price === 0 ? 'Free' : money(o.price)}</strong>
              </label>
            ))}
            <div className="field" style={{ marginTop: 14 }}><label htmlFor="co-notes">Order note <span className="muted">(optional — gift message, delivery instructions)</span></label><textarea id="co-notes" rows="2" value={f.notes} onChange={set('notes')} /></div>
          </fieldset>
        </div>

        <aside className="card summary co-summary">
          <h2 className="h3">Order summary</h2>
          <ul className="sum-items">
            {(q ? q.lines : cart).map((l) => (
              <li key={l.variantId}>
                <span className="sum-thumb"><img src={l.image} alt="" /><b>{l.qty}</b></span>
                <span className="grow"><span className="block">{l.name}</span><span className="muted small">{[l.color, sizeLabel(l.size)].filter(Boolean).join(' · ')}</span></span>
                <span>{money(l.price * l.qty)}</span>
              </li>
            ))}
          </ul>
          {q && q.errors.filter((x) => x.variantId).map((x) => <p key={x.variantId} className="err small">{x.error}</p>)}

          <div className="coupon">
            <input placeholder="Discount code" value={coupon} onChange={(e) => setCoupon(e.target.value)} aria-label="Discount code" />
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setApplied(coupon.trim())}>Apply</button>
          </div>
          {q && q.couponError && <p className="err small">{q.couponError}</p>}
          {q && q.coupon && <p className="ok small">Code {q.coupon.code} applied <button type="button" className="txtlink small" onClick={() => { setApplied(''); setCoupon(''); }}>remove</button></p>}

          {q && (
            <div className="sum-totals">
              <div className="sum-row"><span>Subtotal</span><span>{money(q.subtotal)}</span></div>
              {q.discount > 0 && <div className="sum-row ok"><span>Discount</span><span>−{money(q.discount)}</span></div>}
              <div className="sum-row"><span>Shipping</span><span>{q.shipping ? (q.shipping.price ? money(q.shipping.price) : 'Free') : '—'}</span></div>
              {q.tax > 0 && <div className="sum-row"><span>Tax ({q.taxRate}%)</span><span>{money(q.tax)}</span></div>}
              <div className="sum-row sum-total"><span>Total</span><strong>{money(q.total)}</strong></div>
            </div>
          )}
          {err && <p className="err" role="alert">{err}</p>}
          <button className="btn btn-primary btn-lg btn-block" type="submit" disabled={busy || !q || q.errors.length > 0 || !q.shipping}>
            <IconLock size={16} /> {busy ? 'Opening secure payment…' : `Pay ${q ? money(q.total) : ''} with Stripe`}
          </button>
          <p className="muted small center">You’ll be taken to Stripe’s secure page to pay by card, Apple Pay or Google Pay.</p>
        </aside>
      </form>
    </div>
  );
}
