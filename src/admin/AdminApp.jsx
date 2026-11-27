import React, { useEffect, useState } from 'react';
import { NavLink, Route, Routes, Link, useLocation } from 'react-router-dom';
import { api } from '../lib/api.js';
import './admin.css';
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

const NAV = [
  [null, [['', 'Dashboard', '◎']]],
  ['Sales', [['orders', 'Orders', '▤'], ['delivery', 'Delivery', '🚚'], ['customers', 'Customers', '☺']]],
  ['Catalogue', [['products', 'Products', '◈'], ['inventory', 'Inventory', '▦'], ['categories', 'Categories', '◇'], ['rack', '3D rack', '🧥'], ['fit', 'Fit & try-on', '📏']]],
  ['Marketing', [['promotions', 'Coupons & promotions', '%'], ['email', 'Email & automation', '✉'], ['subscribers', 'Subscribers', '♥']]],
  ['Content', [['content', 'Homepage', '⌂'], ['pages', 'Pages', '☰'], ['seo', 'SEO', '⌕']]],
  ['Settings', [['settings', 'Store settings', '⚙'], ['keys', 'Keys & integrations', '🔑', true], ['staff', 'Staff', '👥', true]]]
];

export default function AdminApp() {
  const [me, setMe] = useState(undefined);
  const [nav, setNav] = useState(false);
  const loc = useLocation();
  useEffect(() => { api('/admin/me').then(setMe).catch(() => setMe(null)); }, []);
  useEffect(() => { setNav(false); }, [loc.pathname]);
  useEffect(() => { document.title = 'Back office'; }, [loc.pathname]);

  if (me === undefined) return <div className="ad-loading">Loading…</div>;
  if (!me) return <Login onIn={setMe} />;
  const logout = async () => { await api('/admin/logout', { body: {} }); setMe(null); };
  const owner = me.role === 'owner';

  return (
    <div className="ad">
      <aside className={`ad-side ${nav ? 'open' : ''}`}>
        <Link to="/admin" className="ad-logo">PAIRO <span>back office</span></Link>
        <nav>
          {NAV.map(([group, items]) => (
            <div key={group || 'top'} className="ad-group">
              {group && <div className="ad-group-label">{group}</div>}
              {items.filter((i) => !i[3] || owner).map(([to, l, ic]) => <NavLink key={to} to={'/admin' + (to ? '/' + to : '')} end={!to} className="ad-nav"><span className="ad-ic">{ic}</span>{l}</NavLink>)}
            </div>
          ))}
        </nav>
        <div className="ad-side-foot">
          <a href="/" target="_blank" rel="noreferrer" className="ad-nav">↗ View store</a>
          <div className="muted small" style={{ padding: '6px 12px' }}>{me.email} · {me.role}</div>
          <button type="button" className="ad-nav" onClick={logout}>⎋ Sign out</button>
        </div>
      </aside>
      <div className="ad-main">
        <div className="ad-top"><button type="button" className="icon-btn" onClick={() => setNav(!nav)} aria-label="Menu">☰</button><strong>Back office</strong></div>
        <Routes>
          <Route index element={<Dashboard />} />
          <Route path="orders" element={<Orders />} />
          <Route path="orders/:number" element={<OrderDetail />} />
          <Route path="delivery" element={<Delivery />} />
          <Route path="customers" element={<Customers />} />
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
          <Route path="seo" element={<Seo />} />
          <Route path="settings" element={<StoreSettings me={me} />} />
          <Route path="keys" element={owner ? <Keys /> : <NoAccess />} />
          <Route path="staff" element={owner ? <Staff me={me} /> : <NoAccess />} />
          <Route path="*" element={<div className="ad-page"><h1>Not found</h1></div>} />
        </Routes>
      </div>
    </div>
  );
}

const NoAccess = () => <div className="ad-page"><h1>Owner only</h1><p className="muted">Ask the store owner for access to this section.</p></div>;

function Login({ onIn }) {
  const [f, setF] = useState({ email: '', password: '' });
  const [err, setErr] = useState('');
  const go = async (e) => {
    e.preventDefault(); setErr('');
    try { onIn(await api('/admin/login', { body: f })); } catch (e2) { setErr(e2.message); }
  };
  return (
    <div className="ad-login">
      <form className="card" onSubmit={go}>
        <div className="ad-logo" style={{ color: 'var(--ink)' }}>PAIRO <span>back office</span></div>
        <div className="field"><label htmlFor="ad-e">Email</label><input id="ad-e" type="email" autoComplete="username" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
        <div className="field"><label htmlFor="ad-p">Password</label><input id="ad-p" type="password" autoComplete="current-password" required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></div>
        {err && <p className="err">{err}</p>}
        <button className="btn btn-primary btn-block" type="submit">Sign in</button>
      </form>
    </div>
  );
}
