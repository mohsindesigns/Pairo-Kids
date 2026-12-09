import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, money } from '../lib/api.js';
import { mdToHtml } from '../lib/seo.js';
import HelpLayout, { HI, Faq } from '../components/HelpLayout.jsx';

const RETURN_STEPS = [
  { ic: HI.chat, t: 'Tell us', d: 'Contact us within 30 days of delivery with your order number and what you’d like to return.' },
  { ic: HI.tag, t: 'Pack it up', d: 'Pieces must be unworn and unwashed, with the original tags still attached.' },
  { ic: HI.truck, t: 'Send it back', d: 'We’ll reply with the return address and how to send your parcel.' },
  { ic: HI.card, t: 'Get refunded', d: 'Once it arrives and is checked, we refund you in full to your original payment method.' },
];

const FAQ = [
  ['When will my order ship?', 'We pack orders within 1–2 working days. Orders placed on weekends or public holidays are packed on the next working day.'],
  ['How do I get free delivery?', 'Standard delivery is free across Pakistan on orders over the amount shown above — it’s applied automatically at checkout.'],
  ['Which items can’t be returned?', 'For hygiene reasons we can’t accept pieces that have been worn or washed, or that no longer have their tags.'],
  ['What if my order arrives damaged or wrong?', 'We’re sorry! Contact us as soon as possible with your order number and a photo, and we’ll put it right.'],
  ['How long does a refund take?', 'We refund as soon as your return reaches us and is checked. Your bank may take a few more working days to show it.'],
];

const days = (r) => (r.min_days && r.max_days ? (r.min_days === r.max_days ? `${r.min_days}` : `${r.min_days}–${r.max_days}`) + ' working days' : '');

// Shipping & returns: delivery options come live from the store's shipping settings; the page text below is editable in Back office → Pages
export default function ShippingReturns({ page }) {
  const [rates, setRates] = useState(null);
  useEffect(() => { api('/shipping/rates').then(setRates).catch(() => setRates([])); }, []);
  const local = (rates || []).filter((r) => !(r.countries || []).includes('*'));
  const intl = (rates || []).filter((r) => (r.countries || []).includes('*'));
  const freeOver = local.find((r) => r.free_over)?.free_over;
  return (
    <HelpLayout hero={{ eyebrow: 'Help · Delivery', title: page.title || 'Shipping & returns', tone: 'mint', icon: HI.ret,
      text: 'Fast delivery across Pakistan, worldwide shipping, and easy 30-day returns — so ordering for your little one is stress-free.' }}>

      <ul className="sr-perks">
        <li><span>{HI.truck}</span><strong>{freeOver ? `Free over ${money(freeOver)}` : 'Delivery across Pakistan'}</strong><small>Standard delivery</small></li>
        <li><span>{HI.pack}</span><strong>Packed in 1–2 days</strong><small>Working days</small></li>
        <li><span>{HI.ret}</span><strong>30-day returns</strong><small>Unworn, with tags</small></li>
        <li><span>{HI.card}</span><strong>Full refund</strong><small>To your original payment</small></li>
      </ul>

      <section className="hp-sec">
        <h2 className="hp-h2">Delivery options</h2>
        <p className="hp-lead">Prices are in PKR and calculated at checkout from your address.</p>
        {rates === null ? <p className="muted">Loading delivery options…</p> : (
          <div className="sr-rates">
            {[...local, ...intl].map((r) => (
              <div key={r.zone + r.name} className={'sr-rate' + ((r.countries || []).includes('*') ? ' sr-intl' : /express/i.test(r.name) ? ' sr-exp' : '')}>
                <span className="sr-rate-ic">{(r.countries || []).includes('*') ? HI.globe : /express/i.test(r.name) ? HI.bolt : HI.truck}</span>
                <span className="sr-zone">{r.zone}</span>
                <strong className="sr-name">{r.name}</strong>
                <span className="sr-price">{r.price ? money(r.price) : 'Free'}</span>
                <span className="sr-days">{days(r)}</span>
                {r.free_over ? <span className="sr-free">{HI.check} Free over {money(r.free_over)}</span> : <span className="sr-free sr-free-none">Flat rate</span>}
              </div>
            ))}
          </div>
        )}
        <p className="sr-note">Once your parcel ships you can follow it any time on <Link className="txtlink" to="/track">Track your order</Link>.</p>
      </section>

      <section className="hp-sec">
        <h2 className="hp-h2">Easy returns in 4 steps</h2>
        <p className="hp-lead">Changed your mind or it doesn’t fit? Unworn pieces with tags can be returned within 30 days.</p>
        <ol className="tk-steps sr-steps">
          {RETURN_STEPS.map((s, i) => (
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
          <h2 className="hp-h2">Good to know</h2>
          <Faq items={FAQ} />
        </div>
        <aside className="hp-help">
          <span className="hp-help-ic">{HI.chat}</span>
          <h3>Start a return</h3>
          <p>Send us your order number and the pieces you’d like to return — we’ll take it from there.</p>
          <Link to="/pages/contact" className="btn btn-primary">Contact us</Link>
        </aside>
      </section>

      {page.body && (
        <section className="hp-sec">
          <h2 className="hp-h2">Full policy</h2>
          <article className="prose cms hp-policy" dangerouslySetInnerHTML={{ __html: mdToHtml(page.body) }} />
        </section>
      )}
    </HelpLayout>
  );
}
