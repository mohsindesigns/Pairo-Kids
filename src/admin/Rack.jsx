import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, fmtDateTime } from '../lib/api.js';
import { Page, Modal, Empty, useLoad } from './ui.jsx';

const readFile = (f) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); });
const STAGE = { uploading: 'Sending photos', generating: 'AI is building it', downloading: 'Downloading', optimising: 'Optimising for the web' };

// Homepage 3D rack: make products 3D (via the Pairo Kids 3D service + your Tripo key) and arrange the rack.
export default function Rack() {
  const [d, reload] = useLoad('/admin/rack');
  const [items, setItems] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [svcUrl, setSvcUrl] = useState('');
  const [msg, setMsg] = useState({});
  const [make, setMake] = useState(null);   // { product, color }
  const [upload, setUpload] = useState(null);
  const flash = (k, m) => setMsg((x) => ({ ...x, [k]: m }));

  useEffect(() => { if (d) { if (!dirty) setItems(d.rack.map((r) => ({ ...r }))); setSvcUrl(d.service_url); } }, [d]); // eslint-disable-line
  const busy = d && d.products.some((p) => p.colors.some((c) => c.model && ['queued', 'processing'].includes(c.model.status)));
  useEffect(() => { if (!busy) return undefined; const t = setInterval(reload, 4000); return () => clearInterval(t); }, [busy, reload]);
  if (!d || !items) return <Page title="3D rack"><p className="muted">Loading…</p></Page>;

  const models = d.products.flatMap((p) => p.colors.map((c) => c.model).filter(Boolean));
  const ready = models.filter((m) => m.has_files).length;
  const making = models.filter((m) => ['queued', 'processing'].includes(m.status)).length;
  const canHang = d.products.filter((p) => !items.some((i) => i.id === p.id) && p.colors.some((c) => c.model && c.model.has_files && (c.model.rack_url)));
  const setRack = (next) => { setItems(next); setDirty(true); flash('r', ''); };
  const move = (i, dir) => { const n = [...items]; const [x] = n.splice(i, 1); n.splice(i + dir, 0, x); setRack(n); };
  const saveRack = async () => {
    try { await api('/admin/rack', { method: 'PUT', body: { items: items.map((i) => ({ id: i.id, scale: i.scale })) } }); setDirty(false); flash('r', 'Rack saved ✓ — the homepage shows it now.'); reload(); } catch (e) { flash('r', e.message); }
  };
  const saveUrl = async (e) => { e.preventDefault(); try { await api('/admin/rack/settings', { method: 'PUT', body: { service_url: svcUrl } }); flash('c', 'Saved ✓'); reload(); } catch (e2) { flash('c', e2.message); } };
  const test = async () => { flash('c', 'Testing…'); try { flash('c', (await api('/admin/rack/test', { body: {} })).message); } catch (e) { flash('c', e.message); } };
  const act = async (fn) => { try { await fn(); reload(); } catch (e) { flash('m', e.message); } };

  return (
    <Page title="3D rack" sub="Turn products into 3D models and choose what hangs on the homepage rack."
      actions={<a className="btn btn-ghost btn-sm" href="/" target="_blank" rel="noreferrer">View homepage ↗</a>}>
      <div className="kpis" style={{ marginBottom: 16 }}>
        <div className="kpi"><span>On the rack</span><strong>{items.length}</strong></div>
        <div className="kpi"><span>3D models ready</span><strong>{ready}</strong></div>
        <div className={`kpi ${making ? 'kpi-hot' : ''}`}><span>Being made</span><strong>{making}</strong></div>
        <div className="kpi"><span>Tripo API key</span><strong style={{ fontSize: 20 }}>{d.keys.tripo ? 'Connected' : 'Not added'}</strong></div>
      </div>

      <div className="ad-grid2 ad-grid-detail" style={{ marginTop: 0 }}>
        <section className="card">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <h2 className="h3" style={{ margin: 0 }}>On the rack</h2>
            <button type="button" className="btn btn-primary btn-sm" disabled={!dirty} onClick={saveRack}>Save rack</button>
          </div>
          <p className="muted small">Left to right, as shoppers see it. Size makes a piece hang larger or smaller next to the others.</p>
          {!items.length && <Empty>Nothing on the rack — the homepage shows no 3D rack until you add a piece.</Empty>}
          <ol className="rack-list">
            {items.map((it, i) => (
              <li key={it.id} className="rack-row">
                <span className="rack-n">{i + 1}</span>
                {it.image ? <img src={it.image} alt="" /> : <span className="rack-noimg" />}
                <div className="rack-name"><strong>{it.name}</strong>{it.status !== 'active' && <span className="muted small"> · {it.status} (hidden in the shop)</span>}
                  <label className="rack-size small muted">Size <input type="range" min="0.6" max="1.6" step="0.02" value={it.scale} onChange={(e) => setRack(items.map((x) => (x.id === it.id ? { ...x, scale: Number(e.target.value) } : x)))} /> {Math.round(it.scale * 100)}%</label>
                </div>
                <div className="rack-btns">
                  <button type="button" className="icon-btn" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move left">↑</button>
                  <button type="button" className="icon-btn" disabled={i === items.length - 1} onClick={() => move(i, 1)} aria-label="Move right">↓</button>
                  <button type="button" className="icon-btn" onClick={() => setRack(items.filter((x) => x.id !== it.id))} aria-label="Take off the rack">✕</button>
                </div>
              </li>
            ))}
          </ol>
          {canHang.length > 0 && (
            <div className="field" style={{ marginTop: 10 }}><label>Hang another piece</label>
              <select value="" onChange={(e) => { const p = d.products.find((x) => x.id === Number(e.target.value)); if (p) setRack([...items, { id: p.id, name: p.name, status: p.status, scale: p.scale || 1, image: (p.colors.find((c) => c.model && c.model.has_files) || {}).image || p.images[0] }]); }}>
                <option value="">Choose a product with a 3D model…</option>
                {canHang.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select></div>
          )}
          {msg.r && <p className={msg.r.includes('✓') ? 'ok' : 'err'}>{msg.r}</p>}
        </section>

        <form className="card" onSubmit={saveUrl}>
          <h2 className="h3">3D service</h2>
          <p className="muted small">Models are made by the Pairo Kids 3D service using <strong>your Tripo API key</strong> (Tripo bills the credits to that key). Finished files are copied into this store, so the rack keeps working even if the service is down.</p>
          {!d.keys.tripo && <p className="notice small">No Tripo <strong>API</strong> key yet. You can still make a model on the Tripo website (tripo3d.ai), download it as .glb and use <strong>Upload .glb</strong> below. To make models here from photos in one click, add a Tripo API key in <Link className="txtlink" to="/admin/keys">Keys & integrations</Link>.</p>}
          {!d.keys.tripo && !d.keys.token && <p className="notice notice-warn">Add the <strong>3D service token</strong> in <Link className="txtlink" to="/admin/keys">Keys & integrations</Link> to connect to the 3D service.</p>}
          <div className="field"><label>Service address</label><input value={svcUrl} onChange={(e) => setSvcUrl(e.target.value)} placeholder={d.default_service_url} /></div>
          <p className="muted small">Access token: {d.keys.token ? 'saved' : 'not set'} (in Keys & integrations, if the service needs one).</p>
          <div className="row" style={{ justifyContent: 'flex-start', gap: 8 }}>
            <button className="btn btn-primary">Save</button>
            <button type="button" className="btn btn-ghost" onClick={test} disabled={!d.keys.tripo && !d.keys.token}>Test connection</button>
          </div>
          {msg.c && <p className="small">{msg.c}</p>}
        </form>
      </div>

      <section className="card" style={{ marginTop: 16 }}>
        <h2 className="h3">3D models</h2>
        <p className="muted small">One model per colour. A clear photo of the piece laid flat or on a hanger, on a plain background, works best; adding a back photo improves the back. Making one takes about 1–3 minutes. The rack shows up to two colours of each piece in 3D.</p>
        {msg.m && <p className="err small">{msg.m}</p>}
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>Product</th><th>Colour</th><th>3D model</th><th></th></tr></thead>
            <tbody>
              {d.products.map((p) => (p.colors.length ? p.colors : [{ name: '', image: p.images[0] }]).map((c, ci) => {
                const m = c.model;
                return (
                  <tr key={p.id + '-' + c.name}>
                    <td>{ci === 0 && <><strong>{p.name}</strong>{p.on_rack && <span className="rack-on">on rack</span>}{p.status !== 'active' && <span className="muted small"> · {p.status}</span>}</>}</td>
                    <td><span className="row" style={{ justifyContent: 'flex-start', gap: 6 }}>{c.hex && <span className="dot" style={{ background: c.hex }} />}{c.name || '—'}</span></td>
                    <td><ModelState m={m} /></td>
                    <td className="row" style={{ justifyContent: 'flex-end', gap: 6, flexWrap: 'wrap' }}>
                      {(!m || !['queued', 'processing'].includes(m.status)) && <button type="button" className="btn btn-ghost btn-sm" disabled={!d.keys.tripo} title={d.keys.tripo ? undefined : 'Needs a Tripo API key — or use Upload .glb'} onClick={() => setMake({ product: p, color: c })}>{m && m.has_files ? 'Remake' : '✨ Make 3D'}</button>}
                      {(!m || !['queued', 'processing'].includes(m.status)) && <button type="button" className="txtlink small" disabled={!d.keys.tripo && !d.keys.token} onClick={() => setUpload({ product: p, color: c })}>Upload .glb</button>}
                      {m && m.status === 'failed' && m.error && !m.error.includes('no longer') && <button type="button" className="txtlink small" onClick={() => act(() => api(`/admin/rack/models/${m.id}/retry`, { body: {} }))}>Retry</button>}
                      {m && m.has_files && m.source === 'service' && m.status === 'ready' && <button type="button" className="txtlink small" title="Turn it round if it hangs back to front" onClick={() => act(() => api(`/admin/rack/models/${m.id}/rotate`, { body: { degrees: 180 } }))}>Turn round</button>}
                      {m && !['queued', 'processing'].includes(m.status) && <button type="button" className="txtlink small" onClick={() => { if (window.confirm(`Delete the 3D model for ${p.name}${c.name ? ' — ' + c.name : ''}?`)) act(() => api(`/admin/rack/models/${m.id}`, { method: 'DELETE' })); }}>Delete</button>}
                    </td>
                  </tr>
                );
              }))}
            </tbody>
          </table>
        </div>
      </section>

      {make && <MakeModal {...make} onClose={() => setMake(null)} onDone={() => { setMake(null); reload(); }} />}
      {upload && <UploadModal {...upload} onClose={() => setUpload(null)} onDone={() => { setUpload(null); reload(); }} />}
    </Page>
  );
}

function ModelState({ m }) {
  if (!m) return <span className="muted small">No 3D model</span>;
  const thumb = m.preview_url && <img src={m.preview_url} alt="" className="rack-thumb" />;
  if (['queued', 'processing'].includes(m.status)) return (
    <span className="row small" style={{ justifyContent: 'flex-start', gap: 8 }}><span className="spinner" aria-hidden="true" />
      {STAGE[m.stage] || 'Waiting'} · {m.progress || 0}%{m.has_files && <span className="muted"> (current model stays live)</span>}</span>);
  return (
    <span className="row small" style={{ justifyContent: 'flex-start', gap: 8 }}>
      {thumb}
      {m.has_files && <span className="ok">✓ Ready{m.source === 'builtin' ? ' (launch model)' : ''}</span>}
      {m.status === 'failed' && <span className="err">{m.has_files ? 'Last attempt failed: ' : ''}{m.error || 'Failed'}</span>}
      {m.has_files && m.meta && m.meta.rack_tris && <span className="muted">{Math.round(m.meta.rack_tris / 1000)}k / {Math.round(m.meta.detail_tris / 1000)}k tris · {fmtDateTime(m.updated_at)}</span>}
    </span>
  );
}

function PhotoPick({ label, value, onChange, choices, optional }) {
  const ref = React.useRef();
  return (
    <div className="field"><label>{label}{optional && <span className="muted"> (optional)</span>}</label>
      <div className="photo-pick">
        {optional && <button type="button" className={`pp ${!value ? 'on' : ''}`} onClick={() => onChange('')}>None</button>}
        {choices.map((src) => <button type="button" key={src} className={`pp ${value === src ? 'on' : ''}`} onClick={() => onChange(src)}><img src={src} alt="" /></button>)}
        {value && value.startsWith('data:') && <button type="button" className="pp on"><img src={value} alt="" /></button>}
        <button type="button" className="pp pp-add" onClick={() => ref.current.click()}>＋ Upload</button>
        <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) onChange(await readFile(f)); }} />
      </div>
    </div>
  );
}

function MakeModal({ product, color, onClose, onDone }) {
  const choices = [...new Set([color.image, ...product.images, ...product.colors.map((c) => c.image)].filter(Boolean))];
  const [front, setFront] = useState(color.image || choices[0] || '');
  const [back, setBack] = useState('');
  const [quality, setQuality] = useState('detailed');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const go = async () => {
    setBusy(true); setErr('');
    try { await api('/admin/rack/models', { body: { product_id: product.id, color: color.name, views: { front, back }, quality } }); onDone(); } catch (e) { setErr(e.message); setBusy(false); }
  };
  return (
    <Modal title={`Make 3D — ${product.name}${color.name ? ' · ' + color.name : ''}`} onClose={onClose} wide>
      <PhotoPick label="Front photo" value={front} onChange={setFront} choices={choices} />
      <PhotoPick label="Back photo" value={back} onChange={setBack} choices={choices} optional />
      <div className="field"><label>Texture quality</label>
        <select value={quality} onChange={(e) => setQuality(e.target.value)}><option value="detailed">Detailed (recommended)</option><option value="standard">Standard (fewer credits)</option></select></div>
      <p className="muted small">Uses your Tripo credits. The photo should show only this piece, in this colour. If it comes out back to front, use “Turn round” — that’s free.</p>
      {err && <p className="err small">{err}</p>}
      <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
        <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button type="button" className="btn btn-primary" disabled={!front || busy} onClick={go}>{busy ? 'Sending…' : '✨ Make 3D model'}</button>
      </div>
    </Modal>
  );
}

function UploadModal({ product, color, onClose, onDone }) {
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const go = async () => {
    setBusy(true); setErr('');
    try { await api('/admin/rack/models/import', { body: { product_id: product.id, color: color.name, glb: await readFile(file) } }); onDone(); } catch (e) { setErr(e.message); setBusy(false); }
  };
  return (
    <Modal title={`Upload a 3D model — ${product.name}${color.name ? ' · ' + color.name : ''}`} onClose={onClose}>
      <p className="muted small">Made this piece on the Tripo website (Image to 3D → download as GLB), or have a model from a 3D artist or a scan? Upload the .glb here — it’s turned, sized and optimised for the rack automatically. No API credits used. Files up to 70 MB are fine (Tripo exports are usually about 60 MB).</p>
      <div className="field"><label>Model file (.glb, up to 70 MB)</label><input type="file" accept=".glb,model/gltf-binary" onChange={(e) => setFile(e.target.files[0] || null)} /></div>
      {file && file.size > 70 * 1048576 && <p className="err small">That file is too large.</p>}
      {err && <p className="err small">{err}</p>}
      <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
        <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button type="button" className="btn btn-primary" disabled={!file || file.size > 70 * 1048576 || busy} onClick={go}>{busy ? 'Uploading…' : 'Upload'}</button>
      </div>
    </Modal>
  );
}
