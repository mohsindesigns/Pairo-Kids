import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { money, sizeLabel } from '../lib/api.js';

const TINTS = ['tint-peach', 'tint-sage', 'tint-sky', 'tint-butter', 'tint-lilac'];

export default function ProductCard({ p, i = 0, to }) {
  const [hover, setHover] = useState(false);
  const img = (hover && p.images[1]) || p.images[0];
  const sizes = p.sizes;
  const soldOut = p.stock <= 0;
  return (
    <Link to={to || '/product/' + p.slug} className="pcard" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <div className={`pcard-img ${TINTS[(p.id || i) % TINTS.length]}`}>
        {img && <img src={img} alt={p.name} loading="lazy" />}
        {p.badge && !soldOut && <span className="badge">{p.badge}</span>}
        {soldOut && <span className="badge badge-muted">Sold out</span>}
        {p.compare_at > p.price && !soldOut && <span className="badge badge-sale">Sale</span>}
      </div>
      <div className="pcard-body">
        <div className="pcard-top">
          <h3 className="pcard-name">{p.name}</h3>
          <span className="pcard-price">
            {p.compare_at > p.price && <s className="muted">{money(p.compare_at)}</s>} {p.price_min < p.price ? 'From ' : ''}{money(p.price_min)}
          </span>
        </div>
        <div className="pcard-meta">
          <span className="swatches">{p.colors.map((c) => <span key={c.name} className="swatch" style={{ background: c.hex }} title={c.name} />)}</span>
          {sizes.length > 0 && <span className="muted small">{sizeLabel(sizes[0])} – {sizeLabel(sizes[sizes.length - 1])}</span>}
        </div>
      </div>
    </Link>
  );
}
