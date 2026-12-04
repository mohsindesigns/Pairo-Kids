import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { money, sizeLabel } from '../lib/api.js';

// Soft tints of the logo colours. Picked by grid position, so neighbours never share a colour
// (6 tints vs 2–4 columns → the card below is a different colour too).
const TINTS = ['pc-sun', 'pc-rose', 'pc-aqua', 'pc-orange', 'pc-lime', 'pc-grape'];

export default function ProductCard({ p, i = 0, to }) {
  const [hover, setHover] = useState(false);
  const img = (hover && p.images[1]) || p.images[0];
  const sizes = p.sizes;
  const soldOut = p.stock <= 0;
  const onSale = p.compare_at > p.price && !soldOut;
  const off = onSale ? Math.round((1 - p.price / p.compare_at) * 100) : 0;
  return (
    <Link to={to || '/product/' + p.slug} className={`pcard ${TINTS[i % TINTS.length]}`} title={p.name}
      onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      {/* badges sit outside the clipped picture, so the hover shape never cuts them */}
      <div className="pcard-media">
        <div className="pcard-img">
          {img && <img src={img} alt={p.name} loading="lazy" />}
        </div>
        {p.badge && !soldOut && <span className="badge">{p.badge}</span>}
        {soldOut && <span className="badge badge-muted">Sold out</span>}
        {onSale && <span className="badge badge-sale">{off >= 5 ? `−${off}%` : 'Sale'}</span>}
      </div>
      <div className="pcard-body">
        {p.category && <span className="pcard-cat">{p.category.replace(/\s+clothing$/i, '')}</span>}
        <h3 className="pcard-name">{p.name}</h3>
        <div className="pcard-price">
          <span className={onSale ? 'pcard-now sale' : 'pcard-now'}>{p.price_min < p.price ? 'From ' : ''}{money(p.price_min)}</span>
          {onSale && <s className="pcard-was">{money(p.compare_at)}</s>}
        </div>
        <div className="pcard-meta">
          <span className="swatches">{p.colors.map((c) => <span key={c.name} className="swatch" style={{ background: c.hex }} title={c.name} />)}</span>
          {sizes.length > 0 && <span className="pcard-sizes">{sizeLabel(sizes[0])} – {sizeLabel(sizes[sizes.length - 1])}</span>}
        </div>
      </div>
    </Link>
  );
}
