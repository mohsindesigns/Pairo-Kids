import React, { useState } from 'react';
import { api, fmtDate } from '../lib/api.js';
import { Page, useLoad, Empty, Tabs } from './ui.jsx';

// Messages sent from the store's "Contact us" page. They're also emailed to the support address when one is set.
export default function Messages() {
  const [tab, setTab] = useState('new');
  const [rows, reload] = useLoad('/admin/messages');
  const [open, setOpen] = useState(null);
  const list = (rows || []).filter((m) => (tab === 'all' ? true : m.status === tab));
  const counts = { new: (rows || []).filter((m) => m.status === 'new').length };
  const setStatus = async (m, status) => { await api('/admin/messages/' + m.id, { method: 'PUT', body: { status } }); reload(); };
  const remove = async (m) => { if (!window.confirm('Delete this message?')) return; await api('/admin/messages/' + m.id, { method: 'DELETE' }); setOpen(null); reload(); };
  return (
    <Page title="Messages" sub="What customers sent from the Contact us page. Reply by email, then mark it as replied. Set a support email in Store settings to also get these in your inbox.">
      <Tabs tabs={[['new', `New${counts.new ? ` (${counts.new})` : ''}`], ['replied', 'Replied'], ['all', 'All']]} value={tab} onChange={setTab} />
      <div className="card table-wrap">
        {!rows ? <p className="muted">Loading…</p> : list.length === 0 ? <Empty>{tab === 'new' ? 'No new messages — you’re all caught up.' : 'No messages here yet.'}</Empty> : (
          <table className="tbl">
            <thead><tr><th>From</th><th>Topic</th><th>Message</th><th>Received</th><th></th></tr></thead>
            <tbody>
              {list.map((m) => (
                <React.Fragment key={m.id}>
                  <tr style={{ cursor: 'pointer', fontWeight: m.status === 'new' ? 700 : 400 }} onClick={() => setOpen(open === m.id ? null : m.id)}>
                    <td>{m.name}<div className="muted" style={{ fontSize: 12 }}>{m.email}</div></td>
                    <td>{m.topic}{m.order_number && <div className="muted" style={{ fontSize: 12 }}>Order #{m.order_number}</div>}</td>
                    <td style={{ maxWidth: 360 }}><span style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.message}</span></td>
                    <td>{fmtDate(m.created_at)}</td>
                    <td className="num">{m.status === 'new' ? <span className="status status-pending">new</span> : <span className="status status-delivered">replied</span>}</td>
                  </tr>
                  {open === m.id && (
                    <tr><td colSpan={5} style={{ background: 'var(--bg)' }}>
                      <p style={{ whiteSpace: 'pre-wrap', margin: '6px 0 14px' }}>{m.message}</p>
                      <div className="row" style={{ gap: 8, justifyContent: 'flex-start', flexWrap: 'wrap' }}>
                        <a className="btn btn-primary btn-sm" href={`mailto:${m.email}?subject=${encodeURIComponent('Re: ' + m.topic + ' — Pairo Kids')}`} onClick={() => m.status === 'new' && setStatus(m, 'replied')}>Reply by email</a>
                        {m.status === 'new'
                          ? <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStatus(m, 'replied')}>Mark as replied</button>
                          : <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStatus(m, 'new')}>Mark as new</button>}
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => remove(m)}>Delete</button>
                      </div>
                    </td></tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Page>
  );
}
