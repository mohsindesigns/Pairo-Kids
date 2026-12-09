import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import { mdToHtml } from '../lib/seo.js';
import { useStore } from '../store/StoreContext.jsx';
import HelpLayout, { HI, Faq } from '../components/HelpLayout.jsx';

const TOPICS = ['Order question', 'Sizing help', 'Returns & refunds', 'Product question', 'Something else'];

const QUICK = [
  { ic: HI.truck, t: 'Where’s my order?', d: 'Follow your parcel with your order number.', to: '/track', c: 'sky' },
  { ic: HI.ruler, t: 'Which size?', d: 'Label sizes, the full chart and the size finder.', to: '/help/size-guide', c: 'grape' },
  { ic: HI.ret, t: 'Returns', d: 'Delivery prices and our 30-day returns.', to: '/pages/shipping-returns', c: 'lime' },
];

const FAQ = [
  ['How quickly will you reply?', 'We read every message and reply as soon as we can, usually within a couple of working days.'],
  ['Can I change or cancel my order?', 'Message us as soon as possible with your order number. If it hasn’t been packed yet, we’ll do our best to change or cancel it.'],
  ['Do you have a physical shop?', 'We’re an online store and deliver across Pakistan and worldwide.'],
];

// Contact us: a real form (saved in Back office → Messages, and emailed to the support address when set)
export default function ContactPage({ page }) {
  const { settings } = useStore();
  const support = settings.support_email;
  const [f, setF] = useState({ name: '', email: '', topic: TOPICS[0], order: '', message: '', website: '' });
  const [state, setState] = useState('idle'); // idle | sending | sent
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const send = async (e) => {
    e.preventDefault(); setErr(''); setState('sending');
    try { await api('/contact', { body: f }); setState('sent'); } catch (e2) { setErr(e2.message); setState('idle'); }
  };
  return (
    <HelpLayout hero={{ eyebrow: 'Help · Contact', title: page.title || 'Contact us', tone: 'peach', icon: HI.chat,
      text: 'Questions about an order, sizing or a return? We’re a small team and we read every message.' }}>

      <div className="ct-grid">
        <section className="ct-card">
          {state === 'sent' ? (
            <div className="ct-done" role="status">
              <span className="ct-done-ic">{HI.check}</span>
              <h2>Thanks, {f.name.split(' ')[0] || 'friend'}!</h2>
              <p>Your message is on its way. We’ll reply to <strong>{f.email}</strong> as soon as we can.</p>
              <button type="button" className="btn btn-ghost" onClick={() => { setF({ ...f, message: '', order: '' }); setState('idle'); }}>Send another message</button>
            </div>
          ) : (
            <form onSubmit={send} noValidate={false}>
              <h2 className="ct-title">Send us a message</h2>
              <p className="muted ct-sub">Fill this in and we’ll get back to you by email.</p>
              <div className="ct-row">
                <div className="field"><label htmlFor="c-n">Your name</label><input id="c-n" required maxLength={100} value={f.name} onChange={set('name')} autoComplete="name" /></div>
                <div className="field"><label htmlFor="c-e">Email</label><input id="c-e" type="email" required value={f.email} onChange={set('email')} autoComplete="email" placeholder="you@example.com" /></div>
              </div>
              <div className="field">
                <span className="ct-label">What’s it about?</span>
                <div className="ct-topics" role="radiogroup" aria-label="Topic">
                  {TOPICS.map((t) => (
                    <button type="button" key={t} role="radio" aria-checked={f.topic === t} className={'ct-topic' + (f.topic === t ? ' on' : '')} onClick={() => setF({ ...f, topic: t })}>{t}</button>
                  ))}
                </div>
              </div>
              {(f.topic === 'Order question' || f.topic === 'Returns & refunds') && (
                <div className="field"><label htmlFor="c-o">Order number <span className="muted">(optional)</span></label><input id="c-o" inputMode="numeric" placeholder="e.g. 1001" value={f.order} onChange={set('order')} /></div>
              )}
              <div className="field"><label htmlFor="c-m">Message</label><textarea id="c-m" required minLength={10} maxLength={4000} rows={6} value={f.message} onChange={set('message')} placeholder="How can we help?" /></div>
              {/* honeypot: hidden from people, bots fill it in */}
              <input className="ct-hp" tabIndex={-1} autoComplete="off" aria-hidden="true" value={f.website} onChange={set('website')} />
              {err && <p className="err" role="alert">{err}</p>}
              <button className="btn btn-primary btn-lg ct-send" type="submit" disabled={state === 'sending'}>{state === 'sending' ? 'Sending…' : 'Send message'}</button>
            </form>
          )}
        </section>

        <aside className="ct-side">
          {support && (
            <a className="ct-mail" href={'mailto:' + support}>
              <span className="ct-mail-ic">{HI.mail}</span>
              <span><small>Prefer email?</small><strong>{support}</strong></span>
            </a>
          )}
          <p className="ct-side-title">Quick answers</p>
          {QUICK.map((q) => (
            <Link key={q.to} to={q.to} className={`ct-quick ct-${q.c}`}>
              <span className="ct-quick-ic">{q.ic}</span>
              <span><strong>{q.t}</strong><small>{q.d}</small></span>
              <span className="ct-quick-go" aria-hidden="true">→</span>
            </Link>
          ))}
          <div className="ct-tip"><strong>Tip:</strong> for order questions, include your order number — it’s in your confirmation email.</div>
        </aside>
      </div>

      <section className="hp-sec">
        <h2 className="hp-h2">Before you write</h2>
        <Faq items={FAQ} />
      </section>

      {page.body && !/\[ADD /.test(page.body) && (
        <section className="hp-sec">
          <article className="prose cms hp-policy" dangerouslySetInnerHTML={{ __html: mdToHtml(page.body) }} />
        </section>
      )}
    </HelpLayout>
  );
}
