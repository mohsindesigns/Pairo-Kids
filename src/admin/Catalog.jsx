import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, money, SIZE_ORDER } from '../lib/api.js';
import { Page, useLoad, Empty, toCents, fromCents, Tabs, AiButton, Counter, downloadCsv } from './ui.jsx';

// ---------------- products ----------------
export function Products() {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [sel, setSel] = useState([]);
  const [list, reload] = useLoad('/admin/products');
  const [cats] = useLoad('/admin/categories');
  const nav = useNavigate();
  const rows = useMemo(() => (list || []).filter((p) => (!status || p.status === status) && (!q || (p.name + p.category + p.tags).toLowerCase().includes(q.toLowerCase()))), [list, q, status]);
  const bulk = async (action, extra = {}) => { await api('/admin/products/bulk', { body: { ids: sel, action, ...extra } }); setSel([]); reload(); };
  const dup = async (id) => { const r = await api(`/admin/products/${id}/duplicate`, { body: {} }); nav('/admin/products/' + r.id); };
  const counts = (s) => (list || []).filter((p) => !s || p.status === s).length;
  return (
    <Page title="Products" sub="Everything you sell. Arrange the homepage 3D rack in Catalogue → 3D rack."
      actions={<><button type="button" className="btn btn-ghost btn-sm" onClick={() => downloadCsv('/products.csv')}>Export CSV</button><Link to="/admin/products/new" className="btn btn-primary btn-sm">+ New product</Link></>}>
      <Tabs tabs={[['', 'All', counts('')], ['active', 'Active', counts('active')], ['draft', 'Draft', counts('draft')], ['archived', 'Archived', counts('archived')]]} value={status} onChange={(s) => { setStatus(s); setSel([]); }} />
      <div className="ad-search"><input placeholder="Search name, category, tag…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {sel.length > 0 && (
        <div className="ad-bulk">
          <strong>{sel.length} selected</strong>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => bulk('active')}>Publish</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => bulk('draft')}>Make draft</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => bulk('feature')}>Feature</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => bulk('unfeature')}>Unfeature</button>
          <select className="ad-in" defaultValue="" onChange={(e) => e.target.value && bulk('category', { category_id: Number(e.target.value) })} aria-label="Move to category"><option value="">Move to category…</option>{(cats || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => confirm('Archive the selected products?') && bulk('archive')}>Archive</button>
        </div>
      )}
      <div className="card table-wrap">
        {!list ? <p className="muted">Loading…</p> : rows.length === 0 ? <Empty>No products.</Empty> : (
          <table className="tbl tbl-hover">
            <thead><tr><th><input type="checkbox" aria-label="Select all" checked={sel.length === rows.length} onChange={(e) => setSel(e.target.checked ? rows.map((p) => p.id) : [])} /></th><th></th><th>Product</th><th>Status</th><th>Category</th><th>Variants</th><th>Stock</th><th>3D rack</th><th className="num">Price</th><th></th></tr></thead>
            <tbody>{rows.map((p) => (
              <tr key={p.id}>
                <td><input type="checkbox" aria-label={'Select ' + p.name} checked={sel.includes(p.id)} onChange={() => setSel(sel.includes(p.id) ? sel.filter((x) => x !== p.id) : [...sel, p.id])} /></td>
                <td style={{ width: 56 }}>{p.images[0] && <img className="ad-thumb" src={p.images[0]} alt="" />}</td>
                <td><Link className="txtlink" to={'/admin/products/' + p.id}>{p.name}</Link>{p.featured && <span className="tagmini">featured</span>}{p.promo && <span className="tagmini tag-red">{p.promo.badge || 'sale'}</span>}</td>
                <td><span className={`status status-${p.status === 'active' ? 'delivered' : p.status === 'draft' ? 'pending' : 'cancelled'}`}>{p.status}</span></td>
                <td>{p.category || '—'}</td>
                <td>{p.variants.length}</td>
                <td className={p.stock === 0 ? 'err' : ''}>{p.stock}</td>
                <td>{p.rack_slot != null ? `Hanger ${p.rack_slot + 1}` : '—'}</td>
                <td className="num">{p.promo ? <><s className="muted small">{money(p.base_price)}</s> {money(p.price)}</> : money(p.base_price)}</td>
                <td className="num"><button type="button" className="btn btn-ghost btn-sm" onClick={() => dup(p.id)} title="Duplicate">Duplicate</button></td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
    </Page>
  );
}

const BLANK = { name: '', slug: '', description: '', details: '', category_id: '', price: '', compare_at: '', images: [], status: 'draft', featured: false, rack_slot: '', badge: '', seo_title: '', seo_description: '', tags: '', variants: [] };

// API product (prices may include an active sale) → editable form with the raw prices
const toForm = (p) => ({ ...p, badge: p.own_badge ?? p.badge, price: fromCents(p.base_price), compare_at: fromCents(p.raw_compare_at), rack_slot: p.rack_slot ?? '', category_id: p.category_id || '',
  variants: p.variants.map((v) => ({ ...v, price: v.own_price == null ? '' : fromCents(v.own_price) })) });

async function uploadFile(file) {
  return api('/admin/upload?name=' + encodeURIComponent(file.name), { body: file, raw: true, contentType: file.type });
}

export function ProductEdit() {
  const { id } = useParams();
  const isNew = id === 'new';
  const nav = useNavigate();
  const [cats] = useLoad('/admin/categories');
  const [f, setF] = useState(isNew ? BLANK : null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [gen, setGen] = useState({ sizes: [], colors: '', stock: 10 });

  useEffect(() => {
    if (isNew) { setF(BLANK); return; }
    api('/admin/products/' + id).then((p) => setF(toForm(p))).catch((e) => setErr(e.message));
  }, [id]);

  if (!f) return <Page title="Product">{err ? <p className="err">{err}</p> : <p className="muted">Loading…</p>}</Page>;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const setV = (i, k, v) => setF({ ...f, variants: f.variants.map((x, j) => (j === i ? { ...x, [k]: v } : x)) });

  const save = async (e) => {
    e.preventDefault(); setErr(''); setMsg('');
    try {
      const body = { ...f, price: toCents(f.price), compare_at: toCents(f.compare_at),
        variants: f.variants.map((v) => ({ ...v, price: v.price === '' || v.price == null ? null : toCents(v.price) })) };
      const p = await api('/admin/products' + (isNew ? '' : '/' + id), { method: isNew ? 'POST' : 'PUT', body });
      setMsg('Saved ✓');
      if (isNew) nav('/admin/products/' + p.id, { replace: true });
      else setF(toForm(p));
    } catch (e2) { setErr(e2.message); }
  };
  const remove = async () => {
    if (!confirm('Delete this product? Products with past orders are archived instead.')) return;
    await api('/admin/products/' + id, { method: 'DELETE' });
    nav('/admin/products');
  };
  const onFiles = async (files) => {
    setErr('');
    try { const urls = []; for (const file of files) urls.push((await uploadFile(file)).url); setF((x) => ({ ...x, images: [...x.images, ...urls] })); }
    catch (e2) { setErr(e2.message); }
  };
  const moveImg = (i, d) => { const im = [...f.images]; const [x] = im.splice(i, 1); im.splice(Math.max(0, Math.min(im.length, i + d)), 0, x); setF({ ...f, images: im }); };
  const generate = () => {
    const colors = gen.colors.split(',').map((s) => s.trim()).filter(Boolean);
    const cs = colors.length ? colors : [''];
    const add = [];
    cs.forEach((c) => gen.sizes.forEach((s) => {
      if (!f.variants.some((v) => v.size === s && (v.color || '') === c)) add.push({ size: s, color: c, color_hex: '', sku: '', stock: gen.stock, price: '', image: '' });
    }));
    setF({ ...f, variants: [...f.variants, ...add] });
  };

  return (
    <Page title={isNew ? 'New product' : f.name} sub={!isNew && <a className="txtlink small" href={'/product/' + f.slug} target="_blank" rel="noreferrer">View in store ↗</a>}
      actions={<><Link className="btn btn-ghost btn-sm" to="/admin/products">← Products</Link>{!isNew && <button type="button" className="btn btn-ghost btn-sm" onClick={remove}>Delete</button>}</>}>
      <form onSubmit={save} className="ad-grid2 ad-grid-detail">
        <div className="stack">
          <section className="card">
            <div className="field"><label>Name</label><input required value={f.name} onChange={set('name')} /></div>
            <div className="row-between"><label className="opt-label" style={{ margin: 0 }}>Description</label>
              <AiButton endpoint="/admin/ai/product" brief briefPlaceholder="Notes for the writer, e.g. organic cotton, runs a little big"
                body={() => ({ name: f.name, category: ((cats || []).find((c) => String(c.id) === String(f.category_id)) || {}).name, colors: [...new Set(f.variants.map((v) => v.color).filter(Boolean))], sizes: [...new Set(f.variants.map((v) => v.size))], description: f.description, details: f.details, notes: '' })}
                onResult={(r) => setF((x) => ({ ...x, description: r.description, details: r.details.join('\n'), seo_title: r.seo_title, seo_description: r.seo_description }))} /></div>
            <div className="field"><textarea rows="4" value={f.description} onChange={set('description')} aria-label="Description" /></div>
            <div className="field"><label>Details & care <span className="muted">(one per line)</span></label><textarea rows="4" value={f.details} onChange={set('details')} /></div>
          </section>

          <section className="card">
            <div className="row-between"><h2 className="h3">Search engine listing</h2>
              <AiButton endpoint="/admin/ai/seo" label="Suggest" body={() => ({ kind: 'product', title: f.name, text: f.description + '\n' + f.details })} onResult={(r) => setF((x) => ({ ...x, ...r }))} /></div>
            <div className="serp-mini"><div className="serp-title">{f.seo_title || f.name}</div><div className="serp-desc">{f.seo_description || f.description}</div></div>
            <div className="field"><label>SEO title <Counter value={f.seo_title} max={60} /></label><input value={f.seo_title || ''} onChange={set('seo_title')} placeholder={f.name} /></div>
            <div className="field"><label>Meta description <Counter value={f.seo_description} max={160} /></label><textarea rows="2" value={f.seo_description || ''} onChange={set('seo_description')} /></div>
          </section>

          <section className="card">
            <h2 className="h3">Images</h2>
            <div className="ad-imgs">
              {f.images.map((src, i) => (
                <div key={src + i} className="ad-img">
                  <img src={src} alt="" />
                  <div className="ad-img-tools">
                    <button type="button" onClick={() => moveImg(i, -1)} aria-label="Move left">←</button>
                    <button type="button" onClick={() => moveImg(i, 1)} aria-label="Move right">→</button>
                    <button type="button" onClick={() => setF({ ...f, images: f.images.filter((_, j) => j !== i) })} aria-label="Remove">✕</button>
                  </div>
                  {i === 0 && <span className="tagmini">main</span>}
                </div>
              ))}
              <label className="ad-img ad-upload">+ Upload<input type="file" accept="image/*" multiple hidden onChange={(e) => onFiles([...e.target.files])} /></label>
            </div>
            <p className="muted small">Tip: transparent PNG/WebP cut-outs look best on the coloured cards.</p>
          </section>

          <section className="card">
            <div className="row-between"><h2 className="h3">Variants · sizes, colours & stock</h2></div>
            <div className="ad-gen">
              <div className="size-chips">{SIZE_ORDER.map((s) => (
                <button type="button" key={s} className={`size-chip ${gen.sizes.includes(s) ? 'on' : ''}`} onClick={() => setGen((g) => ({ ...g, sizes: g.sizes.includes(s) ? g.sizes.filter((x) => x !== s) : [...g.sizes, s] }))}>{s}</button>
              ))}</div>
              <div className="row" style={{ justifyContent: 'flex-start', marginTop: 8 }}>
                <input className="ad-in" placeholder="Colours, comma separated" value={gen.colors} onChange={(e) => { const v = e.target.value; setGen((g) => ({ ...g, colors: v })); }} />
                <input className="ad-in ad-in-sm" type="number" min="0" value={gen.stock} onChange={(e) => { const v = e.target.value; setGen((g) => ({ ...g, stock: v })); }} aria-label="Starting stock" />
                <button type="button" className="btn btn-ghost btn-sm" disabled={!gen.sizes.length} onClick={generate}>Add combinations</button>
              </div>
            </div>
            <div className="table-wrap">
              <table className="tbl ad-vtbl">
                <thead><tr><th>Size</th><th>Colour</th><th>Hex</th><th>SKU</th><th>Price override</th><th>Stock</th><th>Image</th><th></th></tr></thead>
                <tbody>{f.variants.map((v, i) => (
                  <tr key={v.id || 'n' + i}>
                    <td><input list="sizes" value={v.size} onChange={(e) => setV(i, 'size', e.target.value)} /></td>
                    <td><input value={v.color} onChange={(e) => setV(i, 'color', e.target.value)} /></td>
                    <td><span className="row" style={{ flexWrap: 'nowrap', gap: 4 }}><input type="color" value={v.color_hex || '#cccccc'} onChange={(e) => setV(i, 'color_hex', e.target.value)} /></span></td>
                    <td><input value={v.sku} onChange={(e) => setV(i, 'sku', e.target.value)} /></td>
                    <td><input inputMode="decimal" placeholder="—" value={v.price ?? ''} onChange={(e) => setV(i, 'price', e.target.value)} /></td>
                    <td><input type="number" min="0" value={v.stock} onChange={(e) => setV(i, 'stock', e.target.value)} style={{ width: 70 }} /></td>
                    <td><select value={v.image || ''} onChange={(e) => setV(i, 'image', e.target.value)}><option value="">—</option>{f.images.map((src, j) => <option key={src} value={src}>Image {j + 1}</option>)}</select></td>
                    <td><button type="button" className="icon-btn" onClick={() => setF({ ...f, variants: f.variants.filter((_, j) => j !== i) })} aria-label="Remove variant">✕</button></td>
                  </tr>
                ))}</tbody>
              </table>
              <datalist id="sizes">{SIZE_ORDER.map((s) => <option key={s} value={s} />)}</datalist>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 10 }} onClick={() => setF({ ...f, variants: [...f.variants, { size: '', color: '', color_hex: '', sku: '', stock: 0, price: '', image: '' }] })}>+ Add variant</button>
            {f.variants.length === 0 && <p className="err small">Add at least one variant (size) so customers can buy this.</p>}
          </section>
        </div>

        <div className="stack">
          <section className="card ad-sticky">
            <div className="field"><label>Status</label><select value={f.status} onChange={set('status')}><option value="active">Active (visible)</option><option value="draft">Draft (hidden)</option><option value="archived">Archived</option></select></div>
            <div className="field"><label>Price</label><input required inputMode="decimal" value={f.price} onChange={set('price')} placeholder="0.00" /></div>
            <div className="field"><label>Compare-at price <span className="muted">(shows as sale)</span></label><input inputMode="decimal" value={f.compare_at} onChange={set('compare_at')} placeholder="—" /></div>
            <div className="field"><label>Category</label><select value={f.category_id} onChange={set('category_id')}><option value="">—</option>{(cats || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
            <div className="field"><label>Badge <span className="muted">(e.g. New, Bestseller)</span></label><input value={f.badge} onChange={set('badge')} /></div>
            <div className="field"><label>Tags <span className="muted">(comma separated, used in search)</span></label><input value={f.tags || ''} onChange={set('tags')} placeholder="organic, gift, winter" /></div>
            {f.promo && <p className="notice small">On sale now: <strong>{f.promo.name}</strong> — customers pay {money(f.price_min ?? 0)}.</p>}
            <div className="field"><label>3D rack</label>
              <p className="muted small" style={{ margin: 0 }}>{f.rack_slot !== '' && f.rack_slot != null ? `On the homepage rack (hanger ${Number(f.rack_slot) + 1}). ` : 'Not on the homepage rack. '}
                {!isNew && <Link className="txtlink" to="/admin/rack">Make it 3D and arrange the rack →</Link>}</p>
            </div>
            <label className="radio"><input type="checkbox" checked={!!f.featured} onChange={set('featured')} /> Feature on the homepage</label>
            {!isNew && <div className="field"><label>URL slug</label><input value={f.slug} onChange={set('slug')} /></div>}
            {err && <p className="err">{err}</p>}
            {msg && <p className="ok">{msg}</p>}
            <button className="btn btn-primary btn-block" type="submit">Save product</button>
          </section>
        </div>
      </form>
    </Page>
  );
}

// ---------------- inventory ----------------
export function Inventory() {
  const [rows, reload, setRows] = useLoad('/admin/inventory');
  const [low, setLow] = useState(false);
  const [q, setQ] = useState('');
  const save = async (v, stock) => {
    const r = await api('/admin/inventory/' + v.id, { method: 'PATCH', body: { stock } });
    setRows(rows.map((x) => (x.id === v.id ? { ...x, stock: r.stock } : x)));
  };
  const list = (rows || []).filter((v) => (!low || v.stock <= 3) && (!q || (v.product_name + v.sku + v.color).toLowerCase().includes(q.toLowerCase())));
  return (
    <Page title="Inventory" sub="Stock is reduced when an order is placed and returned if it’s cancelled or abandoned.">
      <div className="ad-search">
        <input placeholder="Search product, SKU, colour…" value={q} onChange={(e) => setQ(e.target.value)} />
        <label className="radio"><input type="checkbox" checked={low} onChange={(e) => setLow(e.target.checked)} /> Low stock only (≤ 3)</label>
      </div>
      <div className="card table-wrap">
        {!rows ? <p className="muted">Loading…</p> : (
          <table className="tbl tbl-hover">
            <thead><tr><th>Product</th><th>Colour</th><th>Size</th><th>SKU</th><th>Stock</th><th>Quick adjust</th></tr></thead>
            <tbody>{list.map((v) => (
              <tr key={v.id} className={v.stock === 0 ? 'row-out' : ''}>
                <td><Link className="txtlink" to={'/admin/products/' + v.product_id}>{v.product_name}</Link>{v.product_status !== 'active' && <span className="tagmini">{v.product_status}</span>}</td>
                <td>{v.color}</td><td>{v.size}</td><td className="small">{v.sku}</td>
                <td><StockInput v={v} onSave={save} /></td>
                <td><div className="row" style={{ justifyContent: 'flex-start', gap: 4 }}>
                  {[-1, 1, 5, 10].map((n) => <button type="button" key={n} className="btn btn-ghost btn-sm" onClick={() => save(v, Math.max(0, v.stock + n))}>{n > 0 ? '+' + n : n}</button>)}
                </div></td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
    </Page>
  );
}
function StockInput({ v, onSave }) {
  const [val, setVal] = useState(v.stock);
  useEffect(() => setVal(v.stock), [v.stock]);
  return <input className="ad-in ad-in-sm" type="number" min="0" value={val} onChange={(e) => setVal(e.target.value)} onBlur={() => String(val) !== String(v.stock) && onSave(v, parseInt(val, 10) || 0)} aria-label="Stock" />;
}

// ---------------- categories ----------------
export function Categories() {
  const [rows, reload] = useLoad('/admin/categories');
  const [n, setN] = useState({ name: '', description: '' });
  const add = async (e) => { e.preventDefault(); await api('/admin/categories', { body: n }); setN({ name: '', description: '' }); reload(); };
  return (
    <Page title="Categories" sub="Used for the shop filters and the homepage category row.">
      <form className="card ad-inline" onSubmit={add}>
        <input className="ad-in" required placeholder="New category name" value={n.name} onChange={(e) => setN({ ...n, name: e.target.value })} />
        <input className="ad-in grow" placeholder="Short description" value={n.description} onChange={(e) => setN({ ...n, description: e.target.value })} />
        <button className="btn btn-primary btn-sm">Add category</button>
      </form>
      <div className="card table-wrap">
        <table className="tbl">
          <thead><tr><th>Order</th><th>Image</th><th>Name</th><th>Description</th><th>In menu</th><th>Products</th><th></th></tr></thead>
          <tbody>{(rows || []).map((c) => <CatRow key={c.id} c={c} reload={reload} />)}</tbody>
        </table>
      </div>
    </Page>
  );
}
function CatRow({ c, reload }) {
  const [f, setF] = useState({ ...c, show_in_menu: !!c.show_in_menu });
  const [open, setOpen] = useState(false);
  const dirty = JSON.stringify(f) !== JSON.stringify({ ...c, show_in_menu: !!c.show_in_menu });
  const save = async () => { await api('/admin/categories/' + c.id, { method: 'PUT', body: f }); reload(); };
  const onImg = async (file) => { const r = await uploadFile(file); setF({ ...f, image: r.url }); };
  return (
    <>
      <tr>
        <td><input className="ad-in ad-in-xs" type="number" value={f.sort} onChange={(e) => setF({ ...f, sort: e.target.value })} aria-label="Order" /></td>
        <td><label className="cat-thumb">{f.image ? <img src={f.image} alt="" /> : '+'}<input type="file" accept="image/*" hidden onChange={(e) => e.target.files[0] && onImg(e.target.files[0])} /></label></td>
        <td><input className="ad-in" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></td>
        <td><input className="ad-in" style={{ width: '100%' }} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></td>
        <td><input type="checkbox" checked={f.show_in_menu} onChange={(e) => setF({ ...f, show_in_menu: e.target.checked })} aria-label="Show in menu" /></td>
        <td>{c.count}</td>
        <td className="row" style={{ justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(!open)}>SEO</button>
          {dirty && <button type="button" className="btn btn-primary btn-sm" onClick={save}>Save</button>}
          <button type="button" className="btn btn-ghost btn-sm" onClick={async () => { if (confirm(`Delete “${c.name}”? Its products become uncategorised.`)) { await api('/admin/categories/' + c.id, { method: 'DELETE' }); reload(); } }}>Delete</button>
        </td>
      </tr>
      {open && (
        <tr><td colSpan="7">
          <div className="row-between"><span className="small muted">Shown on Google for /shop/{c.slug}</span>
            <AiButton endpoint="/admin/ai/seo" label="Suggest" body={() => ({ kind: 'category', title: f.name, text: f.description })} onResult={(r) => setF({ ...f, ...r })} /></div>
          <div className="field-row">
            <div className="field"><label>SEO title <Counter value={f.seo_title} max={60} /></label><input value={f.seo_title || ''} onChange={(e) => setF({ ...f, seo_title: e.target.value })} /></div>
            <div className="field" style={{ gridColumn: 'span 2' }}><label>Meta description <Counter value={f.seo_description} max={160} /></label><input value={f.seo_description || ''} onChange={(e) => setF({ ...f, seo_description: e.target.value })} /></div>
          </div>
        </td></tr>
      )}
    </>
  );
}
