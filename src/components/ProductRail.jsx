import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import ProductCard from './ProductCard.jsx';
import { IconArrow, IconBack } from './Icons.jsx';

// A home-page product carousel: arrows + "Shop all" in the header, one card per step,
// desktop autoplay every 2.5s (paused on hover/focus, hidden tab or reduced motion).
export default function ProductRail({ id, eyebrow, title, items, more, moreLabel = 'Shop all', tintFrom = 0 }) {
  const track = useRef(null);
  const [edge, setEdge] = useState({ prev: false, next: true });
  const updateEdges = useCallback(() => {
    const t = track.current; if (!t) return;
    setEdge({ prev: t.scrollLeft > 4, next: t.scrollLeft + t.clientWidth < t.scrollWidth - 4 });
  }, []);
  useEffect(() => {
    updateEdges();
    window.addEventListener('resize', updateEdges);
    return () => window.removeEventListener('resize', updateEdges);
  }, [items.length, updateEdges]);

  // one card = distance between two neighbouring cards (card width + gap)
  const stepOf = (t) => (t.children.length > 1 ? t.children[1].offsetLeft - t.children[0].offsetLeft : t.clientWidth);
  const slide = useCallback((dir) => {
    const t = track.current; if (!t) return;
    const atEnd = t.scrollLeft + t.clientWidth >= t.scrollWidth - 4;
    if (dir > 0 && atEnd) t.scrollTo({ left: 0, behavior: 'smooth' }); // loop back to the start
    else t.scrollBy({ left: dir * stepOf(t), behavior: 'smooth' });
  }, []);

  const paused = useRef(false);
  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 761px) and (hover: hover)');
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (items.length < 2) return;
    const t = setInterval(() => {
      if (!desktop.matches || calm.matches || paused.current || document.hidden) return;
      const el = track.current; if (!el || el.scrollWidth <= el.clientWidth + 4) return;
      slide(1);
    }, 2500);
    return () => clearInterval(t);
  }, [items.length, slide]);
  const pause = () => { paused.current = true; };
  const resume = (e) => { if (!e.currentTarget.contains(e.relatedTarget)) paused.current = false; };

  return (
    <section className="wrap sec-sm" aria-labelledby={id} onMouseEnter={pause} onMouseLeave={resume} onFocus={pause} onBlur={resume}>
      <div className="sec-head">
        <div>
          {eyebrow && <div className="eyebrow muted">{eyebrow}</div>}
          <h2 id={id} className="h2">{title}</h2>
        </div>
        <div className="sec-head-actions">
          <button type="button" className="carousel-btn" aria-label="Previous products" disabled={!edge.prev} onClick={() => slide(-1)}><IconBack size={20} /></button>
          <button type="button" className="carousel-btn" aria-label="Next products" disabled={!edge.next} onClick={() => slide(1)}><IconArrow size={20} /></button>
          {more && <Link to={more} className="btn btn-ghost">{moreLabel} <IconArrow size={16} /></Link>}
        </div>
      </div>
      <div className="carousel" ref={track} onScroll={updateEdges} role="region" aria-roledescription="carousel" aria-labelledby={id} tabIndex={0}>
        {items.map((p, i) => <div className="carousel-item" key={p.id}><ProductCard p={p} i={i + tintFrom} /></div>)}
      </div>
    </section>
  );
}
