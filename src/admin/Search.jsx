import React, { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { money, fmtDate } from '../lib/api.js';
import { Page, Status, useLoad } from './ui.jsx';

// Results for the search box in the top bar: orders, products and customers at once
export default function SearchPage() {
  const [sp] = useSearchParams();
  const q = (sp.get('q') || '').trim();
  const [orders] = useLoad('/admin/orders?q=' + encodeURIComponent(q), [q]);
  const [products] = useLoad('/admin/products');
  const [customers] = useLoad('/admin/customers?q=' + encodeURIComponent(q), [q]);
  const prods = useMemo(() => (products || []).filter((p) => (p.name + ' ' + (p.category || '') + ' ' + (p.tags || '')).toLowerCase().includes(q.toLowerCase())).slice(0, 12), [products, q]);
  const custs = Array.isArray(customers) ? customers : (customers?.customers || customers?.rows || []);
  return (
    <Page title={<>Search results for “{q}”</>}>
      <div className="ad-search-grid">
        <section className="card ad-box">
          <h2 className="ad-box-h">Orders <span>{orders ? orders.total : '…'}</span></h2>
          {!orders ? <p className="ad-box-pad muted">Loading…</p> : orders.orders.length === 0 ? <p className="ad-box-pad muted">No orders match.</p> : (
            <table className="tbl"><tbody>{orders.orders.slice(0, 10).map((o) => (
              <tr key={o.number}><td><Link className="txtlink" to={'/admin/orders/' + o.number}>#{o.number} {o.name}</Link></td><td className="muted">{fmtDate(o.created_at)}</td><td><Status s={o.status} /></td><td className="num">{money(o.total, o.currency)}</td></tr>
            ))}</tbody></table>
          )}
        </section>
        <section className="card ad-box">
          <h2 className="ad-box-h">Products <span>{products ? prods.length : '…'}</span></h2>
          {!products ? <p className="ad-box-pad muted">Loading…</p> : prods.length === 0 ? <p className="ad-box-pad muted">No products match.</p> : (
            <table className="tbl"><tbody>{prods.map((p) => (
              <tr key={p.id}><td style={{ width: 52 }}>{p.images[0] && <img className="ad-thumb" src={p.images[0]} alt="" />}</td><td><Link className="txtlink" to={'/admin/products/' + p.id}>{p.name}</Link><div className="muted small">{p.category}</div></td><td className="num">{money(p.base_price)}</td></tr>
            ))}</tbody></table>
          )}
        </section>
        <section className="card ad-box">
          <h2 className="ad-box-h">Customers <span>{customers ? custs.length : '…'}</span></h2>
          {!customers ? <p className="ad-box-pad muted">Loading…</p> : custs.length === 0 ? <p className="ad-box-pad muted">No customers match.</p> : (
            <table className="tbl"><tbody>{custs.slice(0, 10).map((c) => (
              <tr key={c.id || c.email}><td>{c.id ? <Link className="txtlink" to={'/admin/customers/' + c.id}>{c.name || c.email}</Link> : (c.name || c.email)}<div className="muted small">{c.email}</div></td></tr>
            ))}</tbody></table>
          )}
        </section>
      </div>
    </Page>
  );
}
