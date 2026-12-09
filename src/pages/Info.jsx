import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, sizeLabel } from '../lib/api.js';
import HelpLayout, { HI, Faq } from '../components/HelpLayout.jsx';

// Pairo Kids garment labels are in cm (the child's height); this is how they map to ages (from the catalog)
const LABELS = [
  { cm: 70, age: '6–9 months', tone: 'sky' },
  { cm: 80, age: '9–12 months', tone: 'rose' },
  { cm: 90, age: '1–2 years', tone: 'sun' },
  { cm: 100, age: '2–3 years', tone: 'lime' },
];

const MEASURE = [
  { ic: HI.ruler, t: 'Height', d: 'Stand them against a wall, no shoes, heels together. Mark the top of the head and measure from the floor.' },
  { ic: HI.scale, t: 'Weight', d: 'Use a home scale. For babies, weigh yourself holding them, then subtract your own weight.' },
  { ic: HI.tape, t: 'Waist', d: 'Measure around the natural waist, just above the belly button, with the tape snug but not tight.' },
];

const FAQ = [
  ['My child is between two sizes — which one?', 'Size up. Little ones grow fast, and our sets are cut with room to move, so the bigger size will last longer.'],
  ['What does “80 cm” on the label mean?', 'Our labels show the child’s height in centimetres. An 80 cm piece fits a child up to about 80 cm tall — roughly 9–12 months.'],
  ['How do I keep the fit after washing?', 'Wash cold, inside out, and skip bleach and high-heat drying — that keeps the fit and colours as they came.'],
  ['What if it doesn’t fit?', <>No problem — unworn pieces with tags can be returned within 30 days for a full refund. See <Link className="txtlink" to="/pages/shipping-returns">Shipping &amp; returns</Link>.</>],
];

// Size guide — the same chart the size finder uses (edited in Back office → Fit & try-on)
export default function Info() {
  const [chart, setChart] = useState(null);
  useEffect(() => { api('/fit/chart').then(setChart).catch(() => setChart([])); }, []);
  return (
    <HelpLayout hero={{ eyebrow: 'Help · Fit', title: 'Size guide', tone: 'lilac', icon: HI.ruler,
      text: 'Find the perfect fit in a minute. Our labels are in centimetres — the height of your child — so sizing is simple.' }}>

      <section className="sg-finder">
        <div>
          <span className="sg-finder-eyebrow">Not sure? Let us work it out</span>
          <h2 className="sg-finder-title">Try the size finder</h2>
          <p>Enter your child’s height and weight and we’ll show the size that fits — and what’s in stock.</p>
        </div>
        <Link to="/fit" className="btn btn-primary btn-lg">Find their size</Link>
      </section>

      <section className="hp-sec">
        <h2 className="hp-h2">Pairo Kids label sizes</h2>
        <p className="hp-lead">Every piece in our collection comes in these four sizes.</p>
        <div className="sg-labels">
          {LABELS.map((l) => (
            <div key={l.cm} className={`sg-label sg-${l.tone}`}>
              <span className="sg-label-cm">{l.cm}<small>cm</small></span>
              <span className="sg-label-age">{l.age}</span>
              <span className="sg-label-h">Child up to ~{l.cm} cm tall</span>
            </div>
          ))}
        </div>
      </section>

      <section className="hp-sec">
        <h2 className="hp-h2">Full size chart</h2>
        <p className="hp-lead">Measurements of the child, not the garment. Use height first — it’s the most reliable.</p>
        <div className="sg-table-wrap">
          <table className="sg-table">
            <thead><tr><th>Size</th><th>Height (cm)</th><th>Weight (kg)</th><th>Waist (cm)</th></tr></thead>
            <tbody>
              {chart === null && <tr><td colSpan={4} className="muted">Loading…</td></tr>}
              {(chart || []).map((r) => (
                <tr key={r.size}><td><span className="sg-size">{sizeLabel(r.size)}</span></td><td>{r.h[0]}–{r.h[1]}</td><td>{r.w[0]}–{r.w[1]}</td><td>{r.waist[0]}–{r.waist[1]}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="hp-sec">
        <h2 className="hp-h2">How to measure</h2>
        <div className="sg-measure">
          {MEASURE.map((m, i) => (
            <div key={m.t} className={`sg-m sg-m-${i + 1}`}>
              <span className="sg-m-ic">{m.ic}</span>
              <strong>{m.t}</strong>
              <p>{m.d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="hp-sec">
        <h2 className="hp-h2">Sizing questions</h2>
        <Faq items={FAQ} />
      </section>
    </HelpLayout>
  );
}
