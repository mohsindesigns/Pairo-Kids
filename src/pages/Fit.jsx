import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, sizeLabel } from '../lib/api.js';
import { loadChild, saveChild, clearChild, toCm, toKg, round1 } from '../lib/fit.js';
import ProductCard from '../components/ProductCard.jsx';
import TryOn, { useTryOnEnabled } from '../components/TryOn.jsx';

export default function Fit() {
  const saved = loadChild();
  const [f, setF] = useState({
    name: saved?.name || '', hu: saved?.hu || 'cm', wu: saved?.wu || 'kg',
    height: saved?.height_raw ?? '', weight: saved?.weight_raw ?? '', waist: saved?.waist_raw ?? ''
  });
  const [res, setRes] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const tryOnOn = useTryOnEnabled();
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const find = async (e) => {
    e && e.preventDefault(); setErr(''); setBusy(true);
    const body = { height_cm: f.height !== '' ? round1(toCm(f.height, f.hu)) : null, weight_kg: f.weight !== '' ? round1(toKg(f.weight, f.wu)) : null, waist_cm: f.waist !== '' ? round1(toCm(f.waist, f.hu)) : null };
    try {
      const r = await api('/fit/size', { body });
      setRes(r);
      saveChild({ name: f.name.trim(), size: r.size, size_up: r.size_up_advised ? r.size_up : null, hu: f.hu, wu: f.wu, height_raw: f.height, weight_raw: f.weight, waist_raw: f.waist, ...body, at: new Date().toISOString() });
      setTimeout(() => document.getElementById('fit-result')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
    } catch (e2) { setErr(e2.message); }
    setBusy(false);
  };
  useEffect(() => { if (saved && (saved.height_raw || saved.weight_raw)) find(); }, []);

  const who = f.name.trim() || 'your child';
  return (
    <div className="wrap page">
      <header className="fit-hero">
        <div>
          <div className="eyebrow muted">Size finder & try-on</div>
          <h1 className="h1">What fits {who === 'your child' ? 'your little one' : who}?</h1>
          <p className="muted">Pop in a few measurements and we’ll show the right size and everything in stock for it. Then try pieces on with a photo.</p>
        </div>
      </header>

      <form className="card fit-form" onSubmit={find}>
        <div className="field"><label htmlFor="fit-n">Child’s first name <span className="muted">(optional, only on this device)</span></label><input id="fit-n" value={f.name} onChange={set('name')} maxLength={30} /></div>
        <div className="fit-grid">
          <Measure id="fit-h" label="Height" value={f.height} onChange={set('height')} unit={f.hu} units={['cm', 'in']} onUnit={(u) => setF({ ...f, hu: u })} hint="Standing, without shoes" />
          <Measure id="fit-w" label="Weight" value={f.weight} onChange={set('weight')} unit={f.wu} units={['kg', 'lb']} onUnit={(u) => setF({ ...f, wu: u })} />
          <Measure id="fit-waist" label="Waist" optional value={f.waist} onChange={set('waist')} unit={f.hu} units={['cm', 'in']} onUnit={(u) => setF({ ...f, hu: u })} hint="Around the tummy, over a vest" />
        </div>
        {err && <p className="err" role="alert">{err}</p>}
        <button className="btn btn-primary btn-lg" disabled={busy || (f.height === '' && f.weight === '')}>{busy ? 'Finding…' : 'Find their size'}</button>
        <p className="muted small">Measurements stay in this browser so the shop can show what fits. <Link className="txtlink" to="/help/size-guide">See the size chart</Link></p>
      </form>

      {res && (
        <section id="fit-result" className="sec-sm">
          <div className="fit-answer card">
            <div className="fit-size"><span className="eyebrow">Best size</span><strong>{sizeLabel(res.size)}</strong></div>
            <div className="grow">
              <p className="fit-tip">{res.tip}</p>
              <ul className="fit-why">{res.reasons.map((r) => <li key={r}>{r.replace(/→ (\S+)/, (m, s) => '→ ' + sizeLabel(s))}</li>)}</ul>
              <div className="row" style={{ justifyContent: 'flex-start', gap: 8 }}>
                <Link className="btn btn-ghost btn-sm" to={'/shop?size=' + encodeURIComponent(res.size)}>Shop all in {sizeLabel(res.size)}</Link>
                <button type="button" className="txtlink small" onClick={() => { clearChild(); setRes(null); setF({ name: '', hu: 'cm', wu: 'kg', height: '', weight: '', waist: '' }); }}>Forget these measurements</button>
              </div>
            </div>
          </div>

          <h2 className="h2" style={{ marginTop: 30 }}>In stock in {sizeLabel(res.size)} <span className="muted">· {res.products.length}</span></h2>
          {res.products.length === 0 ? <p className="muted">Nothing in this size right now — check back soon.</p> : (
            <div className="pgrid">{res.products.map((p, i) => <ProductCard key={p.id} p={p} i={i} to={`/product/${p.slug}?size=${encodeURIComponent(res.size)}`} />)}</div>
          )}
          {res.products_size_up.length > 0 && (
            <>
              <h2 className="h2" style={{ marginTop: 30 }}>Room to grow · {sizeLabel(res.size_up)}</h2>
              <div className="pgrid">{res.products_size_up.map((p, i) => <ProductCard key={p.id} p={p} i={i} to={`/product/${p.slug}?size=${encodeURIComponent(res.size_up)}`} />)}</div>
            </>
          )}

          {tryOnOn && (
            <section className="sec-sm" aria-labelledby="try-h">
              <h2 id="try-h" className="h2">See it on {who === 'your child' ? 'your child' : who}</h2>
              <p className="muted">Add a photo, pick a piece, and we’ll show them wearing it.</p>
              <TryOn inline products={res.products.length ? res.products : undefined} />
            </section>
          )}
        </section>
      )}
    </div>
  );
}

function Measure({ id, label, value, onChange, unit, units, onUnit, hint, optional }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label} {optional && <span className="muted">(optional)</span>}</label>
      <div className="measure">
        <input id={id} type="number" inputMode="decimal" step="0.1" min="0" value={value} onChange={onChange} placeholder="0" />
        <div className="unit-toggle" role="group" aria-label={label + ' unit'}>
          {units.map((u) => <button type="button" key={u} className={unit === u ? 'on' : ''} aria-pressed={unit === u} onClick={() => onUnit(u)}>{u}</button>)}
        </div>
      </div>
      {hint && <span className="muted small">{hint}</span>}
    </div>
  );
}
