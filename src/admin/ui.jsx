import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';

export const toCents = (v) => (v === '' || v == null ? null : Math.round(parseFloat(String(v).replace(/[^0-9.\-]/g, '')) * 100));
export const fromCents = (c) => (c == null ? '' : (c / 100).toFixed(2));

export function useLoad(path, deps = []) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const reload = useCallback(() => { setErr(''); return api(path).then(setData).catch((e) => setErr(e.message)); }, [path]);
  useEffect(() => { reload(); }, [reload, ...deps]);
  return [data, reload, setData, err];
}

export function Page({ title, sub, actions, children }) {
  return (
    <div className="ad-page">
      <header className="ad-head">
        <h1>{title}</h1>
        {actions && <div className="ad-actions">{actions}</div>}
        {sub && <p className="ad-subtitle muted">{sub}</p>}
      </header>
      {children}
    </div>
  );
}

export const Status = ({ s }) => <span className={`status status-${s}`}>{s === 'processing' ? 'packing' : s}</span>;
export const Pay = ({ s }) => <span className={`pay pay-${s}`}>{s}</span>;

export function Modal({ title, onClose, children, wide }) {
  useEffect(() => { const k = (e) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  return (
    <div className="ad-modal-wrap" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`ad-modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="ad-modal-head"><h2>{title}</h2><button type="button" className="icon-btn" onClick={onClose} aria-label="Close">✕</button></div>
        {children}
      </div>
    </div>
  );
}

// opens a 'new' form when the URL has ?new=1 (used by the + New menu), then removes the flag
export function useNewParam(open) {
  useEffect(() => {
    const u = new URL(window.location.href);
    if (!u.searchParams.get('new')) return;
    open();
    u.searchParams.delete('new');
    window.history.replaceState(window.history.state, '', u.pathname + (u.search || ''));
  }, [window.location.search]); // eslint-disable-line react-hooks/exhaustive-deps
}

export function Empty({ children }) { return <div className="ad-empty">{children}</div>; }

export function Tabs({ tabs, value, onChange }) {
  return <div className="ad-tabs" role="tablist">{tabs.map(([k, l, n]) => <button type="button" key={k} role="tab" aria-selected={value === k} className={value === k ? 'on' : ''} onClick={() => onChange(k)}>{l}{n !== undefined && n !== '' && <span>({n})</span>}</button>)}</div>;
}

// "✨ Write with AI" — posts to an /admin/ai/* endpoint and hands the result back
export function AiButton({ endpoint, body, onResult, label = 'Write with AI', small = true, brief: askBrief = false, briefPlaceholder = 'Anything specific? (optional)' }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [open, setOpen] = useState(false);
  const [brief, setBrief] = useState('');
  const go = async () => {
    setBusy(true); setErr('');
    try { onResult(await api(endpoint, { body: { ...(typeof body === 'function' ? body() : body), brief } })); setOpen(false); }
    catch (e) { setErr(e.message); }
    setBusy(false);
  };
  return (
    <span className="ai-wrap">
      <button type="button" className={`btn btn-ai ${small ? 'btn-sm' : ''}`} disabled={busy} onClick={() => (askBrief ? setOpen(!open) : go())}>✨ {busy ? 'Writing…' : label}</button>
      {open && (
        <span className="ai-pop">
          <textarea rows="3" placeholder={briefPlaceholder} value={brief} onChange={(e) => setBrief(e.target.value)} />
          <button type="button" className="btn btn-ai btn-sm" disabled={busy} onClick={go}>{busy ? 'Writing…' : 'Generate'}</button>
        </span>
      )}
      {err && <span className="err small block">{err}{/Keys/.test(err) && <> · <a className="txtlink" href="/admin/keys">Open Keys</a></>}</span>}
    </span>
  );
}

export function Field({ label, hint, children }) {
  return <div className="field"><label>{label}{hint && <span className="muted"> {hint}</span>}</label>{children}</div>;
}

export function Counter({ value, max }) {
  const n = String(value || '').length;
  return <span className={`small ${n > max ? 'err' : 'muted'}`}>{n}/{max}</span>;
}

export function downloadCsv(path) { window.location.href = '/api/admin' + path; }

// ---------- WP-style list template ----------
// toolbar above a list table: Bulk actions + Apply, extra filters (left) and search (right)
export function ListToolbar({ bulk, onBulk, filters, search, onSearch, searchLabel = 'Search', placeholder = 'Search…', selected = 0 }) {
  const [act, setAct] = useState('');
  const [q, setQ] = useState(search || '');
  useEffect(() => { setQ(search || ''); }, [search]);
  return (
    <div className="wp-tablenav">
      <div className="wp-tn-left">
        {bulk && <>
          <select aria-label="Bulk actions" value={act} onChange={(e) => setAct(e.target.value)}>
            <option value="">Bulk actions</option>
            {bulk.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <button type="button" className="btn btn-ghost btn-sm" disabled={!act || !selected} title={!selected ? 'Select rows first' : ''} onClick={() => { onBulk(act); setAct(''); }}>Apply</button>
        </>}
        {filters}
      </div>
      {onSearch && (
        <form className="wp-tn-search" role="search" onSubmit={(e) => { e.preventDefault(); onSearch(q.trim()); }}>
          <input type="search" placeholder={placeholder} aria-label={placeholder} value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="btn btn-ghost btn-sm">{searchLabel}</button>
        </form>
      )}
    </div>
  );
}

// "N items  « ‹ [1] of 9 › »"
export function Pagination({ total, page = 1, pages = 1, onPage, noun = 'items' }) {
  const p = Number(page) || 1;
  const [v, setV] = useState(String(p));
  useEffect(() => { setV(String(p)); }, [p]);
  const go = (n) => { n = Math.min(Math.max(1, n), pages); if (n !== p) onPage(n); };
  return (
    <div className="wp-pagination">
      <span className="wp-pg-count">{total} {total === 1 ? noun.replace(/s$/, '') : noun}</span>
      {pages > 1 && <span className="wp-pg-links">
        <button type="button" aria-label="First page" disabled={p <= 1} onClick={() => go(1)}>«</button>
        <button type="button" aria-label="Previous page" disabled={p <= 1} onClick={() => go(p - 1)}>‹</button>
        <span className="wp-pg-cur"><input aria-label="Current page" value={v} onChange={(e) => setV(e.target.value.replace(/\D/g, ''))} onKeyDown={(e) => e.key === 'Enter' && go(Number(v) || 1)} onBlur={() => setV(String(p))} /> of {pages}</span>
        <button type="button" aria-label="Next page" disabled={p >= pages} onClick={() => go(p + 1)}>›</button>
        <button type="button" aria-label="Last page" disabled={p >= pages} onClick={() => go(pages)}>»</button>
      </span>}
    </div>
  );
}

// hover links under a row title: [label, onClick | '/path', 'danger'?]
export function RowActions({ items }) {
  const list = items.filter(Boolean);
  return (
    <div className="row-actions">{list.map(([l, a, tone], i) => (
      <span key={l}>{typeof a === 'string'
        ? (/^(https?:|mailto:)|^\/(?!admin)/.test(a) ? <a href={a} target="_blank" rel="noreferrer" className={tone}>{l}</a> : <Link to={a} className={tone}>{l}</Link>)
        : <button type="button" className={tone} onClick={a}>{l}</button>}{i < list.length - 1 && <i> | </i>}</span>
    ))}</div>
  );
}

// header checkbox that selects every row on the page
export function CheckAll({ rows, sel, setSel, id = (r) => r.id }) {
  const all = rows.length > 0 && rows.every((r) => sel.includes(id(r)));
  return <input type="checkbox" aria-label="Select all" checked={all} onChange={(e) => setSel(e.target.checked ? rows.map(id) : [])} />;
}
