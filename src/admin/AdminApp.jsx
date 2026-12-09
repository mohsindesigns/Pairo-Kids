import React, { useEffect, useRef, useState } from 'react';
import { NavLink, Route, Routes, Link, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import './admin.css';
import './admin-wp.css';
import logoImg from '../assets/Pairo-kid-png-file.png';
import Dashboard from './Dashboard.jsx';
import { Orders, OrderDetail } from './Orders.jsx';
import { Products, ProductEdit, Inventory, Categories } from './Catalog.jsx';
import Delivery from './Delivery.jsx';
import { Customers, CustomerDetail } from './Customers.jsx';
import { Promotions, Subscribers } from './Marketing.jsx';
import Email from './Email.jsx';
import { HomeContent, Pages, Seo } from './Content.jsx';
import { StoreSettings, Keys, Staff } from './Settings.jsx';
import FitAdmin from './Fit.jsx';
import RackAdmin from './Rack.jsx';
import Messages from './Messages.jsx';
import BlogAdmin from './Blog.jsx';
import SearchPage from './Search.jsx';
import { Icon } from './icons.jsx';

// [path, label, icon, children[[path, label, ownerOnly]]]
const NAV = [
  ['', 'Dashboard', 'dashboard', []],
  ['orders', 'Orders', 'cart', [['orders', 'All Orders'], ['delivery', 'Delivery & Pick Lists']]],
  ['products', 'Products', 'tag', [['products', 'All Products'], ['products/new', 'Add New'], ['inventory', 'Inventory'], ['categories', 'Categories'], ['rack', '3D Rack'], ['fit', 'Fit & Try-on']]],
  ['customers', 'Customers', 'users', [['customers', 'All Customers'], ['messages', 'Contact Forms']]],
  ['promotions', 'Marketing', 'megaphone', [['promotions', 'Coupons & Sales'], ['subscribers', 'Subscribers']]],
  ['email', 'Email', 'mail', [['email', 'Emails & Automations']]],
  '-',
  ['pages', 'Pages', 'file', [['pages', 'All Pages'], ['content', 'Homepage']]],
  ['blog', 'Blog', 'pen', [['blog', 'All Posts'], ['blog?new=1', 'Add New']]],
  ['seo', 'SEO', 'search', []],
  '-',
  ['staff', 'Team', 'shield', [['staff', 'All Users']], true],
  ['settings', 'Settings', 'settings', [['settings', 'Store Settings'], ['keys', 'Keys & Integrations', true]]]
];
const NEW_MENU = [['products/new', 'Product'], ['blog?new=1', 'Post'], ['pages?new=1', 'Page'], ['promotions?new=1', 'Coupon'], ['categories', 'Product category']];

const LORA = 'https://fonts.googleapis.com/css2?family=Lora:wght@400;500;600&display=swap';
const pathOf = (to) => '/admin' + (to ? '/' + to.split('?')[0] : '');

function useOutside(open, close) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) close(); };
    const k = (e) => e.key === 'Escape' && close();
    document.addEventListener('mousedown', h); document.addEventListener('keydown', k);
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k); };
  }, [open, close]);
  return ref;
}

function Dropdown({ className = '', label, children, align = 'left' }) {
  const [open, setOpen] = useState(false);
  const ref = useOutside(open, () => setOpen(false));
  const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname, loc.search]);
  return (
    <div className={'ad-dd ' + className + (open ? ' open' : '')} ref={ref}>
      <button type="button" className="ad-bar-btn" aria-expanded={open} onClick={() => setOpen(!open)}>{label}</button>
      {open && <div className={'ad-dd-menu ad-dd-' + align}>{typeof children === 'function' ? children(() => setOpen(false)) : children}</div>}
    </div>
  );
}

function Notifications() {
  const [items, setItems] = useState(null);
  const [tab, setTab] = useState('unread');
  const loc = useLocation();
  useEffect(() => { api('/admin/attention').then(setItems).catch(() => setItems([])); }, [loc.pathname]);
  const live = (items || []).filter((i) => i.n > 0 && i.key !== 'drafts');
  const shown = tab === 'unread' ? live : (items || []);
  return (
    <Dropdown align="right" className="ad-bell" label={<><Icon name="bell" size={16} />{live.length > 0 && <span className="ad-bell-n">{live.length}</span>}<span className="sr">Notifications</span></>}>
      <div className="ad-nt">
        <div className="ad-nt-head"><strong>Notifications</strong>
          <span className="ad-nt-tabs"><button type="button" className={tab === 'unread' ? 'on' : ''} onClick={() => setTab('unread')}>Unread</button><button type="button" className={tab === 'all' ? 'on' : ''} onClick={() => setTab('all')}>All</button></span>
        </div>
        {!items ? <p className="ad-nt-empty">Loading…</p> : shown.length === 0 ? <p className="ad-nt-empty"><strong>You’re all caught up.</strong><br />Nothing needs your attention right now.</p> : (
          <ul>{shown.map((i) => (
            <li key={i.key}><Link to={i.to}><span className={'ad-dot ad-dot-' + (i.n ? i.tone : 'ok')} /><span><b>{i.label}</b><small>{i.sub}</small></span><em>{i.n}</em></Link></li>
          ))}</ul>
        )}
      </div>
    </Dropdown>
  );
}

function TopBar({ me, onMenu, logout }) {
  const nav = useNavigate();
  const [q, setQ] = useState('');
  return (
    <header className="ad-bar">
      <button type="button" className="ad-bar-btn ad-burger" onClick={onMenu} aria-label="Menu"><Icon name="menu" size={20} /></button>
      <Link to="/admin" className="ad-bar-btn ad-bar-brand"><span className="ad-bar-p">P</span><span className="ad-bar-txt">Pairo Kids Admin</span></Link>
      <a href="/" target="_blank" rel="noreferrer" className="ad-bar-btn"><Icon name="globe" size={16} /><span className="ad-bar-txt">Visit Store</span></a>
      <Dropdown label={<><Icon name="plus" size={16} /><span className="ad-bar-txt">New</span></>}>
        {NEW_MENU.map(([to, l]) => <Link key={l} to={'/admin/' + to} className="ad-dd-item">{l}</Link>)}
      </Dropdown>
      <span className="ad-bar-sp" />
      <form className="ad-bar-search" role="search" onSubmit={(e) => { e.preventDefault(); if (q.trim()) nav('/admin/search?q=' + encodeURIComponent(q.trim())); }}>
        <Icon name="search" size={15} /><input placeholder="Search…" aria-label="Search orders, products and customers" value={q} onChange={(e) => setQ(e.target.value)} />
      </form>
      <Notifications />
      <Dropdown align="right" className="ad-me" label={<><span className="ad-bar-txt ad-howdy">Howdy, {(me.name || me.email).split(/[ @]/)[0]}</span><span className="ad-me-av"><Icon name="user" size={14} /></span></>}>
        <div className="ad-me-card"><span className="ad-me-big"><Icon name="user" size={30} /></span><span><strong>{me.name || 'Store admin'}</strong><small>{me.email}</small><small className="ad-me-role">{me.role}</small></span></div>
        <Link to="/admin/settings" className="ad-dd-item">Store settings</Link>
        <button type="button" className="ad-dd-item" onClick={logout}>Log Out</button>
      </Dropdown>
    </header>
  );
}

function SideNav({ owner, folded, setFolded, logout, counts }) {
  const loc = useLocation();
  const here = loc.pathname.replace(/\/$/, '') + loc.search;
  const isOn = (item) => {
    const p = loc.pathname.replace(/\/$/, '');
    if (!item[0]) return p === '/admin';
    return [item[0], ...item[3].map((c) => c[0])].some((to) => { const x = pathOf(to); return p === x || p.startsWith(x + '/'); });
  };
  const childOn = (to) => {
    const x = pathOf(to);
    if (to.includes('?')) return here === '/admin/' + to;
    const p = loc.pathname.replace(/\/$/, '');
    return (p === x || (p.startsWith(x + '/') && !(to === 'products' && p === '/admin/products/new'))) && !loc.search.includes('new=1');
  };
  return (
    <nav className="ad-menu" aria-label="Back office">
      <ul>
        {NAV.map((item, i) => {
          if (item === '-') return <li key={'sep' + i} className="ad-menu-sep" aria-hidden="true" />;
          const [to, label, icon, kids, ownerOnly] = item;
          if (ownerOnly && !owner) return null;
          const on = isOn(item);
          const children = kids.filter((c) => !c[2] || owner);
          const badge = counts[to];
          return (
            <li key={label} className={'ad-mi' + (on ? ' on' : '') + (children.length > 1 ? ' has-kids' : '')}>
              <Link to={pathOf(to)} className="ad-mi-a" title={folded ? label : undefined}>
                <Icon name={icon} size={18} /><span className="ad-mi-l">{label}</span>{badge > 0 && <span className="ad-count">{badge}</span>}
              </Link>
              {children.length > 1 && (
                <ul className="ad-sub">
                  <li className="ad-sub-head">{label}</li>
                  {children.map(([cto, cl]) => <li key={cto}><Link to={'/admin/' + cto} className={childOn(cto) ? 'on' : ''}>{cl}{cto === 'messages' && counts.messages > 0 && <span className="ad-count">{counts.messages}</span>}</Link></li>)}
                </ul>
              )}
            </li>
          );
        })}
        <li className="ad-menu-sep" aria-hidden="true" />
        <li className="ad-mi ad-mi-collapse"><button type="button" className="ad-mi-a" onClick={() => setFolded(!folded)} aria-label={folded ? 'Expand menu' : 'Collapse menu'}><Icon name={folded ? 'expand' : 'collapse'} size={18} /><span className="ad-mi-l">Collapse menu</span></button></li>
        <li className="ad-mi"><button type="button" className="ad-mi-a" onClick={logout} title={folded ? 'Log Out' : undefined}><Icon name="logout" size={18} /><span className="ad-mi-l">Log Out</span></button></li>
      </ul>
    </nav>
  );
}

export default function AdminApp() {
  const [me, setMe] = useState(undefined);
  const [nav, setNav] = useState(false);
  const [folded, setFoldedState] = useState(() => { try { return localStorage.getItem('ad-folded') === '1'; } catch { return false; } });
  const [counts, setCounts] = useState({});
  const loc = useLocation();
  const setFolded = (v) => { setFoldedState(v); try { localStorage.setItem('ad-folded', v ? '1' : '0'); } catch { /* private mode */ } };
  useEffect(() => { api('/admin/me').then(setMe).catch(() => setMe(null)); }, []);
  useEffect(() => { setNav(false); window.scrollTo(0, 0); }, [loc.pathname]);
  useEffect(() => { document.title = 'Pairo Kids Admin'; }, [loc.pathname]);
  useEffect(() => {
    if (document.getElementById('ad-lora')) return;
    const l = document.createElement('link'); l.id = 'ad-lora'; l.rel = 'stylesheet'; l.href = LORA; document.head.appendChild(l);
  }, []);
  useEffect(() => {
    if (!me) return;
    api('/admin/attention').then((a) => setCounts({ messages: (a.find((x) => x.key === 'messages') || {}).n || 0, orders: (a.find((x) => x.key === 'to_pack') || {}).n || 0 })).catch(() => {});
  }, [me, loc.pathname]);

  if (loc.pathname.replace(/\/$/, '') === '/admin/reset') return <ResetPassword />;
  if (me === undefined) return <div className="ad-loading">Loading…</div>;
  if (!me) return <Login onIn={setMe} />;
  const logout = async () => { await api('/admin/logout', { body: {} }); setMe(null); };
  const owner = me.role === 'owner';

  return (
    <div className={'ad' + (folded ? ' ad-folded' : '') + (nav ? ' ad-nav-open' : '')}>
      <TopBar me={me} onMenu={() => setNav(!nav)} logout={logout} />
      <div className="ad-side-bg" aria-hidden="true" />
      <aside className="ad-side">
        <SideNav owner={owner} folded={folded} setFolded={setFolded} logout={logout} counts={counts} />
      </aside>
      {nav && <div className="ad-scrim" onClick={() => setNav(false)} aria-hidden="true" />}
      <main className="ad-main">
        <Routes>
          <Route index element={<Dashboard me={me} />} />
          <Route path="search" element={<SearchPage />} />
          <Route path="orders" element={<Orders />} />
          <Route path="orders/:number" element={<OrderDetail />} />
          <Route path="delivery" element={<Delivery />} />
          <Route path="customers" element={<Customers />} />
          <Route path="messages" element={<Messages />} />
          <Route path="customers/:id" element={<CustomerDetail />} />
          <Route path="products" element={<Products />} />
          <Route path="products/:id" element={<ProductEdit />} />
          <Route path="inventory" element={<Inventory />} />
          <Route path="categories" element={<Categories />} />
          <Route path="fit" element={<FitAdmin />} />
          <Route path="rack" element={<RackAdmin />} />
          <Route path="promotions" element={<Promotions />} />
          <Route path="email" element={<Email />} />
          <Route path="subscribers" element={<Subscribers />} />
          <Route path="content" element={<HomeContent />} />
          <Route path="pages" element={<Pages />} />
          <Route path="blog" element={<BlogAdmin />} />
          <Route path="seo" element={<Seo />} />
          <Route path="settings" element={<StoreSettings me={me} />} />
          <Route path="keys" element={owner ? <Keys /> : <NoAccess />} />
          <Route path="staff" element={owner ? <Staff me={me} /> : <NoAccess />} />
          <Route path="*" element={<div className="ad-page"><h1>Not found</h1></div>} />
        </Routes>
      </main>
    </div>
  );
}

const NoAccess = () => <div className="ad-page"><h1>Owner only</h1><p className="muted">Ask the store owner for access to this section.</p></div>;

const RESET_CMD = 'npm run admin:reset';

function Login({ onIn }) {
  const [mode, setMode] = useState('login'); // login | forgot | sent
  const [f, setF] = useState({ email: '', password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [emailReady, setEmailReady] = useState(true);
  const go = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try { onIn(await api('/admin/login', { body: f })); } catch (e2) { setErr(e2.message); }
    setBusy(false);
  };
  const forgot = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try { const r = await api('/admin/forgot', { body: { email: f.email } }); setEmailReady(!!r.emailReady); setMode('sent'); } catch (e2) { setErr(e2.message); }
    setBusy(false);
  };
  return (
    <div className="ad-login">
      <form className="card ad-login-card" onSubmit={mode === 'login' ? go : forgot}>
        <img src={logoImg} alt="Pairo Kids" className="ad-login-logo" />
        {mode === 'login' && <>
          <h1 className="ad-login-title">Welcome back</h1>
          <p className="muted ad-login-sub">Sign in to manage your Pairo Kids store.</p>
          <div className="field"><label htmlFor="ad-e">Email</label><input id="ad-e" type="email" autoComplete="username" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
          <div className="field">
            <div className="ad-pw-row"><label htmlFor="ad-p">Password</label><button type="button" className="ad-link" onClick={() => { setErr(''); setMode('forgot'); }}>Forgot password?</button></div>
            <input id="ad-p" type="password" autoComplete="current-password" required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
          </div>
          {err && <p className="err">{err}</p>}
          <button className="btn btn-primary btn-block" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        </>}
        {mode === 'forgot' && <>
          <h1 className="ad-login-title">Forgot your password?</h1>
          <p className="muted ad-login-sub">Enter your back-office email and we’ll send you a link to choose a new one.</p>
          <div className="field"><label htmlFor="ad-fe">Email</label><input id="ad-fe" type="email" autoComplete="username" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
          {err && <p className="err">{err}</p>}
          <button className="btn btn-primary btn-block" type="submit" disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</button>
          <button type="button" className="ad-link ad-back" onClick={() => { setErr(''); setMode('login'); }}>← Back to sign in</button>
        </>}
        {mode === 'sent' && <>
          {emailReady ? <>
            <h1 className="ad-login-title">Check your inbox 💌</h1>
            <p className="muted ad-login-sub">If <strong>{f.email}</strong> has a back-office account, a reset link is on its way. It works for 1 hour.</p>
          </> : <>
            <h1 className="ad-login-title">Email isn’t set up yet</h1>
            <p className="muted ad-login-sub">This store can’t send emails yet, so the reset link can’t be delivered. The store owner can reset the password on the server instead:</p>
            <div className="ad-reset-cmd"><span>In the project folder, run</span><code>{RESET_CMD}</code><small>It prints a new password for the owner account.</small></div>
          </>}
          <button type="button" className="ad-link ad-back" onClick={() => setMode('login')}>← Back to sign in</button>
        </>}
      </form>
    </div>
  );
}

// /admin/reset?token=… — choose a new password from the emailed link
function ResetPassword() {
  const token = new URLSearchParams(window.location.search).get('token') || '';
  const [state, setState] = useState('checking'); // checking | ready | bad | done
  const [email, setEmail] = useState('');
  const [f, setF] = useState({ pw: '', pw2: '' });
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!token) { setState('bad'); setErr('This reset link is missing its code.'); return; }
    api('/admin/reset/' + encodeURIComponent(token)).then((r) => { setEmail(r.email); setState('ready'); }).catch((e) => { setErr(e.message); setState('bad'); });
  }, [token]);
  const save = async (e) => {
    e.preventDefault(); setErr('');
    if (f.pw.length < 10) return setErr('Please use at least 10 characters.');
    if (f.pw !== f.pw2) return setErr('The two passwords don’t match.');
    try { await api('/admin/reset', { body: { token, password: f.pw } }); setState('done'); } catch (e2) { setErr(e2.message); }
  };
  return (
    <div className="ad-login">
      <form className="card ad-login-card" onSubmit={save}>
        <img src={logoImg} alt="Pairo Kids" className="ad-login-logo" />
        {state === 'checking' && <p className="muted ad-login-sub">Checking your link…</p>}
        {state === 'bad' && <>
          <h1 className="ad-login-title">Link not valid</h1>
          <p className="muted ad-login-sub">{err}</p>
          <a className="btn btn-primary btn-block" href="/admin">Back to sign in</a>
        </>}
        {state === 'ready' && <>
          <h1 className="ad-login-title">Choose a new password</h1>
          <p className="muted ad-login-sub">For <strong>{email}</strong></p>
          <div className="field"><label htmlFor="rp-1">New password</label><input id="rp-1" type="password" autoComplete="new-password" minLength={10} required value={f.pw} onChange={(e) => setF({ ...f, pw: e.target.value })} /></div>
          <div className="field"><label htmlFor="rp-2">Repeat new password</label><input id="rp-2" type="password" autoComplete="new-password" minLength={10} required value={f.pw2} onChange={(e) => setF({ ...f, pw2: e.target.value })} /></div>
          <p className="muted small" style={{ margin: '-2px 0 6px' }}>At least 10 characters.</p>
          {err && <p className="err">{err}</p>}
          <button className="btn btn-primary btn-block" type="submit">Save new password</button>
        </>}
        {state === 'done' && <>
          <h1 className="ad-login-title">Password updated ✓</h1>
          <p className="muted ad-login-sub">You can now sign in with your new password.</p>
          <a className="btn btn-primary btn-block" href="/admin">Sign in</a>
        </>}
      </form>
    </div>
  );
}
