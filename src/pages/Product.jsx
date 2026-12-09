import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { loadChild } from '../lib/fit.js';
import TryOn, { useTryOnEnabled } from '../components/TryOn.jsx';
import { useStore } from '../store/StoreContext.jsx';
import { api, money, sizeLabel } from '../lib/api.js';
import ProductCard from '../components/ProductCard.jsx';
import { IconTruck, IconReturn, IconLock, IconMinus, IconPlus } from '../components/Icons.jsx';
import NotFound from './NotFound.jsx';
import { ZoomMain } from '../components/ImageZoom.jsx';

export default function Product() {
  const { slug } = useParams();
  const { addItem, settings } = useStore();
  const [p, setP] = useState(undefined);
  const [color, setColor] = useState('');
  const [size, setSize] = useState('');
  const [qty, setQty] = useState(1);
  const [img, setImg] = useState(0);
  const [warn, setWarn] = useState('');

  const [sp] = useSearchParams();
  const [tryOn, setTryOn] = useState(false);
  const tryOnOn = useTryOnEnabled();
  const child = loadChild();

  useEffect(() => {
    setP(undefined); setSize(''); setQty(1); setImg(0); setWarn('');
    api('/products/' + slug).then((d) => {
      setP(d);
      const c0 = d.colors[0] ? d.colors[0].name : '';
      setColor(c0);
      // pre-pick the size from the size finder (link or saved child) when it's in stock
      const want = sp.get('size') || (child && child.size);
      if (want && d.variants.some((v) => v.size === want && (v.color || '') === c0 && v.stock > 0)) setSize(want);
      document.title = d.name + ' · ' + (settings.store_name || '');
    }).catch(() => setP(null));
  }, [slug]);

  const variant = useMemo(() => p && p.variants.find((v) => v.size === size && (v.color || '') === (color || '')), [p, size, color]);
  const stockFor = (s) => { const v = p.variants.find((x) => x.size === s && (x.color || '') === (color || '')); return v ? v.stock : 0; };

  if (p === null) return <NotFound />;
  if (p === undefined) return <div className="wrap page"><div className="pdp skeleton-pdp" /></div>;

  const images = (() => {
    const colImg = p.colors.find((c) => c.name === color);
    const list = [...p.images];
    if (colImg && colImg.image && !list.includes(colImg.image)) list.unshift(colImg.image);
    if (colImg && colImg.image) { const i = list.indexOf(colImg.image); if (i > 0) { list.splice(i, 1); list.unshift(colImg.image); } }
    return list;
  })();
  const price = variant ? variant.price : p.price;

  const add = () => {
    if (!size) { setWarn('Please pick a size.'); return; }
    if (!variant || variant.stock <= 0) { setWarn('That size is sold out.'); return; }
    setWarn('');
    addItem(p, variant, qty);
  };

  return (
    <div className="wrap page">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">Home</Link><span>/</span><Link to="/shop">Shop</Link>{p.category && <><span>/</span><Link to={'/shop/' + p.category_slug}>{p.category}</Link></>}</nav>
      <div className="pdp">
        <div className="gallery">
          <ZoomMain images={images} index={img} onIndex={setImg} alt={`${p.name}${color ? ' in ' + color : ''}`}>
            {p.badge && <span className="badge">{p.badge}</span>}
          </ZoomMain>
          {images.length > 1 && (
            <div className="thumbs">
              {images.map((src, i) => <button key={src} className={`thumb ${i === img ? 'on' : ''}`} onClick={() => setImg(i)} aria-label={`Image ${i + 1}`}><img src={src} alt="" /></button>)}
            </div>
          )}
        </div>

        <div className="pdp-info">
          {p.category && <div className="eyebrow muted">{p.category}</div>}
          <h1 className="h1">{p.name}</h1>
          <div className="pdp-price">
            {p.compare_at > price && <s className="muted">{money(p.compare_at)}</s>}
            <span>{money(price)}</span>
          </div>
          <p className="pdp-desc">{p.description}</p>

          {p.colors.length > 0 && (
            <div className="opt">
              <div className="opt-label">Colour: <strong>{color}</strong></div>
              <div className="row" style={{ justifyContent: 'flex-start' }}>
                {p.colors.map((c) => (
                  <button key={c.name} className={`pill ${color === c.name ? 'on' : ''}`} aria-pressed={color === c.name} onClick={() => { setColor(c.name); setImg(0); setWarn(''); }}>
                    <span className="dot" style={{ background: c.hex }} /> {c.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="opt">
            <div className="opt-label">Size: <strong>{size ? sizeLabel(size) : 'pick one'}</strong> <Link to="/fit" className="txtlink small" style={{ marginLeft: 'auto' }}>{child ? 'Update measurements' : 'Find my size'}</Link></div>
            {child && child.size && (
              <p className="fit-note">
                {p.sizes.includes(child.size)
                  ? <>Best fit for {child.name || 'your child'}: <strong>{sizeLabel(child.size)}</strong>{stockFor(child.size) <= 0 && ' — sold out in this colour'}{child.size_up && p.sizes.includes(child.size_up) && <> · {sizeLabel(child.size_up)} for room to grow</>}</>
                  : <>This piece doesn’t come in {child.name ? child.name + '’s' : 'your child’s'} size ({sizeLabel(child.size)}).</>}
              </p>
            )}
            <div className="size-grid">
              {p.sizes.map((s) => {
                const st = stockFor(s);
                return (
                  <button key={s} className={`size-btn ${size === s ? 'on' : ''} ${st <= 0 ? 'out' : ''}`} aria-pressed={size === s} disabled={st <= 0} onClick={() => { setSize(s); setQty(1); setWarn(''); }}>
                    <span>{sizeLabel(s)}</span>{st > 0 && st <= 3 && <small>{st} left</small>}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="buy-row">
            <div className="qty qty-lg">
              <button aria-label="Decrease quantity" onClick={() => setQty(Math.max(1, qty - 1))}><IconMinus size={16} /></button>
              <span>{qty}</span>
              <button aria-label="Increase quantity" disabled={variant && qty >= variant.stock} onClick={() => setQty(qty + 1)}><IconPlus size={16} /></button>
            </div>
            <button className="btn btn-primary btn-lg grow" onClick={add} disabled={p.stock <= 0}>{p.stock <= 0 ? 'Sold out' : `Add to bag · ${money(price * qty)}`}</button>
          </div>
          {warn && <p className="err" role="alert">{warn}</p>}
          {tryOnOn && <button type="button" className="btn btn-ghost btn-block tryon-btn" onClick={() => setTryOn(true)}>📷 See it on your child</button>}
          {tryOn && <TryOn initialProduct={p} initialColor={color} onClose={() => setTryOn(false)} />}

          <ul className="perks">
            <li><IconTruck size={18} /> {settings.announcement ? settings.announcement.split('·')[0].trim() : 'Fast shipping'}</li>
            <li><IconReturn size={18} /> {settings.return_policy || 'Easy returns'}</li>
            <li><IconLock size={18} /> Secure checkout with Stripe</li>
          </ul>

          {p.details && (
            <details className="acc" open>
              <summary>Details & care</summary>
              <ul>{p.details.split('\n').filter(Boolean).map((d, i) => <li key={i}>{d.replace(/^\s*[•·\-*]\s*/, '')}</li>)}</ul>
            </details>
          )}
          <details className="acc">
            <summary>Shipping & returns</summary>
            <p>Orders ship within 1–2 working days. You’ll get a tracking link as soon as your parcel is on its way. {settings.return_policy}</p>
          </details>
        </div>
      </div>

      {p.related && p.related.length > 0 && (
        <section className="sec-sm">
          <h2 className="h2">You might also like</h2>
          <div className="pgrid">{p.related.map((r, i) => <ProductCard key={r.id} p={r} i={i} />)}</div>
        </section>
      )}
    </div>
  );
}
