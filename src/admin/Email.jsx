import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, fmtDateTime } from '../lib/api.js';
import { Page, useLoad, Empty, Tabs, AiButton, Modal } from './ui.jsx';

const DELAYED = ['review_request', 'abandoned_checkout'];
const VARS = ['first_name', 'customer_name', 'order_number', 'order_total', 'order_items', 'order_button', 'tracking_button', 'carrier', 'tracking_number', 'shipping_method', 'restore_button', 'review_button', 'shop_button', 'store_name', 'support_email', 'refund_amount'];

export default function Email() {
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') || 'automations';
  const [d, reload] = useLoad('/admin/email');
  return (
    <Page title="Email & automation" sub="Automatic emails sent at each step of an order, written by you — or by AI.">
      {d && !d.config.ready && <p className="notice notice-warn">Emails are being saved to the log but <strong>not sent yet</strong> — connect Resend or SMTP in the <button type="button" className="txtlink" onClick={() => setSp({ tab: 'setup' })}>Setup</button> tab.</p>}
      <Tabs tabs={[['automations', 'Automations'], ['log', 'Sent log'], ['setup', 'Setup & AI']]} value={tab} onChange={(k) => setSp({ tab: k })} />
      {!d ? <p className="muted">Loading…</p> : tab === 'automations' ? <Automations d={d} reload={reload} /> : tab === 'log' ? <Log /> : <Setup d={d} reload={reload} />}
    </Page>
  );
}

function Automations({ d, reload }) {
  const [edit, setEdit] = useState(null);
  const toggle = async (t, patch) => { await api('/admin/email/templates/' + t.key, { method: 'PUT', body: { ...t, ...patch } }); reload(); };
  return (
    <>
      <div className="card table-wrap">
        <table className="tbl tbl-hover">
          <thead><tr><th>On</th><th>Email</th><th>Sent when</th><th>AI personalised</th><th>Sent (30 days)</th><th></th></tr></thead>
          <tbody>{d.templates.map((t) => (
            <tr key={t.key}>
              <td><label className="switch"><input type="checkbox" checked={!!t.enabled} onChange={(e) => toggle(t, { enabled: e.target.checked })} aria-label={'Enable ' + t.name} /><span /></label></td>
              <td><strong>{t.name}</strong><div className="muted small">{t.subject}</div></td>
              <td className="small">{DELAYED.includes(t.key) ? `${t.delay_hours} h — ${t.trigger.toLowerCase()}` : t.trigger}</td>
              <td>{t.ai_personalize ? <span className="tagmini">✨ on</span> : <span className="muted small">off</span>}</td>
              <td>{t.sent_30d}</td>
              <td className="num"><button type="button" className="btn btn-ghost btn-sm" onClick={() => setEdit(t.key)}>Edit</button></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <p className="muted small">{d.scheduled} email(s) scheduled to go out later (abandoned checkouts and review requests). See them in the Sent log tab.</p>
      {edit && <Editor k={edit} ai={d.ai} onClose={() => { setEdit(null); reload(); }} />}
    </>
  );
}

function Editor({ k, ai, onClose }) {
  const [t] = useLoad('/admin/email/templates/' + k, [k]);
  const [f, setF] = useState(null);
  const [html, setHtml] = useState('');
  const [msg, setMsg] = useState('');
  useEffect(() => { if (t) setF({ subject: t.subject, body: t.body, enabled: !!t.enabled, delay_hours: t.delay_hours, ai_personalize: !!t.ai_personalize }); }, [t]);
  useEffect(() => {
    if (!f) return;
    const h = setTimeout(() => api('/admin/email/preview', { body: { key: k, subject: f.subject, body: f.body } }).then((p) => setHtml(p.html)).catch(() => {}), 300);
    return () => clearTimeout(h);
  }, [f && f.subject, f && f.body]);
  if (!t || !f) return <Modal title="Loading…" onClose={onClose}><p className="muted">Loading…</p></Modal>;
  const save = async () => { await api('/admin/email/templates/' + k, { method: 'PUT', body: f }); setMsg('Saved ✓'); };
  const test = async () => { const r = await api('/admin/email/test', { body: { key: k, subject: f.subject, body: f.body } }); setMsg(r.status === 'sent' ? 'Test sent to your email ✓' : r.status === 'not_sent' ? 'No email provider set up yet — test saved to the log only.' : 'Failed: ' + r.error); };
  const insert = (v) => setF({ ...f, body: f.body + (f.body.endsWith('\n') ? '' : '\n\n') + `{{${v}}}` });
  return (
    <Modal title={t.name} onClose={onClose} wide>
      <p className="muted small">Sent {t.trigger.toLowerCase()}.</p>
      <div className="email-editor">
        <div>
          <div className="row-between" style={{ marginBottom: 8 }}>
            <label className="radio" style={{ padding: 0 }}><input type="checkbox" checked={f.enabled} onChange={(e) => setF({ ...f, enabled: e.target.checked })} /> Turned on</label>
            <AiButton endpoint="/admin/ai/email" body={() => ({ key: k, subject: f.subject, body: f.body })} brief briefPlaceholder="e.g. make it shorter and mention our 30-day returns" label={ai ? 'Rewrite with AI' : 'Write with AI'} onResult={(r) => setF({ ...f, subject: r.subject, body: r.body })} />
          </div>
          <div className="field"><label>Subject</label><input value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} /></div>
          <div className="field"><label>Message <span className="muted">(Markdown: **bold**, [link](https://…), “- ” lists)</span></label><textarea rows="12" value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} className="mono-area" /></div>
          <div className="var-chips"><span className="muted small">Insert:</span>{VARS.map((v) => <button type="button" key={v} className="chip-sm" onClick={() => insert(v)}>{v}</button>)}</div>
          {DELAYED.includes(k) && <div className="field" style={{ marginTop: 10 }}><label>Send after (hours)</label><input type="number" min="0" step="0.5" value={f.delay_hours} onChange={(e) => setF({ ...f, delay_hours: e.target.value })} style={{ maxWidth: 140 }} /></div>}
          <label className="radio"><input type="checkbox" checked={f.ai_personalize} onChange={(e) => setF({ ...f, ai_personalize: e.target.checked })} /> ✨ AI-personalise each email for the customer and their order {!ai && <span className="muted small">(needs a Claude API key)</span>}</label>
          <p className="muted small">Personalisation keeps your facts and links but adapts the wording per customer. If AI is unavailable the email goes out exactly as written.</p>
          {msg && <p className="ok">{msg}</p>}
          <div className="row" style={{ justifyContent: 'flex-start', gap: 8 }}>
            <button type="button" className="btn btn-primary btn-sm" onClick={save}>Save</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={test}>Send me a test</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => confirm('Reset to the original text?') && setF({ ...f, ...t.defaults })}>Reset to default</button>
          </div>
        </div>
        <div className="email-preview"><span className="eyebrow muted">Preview (uses your latest order)</span><iframe title="Email preview" srcDoc={html} sandbox="" /></div>
      </div>
    </Modal>
  );
}

function Log() {
  const [status, setStatus] = useState('');
  const [d, reload] = useLoad('/admin/email/log' + (status ? '?status=' + status : ''), [status]);
  const [view, setView] = useState(null);
  return (
    <>
      <Tabs tabs={[['', 'All'], ['sent', 'Sent'], ['not_sent', 'Not sent (no provider)'], ['failed', 'Failed']]} value={status} onChange={setStatus} />
      {d && d.jobs.length > 0 && (
        <section className="card" style={{ marginBottom: 14 }}>
          <h2 className="h3">Scheduled</h2>
          <table className="tbl"><tbody>{d.jobs.map((j) => (
            <tr key={j.id}><td>{j.template.replace(/_/g, ' ')}</td><td>{j.order_number ? <Link className="txtlink" to={'/admin/orders/' + j.order_number}>#{j.order_number}</Link> : j.to_email}</td><td className="small">{fmtDateTime(j.send_at)}</td>
              <td className="num"><button type="button" className="btn btn-ghost btn-sm" onClick={async () => { await api('/admin/email/jobs/' + j.id, { method: 'DELETE' }); reload(); }}>Cancel</button></td></tr>
          ))}</tbody></table>
        </section>
      )}
      <div className="card table-wrap">
        {!d ? <p className="muted">Loading…</p> : d.log.length === 0 ? <Empty>No emails yet.</Empty> : (
          <table className="tbl tbl-hover">
            <thead><tr><th>When</th><th>To</th><th>Subject</th><th>Type</th><th>Order</th><th>Status</th></tr></thead>
            <tbody>{d.log.map((e) => (
              <tr key={e.id} onClick={() => api('/admin/email/log/' + e.id).then(setView)} style={{ cursor: 'pointer' }}>
                <td className="small">{fmtDateTime(e.created_at)}</td><td className="small">{e.to_email}</td><td>{e.subject}{e.ai ? <span className="tagmini">AI</span> : null}</td>
                <td className="small">{e.template.replace(/_/g, ' ')}</td><td>{e.order_number ? '#' + e.order_number : ''}</td>
                <td><span className={`pay pay-${e.status === 'sent' ? 'paid' : e.status === 'failed' ? 'failed' : 'unpaid'}`} title={e.error}>{e.status.replace('_', ' ')}</span></td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
      {view && <Modal title={view.subject} onClose={() => setView(null)} wide><p className="muted small">To {view.to_email} · {fmtDateTime(view.created_at)} · {view.status}{view.error && ' — ' + view.error}</p><iframe className="email-frame" title="Email" srcDoc={view.html} sandbox="" /></Modal>}
    </>
  );
}

function Setup({ d, reload }) {
  const c = d.config;
  const [f, setF] = useState({ email_provider: c.email_provider || c.provider, email_from: c.from, smtp_host: c.smtp_host, smtp_port: c.smtp_port, smtp_user: c.smtp_user, ai_brand_voice: d.brand_voice });
  const [msg, setMsg] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async (e) => { e.preventDefault(); await api('/admin/email/settings', { method: 'PUT', body: f }); setMsg('Saved ✓'); reload(); };
  const test = async () => { const r = await api('/admin/email/test', { body: {} }); setMsg(r.status === 'sent' ? 'Test email sent to you ✓' : r.status === 'not_sent' ? 'Not sent — finish the setup first.' : 'Failed: ' + r.error); };
  return (
    <form className="ad-grid2" onSubmit={save} style={{ marginTop: 0 }}>
      <section className="card">
        <h2 className="h3">Sending</h2>
        <p>Status: {c.ready ? <span className="status status-delivered">ready ({c.provider})</span> : <span className="status status-pending">not set up</span>}</p>
        <div className="field"><label>Provider</label><select value={f.email_provider} onChange={set('email_provider')}><option value="none">Not sending (log only)</option><option value="resend">Resend (recommended)</option><option value="smtp">SMTP (Gmail, Outlook, your host…)</option></select></div>
        <div className="field"><label>From address</label><input value={f.email_from} onChange={set('email_from')} placeholder="Pairo Kids <hello@pairokids.pk>" /></div>
        {f.email_provider === 'resend' && <p className="small">{c.resend ? '✓ Resend API key saved.' : <>Add your Resend API key in <Link className="txtlink" to="/admin/keys">Keys & integrations</Link>.</>} Your from-address domain must be verified in Resend.</p>}
        {f.email_provider === 'smtp' && <>
          <div className="field-row">
            <div className="field"><label>SMTP host</label><input value={f.smtp_host} onChange={set('smtp_host')} placeholder="smtp.gmail.com" /></div>
            <div className="field"><label>Port</label><input value={f.smtp_port} onChange={set('smtp_port')} placeholder="587" /></div>
            <div className="field"><label>Username</label><input value={f.smtp_user} onChange={set('smtp_user')} /></div>
          </div>
          <p className="small">{c.smtp_pass ? '✓ SMTP password saved.' : <>Save the SMTP password in <Link className="txtlink" to="/admin/keys">Keys & integrations</Link>.</>}</p>
        </>}
        <p className="muted small">Replies go to the support email from Store settings.</p>
      </section>
      <section className="card">
        <h2 className="h3">✨ AI writing</h2>
        <p>Status: {d.ai ? <span className="status status-delivered">Claude connected</span> : <span className="status status-pending">add a Claude API key</span>}</p>
        <p className="muted small">AI drafts your emails, product descriptions, page copy and SEO text, and can personalise each automatic email. It never sends anything on its own — you review and save. {!d.ai && <Link className="txtlink" to="/admin/keys">Add the key</Link>}</p>
        <div className="field"><label>Brand voice</label><textarea rows="4" value={f.ai_brand_voice} onChange={set('ai_brand_voice')} placeholder="e.g. Warm, playful and reassuring, written for busy parents. Short sentences, no slang, one emoji at most." /></div>
      </section>
      <div className="row" style={{ justifyContent: 'flex-start', gap: 8, gridColumn: '1/-1' }}>
        <button className="btn btn-primary">Save</button>
        <button type="button" className="btn btn-ghost" onClick={test}>Send me a test email</button>
        {msg && <span className="ok">{msg}</span>}
      </div>
    </form>
  );
}
