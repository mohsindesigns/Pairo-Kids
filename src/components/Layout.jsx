import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useStore } from '../store/StoreContext.jsx';
import logoImg from '../assets/Pairo-kid-png-file.png';
import { api, money, sizeLabel } from '../lib/api.js';
import { useSeo } from '../lib/seo.js';
import { IconBag, IconSearch, IconUser, IconClose, IconMenu, IconMinus, IconPlus, IconLock } from './Icons.jsx';

export default function Layout() {
  const { settings } = useStore();
  useSeo();
  return (
    <div className="site">
      <a className="skip" href="#main">Skip to content</a>
      {settings.announcement && <div className="announce">{settings.announcement}</div>}
      <Header />
      <main id="main"><Outlet /></main>
      <Footer />
      <CartDrawer />
      <Toast />
    </div>
  );
}

function Header() {
  const { settings, count, setCartOpen, customer, content } = useStore();
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const [q, setQ] = useState('');
  const nav = useNavigate();
  const loc = useLocation();
  useEffect(() => { setMenu(false); setSearch(false); }, [loc.pathname, loc.search]);
  // the boot loader in index.html belongs to the home page's 3D rack intro; everywhere else, drop it once we've rendered
  useEffect(() => { if (loc.pathname !== '/' && window.__bootHide) window.__bootHide(); }, [loc.pathname]);
  const go = (e) => { e.preventDefault(); if (q.trim()) nav('/shop?q=' + encodeURIComponent(q.trim())); };
  // Shop all · store categories (Boys / Girls / Kids) · size finder
  const catLinks = (content.menu || []).slice(0, 3).map((c) => ['/shop/' + c.slug, c.name.replace(/\s+clothing$/i, '')]);
  const links = [['/shop', 'Shop all'], ...catLinks, ['/fit', 'Size & try-on']];
  return (
    <header className="hdr">
      <div className="hdr-in">
        <button className="icon-btn show-sm" aria-label="Menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>{menu ? <IconClose /> : <IconMenu />}</button>
        <nav className={`hdr-nav ${menu ? 'open' : ''}`} aria-label="Primary">
          {links.map(([to, l], i) => <NavLink key={to} to={to} className={`hdr-link ${i > 4 ? 'hdr-link-extra' : ''}`} end>{l}</NavLink>)}
          <Link to="/track" className="hdr-link show-sm">Track an order</Link>
        </nav>
        <Link to="/" className="logo" aria-label={settings.store_name + ' home'}>
          <img src={logoImg} alt={settings.store_name || "Pairo Kids"} className="logo-img" />
        </Link>
        <div className="hdr-actions">
          <button className="icon-btn" aria-label="Search" onClick={() => setSearch(!search)}><IconSearch /></button>
          <Link className="icon-btn hide-sm" to="/account" aria-label={customer ? 'Your account' : 'Sign in'}><IconUser /></Link>
          <button className="icon-btn bag-btn" aria-label={`Bag, ${count} items`} onClick={() => setCartOpen(true)}>
            <IconBag />{count > 0 && <span className="bag-count">{count}</span>}
          </button>
        </div>
      </div>
      {search && (
        <form className="search-bar" onSubmit={go} role="search">
          <IconSearch />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search hoodies, tees, coats…" aria-label="Search products" />
          <button className="btn btn-primary btn-sm" type="submit">Search</button>
        </form>
      )}
    </header>
  );
}

function Footer() {
  const { settings, notify, content } = useStore();
  const social = Object.entries(content.social || {}).filter(([, v]) => v);
  const [email, setEmail] = useState('');
  const [done, setDone] = useState(false);
  const sub = async (e) => {
    e.preventDefault();
    try { await api('/newsletter', { body: { email } }); setDone(true); notify('Thanks! You’re on the list.'); }
    catch (err) { notify(err.message, 'err'); }
  };
  return (
    <footer className="ftr">
      <div className="ftr-wave" aria-hidden="true" />
      <div className="wrap ftr-grid">
        <form onSubmit={sub} className="ftr-news">
          <label htmlFor="ocEmail" className="ftr-title">New drops & little surprises, straight to your inbox.</label>
          <div className="news-row">
            <input id="ocEmail" type="email" required placeholder="Email address" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <button type="submit" className="btn btn-primary">{done ? 'Subscribed ✓' : 'Sign up'}</button>
          </div>
        </form>
        <nav className="fnav" aria-label="Shop">
          <span className="eyebrow">Shop</span>
          <Link to="/shop">Shop all</Link>
          {(content.menu || []).slice(0, 3).map((c) => <Link key={c.slug} to={'/shop/' + c.slug}>{c.name.replace(/\s+clothing$/i, '')}</Link>)}
          <Link to="/#rack">The 3D rack</Link>
          <Link to="/blog">Blog</Link>
        </nav>
        <nav className="fnav" aria-label="Help">
          <span className="eyebrow">Help</span>
          <Link to="/track">Track your order</Link>
          <Link to="/help/size-guide">Size guide</Link>
          {(content.pages || []).map((p) => <Link key={p.slug} to={'/pages/' + p.slug}>{p.title}</Link>)}
        </nav>
        {social.length > 0 && (
          <nav className="fnav" aria-label="Follow us">
            <span className="eyebrow">Follow</span>
            {social.map(([k, v]) => <a key={k} href={v} target="_blank" rel="noreferrer">{k[0].toUpperCase() + k.slice(1)}</a>)}
          </nav>
        )}
      </div>
      <div className="ftr-big" aria-hidden="true">{settings.brand_word || 'PAIRO'}</div>
      <div className="wrap ftr-base">
        <span>© {new Date().getFullYear()} {settings.store_name}</span>
        <span className="row" style={{ gap: 6 }}><IconLock size={14} /> Secure payments by Stripe</span>
      </div>
    </footer>
  );
}

function CartDrawer() {
  const { cart, cartOpen, setCartOpen, setQty, subtotal } = useStore();
  const nav = useNavigate();
  useEffect(() => {
    if (!cartOpen) return;
    const k = (e) => { if (e.key === 'Escape') setCartOpen(false); };
    window.addEventListener('keydown', k);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = ''; };
  }, [cartOpen, setCartOpen]);
  return (
    <div className={`drawer-wrap ${cartOpen ? 'open' : ''}`} aria-hidden={!cartOpen}>
      <div className="drawer-scrim" onClick={() => setCartOpen(false)} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label="Your bag">
        <div className="drawer-head">
          <h2>Your bag</h2>
          <button className="icon-btn" aria-label="Close bag" onClick={() => setCartOpen(false)}><IconClose /></button>
        </div>
        {cart.length === 0 ? (
          <div className="drawer-empty">
            <div className="empty-blob">🧸</div>
            <p>Your bag is empty — time to fill it with little things.</p>
            <button className="btn btn-primary" onClick={() => { setCartOpen(false); nav('/shop'); }}>Start shopping</button>
          </div>
        ) : (
          <>
            <ul className="drawer-list">
              {cart.map((l) => <CartLine key={l.variantId} l={l} setQty={setQty} onNav={() => setCartOpen(false)} />)}
            </ul>
            <div className="drawer-foot">
              <div className="sum-row"><span>Subtotal</span><strong>{money(subtotal)}</strong></div>
              <p className="muted small">Shipping and discounts are calculated at checkout.</p>
              <button className="btn btn-primary btn-lg btn-block" onClick={() => { setCartOpen(false); nav('/checkout'); }}><IconLock size={16} /> Checkout</button>
              <button className="btn btn-ghost btn-block" onClick={() => { setCartOpen(false); nav('/cart'); }}>View bag</button>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}

export function CartLine({ l, setQty, onNav, error }) {
  return (
    <li className="cart-line">
      <Link to={'/product/' + l.slug} onClick={onNav} className="cart-thumb"><img src={l.image} alt="" /></Link>
      <div className="cart-info">
        <Link to={'/product/' + l.slug} onClick={onNav} className="cart-name">{l.name}</Link>
        <div className="muted small">{[l.color, sizeLabel(l.size)].filter(Boolean).join(' · ')}</div>
        {error && <div className="err small">{error}</div>}
        <div className="qty">
          <button aria-label="Decrease quantity" onClick={() => setQty(l.variantId, l.qty - 1)}><IconMinus size={14} /></button>
          <span aria-live="polite">{l.qty}</span>
          <button aria-label="Increase quantity" disabled={l.stock && l.qty >= l.stock} onClick={() => setQty(l.variantId, l.qty + 1)}><IconPlus size={14} /></button>
        </div>
      </div>
      <div className="cart-right">
        <strong>{money(l.price * l.qty)}</strong>
        <button className="txtlink small" onClick={() => setQty(l.variantId, 0)}>Remove</button>
      </div>
    </li>
  );
}

function Toast() {
  const { toast } = useStore();
  return <div className={`toast ${toast ? 'show' : ''} ${toast && toast.kind === 'err' ? 'toast-err' : ''}`} role="status" aria-live="polite">{toast && toast.msg}</div>;
}
