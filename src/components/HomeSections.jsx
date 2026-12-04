import React from 'react';
import { Link } from 'react-router-dom';
import { IconArrow } from './Icons.jsx';

const IMG = '/assets/home/';

// little hand-drawn doodles (decorative only)
const Rays = ({ className }) => (
  <svg className={className} viewBox="0 0 40 40" aria-hidden="true"><g fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round"><path d="M8 6l6 9" /><path d="M24 4l-2 11" /><path d="M36 14l-10 5" /></g></svg>
);
const Heart = ({ className }) => (
  <svg className={className} viewBox="0 0 48 44" aria-hidden="true"><path d="M24 40S4 28 4 14.5C4 8 9 3.5 14.8 3.5c4 0 7.3 2.3 9.2 5.6 1.9-3.3 5.2-5.6 9.2-5.6C39 3.5 44 8 44 14.5 44 28 24 40 24 40z" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinejoin="round" /></svg>
);
const Star = ({ className }) => (
  <svg className={className} viewBox="0 0 40 40" aria-hidden="true"><path d="M20 3c1.6 9.3 7.7 15.4 17 17-9.3 1.6-15.4 7.7-17 17-1.6-9.3-7.7-15.4-17-17 9.3-1.6 15.4-7.7 17-17z" fill="currentColor" /></svg>
);
const Crown = ({ className }) => (
  <svg className={className} viewBox="0 0 56 44" aria-hidden="true"><path d="M6 14l11 10 11-18 11 18 11-10-5 24H11z" fill="#FFF1C9" stroke="#FBB91A" strokeWidth="3.2" strokeLinejoin="round" /><circle cx="28" cy="5" r="3" fill="#FBB91A" /></svg>
);
const Sun = () => (
  <svg viewBox="0 0 40 40" aria-hidden="true"><g fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><circle cx="20" cy="20" r="7.5" /><path d="M20 3v5M20 32v5M3 20h5M32 20h5M8 8l3.5 3.5M28.5 28.5L32 32M8 32l3.5-3.5M28.5 11.5L32 8" /></g></svg>
);
const Snow = () => (
  <svg viewBox="0 0 40 40" aria-hidden="true"><g fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M20 3v34M5.3 11.5l29.4 17M5.3 28.5l29.4-17" /><path d="M15 6l5 4 5-4M15 34l5-4 5 4M5 17l6-1-2-6M35 23l-6 1 2 6M5 23l6 1-2 6M35 17l-6-1 2-6" /></g></svg>
);
const Plane = () => (
  <svg viewBox="0 0 40 40" aria-hidden="true"><g fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round"><path d="M4 18L36 5 28 35l-9-10z" /><path d="M36 5L19 25v9l4.5-5.5" /></g></svg>
);

/* 1 · Everyday Essentials banner */
export function HomeBanner() {
  return (
    <section className="wrap sec-sm" aria-labelledby="bnTitle">
      <div className="hb">
        <span className="hb-halo" aria-hidden="true" />
        <img className="hb-img" src={IMG + 'banner-everyday.png'} alt="Two smiling kids in Pairo Kids sweatshirts and joggers" loading="lazy" />
        <div className="hb-panel">
          <span className="hb-eyebrow">New collection</span>
          <h2 id="bnTitle" className="hb-title">Everyday Essentials</h2>
          <p className="hb-text">Comfy, versatile, and made for school, play, and everything in between.</p>
          <Link to="/shop?sort=newest" className="btn btn-primary btn-lg hb-btn">Shop New Arrivals <IconArrow size={18} /></Link>
        </div>
        <Rays className="hb-rays" />
        <Star className="hb-star hb-star-a" />
        <Star className="hb-star hb-star-b" />
      </div>
    </section>
  );
}

/* 3 · Seasonal collections */
const SEASONS = [
  { key: 'summer', title: 'Summer', text: 'Light, breathable and play ready.', img: 'season-summer.png', to: '/shop?q=summer', Icon: Sun },
  { key: 'winter', title: 'Winter', text: 'Cozy layers for cooler days.', img: 'season-winter.png', to: '/shop', Icon: Snow, soon: true },
  { key: 'play', title: 'Playwear', text: 'Durable, flexible and made to move.', img: 'season-playwear.png', to: '/shop?q=cargo', Icon: Plane },
];

export function SeasonalCollections() {
  return (
    <section className="wrap sec-sm" aria-labelledby="seasonTitle">
      <div className="sz-head">
        <div className="sz-title-row">
          <Rays className="sz-ray sz-ray-l" />
          <h2 id="seasonTitle" className="h2">Seasonal Collections</h2>
          <Rays className="sz-ray sz-ray-r" />
        </div>
        <p className="muted">Timeless styles for every season and every little adventure.</p>
      </div>
      <div className="sz-grid">
        {SEASONS.map(({ key, title, text, img, to, Icon, soon }) => (
          <Link key={key} to={to} className={`sz-card sz-${key}`}>
            <span className="sz-body">
              <span className="sz-ic"><Icon /></span>
              <span className="sz-title">{title}<br />Collection</span>
              <span className="sz-text">{text}</span>
              <span className="sz-go">{soon ? <span className="sz-soon">Coming soon</span> : <span className="sz-arrow"><IconArrow size={18} /></span>}</span>
            </span>
            <img className="sz-img" src={IMG + img} alt="" loading="lazy" />
          </Link>
        ))}
      </div>
    </section>
  );
}

/* 4 · Mix & match looks */
const LOOKS = [
  { img: 'mix-denim.png', alt: 'Boy in a denim jacket and jeans', name: 'Denim Days', tag: 'Boys', to: '/shop/boys-clothing', tone: 'sky' },
  { img: 'mix-purple.png', alt: 'Girl in a floral top and purple joggers', name: 'Purple Play', tag: 'Girls', to: '/shop/girls-clothing', tone: 'rose' },
  { img: 'mix-beige.png', alt: 'Boy in a beige hoodie co-ord', name: 'Cozy Beige', tag: 'Boys', to: '/shop/boys-clothing', tone: 'sun' },
];

export function MixMatch() {
  return (
    <section className="wrap sec-sm" aria-labelledby="mixTitle">
      <div className="mx">
        <span className="mx-blob mx-blob-a" aria-hidden="true" />
        <span className="mx-blob mx-blob-b" aria-hidden="true" />
        <div className="mx-copy">
          <span className="mx-eyebrow"><Crown className="mx-crown" /> Style it your way</span>
          <h2 id="mixTitle" className="mx-title">Mix &amp; Match <span className="mx-accent">Looks</span></h2>
          <p className="mx-text">Create fresh outfits with easy-to-pair styles for every day. Pick a top, add a bottom, and they just work together.</p>
          <ul className="mx-points">
            <li><span className="mx-dot mx-dot-sky" />Easy to pair</li>
            <li><span className="mx-dot mx-dot-rose" />Soft &amp; comfy</li>
            <li><span className="mx-dot mx-dot-sun" />Play ready</li>
          </ul>
          <Link to="/shop" className="btn btn-primary btn-lg">Explore Outfits <IconArrow size={18} /></Link>
          <svg className="mx-path" viewBox="0 0 200 90" aria-hidden="true"><path d="M4 78c40 6 70-4 88-24 14-16 6-40-12-34-16 6-8 34 18 40 30 7 62-4 98-34" fill="none" stroke="currentColor" strokeWidth="2.4" strokeDasharray="7 7" strokeLinecap="round" /></svg>
        </div>
        <div className="mx-pics">
          {LOOKS.map((l, i) => (
            <Link key={l.img} to={l.to} className={`mx-pic mx-pic-${i + 1} mx-${l.tone}`}>
              <span className="mx-tape" aria-hidden="true" />
              <span className="mx-photo"><img src={IMG + l.img} alt={l.alt} loading="lazy" /></span>
              <span className="mx-cap">
                <span className="mx-cap-name">{l.name}</span>
                <span className="mx-cap-tag">{l.tag} <IconArrow size={14} /></span>
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

/* 5 · Our story CTA: centred story, the stack in the middle, promises on both sides */
const ic = (d) => <svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{d}</g></svg>;
const PROMISES = [
  { t: 'Soft cotton', d: 'Breathable fabric that’s gentle on little skin.', c: 'sky', i: ic(<><path d="M5 19c0-8 5-13 14-14-1 9-6 14-14 14z" /><path d="M5 19l7-7" /></>) },
  { t: 'Made to move', d: 'Stretchy fits and sturdy seams for busy days.', c: 'rose', i: ic(<><path d="M13 3L5 14h6l-1 7 8-11h-6z" /></>) },
  { t: 'Easy care', d: 'Wash, dry, repeat — colours stay bright.', c: 'lime', i: ic(<><path d="M12 3s6 6.5 6 11a6 6 0 01-12 0c0-4.5 6-11 6-11z" /></>) },
  { t: 'Sizes 6M–3Y', d: 'Find the right fit with our size guide.', c: 'sun', i: ic(<><rect x="3" y="8" width="18" height="8" rx="2" /><path d="M7 8v3M11 8v4M15 8v3M19 8v4" /></>) },
];

const Promise = ({ p }) => (
  <li className={`st-pr st-${p.c}`}>
    <span className="st-pr-ic">{p.i}</span>
    <span className="st-pr-txt"><strong>{p.t}</strong><span>{p.d}</span></span>
  </li>
);

export function StoryCta() {
  return (
    <section className="wrap sec-sm" aria-labelledby="storyTitle">
      <div className="st">
        <div className="st-head">
          <span className="st-eyebrow"><Heart className="st-eyebrow-ic" /> Our story <Heart className="st-eyebrow-ic" /></span>
          <h2 id="storyTitle" className="st-title">Why <span className="st-brand">Pairo Kids<svg className="st-squiggle" viewBox="0 0 200 14" preserveAspectRatio="none" aria-hidden="true"><path d="M3 9c18-7 32 5 50-1s32-7 50 0 32 6 50-1 26-5 44 0" fill="none" stroke="#FBB91A" strokeWidth="4" strokeLinecap="round" /></svg></span>?</h2>
          <p className="st-text">At Pairo Kids, we create comfortable, high-quality clothes that keep up with your child’s curiosity, energy, and everyday adventures.</p>
        </div>
        <div className="st-stage">
          <ul className="st-col st-col-l">{PROMISES.slice(0, 2).map((p) => <Promise key={p.t} p={p} />)}</ul>
          <div className="st-media">
            <span className="st-plate" aria-hidden="true" />
            <span className="st-ring" aria-hidden="true" />
            <Star className="st-spark st-spark-a" />
            <Star className="st-spark st-spark-b" />
            <Heart className="st-spark st-spark-c" />
            <img src={IMG + 'story-stack.png'} alt="A stack of soft pastel Pairo Kids sweatshirts" loading="lazy" />
          </div>
          <ul className="st-col st-col-r">{PROMISES.slice(2).map((p) => <Promise key={p.t} p={p} />)}</ul>
        </div>
        <div className="st-actions">
          <Link to="/pages/about" className="btn btn-lg st-btn">Learn More <IconArrow size={18} /></Link>
          <Link to="/shop" className="btn btn-lg btn-ghost">Shop the collection</Link>
        </div>
      </div>
    </section>
  );
}
