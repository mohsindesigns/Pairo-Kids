import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useStore } from '../store/StoreContext.jsx';
import { api, money } from '../lib/api.js';
import ProductCard from '../components/ProductCard.jsx';
import { IconArrow, IconLeaf, IconReturn, IconTruck, IconHeart } from '../components/Icons.jsx';
import ProductRail from '../components/ProductRail.jsx';
import { HomeBanner, SeasonalCollections, MixMatch, StoryCta } from '../components/HomeSections.jsx';

const loadRack = () => import('../components/RackHero.jsx');
const RackHero = lazy(loadRack);
const ICONS = [IconLeaf, IconHeart, IconTruck, IconReturn];
const CARD_THEMES = ['sky', 'rose', 'sun', 'mint', 'lilac'];
const CAROUSEL_CATS = ['boys-clothing', 'girls-clothing'];

// Up to 3 product cut-outs per category card: the category's own image first, then a spread of its products.
function coverImages(cat, products) {
  const own = products.filter((p) => p.category_slug === cat.slug && p.images?.[0]).map((p) => p.images[0]);
  const spread = own.length > 2 ? [own[0], own[Math.floor(own.length / 2)], own[own.length - 1]] : own;
  return [...new Set([cat.image, ...spread].filter(Boolean))].slice(0, 3);
}

// Round-robin across categories so the home grid isn't all from one category.
function mixByCategory(products, n) {
  const groups = {};
  for (const p of products) (groups[p.category_slug || ''] ||= []).push(p);
  const lists = Object.values(groups), out = [];
  for (let i = 0; out.length < n && lists.some((l) => l[i]); i++) for (const l of lists) if (l[i] && out.length < n) out.push(l[i]);
  return out;
}

export default function Home() {
  const { settings, addItem, content } = useStore();
  const h = content.home || {};
  const [rack, setRack] = useState(null); // null = loading; the 3D engine is built once, so wait for the list
  const [featured, setFeatured] = useState([]);
  const [cats, setCats] = useState([]);
  const nav = useNavigate();

  const [all, setAll] = useState([]);

  useEffect(() => {
    window.__appUp = true; // the boot loader now waits for the rack's own preloader to take over
    loadRack().catch(() => window.__bootHide && window.__bootHide()); // start downloading the 3D rack right away, alongside the API calls
    api('/rack').then(setRack).catch(() => setRack([]));
    api('/products?featured=1').then(setFeatured).catch(() => {});
    api('/products').then(setAll).catch(() => {});
    api('/categories').then(setCats).catch(() => {});
  }, []);

  const liveCats = cats.filter((c) => c.count > 0);
  // "Little favourites" carousel: Boys + Girls only, alternating. Featured products go first when set.
  const pool = (featured.length ? featured : all).filter((p) => CAROUSEL_CATS.includes(p.category_slug));
  const picks = mixByCategory(pool, 16);
  const kids = all.filter((p) => p.category_slug === 'kids-clothing').slice(0, 16);
  // 'More to love': every category mixed, from the other end of the catalog so it doesn't repeat the first carousel
  const more = mixByCategory([...all].reverse(), 16);

  const body = (
    <>
      {liveCats.length > 0 && (
        <section className="wrap sec-sm" aria-labelledby="catTitle">
          <h2 id="catTitle" className="sr-only">Shop by category</h2>
          <div className={`cc-grid n${Math.min(liveCats.length, 3)}`}>
            {liveCats.map((c, i) => {
              const title = c.name.replace(/\s+clothing$/i, '');
              const imgs = coverImages(c, all);
              return (
                <Link key={c.id} to={'/shop/' + c.slug} className={`cc-card cc-${CARD_THEMES[i % CARD_THEMES.length]}`}>
                  <span className="cc-visual" aria-hidden="true">
                    <span className="cc-plate" />
                    <span className="cc-spark cc-spark-a" /><span className="cc-spark cc-spark-b" />
                    {imgs.map((src, k) => <img key={src} className={`cc-img cc-img-${imgs.length === 1 ? 'main' : ['main', 'left', 'right'][k]}`} src={src} alt="" loading="lazy" />)}
                  </span>
                  <span className="cc-body">
                    <span className="cc-head">
                      <span className="cc-title">{title}</span>
                      <span className="cc-count">{c.count} {c.count === 1 ? 'piece' : 'pieces'}</span>
                    </span>
                    {c.description && <span className="cc-sub">{c.description}</span>}
                    <span className="cc-cta">Shop {title} <IconArrow size={18} /></span>
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      <section className="wrap sec-sm">
        <Link to="/fit" className="fit-band">
          <span className="fit-band-ic" aria-hidden="true">📏</span>
          <span className="grow"><strong>Not sure which size?</strong><span>Enter height and weight — we’ll show what fits and what’s in stock. Then try it on with a photo.</span></span>
          <span className="btn btn-primary">Find their size</span>
        </Link>
      </section>

      <ProductRail id="featTitle" eyebrow={h.featured_eyebrow} title={h.featured_title} items={picks} more="/shop" moreLabel="Shop all" />

      {Array.isArray(h.values) && h.values.length > 0 && (
        <section className="wrap sec-sm">
          <ul className="values">
            {h.values.slice(0, 4).map((v, i) => { const I = ICONS[i % ICONS.length]; return <li key={i}><I /><div><strong>{v.title}</strong><span>{v.text}</span></div></li>; })}
          </ul>
        </section>
      )}

      <HomeBanner />

      {kids.length > 0 && <ProductRail id="kidsTitle" eyebrow="Kids clothing" title="Made for little ones" items={kids} more="/shop/kids-clothing" moreLabel="Shop Kids" tintFrom={2} />}

      <SeasonalCollections />

      <MixMatch />

      {more.length > 0 && <ProductRail id="moreTitle" eyebrow="Shop the collection" title="More to love" items={more} more="/shop" moreLabel="Shop all" tintFrom={4} />}

      <StoryCta />
    </>
  );
  if (rack === null) return <div className="rack-fallback" />;
  // With no store products on the rack, RackHero shows its built-in 3D showcase pieces as "Coming soon".
  return (
    <Suspense fallback={<div className="rack-fallback" />}>
      <RackHero rack={rack} content={h} brand={settings.brand_word || 'PAIRO'} fmt={(c) => money(c)} onAdd={(p, v) => addItem(p, v)} onView={(slug) => nav('/product/' + slug)}>
        {body}
      </RackHero>
    </Suspense>
  );
}
