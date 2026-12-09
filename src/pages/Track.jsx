import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import { OrderView } from './OrderPage.jsx';
import HelpLayout, { HI, Faq } from '../components/HelpLayout.jsx';

const JOURNEY = [
  { ic: HI.box, t: 'Order placed', d: 'You get a confirmation email with your order number.' },
  { ic: HI.pack, t: 'Packed with care', d: 'We pack your pieces within 1–2 working days.' },
  { ic: HI.truck, t: 'On its way', d: 'Handed to the courier — follow it right here.' },
  { ic: HI.home, t: 'Delivered', d: 'Usually 3–5 working days across Pakistan.' },
];

const FAQ = [
  ['Where do I find my order number?', <>It’s in the confirmation email we send right after checkout (e.g. <strong>#1001</strong>). Can’t find it? Check your spam or promotions folder.</>],
  ['How long does delivery take?', <>Standard delivery takes 3–5 working days across Pakistan, and Express takes 1–2 working days. International orders take 7–14 days. See <Link className="txtlink" to="/pages/shipping-returns">Shipping &amp; returns</Link> for prices.</>],
  ['My order hasn’t moved for a while', 'Couriers sometimes update their tracking only at the next hub. If nothing changes for 3 working days, get in touch and we’ll chase it for you.'],
  ['Can I change my address after ordering?', 'Yes, as long as the order hasn’t been packed yet. Contact us as soon as possible with your order number and the new address.'],
];

export default function Track() {
  const [number, setNumber] = useState('');
  const [email, setEmail] = useState('');
  const [o, setO] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try { setO(await api('/track', { body: { number: number.replace(/^#/, '').trim(), email: email.trim() } })); } catch (e2) { setErr(e2.message); setO(null); }
    setBusy(false);
  };
  return (
    <HelpLayout hero={{ eyebrow: 'Help · Orders', title: 'Track your order', tone: 'sky', icon: HI.truck,
      text: 'Pop in your order number and the email you ordered with — we’ll show you exactly where your little parcel is.' }}>

      <section className="tk-card">
        <div className="tk-card-head">
          <span className="tk-card-ic">{HI.search}</span>
          <div><h2 className="tk-card-title">Find your order</h2><p className="muted">Both are in your order confirmation email.</p></div>
        </div>
        <form className="tk-form" onSubmit={go}>
          <div className="field"><label htmlFor="t-n">Order number</label><input id="t-n" required inputMode="numeric" placeholder="e.g. 1001" value={number} onChange={(e) => setNumber(e.target.value)} /></div>
          <div className="field"><label htmlFor="t-e">Email address</label><input id="t-e" type="email" required placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <button className="btn btn-primary btn-lg" type="submit" disabled={busy}>{busy ? 'Looking…' : 'Track order'}</button>
        </form>
        {err && <p className="err" role="alert">{err}</p>}
      </section>

      {o && (
        <section className="tk-result">
          <h2 className="h2">Order #{o.number} · <span className="status-text">{o.status}</span></h2>
          <OrderView o={o} />
        </section>
      )}

      <section className="hp-sec">
        <h2 className="hp-h2">How your order travels</h2>
        <ol className="tk-steps">
          {JOURNEY.map((s, i) => (
            <li key={s.t} className={`tk-step tk-step-${i + 1}`}>
              <span className="tk-step-ic">{s.ic}</span>
              <span className="tk-step-n">Step {i + 1}</span>
              <strong>{s.t}</strong>
              <span>{s.d}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="hp-sec hp-split">
        <div>
          <h2 className="hp-h2">Questions about your order</h2>
          <Faq items={FAQ} />
        </div>
        <aside className="hp-help">
          <span className="hp-help-ic">{HI.chat}</span>
          <h3>Still need help?</h3>
          <p>Send us your order number and we’ll get back to you as soon as we can.</p>
          <Link to="/pages/contact" className="btn btn-primary">Contact us</Link>
        </aside>
      </section>
    </HelpLayout>
  );
}
