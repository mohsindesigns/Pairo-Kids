import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, fmtDateTime, sizeLabel } from '../lib/api.js';
import { Page, useLoad } from './ui.jsx';

export default function Fit() {
  const [d, reload] = useLoad('/admin/fit');
  const [s, setS] = useState(null);
  const [chart, setChart] = useState(null);
  const [msg, setMsg] = useState({});
  useEffect(() => { if (d) { setS(d.settings); setChart(d.chart.map((r) => ({ ...r, h: [...r.h], w: [...r.w], waist: [...r.waist] }))); } }, [d]);
  if (!d || !s || !chart) return <Page title="Fit & try-on"><p className="muted">Loading…</p></Page>;

  const flash = (k, m) => setMsg((x) => ({ ...x, [k]: m }));
  const saveSettings = async (e) => {
    e.preventDefault();
    try { setS(await api('/admin/fit/settings', { method: 'PUT', body: s })); flash('s', 'Saved ✓'); } catch (e2) { flash('s', e2.message); }
  };
  const testKey = async () => { flash('k', 'Testing…'); try { flash('k', (await api('/admin/fit/test-key', { body: {} })).message); } catch (e) { flash('k', e.message); } };
  const setCell = (i, k, j, v) => setChart(chart.map((r, x) => (x === i ? { ...r, [k]: k === 'size' ? v : r[k].map((y, z) => (z === j ? v : y)) } : r)));
  const saveChart = async () => {
    try { setChart(await api('/admin/fit/chart', { method: 'PUT', body: { chart } })); flash('c', 'Size chart saved ✓ — the size finder and size guide use it now.'); } catch (e) { flash('c', e.message); }
  };
  const totals = d.days.reduce((a, x) => ({ ok: a.ok + x.ok, blocked: a.blocked + x.blocked, error: a.error + x.error }), { ok: 0, blocked: 0, error: 0 });
  const max = Math.max(1, ...d.days.map((x) => x.ok + x.blocked + x.error));
  const on = s.tryon_enabled === '1';

  return (
    <Page title="Fit & try-on" sub="The size finder (height, weight, waist → size → what’s in stock) and the AI virtual try-on.">
      <div className="kpis" style={{ marginBottom: 16 }}>
        <div className={`kpi ${on && d.key ? 'kpi-hot' : ''}`}><span>AI try-on</span><strong style={{ fontSize: 20 }}>{on ? (d.key ? 'Live' : 'Needs key') : 'Off'}</strong></div>
        <div className="kpi"><span>Try-ons (14 days)</span><strong>{totals.ok}</strong></div>
        <div className="kpi"><span>Blocked photos</span><strong>{totals.blocked}</strong></div>
        <div className="kpi"><span>Errors</span><strong>{totals.error}</strong></div>
      </div>

      <div className="ad-grid2 ad-grid-detail" style={{ marginTop: 0 }}>
        <form className="card" onSubmit={saveSettings}>
          <h2 className="h3">AI virtual try-on</h2>
          <p className="muted small">Parents upload a photo of their child and see them wearing a piece. The photo is safety-checked first (OpenAI moderation, free) and is <strong>never saved</strong> — it goes to OpenAI once and is discarded. Without AI, parents still get the free on-device preview.</p>
          {!d.key && <p className="notice notice-warn">Add your <strong>OpenAI API key</strong> in <Link className="txtlink" to="/admin/keys">Keys & integrations</Link> first.</p>}
          <label className="radio"><input type="checkbox" checked={on} onChange={(e) => setS({ ...s, tryon_enabled: e.target.checked ? '1' : '0' })} /> Turn on AI try-on</label>
          <div className="field-row">
            <div className="field"><label>Model</label>
              <select value={s.tryon_model} onChange={(e) => setS({ ...s, tryon_model: e.target.value })}>
                {[...new Set([...d.models, s.tryon_model])].map((m) => <option key={m} value={m}>{m}{m === 'gpt-image-2.5-sunburst' ? ' (recommended — most precise)' : m === 'gpt-image-1-mini' ? ' (cheapest — redraws the whole photo)' : m.includes('flare') ? ' (faster)' : ''}</option>)}
              </select></div>
            <div className="field"><label>Quality</label>
              <select value={s.tryon_quality} onChange={(e) => setS({ ...s, tryon_quality: e.target.value })}>
                <option value="low">Low (cheapest)</option><option value="medium">Medium</option><option value="high">High</option><option value="auto">Auto</option>
              </select></div>
          </div>
          <div className="field-row">
            <div className="field"><label>Try-ons per visitor per day</label><input type="number" min="0" value={s.tryon_per_visitor} onChange={(e) => setS({ ...s, tryon_per_visitor: e.target.value })} /></div>
            <div className="field"><label>Shop-wide cap per day</label><input type="number" min="0" value={s.tryon_daily_cap} onChange={(e) => setS({ ...s, tryon_daily_cap: e.target.value })} /></div>
          </div>
          <p className="muted small">The shopper’s phone finds the child’s body and marks only the clothing area; the AI edits just that area and the result is pasted back, so face, hair, other clothes and background stay exactly as photographed. GPT Image 2.5/2.6 models do this precisely; gpt-image-1-mini is cheaper but less faithful. Check OpenAI’s pricing for current rates — the caps stop surprise bills.</p>
          <div className="row" style={{ justifyContent: 'flex-start', gap: 8 }}>
            <button className="btn btn-primary">Save</button>
            <button type="button" className="btn btn-ghost" onClick={testKey} disabled={!d.key}>Test connection</button>
          </div>
          {msg.s && <p className={msg.s.includes('✓') ? 'ok' : 'err'}>{msg.s}</p>}
          {msg.k && <p className="small">{msg.k}</p>}
        </form>

        <div className="stack">
          <section className="card">
            <h2 className="h3">Try-ons · last 14 days</h2>
            <div className="bars" role="img" aria-label="Daily try-ons">
              {d.days.map((x) => (
                <div key={x.date} className="bar-col" title={`${x.date}: ${x.ok} ok, ${x.blocked} blocked, ${x.error} errors`}>
                  <div className="bar" style={{ height: Math.max(2, ((x.ok + x.blocked + x.error) / max) * 100) + '%', background: x.error || x.blocked ? 'linear-gradient(var(--warn) ' + Math.round(((x.blocked + x.error) / Math.max(1, x.ok + x.blocked + x.error)) * 100) + '%, var(--coral) 0)' : undefined }} />
                  <span>{x.date.slice(8)}</span>
                </div>
              ))}
            </div>
            {d.top.length > 0 && <p className="small" style={{ marginTop: 10 }}>Most tried: {d.top.map((t) => `${t.name} (${t.n})`).join(', ')}</p>}
          </section>
          <section className="card">
            <h2 className="h3">Blocked, failed & reported</h2>
            {d.issues.length === 0 ? <p className="muted small">Nothing to review.</p> : (
              <table className="tbl"><tbody>{d.issues.map((x, i) => <tr key={i}><td className="small">{fmtDateTime(x.created_at)}</td><td><span className={`status ${x.status === 'reported' ? 'status-cancelled' : 'status-pending'}`}>{x.status}</span></td><td className="small muted">{x.error}</td></tr>)}</tbody></table>
            )}
            <p className="muted small">“Reported” means a parent flagged a result. No photos are kept, so there’s nothing to view — but repeated reports are a reason to pause AI try-on.</p>
          </section>
        </div>
      </div>

      <section className="card" style={{ marginTop: 16 }}>
        <div className="row-between">
          <div><h2 className="h3">Size chart</h2><p className="muted small" style={{ margin: 0 }}>Drives the size finder and the public size guide. Enter the range each size fits; on a boundary the bigger size wins.</p></div>
          <button type="button" className="txtlink small" onClick={() => confirm('Reset to the standard chart?') && setChart(d.default_chart.map((r) => ({ ...r, h: [...r.h], w: [...r.w], waist: [...r.waist] })))}>Reset to standard</button>
        </div>
        <div className="table-wrap">
          <table className="tbl ad-vtbl">
            <thead><tr><th>Size</th><th>Height cm (from–to)</th><th>Weight kg (from–to)</th><th>Waist cm (from–to)</th><th></th></tr></thead>
            <tbody>{chart.map((r, i) => (
              <tr key={i}>
                <td><input value={r.size} onChange={(e) => setCell(i, 'size', 0, e.target.value)} aria-label="Size" style={{ width: 80 }} /> <span className="muted small">{sizeLabel(r.size)}</span></td>
                {['h', 'w', 'waist'].map((k) => (
                  <td key={k}><span className="row" style={{ flexWrap: 'nowrap', gap: 4 }}>
                    <input type="number" step="0.5" value={r[k][0]} onChange={(e) => setCell(i, k, 0, e.target.value)} aria-label={k + ' from'} style={{ width: 70 }} />–
                    <input type="number" step="0.5" value={r[k][1]} onChange={(e) => setCell(i, k, 1, e.target.value)} aria-label={k + ' to'} style={{ width: 70 }} />
                  </span></td>
                ))}
                <td><button type="button" className="icon-btn" aria-label="Remove size" onClick={() => setChart(chart.filter((_, x) => x !== i))}>✕</button></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <div className="row" style={{ justifyContent: 'flex-start', gap: 8, marginTop: 10 }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setChart([...chart, { size: '', h: [0, 0], w: [0, 0], waist: [0, 0] }])}>+ Add size</button>
          <button type="button" className="btn btn-primary btn-sm" onClick={saveChart}>Save size chart</button>
          {msg.c && <span className={msg.c.includes('✓') ? 'ok' : 'err'}>{msg.c}</span>}
        </div>
      </section>
    </Page>
  );
}
