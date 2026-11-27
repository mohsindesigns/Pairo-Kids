import React from 'react';
import { Link } from 'react-router-dom';
import { money, fmtDate } from '../lib/api.js';
import { Page, Status, useLoad } from './ui.jsx';

export default function Dashboard() {
  const [d] = useLoad('/admin/dashboard');
  if (!d) return <Page title="Dashboard"><p className="muted">Loading…</p></Page>;
  const max = Math.max(1, ...d.days.map((x) => x.revenue));
  return (
    <Page title="Dashboard" sub="The last 30 days at a glance.">
      {!d.stripe && <p className="notice notice-warn">Stripe isn’t connected, so customers can’t pay yet. Add <code>STRIPE_SECRET_KEY</code> (and <code>STRIPE_WEBHOOK_SECRET</code>) to <code>.env</code> and restart. <Link to="/admin/settings" className="txtlink">Details</Link></p>}
      <div className="kpis">
        <div className="kpi"><span>Revenue (30d)</span><strong>{money(d.revenue30)}</strong></div>
        <div className="kpi"><span>Paid orders (30d)</span><strong>{d.orders30}</strong></div>
        <Link to="/admin/orders?status=to_fulfil" className="kpi kpi-hot"><span>To pack & ship</span><strong>{d.toFulfil}</strong></Link>
        <div className="kpi"><span>Average order</span><strong>{money(d.avgOrder)}</strong></div>
        <Link to="/admin/orders?status=pending" className="kpi"><span>Awaiting payment</span><strong>{d.pendingPayment}</strong></Link>
        <Link to="/admin/customers" className="kpi"><span>Customers</span><strong>{d.customers}</strong></Link>
      </div>

      <div className="ad-grid2">
        <section className="card">
          <h2 className="h3">Revenue · last 14 days</h2>
          <div className="bars" role="img" aria-label="Daily revenue chart">
            {d.days.map((x) => (
              <div key={x.date} className="bar-col" title={`${x.date}: ${money(x.revenue)} · ${x.orders} orders`}>
                <div className="bar" style={{ height: Math.max(2, (x.revenue / max) * 100) + '%' }} />
                <span>{x.date.slice(8)}</span>
              </div>
            ))}
          </div>
        </section>
        <section className="card">
          <h2 className="h3">Best sellers</h2>
          {d.topProducts.length === 0 ? <p className="muted">No sales yet.</p> : (
            <table className="tbl"><tbody>{d.topProducts.map((p) => <tr key={p.name}><td>{p.name}</td><td>{p.qty} sold</td><td className="num">{money(p.revenue)}</td></tr>)}</tbody></table>
          )}
        </section>
      </div>

      <div className="ad-grid2">
        <section className="card">
          <div className="row-between"><h2 className="h3">Recent orders</h2><Link to="/admin/orders" className="txtlink small">All orders</Link></div>
          {d.recent.length === 0 ? <p className="muted">No orders yet.</p> : (
            <table className="tbl"><tbody>{d.recent.map((o) => (
              <tr key={o.number}><td><Link to={'/admin/orders/' + o.number} className="txtlink">#{o.number}</Link></td><td>{o.name}</td><td><Status s={o.status} /></td><td className="muted small">{fmtDate(o.created_at)}</td><td className="num">{money(o.total)}</td></tr>
            ))}</tbody></table>
          )}
        </section>
        <section className="card">
          <div className="row-between"><h2 className="h3">Low stock</h2><Link to="/admin/inventory" className="txtlink small">Inventory</Link></div>
          {d.lowStock.length === 0 ? <p className="muted">Everything is well stocked.</p> : (
            <table className="tbl"><tbody>{d.lowStock.map((v) => (
              <tr key={v.id}><td><Link className="txtlink" to={'/admin/products/' + v.product_id}>{v.name}</Link></td><td className="muted small">{v.color} · {v.size}</td><td className={`num ${v.stock === 0 ? 'err' : ''}`}>{v.stock} left</td></tr>
            ))}</tbody></table>
          )}
        </section>
      </div>
    </Page>
  );
}
