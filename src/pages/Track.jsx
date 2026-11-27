import React, { useState } from 'react';
import { api } from '../lib/api.js';
import { OrderView } from './OrderPage.jsx';

export default function Track() {
  const [number, setNumber] = useState('');
  const [email, setEmail] = useState('');
  const [o, setO] = useState(null);
  const [err, setErr] = useState('');
  const go = async (e) => {
    e.preventDefault(); setErr('');
    try { setO(await api('/track', { body: { number, email } })); } catch (e2) { setErr(e2.message); setO(null); }
  };
  return (
    <div className="wrap page narrow">
      <h1 className="h1">Track your order</h1>
      <p className="muted">Enter your order number (from your confirmation email) and the email you ordered with.</p>
      <form className="card form-inline" onSubmit={go}>
        <div className="field"><label htmlFor="t-n">Order number</label><input id="t-n" required placeholder="e.g. 1001" value={number} onChange={(e) => setNumber(e.target.value)} /></div>
        <div className="field"><label htmlFor="t-e">Email</label><input id="t-e" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <button className="btn btn-primary" type="submit">Find order</button>
      </form>
      {err && <p className="err" role="alert">{err}</p>}
      {o && (
        <section style={{ marginTop: 30 }}>
          <h2 className="h2">Order #{o.number} · <span className="status-text">{o.status}</span></h2>
          <OrderView o={o} />
        </section>
      )}
    </div>
  );
}
