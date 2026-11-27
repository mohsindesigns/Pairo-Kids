import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../store/StoreContext.jsx';
import { api, money, sizeLabel } from '../lib/api.js';
import { resizePhoto, visitorId, loadChild } from '../lib/fit.js';
import { prepareImage, analyse, garmentType, buildMask, previewArea, composite } from '../lib/tryonMask.js';
import { IconClose } from './Icons.jsx';

// AI virtual try-on: the parent's photo + the product go to the server, which safety-checks the photo and asks
// OpenAI to redraw the child actually wearing the piece (the product replaces what they have on).
export default function TryOn({ products, initialProduct, initialColor, onClose, inline }) {
  const { addItem } = useStore();
  const [list, setList] = useState(products || null);
  const [pid, setPid] = useState(initialProduct ? initialProduct.id : null);
  const [color, setColor] = useState(initialColor || '');
  const [photo, setPhoto] = useState(null);
  const [err, setErr] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [remaining, setRemaining] = useState(null);
  const [reported, setReported] = useState(false);
  const fileRef = useRef();
  const child = loadChild();

  useEffect(() => { if (!list) api('/products').then(setList).catch(() => setList([])); }, [list]);
  useEffect(() => {
    if (!onClose) return;
    const k = (e) => e.key === 'Escape' && !busy && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose, busy]);

  const all = list || (initialProduct ? [initialProduct] : []);
  const p = all.find((x) => x.id === pid) || initialProduct || null;
  const colors = p ? p.colors : [];
  const col = colors.find((c) => c.name === color) || colors[0];
  const size = child && child.size && p && p.sizes.includes(child.size) ? child.size : null;
  const variant = p && (p.variants.find((v) => v.color === (col && col.name) && v.size === size && v.stock > 0)
    || p.variants.find((v) => v.color === (col && col.name) && v.stock > 0) || p.variants[0]);

  // photo → exact-size canvas + body landmarks (found on the device)
  const [prep, setPrep] = useState(null);
  const [pose, setPose] = useState(undefined); // undefined = finding, null = not found
  const [seg, setSeg] = useState(null);
  const pick = async (file) => {
    setErr(''); setResult(null); setPrep(null); setPose(undefined);
    try {
      const small = await resizePhoto(file, 1536);
      setPhoto(small);
      const pr = await prepareImage(small.dataUrl);
      setPrep(pr);
      try { const r = await analyse(pr.canvas); setSeg(r.seg); setPose(r.pose); } catch { setPose(null); setErr('Couldn’t load the body finder — check your connection and try again.'); }
    } catch (e) { setErr(e.message); }
  };
  const type = p ? garmentType(p) : 'top';
  const mask = React.useMemo(() => (prep && pose ? buildMask(pose, prep.W, prep.H, type, seg) : null), [prep, pose, seg, type]);
  const preview = React.useMemo(() => (prep && mask ? previewArea(prep.canvas, mask.alpha) : null), [prep, mask]);

  const run = async () => {
    setErr(''); setBusy(true); setResult(null); setReported(false);
    try {
      const r = await api('/tryon', { body: { photo: prep.dataUrl, mask: mask.api, size: `${prep.W}x${prep.H}`, variantId: variant.id, consent, visitor: visitorId() } });
      setResult(await composite(prep.canvas, r.image, mask)); setRemaining(r.remaining);
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };

  const body = (
    <div className={`tryon ${inline ? 'tryon-inline' : ''}`}>
      <div className="tryon-stage">
        {!photo ? (
          <button type="button" className="tryon-drop" onClick={() => fileRef.current.click()}
            onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (e.dataTransfer.files[0]) pick(e.dataTransfer.files[0]); }}>
            <span className="tryon-drop-ic">📷</span>
            <strong>Add a photo of your child</strong>
            <span className="muted small">Standing, facing the camera, full body in view, good light. Tap to choose or take one.</span>
          </button>
        ) : result ? (
          <figure className="tryon-result">
            <Compare before={prep ? prep.dataUrl : photo.dataUrl} after={result} label={p ? p.name : 'piece'} />
            <figcaption className="muted small">Drag to compare · AI preview — colours and fit are approximate.</figcaption>
          </figure>
        ) : (
          <figure className={`tryon-photo ${busy ? 'is-busy' : ''}`}>
            <img src={(!busy && preview) || photo.dataUrl} alt="Your photo" />
            {busy && <figcaption className="tryon-busy"><span className="spinner" aria-hidden="true" />Dressing them in the {p ? p.name : 'piece'}…<small>This takes up to a minute</small></figcaption>}
            {!busy && pose === undefined && <figcaption className="tryon-busy"><span className="spinner" aria-hidden="true" />Finding your child in the photo…</figcaption>}
            {!busy && preview && <figcaption className="tryon-hint">Only the highlighted area changes — face, hair and everything else stay exactly as they are.</figcaption>}
          </figure>
        )}
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { if (e.target.files[0]) pick(e.target.files[0]); e.target.value = ''; }} />
      </div>

      <div className="tryon-side">
        {!initialProduct && (
          <div className="field"><label htmlFor="to-p">Piece to try on</label>
            <select id="to-p" value={pid || ''} disabled={busy} onChange={(e) => { setPid(Number(e.target.value)); setColor(''); setResult(null); }}>
              <option value="">Choose a piece…</option>
              {all.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          </div>
        )}
        {p && (
          <>
            {initialProduct && <div className="tryon-prod"><strong>{p.name}</strong><span className="muted"> · {money(variant ? variant.price : p.price)}</span></div>}
            {colors.length > 1 && (
              <div className="row" style={{ justifyContent: 'flex-start', margin: '6px 0 10px' }}>
                {colors.map((c) => <button type="button" key={c.name} disabled={busy} className={`pill ${col && col.name === c.name ? 'on' : ''}`} onClick={() => { setColor(c.name); setResult(null); }}><span className="dot" style={{ background: c.hex }} />{c.name}</button>)}
              </div>
            )}
          </>
        )}

        {!result && (
          <div className="tryon-ai">
            <label className="radio small"><input type="checkbox" checked={consent} disabled={busy} onChange={(e) => setConsent(e.target.checked)} />
              <span>I’m this child’s parent or guardian. I agree to the photo being sent securely to our image partner (OpenAI) to create one try-on picture. We don’t store it. <Link className="txtlink" to="/pages/privacy" target="_blank">Privacy</Link></span></label>
            {photo && pose === null && <p className="err small">We couldn’t find a full body in this photo. Please use one where your child is standing, facing the camera, with head, shoulders and hips in view.</p>}
            <button type="button" className="btn btn-primary btn-lg btn-block" disabled={!photo || !p || !consent || busy || !variant || !mask} onClick={run}>
              {busy ? 'Creating your try-on…' : !photo ? 'Add a photo first' : !p ? 'Choose a piece' : pose === undefined ? 'Getting the photo ready…' : '✨ Try it on'}
            </button>
            {remaining != null && <span className="muted small">{remaining} try-on{remaining === 1 ? '' : 's'} left today</span>}
          </div>
        )}
        {err && <p className="err small" role="alert">{err}</p>}

        {result && (
          <div className="tryon-actions">
            <div className="row" style={{ justifyContent: 'flex-start', gap: 8 }}>
              {variant && variant.stock > 0 && <button type="button" className="btn btn-primary" onClick={() => addItem(p, variant)}>Add {sizeLabel(variant.size)} to bag</button>}
              <a className="btn btn-ghost" href={result} download={`try-on-${p ? p.slug : 'piece'}.jpg`}>Save picture</a>
            </div>
            <div className="row" style={{ justifyContent: 'flex-start', gap: 12 }}>
              <button type="button" className="txtlink small" onClick={() => setResult(null)}>Try another piece or colour</button>
              <button type="button" className="txtlink small" disabled={reported} onClick={() => api('/tryon/report', { body: { reason: 'Parent flagged a try-on result' } }).then(() => setReported(true))}>{reported ? 'Thanks — reported' : 'Report a problem'}</button>
              <button type="button" className="txtlink small" onClick={() => { setPhoto(null); setResult(null); setPrep(null); setPose(undefined); }}>Use a different photo</button>
            </div>
          </div>
        )}
        {photo && !busy && !result && <button type="button" className="txtlink small" style={{ justifySelf: 'start' }} onClick={() => { setPhoto(null); setResult(null); setPrep(null); setPose(undefined); }}>Use a different photo</button>}
        {!photo && <p className="muted small">Your photo is shrunk on your device and its location data removed before it’s sent. It’s safety-checked, used once to make your picture, and never saved.</p>}
      </div>
    </div>
  );

  if (inline) return body;
  return (
    <div className="modal-wrap" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Try it on">
        <div className="modal-head"><h2>Try it on</h2><button type="button" className="icon-btn" onClick={onClose} disabled={busy} aria-label="Close"><IconClose /></button></div>
        {body}
      </div>
    </div>
  );
}

// Before / after slider
function Compare({ before, after, label }) {
  const [pos, setPos] = useState(100);
  const box = useRef();
  const drag = useRef(false);
  const at = (e) => { const r = box.current.getBoundingClientRect(); setPos(Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100))); };
  useEffect(() => { // gentle reveal so parents see it's a comparison
    let v = 100; const id = setInterval(() => { v -= 4; setPos(Math.max(50, v)); if (v <= 50) clearInterval(id); }, 16);
    return () => clearInterval(id);
  }, [after]);
  return (
    <div className="compare" ref={box}
      onPointerDown={(e) => { drag.current = true; e.currentTarget.setPointerCapture(e.pointerId); at(e); }}
      onPointerMove={(e) => drag.current && at(e)} onPointerUp={() => { drag.current = false; }} onPointerCancel={() => { drag.current = false; }}>
      <img src={before} alt="Before" draggable="false" />
      <img src={after} alt={`Your child wearing the ${label}`} draggable="false" className="compare-after" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }} />
      <div className="compare-line" style={{ left: pos + '%' }}><span aria-hidden="true">⟷</span></div>
      <span className="compare-tag compare-tag-l">With {label}</span>
      <span className="compare-tag compare-tag-r">Original</span>
      <input type="range" min="0" max="100" value={pos} onChange={(e) => setPos(+e.target.value)} aria-label="Compare before and after" className="sr-only" />
    </div>
  );
}

// Is AI try-on switched on? (the button and section only appear when it is)
export function useTryOnEnabled() {
  const [on, setOn] = useState(false);
  useEffect(() => { api('/tryon/status').then((s) => setOn(!!s.enabled)).catch(() => setOn(false)); }, []);
  return on;
}
