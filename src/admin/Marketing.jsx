import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, money, fmtDate } from '../lib/api.js';
import { Page, useLoad, Modal, Empty, toCents, fromCents, Tabs, useNewParam } from './ui.jsx';

const isLive = (p) => { const t = new Date().toISOString(); return p.active && (!p.starts_at || p.starts_at <= t) && (!p.ends_at || p.ends_at >= t); };

export function Promotions() {
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') || 'coupons';
  return (
    <Page title="Coupons & promotions" sub="Discount codes customers type at checkout, and automatic sales that change prices across the store.">
      <Tabs tabs={[['coupons', 'Discount codes'], ['sales', 'Automatic sales']]} value={tab} onChange={(k) => setSp({ tab: k })} />
      {tab === 'coupons' ? <Coupons /> : <Sales />}
    </Page>
  );
}

// ---------- coupon codes ----------
function Coupons() {
  const [rows, reload] = useLoad('/admin/coupons');
  const [edit, setEdit] = useState(null);
  useNewParam(() => setEdit({ code: '', type: 'percent', value: 10, min_subtotal: '', usage_limit: '', expires_at: '', active: true, once_per_customer: false, description: '' }));
  return (
    <>
      <div className="row-between" style={{ marginBottom: 12 }}><p className="muted" style={{ margin: 0 }}>Share codes in emails, on social or on packing slips.</p>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setEdit({ code: '', type: 'percent', value: 10, min_subtotal: '', usage_limit: '', expires_at: '', active: true, once_per_customer: false, description: '' })}>+ New code</button></div>
      <div className="card table-wrap">
        {!rows ? <p className="muted">Loading…</p> : rows.length === 0 ? <Empty>No discount codes.</Empty> : (
          <table className="tbl tbl-hover">
            <thead><tr><th>Code</th><th>Discount</th><th>Rules</th><th>Used</th><th>Expires</th><th>Status</th><th></th></tr></thead>
            <tbody>{rows.map((c) => (
              <tr key={c.id}>
                <td><code className="code">{c.code}</code>{c.description && <div className="muted small">{c.description}</div>}</td>
                <td>{c.type === 'percent' ? c.value + '% off' : c.type === 'fixed' ? money(c.value) + ' off' : 'Free shipping'}</td>
                <td className="small">{[c.min_subtotal ? 'Min ' + money(c.min_subtotal) : '', c.once_per_customer ? 'Once per customer' : ''].filter(Boolean).join(' · ') || '—'}</td>
                <td>{c.used_count}{c.usage_limit != null && ' / ' + c.usage_limit}</td>
                <td>{c.expires_at ? fmtDate(c.expires_at) : '—'}</td>
                <td>{c.active ? <span className="status status-delivered">active</span> : <span className="status">off</span>}</td>
                <td className="row" style={{ justifyContent: 'flex-end' }}>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEdit({ ...c, value: c.type === 'fixed' ? fromCents(c.value) : c.value, min_subtotal: fromCents(c.min_subtotal || null), usage_limit: c.usage_limit ?? '', expires_at: c.expires_at ? c.expires_at.slice(0, 10) : '', active: !!c.active, once_per_customer: !!c.once_per_customer })}>Edit</button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={async () => { if (confirm('Delete ' + c.code + '?')) { await api('/admin/coupons/' + c.id, { method: 'DELETE' }); reload(); } }}>Delete</button>
                </td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
      {edit && <CouponModal c={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />}
    </>
  );
}
function CouponModal({ c, onClose, onSaved }) {
  const [f, setF] = useState(c);
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const save = async (e) => {
    e.preventDefault(); setErr('');
    const body = { ...f, value: f.type === 'fixed' ? toCents(f.value) : Number(f.value) || 0, min_subtotal: toCents(f.min_subtotal) || 0, expires_at: f.expires_at ? new Date(f.expires_at + 'T23:59:59').toISOString() : null };
    try { await api('/admin/coupons' + (c.id ? '/' + c.id : ''), { method: c.id ? 'PUT' : 'POST', body }); onSaved(); } catch (e2) { setErr(e2.message); }
  };
  const random = () => setF({ ...f, code: 'KIDS' + Math.random().toString(36).slice(2, 7).toUpperCase() });
  return (
    <Modal title={c.id ? 'Edit code' : 'New discount code'} onClose={onClose}>
      <form onSubmit={save}>
        <div className="field"><label>Code <button type="button" className="txtlink small" onClick={random}>generate</button></label><input required value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} placeholder="SUMMER15" /></div>
        <div className="field"><label>Internal description <span className="muted">(optional)</span></label><input value={f.description || ''} onChange={set('description')} placeholder="e.g. Instagram giveaway, March" /></div>
        <div className="field"><label>Type</label><select value={f.type} onChange={set('type')}><option value="percent">Percentage off</option><option value="fixed">Fixed amount off</option><option value="free_shipping">Free shipping</option></select></div>
        {f.type !== 'free_shipping' && <div className="field"><label>{f.type === 'percent' ? 'Percent' : 'Amount'}</label><input required inputMode="decimal" value={f.value} onChange={set('value')} /></div>}
        <div className="field-row">
          <div className="field"><label>Minimum order</label><input inputMode="decimal" value={f.min_subtotal} onChange={set('min_subtotal')} placeholder="—" /></div>
          <div className="field"><label>Total uses</label><input type="number" min="1" value={f.usage_limit} onChange={set('usage_limit')} placeholder="Unlimited" /></div>
          <div className="field"><label>Expires</label><input type="date" value={f.expires_at} onChange={set('expires_at')} /></div>
        </div>
        <label className="radio"><input type="checkbox" checked={!!f.once_per_customer} onChange={set('once_per_customer')} /> One use per customer (by email)</label>
        <label className="radio"><input type="checkbox" checked={f.active} onChange={set('active')} /> Active</label>
        {err && <p className="err">{err}</p>}
        <button className="btn btn-primary btn-block">Save code</button>
      </form>
    </Modal>
  );
}

// ---------- automatic sales ----------
function Sales() {
  const [rows, reload] = useLoad('/admin/promotions');
  const [products] = useLoad('/admin/products');
  const [cats] = useLoad('/admin/categories');
  const [edit, setEdit] = useState(null);
  const target = (p) => p.scope === 'all' ? 'Whole store' : p.scope === 'category'
    ? (cats || []).filter((c) => p.target_ids.includes(c.id)).map((c) => c.name).join(', ')
    : (products || []).filter((x) => p.target_ids.includes(x.id)).map((x) => x.name).join(', ');
  return (
    <>
      <div className="row-between" style={{ marginBottom: 12 }}><p className="muted" style={{ margin: 0 }}>Sale prices show automatically on product pages, cards, the 3D rack and in the bag. When two sales overlap, the customer gets the better price.</p>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setEdit({ name: '', type: 'percent', value: 20, scope: 'all', target_ids: [], badge: 'Sale', starts_at: '', ends_at: '', active: true })}>+ New sale</button></div>
      <div className="card table-wrap">
        {!rows ? <p className="muted">Loading…</p> : rows.length === 0 ? <Empty>No automatic sales yet.</Empty> : (
          <table className="tbl tbl-hover">
            <thead><tr><th>Sale</th><th>Discount</th><th>Applies to</th><th>When</th><th>Status</th><th></th></tr></thead>
            <tbody>{rows.map((p) => (
              <tr key={p.id}>
                <td><strong>{p.name}</strong>{p.badge && <span className="tagmini">{p.badge}</span>}</td>
                <td>{p.type === 'percent' ? p.value + '% off' : money(p.value) + ' off'}</td>
                <td className="small">{target(p) || '—'}</td>
                <td className="small">{p.starts_at ? fmtDate(p.starts_at) : 'Now'} → {p.ends_at ? fmtDate(p.ends_at) : 'no end'}</td>
                <td>{isLive(p) ? <span className="status status-delivered">live</span> : p.active ? <span className="status status-pending">scheduled</span> : <span className="status">off</span>}</td>
                <td className="row" style={{ justifyContent: 'flex-end' }}>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEdit({ ...p, value: p.type === 'fixed' ? fromCents(p.value) : p.value, starts_at: p.starts_at ? p.starts_at.slice(0, 10) : '', ends_at: p.ends_at ? p.ends_at.slice(0, 10) : '', active: !!p.active })}>Edit</button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={async () => { if (confirm('Delete this sale?')) { await api('/admin/promotions/' + p.id, { method: 'DELETE' }); reload(); } }}>Delete</button>
                </td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
      {edit && <SaleModal p={edit} products={products || []} cats={cats || []} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />}
    </>
  );
}
function SaleModal({ p, products, cats, onClose, onSaved }) {
  const [f, setF] = useState(p);
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const toggleT = (id) => setF({ ...f, target_ids: f.target_ids.includes(id) ? f.target_ids.filter((x) => x !== id) : [...f.target_ids, id] });
  const save = async (e) => {
    e.preventDefault(); setErr('');
    const body = { ...f, value: f.type === 'fixed' ? toCents(f.value) : Number(f.value) || 0,
      starts_at: f.starts_at ? new Date(f.starts_at + 'T00:00:00').toISOString() : null, ends_at: f.ends_at ? new Date(f.ends_at + 'T23:59:59').toISOString() : null };
    try { await api('/admin/promotions' + (p.id ? '/' + p.id : ''), { method: p.id ? 'PUT' : 'POST', body }); onSaved(); } catch (e2) { setErr(e2.message); }
  };
  const list = f.scope === 'category' ? cats.map((c) => [c.id, c.name]) : f.scope === 'product' ? products.filter((x) => x.status !== 'archived').map((x) => [x.id, x.name]) : [];
  return (
    <Modal title={p.id ? 'Edit sale' : 'New automatic sale'} onClose={onClose} wide>
      <form onSubmit={save}>
        <div className="field-row">
          <div className="field"><label>Name</label><input required value={f.name} onChange={set('name')} placeholder="Spring sale" /></div>
          <div className="field"><label>Badge on products</label><input value={f.badge} onChange={set('badge')} placeholder="Sale" /></div>
          <div className="field"><label>Discount</label>
            <span className="row" style={{ flexWrap: 'nowrap' }}>
              <input inputMode="decimal" required value={f.value} onChange={set('value')} style={{ width: 90 }} />
              <select value={f.type} onChange={set('type')}><option value="percent">% off</option><option value="fixed">amount off</option></select>
            </span></div>
        </div>
        <div className="field"><label>Applies to</label>
          <select value={f.scope} onChange={(e) => setF({ ...f, scope: e.target.value, target_ids: [] })}><option value="all">Every product</option><option value="category">Chosen categories</option><option value="product">Chosen products</option></select></div>
        {list.length > 0 && <div className="pick-grid">{list.map(([id, n]) => <label key={id} className={`pick ${f.target_ids.includes(id) ? 'on' : ''}`}><input type="checkbox" checked={f.target_ids.includes(id)} onChange={() => toggleT(id)} /> {n}</label>)}</div>}
        <div className="field-row">
          <div className="field"><label>Starts</label><input type="date" value={f.starts_at} onChange={set('starts_at')} /></div>
          <div className="field"><label>Ends</label><input type="date" value={f.ends_at} onChange={set('ends_at')} /></div>
          <div className="field"><label>&nbsp;</label><label className="radio"><input type="checkbox" checked={f.active} onChange={set('active')} /> Active</label></div>
        </div>
        {err && <p className="err">{err}</p>}
        <button className="btn btn-primary btn-block">Save sale</button>
      </form>
    </Modal>
  );
}

// ---------- subscribers ----------
export function Subscribers() {
  const [rows, reload] = useLoad('/admin/subscribers');
  return (
    <Page title="Newsletter subscribers" sub="People who signed up in the footer or were opted in from their customer profile. New sign-ups get the “Newsletter welcome” email." actions={<a className="btn btn-ghost btn-sm" href="/api/admin/subscribers?format=csv">Export CSV</a>}>
      <div className="card table-wrap">
        {!rows ? <p className="muted">Loading…</p> : rows.length === 0 ? <Empty>No subscribers yet.</Empty> : (
          <table className="tbl"><thead><tr><th>Email</th><th>Signed up</th><th></th></tr></thead>
            <tbody>{rows.map((s) => <tr key={s.email}><td>{s.email}</td><td>{fmtDate(s.created_at)}</td><td className="num"><button type="button" className="btn btn-ghost btn-sm" onClick={async () => { await api('/admin/subscribers/' + encodeURIComponent(s.email), { method: 'DELETE' }); reload(); }}>Remove</button></td></tr>)}</tbody>
          </table>
        )}
      </div>
    </Page>
  );
}
