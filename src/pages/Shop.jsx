import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams, useNavigate } from 'react-router-dom';
import { api, SIZE_ORDER, sizeLabel } from '../lib/api.js';
import ProductCard from '../components/ProductCard.jsx';
import { loadChild } from '../lib/fit.js';

export default function Shop() {
  const { category } = useParams();
  const [sp, setSp] = useSearchParams();
  const nav = useNavigate();
  const [cats, setCats] = useState([]);
  const [all, setAll] = useState(null);
  const [items, setItems] = useState(null);
  const q = sp.get('q') || '', age = sp.get('age') || '', size = sp.get('size') || '', color = sp.get('color') || '', sort = sp.get('sort') || '';

  useEffect(() => { api('/categories').then(setCats).catch(() => setCats([])); api('/products').then(setAll).catch(() => setAll([])); }, []);
  useEffect(() => {
    setItems(null);
    const p = new URLSearchParams({ ...(category ? { category } : {}), ...(q ? { q } : {}), ...(age ? { age } : {}), ...(size ? { size } : {}), ...(color ? { color } : {}), ...(sort ? { sort } : {}) });
    api('/products?' + p).then(setItems).catch(() => setItems([]));
  }, [category, q, age, size, color, sort]);

  const child = loadChild();
  const set = (k, v) => { const n = new URLSearchParams(sp); if (v) n.set(k, v); else n.delete(k); setSp(n, { replace: true }); };
  const colors = useMemo(() => {
    const m = new Map();
    (all || []).forEach((p) => p.colors.forEach((c) => { if (!m.has(c.name)) m.set(c.name, c.hex); }));
    return [...m.entries()];
  }, [all]);
  const cat = cats.find((c) => c.slug === category);
  const title = q ? `Results for “${q}”` : cat ? cat.name : age === 'baby' ? 'Baby · 0–24 months' : age === 'toddler' ? 'Toddler · 2–5 years' : 'Shop all';
  const sizes = age === 'baby' ? SIZE_ORDER.slice(0, 5) : age === 'toddler' ? SIZE_ORDER.slice(5) : SIZE_ORDER;
  const active = [age, size, color, q].filter(Boolean).length;

  return (
    <div className="wrap page">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">Home</Link><span>/</span><Link to="/shop">Shop</Link>{cat && <><span>/</span><span>{cat.name}</span></>}</nav>
      <header className="shop-head">
        <div>
          <h1 className="h1">{title}</h1>
          <p className="muted">{cat ? cat.description : 'Soft, sturdy clothes for newborns to five-year-olds.'}</p>
        </div>
        <label className="sort">
          <span className="sr-only">Sort by</span>
          <select value={sort} onChange={(e) => set('sort', e.target.value)}>
            <option value="">Featured</option>
            <option value="newest">Newest</option>
            <option value="price-asc">Price: low to high</option>
            <option value="price-desc">Price: high to low</option>
          </select>
        </label>
      </header>

      {child && child.size ? (
        <div className="fit-bar">
          <button type="button" className={`chip chip-fit ${size === child.size ? 'on' : ''}`} aria-pressed={size === child.size}
            onClick={() => set('size', size === child.size ? '' : child.size)}>
            ✓ Fits {child.name || 'my child'} · {sizeLabel(child.size)}
          </button>
          <Link to="/fit" className="txtlink small">Change</Link>
        </div>
      ) : (
        <p className="fit-bar small"><Link to="/fit" className="txtlink">Not sure of the size? Find it in 10 seconds →</Link></p>
      )}
      <div className="chips" role="tablist" aria-label="Categories">
        <button className={`chip ${!category ? 'on' : ''}`} onClick={() => nav('/shop' + (sp.toString() ? '?' + sp : ''))}>All</button>
        {cats.filter((c) => c.count > 0).map((c) => (
          <button key={c.id} className={`chip ${category === c.slug ? 'on' : ''}`} onClick={() => nav('/shop/' + c.slug + (sp.toString() ? '?' + sp : ''))}>{c.name}</button>
        ))}
      </div>

      <div className="shop-layout">
        <aside className="filters" aria-label="Filters">
          <div className="filter-group">
            <h3>Age</h3>
            {[['', 'All ages'], ['baby', 'Baby (0–24m)'], ['toddler', 'Toddler (2–5y)']].map(([v, l]) => (
              <label key={v} className="radio"><input type="radio" name="age" checked={age === v} onChange={() => { const n = new URLSearchParams(sp); v ? n.set('age', v) : n.delete('age'); n.delete('size'); setSp(n, { replace: true }); }} /> {l}</label>
            ))}
          </div>
          <div className="filter-group">
            <h3>Size in stock</h3>
            <div className="size-chips">
              {sizes.map((s) => <button key={s} className={`size-chip ${size === s ? 'on' : ''}`} onClick={() => set('size', size === s ? '' : s)} aria-pressed={size === s}>{sizeLabel(s)}</button>)}
            </div>
          </div>
          <div className="filter-group">
            <h3>Colour</h3>
            <div className="color-chips">
              {colors.map(([n, hex]) => (
                <button key={n} className={`color-chip ${color === n ? 'on' : ''}`} onClick={() => set('color', color === n ? '' : n)} aria-pressed={color === n} title={n}>
                  <span className="swatch lg" style={{ background: hex }} /><span>{n}</span>
                </button>
              ))}
            </div>
          </div>
          {active > 0 && <button className="btn btn-ghost btn-sm" onClick={() => setSp(new URLSearchParams(), { replace: true })}>Clear filters</button>}
        </aside>

        <section aria-live="polite" className="shop-results">
          {items === null ? (
            <div className="pgrid">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="pcard skeleton" />)}</div>
          ) : items.length === 0 ? (
            <div className="empty">
              <div className="empty-blob">🔍</div>
              <h2>Nothing here yet</h2>
              <p className="muted">Try a different size or colour, or clear your filters.</p>
              <button className="btn btn-primary" onClick={() => nav('/shop')}>See everything</button>
            </div>
          ) : (
            <>
              <p className="muted small">{items.length} {items.length === 1 ? 'piece' : 'pieces'}</p>
              <div className="pgrid">{items.map((p, i) => <ProductCard key={p.id} p={p} i={i} />)}</div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
