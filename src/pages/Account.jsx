import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../store/StoreContext.jsx';
import { api, money, fmtDate } from '../lib/api.js';

export default function Account() {
  const { customer, setCustomer } = useStore();
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({ name: '', email: '', password: '' });
  const [err, setErr] = useState('');
  const [orders, setOrders] = useState(null);

  useEffect(() => { if (customer) api('/account/orders').then(setOrders).catch(() => setOrders([])); }, [customer]);

  const submit = async (e) => {
    e.preventDefault(); setErr('');
    try { setCustomer(await api('/account/' + (mode === 'login' ? 'login' : 'register'), { body: f })); }
    catch (e2) { setErr(e2.message); }
  };
  const logout = async () => { await api('/account/logout', { body: {} }); setCustomer(null); setOrders(null); setMode('login'); setF({ name: '', email: '', password: '' }); setErr(''); };

  if (customer) return (
    <div className="wrap page narrow">
      <div className="sec-head">
        <div><div className="eyebrow muted">Your account</div><h1 className="h1">Hi {customer.name ? customer.name.split(' ')[0] : 'there'} 👋</h1><p className="muted">{customer.email}</p></div>
        <button className="btn btn-ghost" onClick={logout}>Sign out</button>
      </div>
      <h2 className="h2">Your orders</h2>
      {orders === null ? <p className="muted">Loading…</p> : orders.length === 0 ? (
        <div className="card empty"><p>No orders yet.</p><Link to="/shop" className="btn btn-primary">Start shopping</Link></div>
      ) : (
        <ul className="order-list">
          {orders.map((o) => (
            <li key={o.number} className="card order-row">
              <div className="order-thumbs">{o.items.slice(0, 3).map((i) => <img key={i.id} src={i.image} alt="" />)}</div>
              <div className="grow"><strong>Order #{o.number}</strong><div className="muted small">{fmtDate(o.created_at)} · {o.items.reduce((a, i) => a + i.qty, 0)} items</div></div>
              <span className={`status status-${o.status}`}>{o.status}</span>
              <strong>{money(o.total, o.currency)}</strong>
              <Link className="btn btn-ghost btn-sm" to={`/order/${o.number}?t=${o.token}`}>View</Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  return (
    <div className="wrap page auth">
      <div className="card auth-card">
        <div className="tabs">
          <button className={mode === 'login' ? 'on' : ''} onClick={() => { setMode('login'); setErr(''); }}>Sign in</button>
          <button className={mode === 'register' ? 'on' : ''} onClick={() => { setMode('register'); setErr(''); }}>Create account</button>
        </div>
        <form onSubmit={submit}>
          {mode === 'register' && <div className="field"><label htmlFor="a-n">Name</label><input id="a-n" autoComplete="name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>}
          <div className="field"><label htmlFor="a-e">Email</label><input id="a-e" type="email" required autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
          <div className="field"><label htmlFor="a-p">Password</label><input id="a-p" type="password" required minLength={mode === 'register' ? 8 : undefined} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></div>
          {err && <p className="err" role="alert">{err}</p>}
          <button className="btn btn-primary btn-lg btn-block" type="submit">{mode === 'login' ? 'Sign in' : 'Create account'}</button>
        </form>
        <p className="muted small center">Ordered as a guest? <Link to="/track" className="txtlink">Track your order</Link> — or create an account with the same email to see past orders.</p>
      </div>
    </div>
  );
}
