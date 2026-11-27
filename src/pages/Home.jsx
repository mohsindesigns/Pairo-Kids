import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useStore } from '../store/StoreContext.jsx';
import { api, money } from '../lib/api.js';
import ProductCard from '../components/ProductCard.jsx';
import { IconArrow, IconLeaf, IconReturn, IconTruck, IconHeart } from '../components/Icons.jsx';

const RackHero = lazy(() => import('../components/RackHero.jsx'));
const ICONS = [IconLeaf, IconHeart, IconTruck, IconReturn];

export default function Home() {
  const { settings, addItem, content } = useStore();
  const h = content.home || {};
  const [rack, setRack] = useState(null); // null = loading; the 3D engine is built once, so wait for the list
  const [featured, setFeatured] = useState([]);
  const [cats, setCats] = useState([]);
  const nav = useNavigate();

  useEffect(() => {
    api('/rack').then(setRack).catch(() => setRack([]));
    api('/products?featured=1').then(setFeatured).catch(() => {});
    api('/categories').then(setCats).catch(() => {});
  }, []);

  const body = (
    <>
      <section className="wrap sec-sm" aria-labelledby="ageTitle">
        <h2 id="ageTitle" className="sr-only">Shop by age</h2>
        <div className="age-grid">
          <Link to="/shop?age=baby" className="age-card tint-peach">
            <span className="eyebrow">{h.baby_eyebrow}</span>
            <span className="age-title">{h.baby_title}</span>
            <span className="age-sub">{h.baby_text}</span>
            <span className="age-go"><IconArrow /></span>
            <span className="blob blob-a" aria-hidden="true" />
          </Link>
          <Link to="/shop?age=toddler" className="age-card tint-sky">
            <span className="eyebrow">{h.toddler_eyebrow}</span>
            <span className="age-title">{h.toddler_title}</span>
            <span className="age-sub">{h.toddler_text}</span>
            <span className="age-go"><IconArrow /></span>
            <span className="blob blob-b" aria-hidden="true" />
          </Link>
        </div>
      </section>

      <section className="wrap sec-sm">
        <Link to="/fit" className="fit-band">
          <span className="fit-band-ic" aria-hidden="true">📏</span>
          <span className="grow"><strong>Not sure which size?</strong><span>Enter height and weight — we’ll show what fits and what’s in stock. Then try it on with a photo.</span></span>
          <span className="btn btn-primary">Find their size</span>
        </Link>
      </section>

      <section className="wrap sec-sm" aria-labelledby="featTitle">
        <div className="sec-head">
          <div>
            <div className="eyebrow muted">{h.featured_eyebrow}</div>
            <h2 id="featTitle" className="h2">{h.featured_title}</h2>
          </div>
          <Link to="/shop" className="btn btn-ghost">Shop all <IconArrow size={16} /></Link>
        </div>
        <div className="pgrid">{featured.map((p, i) => <ProductCard key={p.id} p={p} i={i} />)}</div>
      </section>

      {cats.length > 0 && (
        <section className="wrap sec-sm" aria-labelledby="catTitle">
          <div className="sec-head"><h2 id="catTitle" className="h2">Shop by category</h2></div>
          <div className="cat-row">
            {cats.filter((c) => c.count > 0).map((c, i) => (
              <Link key={c.id} to={'/shop/' + c.slug} className={`cat-chip tint-${['peach', 'sage', 'sky', 'butter', 'lilac'][i % 5]}`}>
                {c.image && <img src={c.image} alt="" className="cat-img" />}
                <span>{c.name}</span><small>{c.count} {c.count === 1 ? 'piece' : 'pieces'}</small>
              </Link>
            ))}
          </div>
        </section>
      )}

      {Array.isArray(h.values) && h.values.length > 0 && (
        <section className="wrap sec-sm">
          <ul className="values">
            {h.values.slice(0, 4).map((v, i) => { const I = ICONS[i % ICONS.length]; return <li key={i}><I /><div><strong>{v.title}</strong><span>{v.text}</span></div></li>; })}
          </ul>
        </section>
      )}
    </>
  );
  if (rack === null) return <div className="rack-fallback" />;
  if (!rack.length) return body; // nothing arranged on the 3D rack yet
  return (
    <Suspense fallback={<div className="rack-fallback" />}>
      <RackHero rack={rack} content={h} brand={settings.brand_word || 'PAIRO'} fmt={(c) => money(c)} onAdd={(p, v) => addItem(p, v)} onView={(slug) => nav('/product/' + slug)}>
        {body}
      </RackHero>
    </Suspense>
  );
}
