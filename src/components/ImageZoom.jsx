import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

// Product image with zoom:
//  • desktop: hover magnifies the picture and it follows the cursor (so prints and fabric are easy to see)
//  • click / tap: opens a full-screen viewer — tap to zoom, move to pan, arrows/swipe for other images, Esc to close
const canHover = () => typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

export function ZoomMain({ images, index, alt, onIndex, children }) {
  const box = useRef(null);
  const [zoom, setZoom] = useState(false);
  const [open, setOpen] = useState(false);
  const src = images[index];

  const move = (e) => {
    const r = box.current.getBoundingClientRect();
    box.current.style.setProperty('--zx', ((e.clientX - r.left) / r.width) * 100 + '%');
    box.current.style.setProperty('--zy', ((e.clientY - r.top) / r.height) * 100 + '%');
  };

  return (
    <>
      <div
        ref={box}
        className={'gallery-main tint-peach zm' + (zoom ? ' zm-on' : '')}
        onMouseEnter={(e) => { if (canHover()) { move(e); setZoom(true); } }}
        onMouseMove={(e) => zoom && move(e)}
        onMouseLeave={() => setZoom(false)}
        onClick={() => setOpen(true)}
        role="button"
        tabIndex={0}
        aria-label="Open full-screen image viewer"
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(true); } }}
      >
        {src && <img src={src} alt={alt} draggable="false" />}
        {children}
        <span className="zm-hint" aria-hidden="true">
          <svg viewBox="0 0 24 24"><g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="10.5" cy="10.5" r="6.5" /><path d="M20 20l-4.6-4.6M10.5 7.5v6M7.5 10.5h6" /></g></svg>
          <span className="zm-hint-d">Hover to zoom · click to enlarge</span>
          <span className="zm-hint-m">Tap to zoom</span>
        </span>
      </div>
      {open && <Lightbox images={images} index={index} alt={alt} onIndex={onIndex} onClose={() => setOpen(false)} />}
    </>
  );
}

function Lightbox({ images, index, alt, onIndex, onClose }) {
  const [zoom, setZoom] = useState(false);
  const stage = useRef(null);
  const touch = useRef(null);
  const n = images.length;
  const go = useCallback((d) => { setZoom(false); onIndex((index + d + n) % n); }, [index, n, onIndex]);

  useEffect(() => {
    const key = (e) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight' && n > 1) go(1);
      else if (e.key === 'ArrowLeft' && n > 1) go(-1);
    };
    window.addEventListener('keydown', key);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', key); document.body.style.overflow = prev; };
  }, [go, n, onClose]);

  const pan = (x, y) => {
    const r = stage.current.getBoundingClientRect();
    stage.current.style.setProperty('--zx', Math.min(100, Math.max(0, ((x - r.left) / r.width) * 100)) + '%');
    stage.current.style.setProperty('--zy', Math.min(100, Math.max(0, ((y - r.top) / r.height) * 100)) + '%');
  };
  const toggle = (e) => { pan(e.clientX, e.clientY); setZoom((z) => !z); };

  const onTouchStart = (e) => { const t = e.touches[0]; touch.current = { x: t.clientX, y: t.clientY, moved: false }; };
  const onTouchMove = (e) => {
    const t = e.touches[0]; if (!touch.current) return;
    if (Math.abs(t.clientX - touch.current.x) > 8 || Math.abs(t.clientY - touch.current.y) > 8) touch.current.moved = true;
    if (zoom) pan(t.clientX, t.clientY);
  };
  const onTouchEnd = (e) => {
    const s = touch.current; touch.current = null; if (!s || zoom || n < 2) return;
    const dx = e.changedTouches[0].clientX - s.x;
    if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1); // swipe to the next/previous picture
  };

  return createPortal(
    <div className="lb" role="dialog" aria-modal="true" aria-label="Image viewer" onClick={onClose}>
      <div className="lb-top" onClick={(e) => e.stopPropagation()}>
        <span className="lb-count">{n > 1 ? `${index + 1} / ${n}` : ''}</span>
        <div className="lb-tools">
          <button type="button" className="lb-btn" onClick={() => setZoom((z) => !z)} aria-label={zoom ? 'Zoom out' : 'Zoom in'}>
            <svg viewBox="0 0 24 24"><g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="10.5" cy="10.5" r="6.5" /><path d="M20 20l-4.6-4.6M7.5 10.5h6" />{!zoom && <path d="M10.5 7.5v6" />}</g></svg>
          </button>
          <button type="button" className="lb-btn" onClick={onClose} aria-label="Close">
            <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
          </button>
        </div>
      </div>

      <div
        ref={stage}
        className={'lb-stage' + (zoom ? ' lb-zoom' : '')}
        onClick={(e) => { e.stopPropagation(); toggle(e); }}
        onMouseMove={(e) => zoom && pan(e.clientX, e.clientY)}
        onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}
      >
        <img src={images[index]} alt={alt} draggable="false" />
      </div>

      {n > 1 && (
        <>
          <button type="button" className="lb-nav lb-prev" onClick={(e) => { e.stopPropagation(); go(-1); }} aria-label="Previous image">
            <svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
          <button type="button" className="lb-nav lb-next" onClick={(e) => { e.stopPropagation(); go(1); }} aria-label="Next image">
            <svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
          <div className="lb-thumbs" onClick={(e) => e.stopPropagation()}>
            {images.map((s, i) => <button type="button" key={s} className={'lb-thumb' + (i === index ? ' on' : '')} onClick={() => { setZoom(false); onIndex(i); }} aria-label={`Image ${i + 1}`}><img src={s} alt="" /></button>)}
          </div>
        </>
      )}
      <p className="lb-tip" onClick={(e) => e.stopPropagation()}>{zoom ? 'Move to look around · tap to zoom out' : 'Tap the picture to zoom in'}</p>
    </div>,
    document.body
  );
}
