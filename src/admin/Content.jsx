import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, fmtDate } from '../lib/api.js';
import { mdToHtml } from '../lib/seo.js';
import { Page, useLoad, Empty, Modal, AiButton, Counter, Tabs, useNewParam, ListToolbar, Pagination } from './ui.jsx';

// ---------------- homepage ----------------
const GROUPS = [
  ['Hero (above the 3D rack)', [['hero_eyebrow', 'Small label'], ['hero_line1', 'Headline line 1'], ['hero_line2', 'Headline line 2 (coral)'], ['hero_side', 'Side text', true]]],
  ['Scrolling banner', [['marquee', 'Banner text (use ✿ between phrases)']]],
  ['Shop by age cards', [['baby_eyebrow', 'Baby — label'], ['baby_title', 'Baby — title'], ['baby_text', 'Baby — text'], ['toddler_eyebrow', 'Toddler — label'], ['toddler_title', 'Toddler — title'], ['toddler_text', 'Toddler — text']]],
  ['Featured products', [['featured_eyebrow', 'Label'], ['featured_title', 'Heading']]],
  ['Campaign', [['campaign_eyebrow', 'Label'], ['campaign_title', 'Big title'], ['campaign_text', 'Text', true], ['feature_eyebrow', 'Feature label'], ['feature_quote', 'Feature quote', true], ['feature_button', 'Button text']]],
  ['Lookbook', [['look_eyebrow', 'Label'], ['look_title', 'Title'], ['look_text', 'Text', true]]]
];

export function HomeContent() {
  const [d] = useLoad('/admin/content/home');
  const [f, setF] = useState(null);
  const [msg, setMsg] = useState('');
  useEffect(() => { if (d) setF(d); }, [d]);
  if (!f) return <Page title="Homepage"><p className="muted">Loading…</p></Page>;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const setV = (i, k, v) => setF({ ...f, values: f.values.map((x, j) => (j === i ? { ...x, [k]: v } : x)) });
  const save = async (e) => { e.preventDefault(); setF(await api('/admin/content/home', { method: 'PUT', body: f })); setMsg('Saved ✓ — refresh the store to see it.'); };
  return (
    <Page title="Homepage" sub="Every word on the homepage around the 3D rack. Products on the rack come from Products → 3D rack slot." actions={<a className="btn btn-ghost btn-sm" href="/" target="_blank" rel="noreferrer">View homepage ↗</a>}>
      <form onSubmit={save} className="stack">
        {GROUPS.map(([title, fields]) => (
          <section className="card" key={title}>
            <h2 className="h3">{title}</h2>
            <div className="field-grid">
              {fields.map(([k, label, long]) => (
                <div className={`field ${long ? 'span2' : ''}`} key={k}><label>{label}</label>
                  {long ? <textarea rows="2" value={f[k] || ''} onChange={set(k)} /> : <input value={f[k] || ''} onChange={set(k)} />}</div>
              ))}
            </div>
          </section>
        ))}
        <section className="card">
          <h2 className="h3">Promise strip (4 boxes)</h2>
          <div className="field-grid">
            {f.values.map((v, i) => (
              <div className="field" key={i}><label>Box {i + 1}</label>
                <input value={v.title} onChange={(e) => setV(i, 'title', e.target.value)} placeholder="Title" />
                <input value={v.text} onChange={(e) => setV(i, 'text', e.target.value)} placeholder="Text" style={{ marginTop: 6 }} /></div>
            ))}
          </div>
        </section>
        <div className="ad-savebar">{msg && <span className="ok">{msg}</span>}<button className="btn btn-primary">Save homepage</button></div>
      </form>
    </Page>
  );
}

// ---------------- pages ----------------
export function Pages() {
  const [rows, reload] = useLoad('/admin/pages');
  const [edit, setEdit] = useState(null);
  useNewParam(() => setEdit({ title: '', slug: '', body: '', seo_title: '', seo_description: '', status: 'published', show_in_footer: true, sort: 10 }));
  return (
    <Page title="Pages" sub="About, policies, contact and any other page. Pages marked “in footer” are linked at the bottom of every page."
      actions={<button type="button" className="btn btn-primary btn-sm" onClick={() => setEdit({ title: '', slug: '', body: '', seo_title: '', seo_description: '', status: 'published', show_in_footer: true, sort: 10 })}>+ New page</button>}>
      <div className="card table-wrap">
        {!rows ? <p className="muted">Loading…</p> : rows.length === 0 ? <Empty>No pages.</Empty> : (
          <table className="tbl tbl-hover">
            <thead><tr><th>Page</th><th>URL</th><th>Status</th><th>Footer</th><th>Updated</th><th></th></tr></thead>
            <tbody>{rows.map((p) => (
              <tr key={p.id}>
                <td><strong>{p.title}</strong>{/\[ADD/.test(p.body) && <span className="tagmini tag-red">needs your details</span>}</td>
                <td className="small"><a className="txtlink" href={'/pages/' + p.slug} target="_blank" rel="noreferrer">/pages/{p.slug}</a></td>
                <td>{p.status === 'published' ? <span className="status status-delivered">published</span> : <span className="status status-pending">draft</span>}</td>
                <td>{p.show_in_footer ? '✓' : ''}</td>
                <td className="small">{fmtDate(p.updated_at)}</td>
                <td className="num"><button type="button" className="btn btn-ghost btn-sm" onClick={() => setEdit({ ...p, show_in_footer: !!p.show_in_footer })}>Edit</button></td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
      {edit && <PageEditor p={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />}
    </Page>
  );
}

function PageEditor({ p, onClose, onSaved }) {
  const [f, setF] = useState(p);
  const [err, setErr] = useState('');
  const [view, setView] = useState('edit');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const save = async (e) => {
    e.preventDefault(); setErr('');
    try { await api('/admin/pages' + (p.id ? '/' + p.id : ''), { method: p.id ? 'PUT' : 'POST', body: f }); onSaved(); } catch (e2) { setErr(e2.message); }
  };
  const del = async () => { if (confirm('Delete this page?')) { await api('/admin/pages/' + p.id, { method: 'DELETE' }); onSaved(); } };
  return (
    <Modal title={p.id ? 'Edit page' : 'New page'} onClose={onClose} wide>
      <form onSubmit={save}>
        <div className="field-row">
          <div className="field"><label>Title</label><input required value={f.title} onChange={set('title')} /></div>
          <div className="field"><label>URL</label><input value={f.slug} onChange={set('slug')} placeholder="from the title" /></div>
          <div className="field"><label>Status</label><select value={f.status} onChange={set('status')}><option value="published">Published</option><option value="draft">Draft</option></select></div>
        </div>
        <div className="row-between">
          <Tabs tabs={[['edit', 'Write'], ['preview', 'Preview']]} value={view} onChange={setView} />
          <AiButton endpoint="/admin/ai/page" body={() => ({ title: f.title, current: f.body })} brief briefPlaceholder="What should this page say?" onResult={(r) => setF({ ...f, title: f.title || r.title, body: r.body })} />
        </div>
        {view === 'edit'
          ? <div className="field"><textarea rows="14" className="mono-area" value={f.body} onChange={set('body')} placeholder="## Heading&#10;&#10;Paragraph with **bold** and a [link](/shop).&#10;&#10;- list item" /></div>
          : <div className="card prose cms page-preview" dangerouslySetInnerHTML={{ __html: mdToHtml(f.body) }} />}
        <details className="acc"><summary>SEO for this page</summary>
          <div className="row" style={{ justifyContent: 'flex-end' }}><AiButton endpoint="/admin/ai/seo" body={() => ({ kind: 'page', title: f.title, text: f.body })} label="Suggest SEO" onResult={(r) => setF({ ...f, ...r })} /></div>
          <div className="field"><label>SEO title <Counter value={f.seo_title} max={60} /></label><input value={f.seo_title} onChange={set('seo_title')} placeholder={f.title} /></div>
          <div className="field"><label>Meta description <Counter value={f.seo_description} max={160} /></label><textarea rows="2" value={f.seo_description} onChange={set('seo_description')} /></div>
        </details>
        <label className="radio"><input type="checkbox" checked={!!f.show_in_footer} onChange={set('show_in_footer')} /> Link in the footer</label>
        {err && <p className="err">{err}</p>}
        <div className="row" style={{ justifyContent: 'flex-start', gap: 8 }}>
          <button className="btn btn-primary">Save page</button>
          {p.id && <button type="button" className="btn btn-ghost" onClick={del}>Delete</button>}
        </div>
      </form>
    </Modal>
  );
}

// ---------------- SEO ----------------
export function Seo() {
  const [d, reload] = useLoad('/admin/seo');
  const [f, setF] = useState(null);
  const [msg, setMsg] = useState('');
  const [filter, setFilter] = useState('issues');
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [kind, setKind] = useState('');
  useEffect(() => { setPage(1); }, [filter, q, kind]);
  useEffect(() => { if (d) setF(d.settings); }, [d]);
  if (!d || !f) return <Page title="SEO"><p className="muted">Loading…</p></Page>;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? (e.target.checked ? '1' : '0') : e.target.value });
  const save = async (e) => { e.preventDefault(); await api('/admin/seo', { method: 'PUT', body: f }); setMsg('Saved ✓'); reload(); };
  const issues = d.audit.filter((a) => a.issues.length).length;
  const SEO_PER = 15;
  const kinds = [...new Set(d.audit.map((a) => a.kind))];
  const rows = (filter === 'issues' ? d.audit.filter((a) => a.issues.length) : d.audit)
    .filter((a) => (!kind || a.kind === kind) && (!q || (a.name + ' ' + a.url + ' ' + a.title).toLowerCase().includes(q.toLowerCase())));
  const pages = Math.max(1, Math.ceil(rows.length / SEO_PER));
  const pg = Math.min(page, pages);
  const shown = rows.slice((pg - 1) * SEO_PER, pg * SEO_PER);
  const pager = (cls) => <div className={cls}><Pagination total={rows.length} page={pg} pages={pages} onPage={setPage} noun="pages" /></div>;
  return (
    <Page title="SEO" sub="How the shop appears on Google and when links are shared. Product pages also get Google “Product” data (price, stock) automatically.">
      <div className="kpis" style={{ marginBottom: 16 }}>
        <div className="kpi"><span>Pages checked</span><strong>{d.audit.length}</strong></div>
        <div className={`kpi ${issues ? 'kpi-hot' : ''}`}><span>Need attention</span><strong>{issues}</strong></div>
        <a className="kpi" href={d.sitemap} target="_blank" rel="noreferrer"><span>Sitemap</span><strong style={{ fontSize: 16 }}>sitemap.xml ↗</strong></a>
        <a className="kpi" href={d.robots} target="_blank" rel="noreferrer"><span>Robots</span><strong style={{ fontSize: 16 }}>robots.txt ↗</strong></a>
      </div>

      <form className="ad-grid2 ad-grid-detail" onSubmit={save} style={{ marginTop: 0 }}>
        <section className="card">
          <h2 className="h3">Homepage & defaults</h2>
          <div className="serp"><div className="serp-url">{d.home.canonical}</div><div className="serp-title">{f.store_name} — {f.seo_home_title}</div><div className="serp-desc">{f.seo_home_description}</div></div>
          <div className="field"><label>Homepage title <Counter value={f.seo_home_title} max={50} /></label><input value={f.seo_home_title} onChange={set('seo_home_title')} /></div>
          <div className="field"><label>Homepage description <Counter value={f.seo_home_description} max={160} /></label><textarea rows="2" value={f.seo_home_description} onChange={set('seo_home_description')} /></div>
          <div className="field"><label>Title pattern for other pages</label><input value={f.seo_title_template} onChange={set('seo_title_template')} /><span className="muted small">{'{title}'} = page or product name, {'{store}'} = store name</span></div>
          <div className="field"><label>Share image (shown on Facebook, WhatsApp, etc.)</label><input value={f.seo_og_image} onChange={set('seo_og_image')} /></div>
          {f.seo_og_image && <img src={f.seo_og_image} alt="" className="og-prev" />}
        </section>
        <div className="stack">
          <section className="card">
            <h2 className="h3">Tracking & verification</h2>
            <div className="field"><label>Google Analytics measurement ID</label><input value={f.ga_measurement_id} onChange={set('ga_measurement_id')} placeholder="G-XXXXXXXXXX" /></div>
            <div className="field"><label>Google Search Console verification code</label><input value={f.google_site_verification} onChange={set('google_site_verification')} placeholder="content=… value only" /></div>
            <label className="radio"><input type="checkbox" checked={f.seo_noindex === '1'} onChange={set('seo_noindex')} /> Hide the whole site from search engines (while building)</label>
          </section>
          <section className="card">
            <h2 className="h3">Social profiles</h2>
            {['instagram', 'facebook', 'tiktok', 'pinterest'].map((s) => <div className="field" key={s}><label>{s[0].toUpperCase() + s.slice(1)}</label><input value={f['social_' + s]} onChange={set('social_' + s)} placeholder={`https://${s}.com/yourshop`} /></div>)}
            <p className="muted small">Shown in the footer and told to Google as your official profiles.</p>
          </section>
        </div>
        <div className="ad-savebar" style={{ gridColumn: '1/-1' }}>{msg && <span className="ok">{msg}</span>}<button className="btn btn-primary">Save SEO settings</button></div>
      </form>

      <section className="card" style={{ marginTop: 16 }}>
        <div className="row-between"><h2 className="h3">Page-by-page check</h2><Tabs tabs={[['issues', 'Needs attention', issues], ['all', 'Everything', d.audit.length]]} value={filter} onChange={setFilter} /></div>
        <ListToolbar filters={kinds.length > 1 && <select aria-label="Type" value={kind} onChange={(e) => setKind(e.target.value)}><option value="">All types</option>{kinds.map((k) => <option key={k} value={k}>{k}</option>)}</select>} search={q} onSearch={setQ} searchLabel="Search" placeholder="Search name or URL…" />
        {rows.length > 0 && pager('')}
        {rows.length === 0 ? <Empty>{q || kind ? 'Nothing matches this search.' : 'Every page has a custom title and description. 🎉'}</Empty> : (
          <table className="tbl"><tbody>{shown.map((a) => <SeoRow key={a.kind + a.id} a={a} reload={reload} />)}</tbody></table>
        )}
        {rows.length > SEO_PER && pager('wp-bottom')}
      </section>
    </Page>
  );
}

function SeoRow({ a, reload }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ seo_title: '', seo_description: '' });
  const start = () => { setF({ seo_title: a.issues.includes('No custom SEO title') ? '' : a.title, seo_description: a.issues.includes('No meta description') ? '' : a.description }); setOpen(true); };
  const save = async () => { await api('/admin/seo/item', { method: 'PUT', body: { kind: a.kind, id: a.id, ...f } }); setOpen(false); reload(); };
  return (
    <tr>
      <td style={{ width: '38%' }}><span className="tagmini">{a.kind}</span> <strong>{a.name}</strong><div className="muted small">{a.url}</div></td>
      <td>{open ? (
        <div className="stack" style={{ gap: 6 }}>
          <div className="row-between"><span className="small">Title <Counter value={f.seo_title} max={60} /></span>
            <AiButton endpoint="/admin/ai/seo" body={{ kind: a.kind, title: a.name, text: a.description }} label="Suggest" onResult={setF} /></div>
          <input className="ad-in" value={f.seo_title} onChange={(e) => setF({ ...f, seo_title: e.target.value })} />
          <span className="small">Description <Counter value={f.seo_description} max={160} /></span>
          <textarea rows="2" className="ad-in" value={f.seo_description} onChange={(e) => setF({ ...f, seo_description: e.target.value })} />
          <span className="row" style={{ justifyContent: 'flex-start', gap: 6 }}><button type="button" className="btn btn-primary btn-sm" onClick={save}>Save</button><button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(false)}>Cancel</button></span>
        </div>
      ) : (
        <>
          <div className="serp-mini"><div className="serp-title">{a.title}</div><div className="serp-desc">{a.description}</div></div>
          {a.issues.map((i) => <span key={i} className="tagmini tag-red">{i}</span>)}
        </>
      )}</td>
      <td className="num">{!open && <button type="button" className="btn btn-ghost btn-sm" onClick={start}>Edit</button>}</td>
    </tr>
  );
}
