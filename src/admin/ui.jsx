import React, { useCallback, useEffect, useState } from 'react';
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
        <div><h1>{title}</h1>{sub && <p className="muted">{sub}</p>}</div>
        {actions && <div className="ad-actions">{actions}</div>}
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

export function Empty({ children }) { return <div className="ad-empty">{children}</div>; }

export function Tabs({ tabs, value, onChange }) {
  return <div className="ad-tabs" role="tablist">{tabs.map(([k, l, n]) => <button type="button" key={k} role="tab" aria-selected={value === k} className={value === k ? 'on' : ''} onClick={() => onChange(k)}>{l}{n !== undefined && <span>{n}</span>}</button>)}</div>;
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
