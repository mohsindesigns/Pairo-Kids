import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useStore } from '../store/StoreContext.jsx';
import { api, money } from '../lib/api.js';
import { CartLine } from '../components/Layout.jsx';
import { IconLock } from '../components/Icons.jsx';

export default function Cart() {
  const { cart, setQty, subtotal, replaceCart, notify } = useStore();
  const [q, setQ] = useState(null);
  const nav = useNavigate();
  const [sp, setSp] = useSearchParams();

  // "Return to my bag" link from the abandoned-checkout email
  useEffect(() => {
    const n = sp.get('restore'), t = sp.get('t');
    if (!n || !t) return;
    api(`/orders/${n}/restore?t=${encodeURIComponent(t)}`)
      .then((d) => { replaceCart(d.lines); notify('Your bag is back — welcome back!'); })
      .catch(() => notify('Sorry, we couldn’t restore that bag.', 'err'))
      .finally(() => setSp({}, { replace: true }));
  }, []);
  useEffect(() => {
    if (!cart.length) { setQ(null); return; }
    api('/cart/quote', { body: { items: cart.map((l) => ({ variantId: l.variantId, qty: l.qty })), country: 'US' } }).then(setQ).catch(() => {});
  }, [cart]);
  const errFor = (id) => q && (q.errors.find((e) => e.variantId === id) || {}).error;

  if (!cart.length) return (
    <div className="wrap page empty">
      <div className="empty-blob">🧸</div>
      <h1 className="h1">Your bag is empty</h1>
      <p className="muted">Little legs, little arms, lots of options.</p>
      <Link className="btn btn-primary btn-lg" to="/shop">Start shopping</Link>
    </div>
  );
  return (
    <div className="wrap page">
      <h1 className="h1">Your bag</h1>
      <div className="cart-layout">
        <ul className="cart-list card">{cart.map((l) => <CartLine key={l.variantId} l={l} setQty={setQty} error={errFor(l.variantId)} />)}</ul>
        <aside className="card summary">
          <div className="sum-row"><span>Subtotal</span><strong>{money(subtotal)}</strong></div>
          <div className="sum-row muted"><span>Shipping</span><span>Calculated at checkout</span></div>
          <button className="btn btn-primary btn-lg btn-block" disabled={q && q.errors.length > 0} onClick={() => nav('/checkout')}><IconLock size={16} /> Checkout securely</button>
          {q && q.errors.length > 0 && <p className="err small">Please fix the items marked above.</p>}
          <Link to="/shop" className="txtlink small" style={{ textAlign: 'center' }}>Continue shopping</Link>
        </aside>
      </div>
    </div>
  );
}
