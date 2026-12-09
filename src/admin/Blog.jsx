import React, { useState } from 'react';
import { api, fmtDate } from '../lib/api.js';
import { mdToHtml } from '../lib/seo.js';
import { Page, useLoad, Modal, Empty, Tabs, useNewParam } from './ui.jsx';

const uploadFile = (file) => api('/admin/upload?name=' + encodeURIComponent(file.name), { body: file, raw: true, contentType: file.type });
const BLANK = { title: '', slug: '', tag: '', excerpt: '', body: '', cover: '', status: 'published', seo_title: '', seo_description: '', faq_text: '' };

// Blog posts shown on /blog (linked in the store footer)
export default function BlogAdmin() {
  const [rows, reload] = useLoad('/admin/blog');
  const [edit, setEdit] = useState(null);
  useNewParam(() => setEdit({ ...BLANK }));
  return (
    <Page title="Blog" sub="Posts on your store’s blog (/blog). Write in simple Markdown: ## for a heading, - for a list, **bold**, [link text](/shop)."
      actions={<button type="button" className="btn btn-primary btn-sm" onClick={() => setEdit({ ...BLANK })}>+ New post</button>}>
      <div className="card table-wrap">
        {!rows ? <p className="muted">Loading…</p> : rows.length === 0 ? <Empty>No posts yet — write your first one.</Empty> : (
          <table className="tbl tbl-hover">
            <thead><tr><th></th><th>Post</th><th>Tag</th><th>Status</th><th>Published</th><th></th></tr></thead>
            <tbody>{rows.map((p) => (
              <tr key={p.id}>
                <td style={{ width: 64 }}>{p.cover && <img src={p.cover} alt="" style={{ width: 52, height: 52, objectFit: 'cover', borderRadius: 10, background: 'var(--bg)' }} />}</td>
                <td><strong>{p.title}</strong><div className="small"><a className="txtlink" href={'/blog/' + p.slug} target="_blank" rel="noreferrer">/blog/{p.slug}</a></div></td>
                <td>{p.tag}</td>
                <td>{p.status === 'published' ? <span className="status status-delivered">published</span> : <span className="status status-pending">draft</span>}</td>
                <td className="small">{p.published_at ? fmtDate(p.published_at) : '—'}</td>
                <td className="num"><button type="button" className="btn btn-ghost btn-sm" onClick={() => setEdit(p)}>Edit</button></td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
      {edit && <PostEditor p={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />}
    </Page>
  );
}

function PostEditor({ p, onClose, onSaved }) {
  const [f, setF] = useState(p);
  const [err, setErr] = useState('');
  const [view, setView] = useState('edit');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async (e) => {
    e.preventDefault(); setErr('');
    try { await api('/admin/blog' + (p.id ? '/' + p.id : ''), { method: p.id ? 'PUT' : 'POST', body: f }); onSaved(); } catch (e2) { setErr(e2.message); }
  };
  const del = async () => { if (window.confirm('Delete this post?')) { await api('/admin/blog/' + p.id, { method: 'DELETE' }); onSaved(); } };
  const onCover = async (file) => {
    if (!file) return; setBusy(true);
    try { setF((x) => ({ ...x, cover: '' })); const r = await uploadFile(file); setF((x) => ({ ...x, cover: r.url })); } catch (e2) { setErr(e2.message); }
    setBusy(false);
  };
  return (
    <Modal title={p.id ? 'Edit post' : 'New post'} onClose={onClose} wide>
      <form onSubmit={save}>
        <div className="field-row">
          <div className="field" style={{ flex: 2 }}><label>Title</label><input required value={f.title} onChange={set('title')} /></div>
          <div className="field"><label>Tag</label><input value={f.tag} onChange={set('tag')} placeholder="e.g. Sizing, Style, Care" /></div>
          <div className="field"><label>Status</label><select value={f.status} onChange={set('status')}><option value="published">Published</option><option value="draft">Draft</option></select></div>
        </div>
        <div className="field-row">
          <div className="field"><label>URL</label><input value={f.slug} onChange={set('slug')} placeholder="from the title" /></div>
          <div className="field" style={{ flex: 2 }}>
            <label>Cover image</label>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              {f.cover && <img src={f.cover} alt="" style={{ width: 56, height: 56, objectFit: 'cover', borderRadius: 10, background: 'var(--bg)' }} />}
              <input value={f.cover} onChange={set('cover')} placeholder="/assets/home/… or upload →" style={{ flex: 1 }} />
              <label className="btn btn-ghost btn-sm" style={{ cursor: 'pointer' }}>{busy ? 'Uploading…' : 'Upload'}<input type="file" accept="image/*" hidden onChange={(e) => onCover(e.target.files[0])} /></label>
            </div>
          </div>
        </div>
        <div className="field"><label>Short summary <span className="muted small">(shown on the blog list)</span></label><textarea rows={2} maxLength={400} value={f.excerpt} onChange={set('excerpt')} /></div>
        <Tabs tabs={[['edit', 'Write'], ['preview', 'Preview']]} value={view} onChange={setView} />
        {view === 'edit'
          ? <div className="field"><textarea rows={16} value={f.body} onChange={set('body')} placeholder={'Start with an intro paragraph.\n\n## A heading\n\nMore text…\n\n- a list item\n- another'} style={{ fontFamily: 'ui-monospace, monospace', fontSize: 13 }} /></div>
          : <div className="card prose cms" style={{ maxHeight: 420, overflow: 'auto' }} dangerouslySetInnerHTML={{ __html: mdToHtml(f.body) }} />}
        <div className="field" style={{ marginTop: 12 }}>
          <label>FAQ <span className="muted small">(optional — shown as “Frequently asked questions” under the post)</span></label>
          <textarea rows={6} value={f.faq_text || ''} onChange={set('faq_text')} placeholder={'Q: What if my child is between sizes?\nA: Choose the bigger size.\n\nQ: Another question?\nA: Its answer.'} style={{ fontFamily: 'ui-monospace, monospace', fontSize: 13 }} />
        </div>
        <details style={{ margin: '10px 0' }}>
          <summary className="small">SEO (optional)</summary>
          <div className="field-row">
            <div className="field"><label>SEO title</label><input value={f.seo_title} onChange={set('seo_title')} /></div>
            <div className="field" style={{ flex: 2 }}><label>SEO description</label><input value={f.seo_description} onChange={set('seo_description')} /></div>
          </div>
        </details>
        {err && <p className="err">{err}</p>}
        <div className="row" style={{ justifyContent: 'space-between', marginTop: 12 }}>
          {p.id ? <button type="button" className="btn btn-ghost btn-sm" onClick={del}>Delete</button> : <span />}
          <button type="submit" className="btn btn-primary">{p.id ? 'Save post' : 'Publish post'}</button>
        </div>
      </form>
    </Modal>
  );
}
