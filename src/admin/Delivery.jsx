import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, money, fmtDate, sizeLabel } from '../lib/api.js';
import { Page, useLoad, Empty, toCents, fromCents, Tabs, Modal } from './ui.jsx';

export default function Delivery() {
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') || 'shipments';
  return (
    <Page title="Delivery" sub="Pack, ship and track every order — plus where you ship and how much it costs.">
      <Tabs tabs={[['shipments', 'Shipments'], ['zones', 'Zones & rates'], ['carriers', 'Carriers']]} value={tab} onChange={(k) => setSp({ tab: k })} />
      {tab === 'shipments' && <Shipments pick={sp.get('pick')} />}
      {tab === 'zones' && <Zones />}
      {tab === 'carriers' && <Carriers />}
    </Page>
  );
}

const STAGES = [['to_pack', 'To pack'], ['packing', 'Packing'], ['in_transit', 'In transit'], ['delivered', 'Delivered']];

function Shipments({ pick }) {
  const [stage, setStage] = useState('to_pack');
  const [d, reload] = useLoad('/admin/delivery?stage=' + stage, [stage]);
  const [sel, setSel] = useState([]);
  const [carriers] = useLoad('/admin/carriers');
  const [carrier, setCarrier] = useState('');
  const [list, setList] = useState(null);
  const [msg, setMsg] = useState('');
  useEffect(() => { setSel([]); }, [stage]);
  useEffect(() => { if (pick) openPick(pick.split(',').map(Number)); }, [pick]);

  const openPick = async (numbers) => { try { setList(await api('/admin/orders/picklist', { body: { numbers } })); } catch (e) { setMsg(e.message); } };
  const bulk = async (action) => {
    const r = await api('/admin/orders/bulk', { body: { numbers: sel, action, carrier } });
    setMsg(`${r.done.length} order(s) updated.${r.skipped.length ? ` ${r.skipped.length} skipped.` : ''}${action === 'shipped' ? ' Add tracking numbers on each order so customers can follow their parcel.' : ''}`);
    setSel([]); reload();
  };
  const next = { to_pack: ['processing', 'Mark packing'], packing: ['shipped', 'Mark shipped'], in_transit: ['delivered', 'Mark delivered'] }[stage];

  return (
    <>
      {d && (
        <div className="kpis" style={{ marginBottom: 14 }}>
          {STAGES.map(([k, l]) => <button type="button" key={k} className={`kpi ${stage === k ? 'kpi-hot' : ''}`} onClick={() => setStage(k)}><span>{l}</span><strong>{d.counts[k]}</strong></button>)}
          <div className="kpi"><span>Avg. time to ship</span><strong>{d.stats.ship_days != null ? d.stats.ship_days.toFixed(1) + ' d' : '—'}</strong></div>
          <div className="kpi"><span>Avg. transit</span><strong>{d.stats.transit_days != null ? d.stats.transit_days.toFixed(1) + ' d' : '—'}</strong></div>
        </div>
      )}
      {msg && <p className="notice">{msg}</p>}
      {sel.length > 0 && (
        <div className="ad-bulk">
          <strong>{sel.length} selected</strong>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => openPick(sel)}>Pick list & slips</button>
          {next && next[0] === 'shipped' && <select className="ad-in" value={carrier} onChange={(e) => setCarrier(e.target.value)} aria-label="Carrier"><option value="">Carrier…</option>{(carriers || []).map((c) => <option key={c.id}>{c.name}</option>)}</select>}
          {next && <button type="button" className="btn btn-primary btn-sm" onClick={() => bulk(next[0])}>{next[1]}</button>}
        </div>
      )}
      <div className="card table-wrap">
        {!d ? <p className="muted">Loading…</p> : d.orders.length === 0 ? <Empty>Nothing here — nice work! 🎉</Empty> : (
          <table className="tbl tbl-hover">
            <thead><tr><th><input type="checkbox" aria-label="Select all" checked={sel.length === d.orders.length} onChange={(e) => setSel(e.target.checked ? d.orders.map((o) => o.number) : [])} /></th>
              <th>Order</th><th>Customer</th><th>Destination</th><th>Method</th><th>Items</th><th>{stage === 'delivered' ? 'Delivered' : stage === 'in_transit' ? 'Shipped' : 'Paid'}</th><th>Tracking</th></tr></thead>
            <tbody>{d.orders.map((o) => (
              <tr key={o.number} className={o.waiting_days >= 3 && stage !== 'delivered' ? 'row-late' : ''}>
                <td><input type="checkbox" aria-label={'Select ' + o.number} checked={sel.includes(o.number)} onChange={() => setSel(sel.includes(o.number) ? sel.filter((x) => x !== o.number) : [...sel, o.number])} /></td>
                <td><Link className="txtlink" to={'/admin/orders/' + o.number}>#{o.number}</Link></td>
                <td>{o.name}</td>
                <td>{o.city}, {o.country}</td>
                <td>{o.shipping_method}</td>
                <td>{o.item_count}</td>
                <td className="small">{fmtDate(stage === 'delivered' ? o.delivered_at : stage === 'in_transit' ? o.shipped_at : o.paid_at)}{o.waiting_days != null && <div className={o.waiting_days >= 3 ? 'err small' : 'muted small'}>{o.waiting_days} day(s) waiting</div>}</td>
                <td className="small">{o.tracking_number ? (o.tracking_url ? <a className="txtlink" href={o.tracking_url} target="_blank" rel="noreferrer">{o.carrier} {o.tracking_number}</a> : `${o.carrier} ${o.tracking_number}`) : <span className="muted">—</span>}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
      {list && <PickList data={list} onClose={() => setList(null)} />}
    </>
  );
}

function PickList({ data, onClose }) {
  return (
    <Modal title="Pick list" onClose={onClose} wide>
      <p className="muted small">{data.orders.length} order(s). Printing includes a packing slip per order.</p>
      <table className="tbl"><thead><tr><th></th><th>Item</th><th>SKU</th><th>Qty</th><th>Orders</th></tr></thead>
        <tbody>{data.items.map((i, k) => <tr key={k}><td><img className="ad-thumb" src={i.image} alt="" /></td><td><strong>{i.name}</strong><div className="muted small">{i.color} · {sizeLabel(i.size)}</div></td><td className="small">{i.sku}</td><td><strong>{i.qty}</strong></td><td className="small">{i.orders.split(',').map((n) => '#' + n).join(', ')}</td></tr>)}</tbody></table>
      <button type="button" className="btn btn-primary btn-block" style={{ marginTop: 12 }} onClick={() => window.print()}>Print pick list & packing slips</button>
      <div className="print-slip print-multi" aria-hidden="true">
        <h1>Pick list · {fmtDate(new Date().toISOString())}</h1>
        <table><thead><tr><th>✓</th><th>Item</th><th>SKU</th><th>Qty</th><th>Orders</th></tr></thead>
          <tbody>{data.items.map((i, k) => <tr key={k}><td>☐</td><td>{i.name} — {i.color} · {sizeLabel(i.size)}</td><td>{i.sku}</td><td>{i.qty}</td><td>{i.orders}</td></tr>)}</tbody></table>
        {data.orders.map((o) => {
          const a = o.address;
          return (
            <div key={o.number} className="slip-page">
              <h1>Packing slip · Order #{o.number}</h1>
              <p><strong>Ship to:</strong> {o.name}, {a.line1}{a.line2 ? ', ' + a.line2 : ''}, {a.city}{a.state ? ', ' + a.state : ''} {a.postal}, {a.country} · {o.shipping_method}</p>
              {o.notes && <p><strong>Note:</strong> {o.notes}</p>}
              <table><tbody>{o.items.map((i) => <tr key={i.id}><td>☐</td><td>{i.name} — {i.color} · {sizeLabel(i.size)}</td><td>{i.sku}</td><td>× {i.qty}</td></tr>)}</tbody></table>
            </div>
          );
        })}
      </div>
    </Modal>
  );
}

// ---------- zones & rates ----------
function Zones() {
  const [zones, reload] = useLoad('/admin/shipping');
  const addZone = async () => { await api('/admin/shipping/zones', { body: { name: 'New zone', countries: [] } }); reload(); };
  return (
    <>
      <p className="muted">Zones decide which rates a customer sees at checkout. Use 2-letter country codes; a zone with <code>*</code> covers every country not listed elsewhere.</p>
      {!zones ? <p className="muted">Loading…</p> : zones.map((z) => <Zone key={z.id} z={z} reload={reload} />)}
      <button type="button" className="btn btn-primary btn-sm" onClick={addZone}>+ Add zone</button>
    </>
  );
}
function Zone({ z, reload }) {
  const [f, setF] = useState({ name: z.name, countries: z.countries.join(', ') });
  const dirty = f.name !== z.name || f.countries !== z.countries.join(', ');
  return (
    <section className="card ad-zone">
      <div className="ad-inline">
        <input className="ad-in" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} aria-label="Zone name" />
        <input className="ad-in grow" value={f.countries} onChange={(e) => setF({ ...f, countries: e.target.value })} placeholder="US, CA — or * for everywhere else" aria-label="Countries" />
        {dirty && <button type="button" className="btn btn-primary btn-sm" onClick={async () => { await api('/admin/shipping/zones/' + z.id, { method: 'PUT', body: f }); reload(); }}>Save</button>}
        <button type="button" className="btn btn-ghost btn-sm" onClick={async () => { if (confirm('Delete this zone and its rates?')) { await api('/admin/shipping/zones/' + z.id, { method: 'DELETE' }); reload(); } }}>Delete zone</button>
      </div>
      <table className="tbl">
        <thead><tr><th>Rate name</th><th>Price</th><th>Free over</th><th>Delivery days</th><th>Active</th><th></th></tr></thead>
        <tbody>
          {z.rates.map((r) => <Rate key={r.id} r={r} reload={reload} />)}
          <Rate r={{ zone_id: z.id, name: '', price: 0, free_over: null, min_days: '', max_days: '', active: 1 }} reload={reload} isNew />
        </tbody>
      </table>
    </section>
  );
}
function Rate({ r, reload, isNew }) {
  const init = { name: r.name, price: fromCents(r.price), free_over: fromCents(r.free_over), min_days: r.min_days ?? '', max_days: r.max_days ?? '', active: !!r.active };
  const [f, setF] = useState(init);
  const dirty = JSON.stringify(f) !== JSON.stringify(init);
  const save = async () => {
    const body = { ...f, zone_id: r.zone_id, price: toCents(f.price) || 0, free_over: toCents(f.free_over) };
    if (isNew) { if (!f.name) return; await api('/admin/shipping/rates', { body }); setF(init); }
    else await api('/admin/shipping/rates/' + r.id, { method: 'PUT', body });
    reload();
  };
  return (
    <tr>
      <td><input className="ad-in" placeholder={isNew ? 'New rate, e.g. Express' : ''} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></td>
      <td><input className="ad-in ad-in-sm" inputMode="decimal" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></td>
      <td><input className="ad-in ad-in-sm" inputMode="decimal" placeholder="—" value={f.free_over} onChange={(e) => setF({ ...f, free_over: e.target.value })} /></td>
      <td><span className="row" style={{ flexWrap: 'nowrap', justifyContent: 'flex-start' }}><input className="ad-in ad-in-xs" type="number" value={f.min_days} onChange={(e) => setF({ ...f, min_days: e.target.value })} />–<input className="ad-in ad-in-xs" type="number" value={f.max_days} onChange={(e) => setF({ ...f, max_days: e.target.value })} /></span></td>
      <td><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} aria-label="Active" /></td>
      <td className="row" style={{ justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
        {(dirty || isNew) && <button type="button" className="btn btn-primary btn-sm" disabled={isNew && !f.name} onClick={save}>{isNew ? 'Add' : 'Save'}</button>}
        {!isNew && <button type="button" className="btn btn-ghost btn-sm" onClick={async () => { await api('/admin/shipping/rates/' + r.id, { method: 'DELETE' }); reload(); }}>✕</button>}
      </td>
    </tr>
  );
}

// ---------- carriers ----------
function Carriers() {
  const [rows, reload] = useLoad('/admin/carriers');
  const [n, setN] = useState({ name: '', tracking_url: '' });
  return (
    <>
      <p className="muted">Carriers appear when you mark an order as shipped. Put <code>{'{tracking}'}</code> in the link where the tracking number goes, and the customer gets a working tracking link automatically.</p>
      <form className="card ad-inline" onSubmit={async (e) => { e.preventDefault(); await api('/admin/carriers', { body: n }); setN({ name: '', tracking_url: '' }); reload(); }}>
        <input className="ad-in" required placeholder="Carrier name" value={n.name} onChange={(e) => setN({ ...n, name: e.target.value })} />
        <input className="ad-in grow" placeholder="https://carrier.com/track?n={tracking}" value={n.tracking_url} onChange={(e) => setN({ ...n, tracking_url: e.target.value })} />
        <button className="btn btn-primary btn-sm">Add carrier</button>
      </form>
      <div className="card table-wrap">
        <table className="tbl"><thead><tr><th>Name</th><th>Tracking link</th><th>Active</th><th></th></tr></thead>
          <tbody>{(rows || []).map((c) => <CarrierRow key={c.id} c={c} reload={reload} />)}</tbody></table>
      </div>
    </>
  );
}
function CarrierRow({ c, reload }) {
  const [f, setF] = useState({ name: c.name, tracking_url: c.tracking_url, active: !!c.active });
  const dirty = f.name !== c.name || f.tracking_url !== c.tracking_url || f.active !== !!c.active;
  return (
    <tr>
      <td><input className="ad-in" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></td>
      <td><input className="ad-in" style={{ width: '100%' }} value={f.tracking_url} onChange={(e) => setF({ ...f, tracking_url: e.target.value })} /></td>
      <td><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} aria-label="Active" /></td>
      <td className="row" style={{ justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
        {dirty && <button type="button" className="btn btn-primary btn-sm" onClick={async () => { await api('/admin/carriers/' + c.id, { method: 'PUT', body: f }); reload(); }}>Save</button>}
        <button type="button" className="btn btn-ghost btn-sm" onClick={async () => { if (confirm('Delete ' + c.name + '?')) { await api('/admin/carriers/' + c.id, { method: 'DELETE' }); reload(); } }}>✕</button>
      </td>
    </tr>
  );
}
