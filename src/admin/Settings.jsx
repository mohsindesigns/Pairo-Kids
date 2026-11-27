import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, fmtDate } from '../lib/api.js';
import { Page, useLoad, Modal } from './ui.jsx';

export function StoreSettings({ me }) {
  const [s] = useLoad('/admin/settings');
  const [f, setF] = useState(null);
  const [msg, setMsg] = useState('');
  const [pw, setPw] = useState({ current: '', next: '' });
  const [pwMsg, setPwMsg] = useState('');
  useEffect(() => { if (s) setF(s); }, [s]);
  if (!f) return <Page title="Store settings"><p className="muted">Loading…</p></Page>;
  const owner = me.role === 'owner';
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async (e) => { e.preventDefault(); setMsg(''); try { await api('/admin/settings', { method: 'PUT', body: f }); setMsg('Saved ✓'); } catch (e2) { setMsg(e2.message); } };
  const changePw = async (e) => { e.preventDefault(); setPwMsg(''); try { await api('/admin/password', { body: pw }); setPw({ current: '', next: '' }); setPwMsg('Password changed ✓'); } catch (e2) { setPwMsg(e2.message); } };
  return (
    <Page title="Store settings">
      <div className="ad-grid2 ad-grid-detail">
        <form className="card" onSubmit={save}>
          <h2 className="h3">Store</h2>
          <fieldset disabled={!owner} style={{ padding: 0 }}>
            <div className="field"><label>Store name</label><input value={f.store_name} onChange={set('store_name')} /></div>
            <div className="field"><label>Logo word <span className="muted">(big type on the rack & footer)</span></label><input value={f.brand_word} onChange={set('brand_word')} /></div>
            <div className="field"><label>Announcement bar</label><input value={f.announcement} onChange={set('announcement')} /></div>
            <div className="field"><label>Support email <span className="muted">(customers reply here; new-order alerts go here)</span></label><input type="email" value={f.support_email} onChange={set('support_email')} /></div>
            <div className="field"><label>Return policy (short)</label><textarea rows="3" value={f.return_policy} onChange={set('return_policy')} /></div>
            <div className="field-row">
              <div className="field"><label>Currency</label><select value={f.currency} onChange={set('currency')}>{['usd', 'eur', 'gbp', 'cad', 'aud', 'aed', 'sar', 'pkr', 'inr'].map((c) => <option key={c} value={c}>{c.toUpperCase()}</option>)}</select></div>
              <div className="field"><label>Tax rate %</label><input inputMode="decimal" value={f.tax_rate} onChange={set('tax_rate')} /></div>
              <div className="field"><label>Low-stock alert at</label><input type="number" value={f.low_stock} onChange={set('low_stock')} /></div>
            </div>
          </fieldset>
          {msg && <p className="ok">{msg}</p>}
          {owner ? <button className="btn btn-primary">Save settings</button> : <p className="muted small">Only the owner can change store settings.</p>}
        </form>
        <div className="stack">
          <section className="card">
            <h2 className="h3">Payments</h2>
            <p>Stripe: {s.stripe ? <span className="status status-delivered">connected ({s.stripe_mode} mode)</span> : <span className="status status-pending">not connected</span>}</p>
            <p className="muted small">Customers can’t pay until Stripe is connected. {owner && <Link className="txtlink" to="/admin/keys">Keys & integrations →</Link>}</p>
          </section>
          <form className="card" onSubmit={changePw}>
            <h2 className="h3">Your password</h2>
            <p className="muted small">Signed in as {me.email} ({me.role})</p>
            <div className="field"><label>Current password</label><input type="password" autoComplete="current-password" required value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></div>
            <div className="field"><label>New password <span className="muted">(10+ characters)</span></label><input type="password" autoComplete="new-password" required minLength={10} value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></div>
            {pwMsg && <p className={pwMsg.includes('✓') ? 'ok' : 'err'}>{pwMsg}</p>}
            <button className="btn btn-ghost">Change password</button>
          </form>
        </div>
      </div>
    </Page>
  );
}

const HELP = {
  STRIPE_SECRET_KEY: ['Stripe dashboard → Developers → API keys', 'https://dashboard.stripe.com/test/apikeys'],
  STRIPE_WEBHOOK_SECRET: ['Stripe dashboard → Developers → Webhooks → your endpoint → Signing secret', 'https://dashboard.stripe.com/test/webhooks'],
  ANTHROPIC_API_KEY: ['Claude Console → API keys', 'https://console.anthropic.com/settings/keys'],
  RESEND_API_KEY: ['Resend → API keys', 'https://resend.com/api-keys'],
  SMTP_PASS: ['Your email provider (for Gmail, use an App Password)', '']
};

export function Keys() {
  const [d, reload] = useLoad('/admin/keys');
  const [edit, setEdit] = useState(null);
  const [test, setTest] = useState({});
  if (!d) return <Page title="Keys & integrations"><p className="muted">Loading…</p></Page>;
  const groups = [...new Set(d.keys.map((k) => k.group))];
  const runTest = async (name) => {
    setTest({ ...test, [name]: { busy: true } });
    try { const r = await api(`/admin/keys/${name}/test`, { body: {} }); setTest((t) => ({ ...t, [name]: { ok: true, msg: r.message } })); }
    catch (e) { setTest((t) => ({ ...t, [name]: { ok: false, msg: e.message } })); }
  };
  return (
    <Page title="Keys & integrations" sub="API keys are encrypted before they’re stored and are never shown again in full. A key saved here overrides the same key in the server’s .env file.">
      {groups.map((g) => (
        <section className="card" key={g} style={{ marginBottom: 16 }}>
          <h2 className="h3">{g}</h2>
          <table className="tbl"><tbody>{d.keys.filter((k) => k.group === g).map((k) => (
            <tr key={k.name}>
              <td style={{ width: '40%' }}><strong>{k.label}</strong><div className="muted small">{k.hint}</div>
                {HELP[k.name] && <div className="small">Find it: {HELP[k.name][1] ? <a className="txtlink" href={HELP[k.name][1]} target="_blank" rel="noreferrer">{HELP[k.name][0]}</a> : HELP[k.name][0]}</div>}</td>
              <td>{k.set ? <><span className="status status-delivered">saved</span> <code>{k.preview}</code><div className="muted small">from {k.source}</div></> : <span className="status">not set</span>}
                {test[k.name] && <div className={`small ${test[k.name].ok ? 'ok' : 'err'}`}>{test[k.name].busy ? 'Testing…' : test[k.name].msg}</div>}</td>
              <td className="num">
                <span className="row" style={{ justifyContent: 'flex-end', gap: 6, flexWrap: 'nowrap' }}>
                  {k.set && ['STRIPE_SECRET_KEY', 'ANTHROPIC_API_KEY', 'RESEND_API_KEY'].includes(k.name) && <button type="button" className="btn btn-ghost btn-sm" onClick={() => runTest(k.name)}>Test</button>}
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => setEdit(k)}>{k.set ? 'Replace' : 'Add'}</button>
                  {k.set && k.source === 'back office' && <button type="button" className="btn btn-ghost btn-sm" onClick={async () => { if (confirm('Remove this key?')) { await api('/admin/keys/' + k.name, { method: 'PUT', body: { value: '' } }); reload(); } }}>Remove</button>}
                </span>
              </td>
            </tr>
          ))}</tbody></table>
          {g === 'Payments' && <p className="muted small">Stripe webhook URL: <code>{d.webhook_url}</code> — events: <code>checkout.session.completed</code>, <code>checkout.session.expired</code>, <code>checkout.session.async_payment_succeeded</code>, <code>checkout.session.async_payment_failed</code>.</p>}
          {g === 'Email' && <p className="muted small">Choose the provider and from-address in <Link className="txtlink" to="/admin/email?tab=setup">Email & automation → Setup</Link>.</p>}
          {g === 'AI' && <p className="muted small">Uses Claude for writing help and email personalisation. You’re billed by Anthropic per use; drafting a typical email costs well under one cent.</p>}
        </section>
      ))}
      {edit && <KeyModal k={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />}
    </Page>
  );
}

function KeyModal({ k, onClose, onSaved }) {
  const [v, setV] = useState('');
  const [err, setErr] = useState('');
  const save = async (e) => { e.preventDefault(); try { await api('/admin/keys/' + k.name, { method: 'PUT', body: { value: v } }); onSaved(); } catch (e2) { setErr(e2.message); } };
  return (
    <Modal title={k.label} onClose={onClose}>
      <form onSubmit={save}>
        <div className="field"><label>Paste the key</label><input type="password" autoComplete="off" spellCheck="false" required value={v} onChange={(e) => setV(e.target.value)} placeholder={k.hint.split(' ')[0]} /></div>
        <p className="muted small">It’s encrypted on save and only the last 4 characters are ever shown again.</p>
        {k.name === 'STRIPE_SECRET_KEY' && v.startsWith('sk_live') && <p className="notice notice-warn">This is a <strong>live</strong> key — real cards will be charged.</p>}
        {err && <p className="err">{err}</p>}
        <button className="btn btn-primary btn-block">Save key</button>
      </form>
    </Modal>
  );
}

export function Staff({ me }) {
  const [rows, reload] = useLoad('/admin/staff');
  const [add, setAdd] = useState(false);
  const [err, setErr] = useState('');
  const act = async (fn) => { setErr(''); try { await fn(); reload(); } catch (e) { setErr(e.message); } };
  return (
    <Page title="Staff" sub="Owners can do everything. Staff can run orders, delivery, products, customers, marketing and content — but not keys, staff or store settings."
      actions={<button type="button" className="btn btn-primary btn-sm" onClick={() => setAdd(true)}>+ Add staff</button>}>
      {err && <p className="notice notice-warn">{err}</p>}
      <div className="card table-wrap">
        <table className="tbl"><thead><tr><th>Person</th><th>Role</th><th>Added</th><th></th></tr></thead>
          <tbody>{(rows || []).map((a) => (
            <tr key={a.id}>
              <td><strong>{a.name || '—'}</strong><div className="muted small">{a.email}{a.id === me.id && ' (you)'}</div></td>
              <td><select className="ad-in" value={a.role} disabled={a.id === me.id} onChange={(e) => act(() => api('/admin/staff/' + a.id, { method: 'PUT', body: { role: e.target.value } }))}><option value="owner">Owner</option><option value="staff">Staff</option></select></td>
              <td className="small">{fmtDate(a.created_at)}</td>
              <td className="num">{a.id !== me.id && <button type="button" className="btn btn-ghost btn-sm" onClick={() => confirm(`Remove ${a.email}?`) && act(() => api('/admin/staff/' + a.id, { method: 'DELETE' }))}>Remove</button>}</td>
            </tr>
          ))}</tbody></table>
      </div>
      {add && <AddStaff onClose={() => setAdd(false)} onSaved={() => { setAdd(false); reload(); }} />}
    </Page>
  );
}

function AddStaff({ onClose, onSaved }) {
  const [f, setF] = useState({ name: '', email: '', password: '', role: 'staff' });
  const [err, setErr] = useState('');
  const save = async (e) => { e.preventDefault(); try { await api('/admin/staff', { body: f }); onSaved(); } catch (e2) { setErr(e2.message); } };
  return (
    <Modal title="Add staff member" onClose={onClose}>
      <form onSubmit={save}>
        <div className="field"><label>Name</label><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
        <div className="field"><label>Email</label><input type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
        <div className="field"><label>Temporary password <span className="muted">(10+ characters — share it privately; they can change it in Store settings)</span></label><input type="password" autoComplete="new-password" required minLength={10} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></div>
        <div className="field"><label>Role</label><select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}><option value="staff">Staff</option><option value="owner">Owner</option></select></div>
        {err && <p className="err">{err}</p>}
        <button className="btn btn-primary btn-block">Add</button>
      </form>
    </Modal>
  );
}
