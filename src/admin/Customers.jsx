import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, money, fmtDate, fmtDateTime, countryName } from '../lib/api.js';
import { Page, Status, useLoad, Empty, Tabs, AiButton, downloadCsv, Modal, ListToolbar, Pagination, RowActions } from './ui.jsx';

const SEGMENTS = [['', 'All'], ['repeat', 'Repeat buyers'], ['vip', 'VIP (200+ spent)'], ['accounts', 'Have an account'], ['subscribed', 'Newsletter'], ['no_orders', 'No orders yet']];
const C_PER = 25;

export function Customers() {
  const [sp, setSp] = useSearchParams();
  const q = sp.get('q') || '', seg = sp.get('segment') || '', page = Number(sp.get('page') || 1);
  const set = (k, v) => { const n = new URLSearchParams(sp); v ? n.set(k, v) : n.delete(k); if (k !== 'page') n.delete('page'); setSp(n); };
  const [rows] = useLoad(`/admin/customers?q=${encodeURIComponent(q)}&segment=${seg}`, [q, seg]);
  const pages = rows ? Math.max(1, Math.ceil(rows.length / C_PER)) : 1;
  const shown = (rows || []).slice((page - 1) * C_PER, page * C_PER);
  const pager = (cls) => <div className={cls}><Pagination total={rows.length} page={page} pages={pages} onPage={(n) => set('page', String(n))} /></div>;
  return (
    <Page title="Customers" actions={<button type="button" className="btn btn-ghost btn-sm" onClick={() => downloadCsv(`/customers?format=csv&segment=${seg}`)}>Export CSV</button>}>
      <Tabs tabs={SEGMENTS} value={seg} onChange={(k) => set('segment', k)} />
      <ListToolbar search={q} onSearch={(v) => set('q', v)} searchLabel="Search customers" placeholder="Name, email or tag…" />
      {rows && pager('')}
      <div className="card table-wrap">
        {!rows ? <p className="muted ad-box-pad">Loading…</p> : rows.length === 0 ? <Empty>No customers match.</Empty> : (
          <table className="tbl wp-list">
            <thead><tr><th>Customer</th><th className="hide-sm">Email</th><th className="num">Orders</th><th className="num">Total spent</th><th className="hide-sm">Last order</th><th className="hide-sm">Account</th><th className="hide-sm">Tags</th></tr></thead>
            <tbody>{shown.map((c) => (
              <tr key={c.id}>
                <td className="col-title">
                  <Link className="rowtitle" to={'/admin/customers/' + c.id}>{c.name || c.email}</Link>
                  {c.blocked ? <span className="tagmini tag-red">blocked</span> : null}
                  <RowActions items={[
                    ['View', '/admin/customers/' + c.id],
                    c.orders > 0 && ['Orders', '/admin/orders?q=' + encodeURIComponent(c.email)],
                    ['Email', 'mailto:' + c.email],
                  ]} />
                </td>
                <td className="small hide-sm">{c.email}</td>
                <td className="num">{c.orders}</td>
                <td className="num"><strong>{money(c.spent)}</strong></td>
                <td className="small hide-sm">{fmtDate(c.last_order) || '—'}</td>
                <td className="small hide-sm">{c.has_account ? 'Registered' : 'Guest'}{c.subscribed ? <div className="sub">Newsletter ✓</div> : null}</td>
                <td className="hide-sm">{String(c.tags || '').split(',').filter(Boolean).map((t) => <span key={t} className="tagmini">{t.trim()}</span>)}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
      {rows && rows.length > 0 && pager('wp-bottom')}
    </Page>
  );
}

export function CustomerDetail() {
  const { id } = useParams();
  const [c, reload] = useLoad('/admin/customers/' + id, [id]);
  const [f, setF] = useState(null);
  const [msg, setMsg] = useState('');
  const [mail, setMail] = useState(false);
  useEffect(() => { if (c) setF({ name: c.name || '', phone: c.phone || '', notes: c.notes || '', tags: c.tags || '', blocked: !!c.blocked, subscribed: !!c.subscribed }); }, [c]);
  if (!c || !f) return <Page title="Customer"><p className="muted">Loading…</p></Page>;
  const save = async (e) => { e && e.preventDefault(); await api('/admin/customers/' + id, { method: 'PUT', body: f }); setMsg('Saved ✓'); reload(); };
  return (
    <Page title={<>{c.name || c.email} {c.blocked ? <span className="status status-cancelled">blocked</span> : null}</>} sub={`${c.email} · customer since ${fmtDate(c.created_at)}`}
      actions={<><Link className="btn btn-ghost btn-sm" to="/admin/customers">← Customers</Link><button type="button" className="btn btn-primary btn-sm" onClick={() => setMail(true)}>Email customer</button></>}>
      <div className="kpis" style={{ marginBottom: 16 }}>
        <div className="kpi"><span>Total spent</span><strong>{money(c.spent)}</strong></div>
        <div className="kpi"><span>Orders</span><strong>{c.orders}</strong></div>
        <div className="kpi"><span>Average order</span><strong>{c.orders ? money(Math.round(c.spent / c.orders)) : '—'}</strong></div>
        <div className="kpi"><span>Account</span><strong style={{ fontSize: 20 }}>{c.has_account ? 'Registered' : 'Guest'}</strong></div>
      </div>
      <div className="ad-grid2 ad-grid-detail">
        <div className="stack">
          <section className="card">
            <h2 className="h3">Orders</h2>
            <OrdersTable list={c.order_list} />
          </section>
          <section className="card">
            <h2 className="h3">Email history</h2>
            {c.emails.length === 0 ? <p className="muted small">No emails yet.</p> : (
              <table className="tbl"><tbody>{c.emails.map((e) => <tr key={e.id}><td>{e.subject}</td><td className="muted small">{fmtDateTime(e.created_at)}</td><td><span className={`pay pay-${e.status === 'sent' ? 'paid' : e.status === 'failed' ? 'failed' : 'unpaid'}`}>{e.status.replace('_', ' ')}</span></td></tr>)}</tbody></table>
            )}
          </section>
        </div>
        <div className="stack">
          <form className="card" onSubmit={save}>
            <h2 className="h3">Profile</h2>
            <div className="field"><label>Name</label><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
            <div className="field"><label>Phone</label><input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></div>
            <div className="field"><label>Tags <span className="muted">(comma separated, e.g. vip, twins, wholesale)</span></label><input value={f.tags} onChange={(e) => setF({ ...f, tags: e.target.value })} /></div>
            <div className="field"><label>Private notes</label><textarea rows="4" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="Only staff can see this." /></div>
            <label className="radio"><input type="checkbox" checked={f.subscribed} onChange={(e) => setF({ ...f, subscribed: e.target.checked })} /> Subscribed to the newsletter</label>
            {c.has_account ? <label className="radio"><input type="checkbox" checked={f.blocked} onChange={(e) => setF({ ...f, blocked: e.target.checked })} /> Block sign-in to their account</label> : null}
            {msg && <p className="ok">{msg}</p>}
            <button className="btn btn-primary btn-block">Save customer</button>
          </form>
          <section className="card">
            <h2 className="h3">Addresses</h2>
            {c.addresses.length === 0 ? <p className="muted small">None yet.</p> : c.addresses.map((a, i) => <p key={i} className="addr small">{a.line1}{a.line2 && `, ${a.line2}`}<br />{a.city}{a.state && `, ${a.state}`} {a.postal}<br />{countryName(a.country)}</p>)}
          </section>
        </div>
      </div>
      {mail && <CustomerEmail c={c} onClose={() => { setMail(false); reload(); }} />}
    </Page>
  );
}

function OrdersTable({ list = [] }) {
  if (!list.length) return <p className="muted small">No orders yet.</p>;
  return (
    <table className="tbl tbl-hover"><tbody>{list.map((o) => (
      <tr key={o.number}><td><Link className="txtlink" to={'/admin/orders/' + o.number}>#{o.number}</Link></td><td className="small">{fmtDate(o.created_at)}</td><td><Status s={o.status} /></td><td className="num">{money(o.total, o.currency)}</td></tr>
    ))}</tbody></table>
  );
}

function CustomerEmail({ c, onClose }) {
  const [f, setF] = useState({ subject: '', body: '' });
  const [res, setRes] = useState(null);
  const send = async (e) => {
    e.preventDefault();
    try { setRes(await api(`/admin/customers/${c.id}/email`, { body: f })); } catch (e2) { setRes({ status: 'failed', error: e2.message }); }
  };
  return (
    <Modal title={`Email ${c.name || c.email}`} onClose={onClose} wide>
      <form onSubmit={send}>
        <div className="row-between" style={{ marginBottom: 8 }}><span className="muted small">To {c.email}</span>
          <AiButton endpoint="/admin/ai/customer-email" body={{ customer_id: c.id }} brief briefPlaceholder="e.g. thank them for their 5th order and mention the new knitwear" onResult={setF} /></div>
        <div className="field"><label>Subject</label><input required value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} /></div>
        <div className="field"><label>Message</label><textarea rows="8" required value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></div>
        {res && <p className={res.status === 'sent' ? 'ok' : 'err'}>{res.status === 'sent' ? 'Sent ✓' : res.status === 'not_sent' ? 'Saved to the log, but not sent — set up an email provider in Email & automation.' : res.error}</p>}
        <button className="btn btn-primary btn-block">Send</button>
      </form>
    </Modal>
  );
}
