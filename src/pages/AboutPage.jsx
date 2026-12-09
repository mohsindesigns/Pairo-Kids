import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import { mdToHtml } from '../lib/seo.js';
import { HI } from '../components/HelpLayout.jsx';
import { IconArrow } from '../components/Icons.jsx';

const IMG = '/assets/home/';

const VALUES = [
  { ic: HI.check, t: 'Soft on skin', d: 'Breathable fabrics and gentle finishes that feel kind on sensitive little skin.', c: 'sky' },
  { ic: HI.bolt, t: 'Made to play', d: 'Stretchy fits and sturdy seams that keep up with crawling, climbing and running.', c: 'rose' },
  { ic: HI.tag, t: 'Easy to wear', d: 'Simple sets that go on quickly — even on the wriggliest mornings.', c: 'sun' },
  { ic: HI.pack, t: 'Mix & match', d: 'Colours and prints that pair together, so every piece works harder.', c: 'lime' },
];

const LOOKS = [
  { img: 'mix-denim.png', name: 'Denim Days', tag: 'Boys', to: '/shop/boys-clothing', tone: 'sky', alt: 'Boy in a denim jacket and jeans' },
  { img: 'season-summer.png', name: 'Summer Fun', tag: 'Summer', to: '/shop?q=summer', tone: 'sun', alt: 'Boy in a printed summer shirt and sunglasses' },
  { img: 'mix-purple.png', name: 'Purple Play', tag: 'Girls', to: '/shop/girls-clothing', tone: 'rose', alt: 'Girl in a floral top and purple joggers' },
  { img: 'season-playwear.png', name: 'Playwear', tag: 'Play', to: '/shop?q=cargo', tone: 'lime', alt: 'Boy in a green tracksuit' },
  { img: 'mix-beige.png', name: 'Cozy Beige', tag: 'Boys', to: '/shop/boys-clothing', tone: 'grape', alt: 'Boy in a beige hoodie co-ord' },
];

// "Our story": a designed page; the text from Back office → Pages → Our story shows in the "In our words" section
export default function AboutPage({ page }) {
  const [count, setCount] = useState(null);
  useEffect(() => { api('/products').then((p) => setCount(p.length)).catch(() => {}); }, []);
  const facts = [
    { ic: HI.tag, n: count ? `${count}+` : '50+', l: 'Little styles', s: 'New pieces added often' },
    { ic: HI.pack, n: '3', l: 'Collections', s: 'Boys, Girls & Kids' },
    { ic: HI.ruler, n: '70–100', l: 'Sizes in cm', s: 'About 6 months to 3 years' },
    { ic: HI.ret, n: '30', l: 'Day returns', s: 'Unworn, with tags' },
  ];
  return (
    <div className="ab">
      <section className="ab-h3">
        <svg className="ab-h3-doodle ab-h3-d1" viewBox="0 0 40 40" aria-hidden="true"><path d="M20 3c1.6 9.3 7.7 15.4 17 17-9.3 1.6-15.4 7.7-17 17-1.6-9.3-7.7-15.4-17-17 9.3-1.6 15.4-7.7 17-17z" fill="currentColor" /></svg>
        <svg className="ab-h3-doodle ab-h3-d2" viewBox="0 0 40 40" aria-hidden="true"><path d="M20 3c1.6 9.3 7.7 15.4 17 17-9.3 1.6-15.4 7.7-17 17-1.6-9.3-7.7-15.4-17-17 9.3-1.6 15.4-7.7 17-17z" fill="currentColor" /></svg>
        <svg className="ab-h3-doodle ab-h3-d3" viewBox="0 0 48 44" aria-hidden="true"><path d="M24 40S4 28 4 14.5C4 8 9 3.5 14.8 3.5c4 0 7.3 2.3 9.2 5.6 1.9-3.3 5.2-5.6 9.2-5.6C39 3.5 44 8 44 14.5 44 28 24 40 24 40z" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinejoin="round" /></svg>
        <span className="ab-h3-dot ab-h3-dot-a" aria-hidden="true" /><span className="ab-h3-dot ab-h3-dot-b" aria-hidden="true" />

        <div className="wrap ab-h3-in">
          <div className="ab-h3-copy">
            <nav className="crumbs ab-h3-crumbs" aria-label="Breadcrumb"><Link to="/">Home</Link><span>/</span><span>{page.title || 'Our story'}</span></nav>
            <span className="ab-h3-pill"><span aria-hidden="true">♥</span> Our story</span>
            <h1 className="ab-h3-title">Little clothes for <span className="ab-h3-hl">big adventures<svg viewBox="0 0 300 16" preserveAspectRatio="none" aria-hidden="true"><path d="M4 11c30-8 52 5 82-1s50-8 80 0 52 7 80-1 34-6 50 0" fill="none" stroke="#EE3D7C" strokeWidth="5" strokeLinecap="round" /></svg></span></h1>
            <p className="ab-h3-lead">Pairo Kids makes soft, comfy, easy-to-pair clothes for little ones — made for school, play and everything in between.</p>
            <div className="ab-h3-btns">
              <Link to="/shop" className="btn btn-primary btn-lg">Shop the collection <IconArrow size={18} /></Link>
              <a href="#ab-words" className="btn btn-lg ab-h3-ghost">Read our story</a>
            </div>
            <ul className="ab-h3-stats">
              <li><strong>{count ? `${count}+` : '50+'}</strong><span>Little styles</span></li>
              <li><strong>3</strong><span>Collections</span></li>
              <li><strong>30</strong><span>Day returns</span></li>
            </ul>
          </div>

          <div className="ab-h3-bento">
            <figure className="ab-tile ab-tile-main"><img src={IMG + 'banner-everyday.png'} alt="Two smiling kids in Pairo Kids sweatshirts" /></figure>
            <figure className="ab-tile ab-tile-a"><img src={IMG + 'mix-purple.png'} alt="" /></figure>
            <figure className="ab-tile ab-tile-b"><img src={IMG + 'season-summer.png'} alt="" /></figure>
            <span className="ab-sticker2 ab-sticker2-a">♥ Made with love</span>
            <span className="ab-sticker2 ab-sticker2-b"><span aria-hidden="true">✦</span> Sizes 6M–3Y</span>
          </div>
        </div>

        <svg className="ab-h3-wave" viewBox="0 0 1440 90" preserveAspectRatio="none" aria-hidden="true"><path d="M0 40c120 34 260 50 420 34S700 8 900 18s320 52 540 30v42H0z" fill="var(--bg)" /></svg>
      </section>

      <section className="wrap ab-sec ab-mission">
        <div className="ab-mission-media">
          <img src={IMG + 'story-stack.png'} alt="A stack of soft pastel Pairo Kids sweatshirts" loading="lazy" />
        </div>
        <div>
          <span className="ab-eyebrow">Why Pairo Kids</span>
          <h2 className="ab-h2">Clothes that keep up with them</h2>
          <p>Children don’t sit still — and their clothes shouldn’t hold them back. That’s why every Pairo Kids piece starts with comfort: soft fabrics, room to move and easy fastenings for quick changes.</p>
          <p>Then we add the fun part. Cheerful colours, playful prints and sets that mix and match, so getting dressed feels less like a chore and more like a little adventure.</p>
        </div>
      </section>

      <section className="wrap ab-sec">
        <div className="ab-center">
          <span className="ab-eyebrow">What we care about</span>
          <h2 className="ab-h2">Made with love, in four ways</h2>
        </div>
        <div className="ab-values">
          {VALUES.map((v) => (
            <div key={v.t} className={`ab-value ab-${v.c}`}>
              <span className="ab-value-ic">{v.ic}</span>
              <strong>{v.t}</strong>
              <p>{v.d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="wrap ab-sec">
        <dl className="ab-facts">
          {facts.map((f, i) => (
            <div key={f.l} className={`ab-fact ab-fact-${i + 1}`}>
              <span className="ab-fact-ic">{f.ic}</span>
              <dt>{f.n}</dt>
              <dd><strong>{f.l}</strong><span>{f.s}</span></dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="wrap ab-sec" aria-labelledby="abLooks">
        <div className="ab-center">
          <span className="ab-eyebrow">Little looks we love</span>
          <h2 id="abLooks" className="ab-h2">Dressed for every adventure</h2>
        </div>
        <div className="ab-gallery">
          {LOOKS.map((l, i) => (
            <Link key={l.img} to={l.to} className={`ab-pic ab-pic-${i + 1} ab-${l.tone}`}>
              <span className="ab-pic-photo"><img src={IMG + l.img} alt={l.alt} loading="lazy" /></span>
              <span className="ab-pic-cap"><strong>{l.name}</strong><span>{l.tag} <IconArrow size={13} /></span></span>
            </Link>
          ))}
        </div>
      </section>

      {page.body && (
        <section className="wrap ab-sec ab-words" id="ab-words">
          <aside className="ab-words-side">
            <span className="ab-eyebrow">In our words</span>
            <h2 className="ab-h2">The Pairo Kids story</h2>
            <blockquote className="ab-quote">
              <span className="ab-quote-mark" aria-hidden="true">“</span>
              Little clothes should be as comfortable to wear as they are fun to look at.
              <footer>— The Pairo Kids team</footer>
            </blockquote>
            <div className="ab-words-img"><img src={IMG + 'story-stack.png'} alt="" loading="lazy" /></div>
          </aside>
          <article className="prose cms ab-words-body" dangerouslySetInnerHTML={{ __html: mdToHtml(page.body) }} />
        </section>
      )}

      <section className="wrap ab-sec">
        <div className="ab-cta">
          <div>
            <h2 className="ab-cta-title">Ready to find their new favourite?</h2>
            <p>Explore Boys, Girls and Kids — with free delivery across Pakistan on orders over PKR 5,000.</p>
          </div>
          <div className="ab-cta-btns">
            <Link to="/shop" className="btn btn-primary btn-lg">Shop now <IconArrow size={18} /></Link>
            <Link to="/help/size-guide" className="btn btn-lg ab-cta-ghost">Size guide</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
