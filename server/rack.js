// Homepage 3D rack: which products hang on it (and in what order), and their 3D models.
// Models are made by the Pairo Kids 3D service (services/3d) with the store's own Tripo key, then downloaded
// into the store's uploads so the live rack never depends on the service being up.
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { all, get, run, tx, now, getSettings, setSetting } from './db.js';
import { requireAdmin } from './auth.js';
import { getSecret } from './secrets.js';
import { HttpError } from './errors.js';
import { listProducts, productOut } from './shop.js';
import { UPLOAD_DIR } from './routes-admin.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MODEL_DIR = path.join(UPLOAD_DIR, 'models');
fs.mkdirSync(MODEL_DIR, { recursive: true });
const DEFAULT_SERVICE = process.env.RACK3D_SERVICE_URL || 'https://3d.mohsindesigns.com';
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const J = (s, d) => { try { return JSON.parse(s); } catch { return d; } };
const slug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'x';

// ---------- the 10 models the store launched with (hanger i = model i) ----------
const BUILTIN = [
  ['long-overcoat', 1.3, 300], ['gull-knit-vest', 0.98, 226], ['trucker-jacket', 0.9, 206], ['oxford-stripe-shirt', 1.0, 236], ['loopback-crew', 0.93, 212],
  ['boxy-tee', 0.9, 206], ['heavy-hoodie', 1.0, 234], ['dyed-hoodie', 1.0, 234], ['work-overshirt', 1.0, 230], ['pocket-tee', 0.9, 206]
];
export const BUILTIN_SLUGS = BUILTIN.map((b) => b[0]);
function seedBuiltin() {
  if (getSettings().rack3d_builtin_seeded) return;
  tx(() => {
    for (const p of all('SELECT * FROM products WHERE rack_slot BETWEEN 0 AND 9')) {
      const [file, scale, h] = BUILTIN[p.rack_slot];
      const colors = productOut(p).colors.slice(0, 2);
      colors.forEach((c, ci) => run(`INSERT OR IGNORE INTO product_models (product_id, color, source, status, rack_url, detail_url, created_at, updated_at) VALUES (?, ?, 'builtin', 'ready', ?, ?, ?, ?)`,
        p.id, c.name, ci === 0 ? `/models/rack/${file}.glb` : '', `/models/${file}-${ci + 1}.glb`, now(), now()));
      run('UPDATE products SET rack_scale = ?, rack_h = COALESCE(rack_h, ?) WHERE id = ?', scale, h, p.id);
    }
    setSetting('rack3d_builtin_seeded', '1');
  });
}

// ---------- image sizes (for the 2D rack's photo proportions) ----------
function localPath(url) {
  if (typeof url !== 'string' || !url.startsWith('/') || url.includes('..')) return null;
  if (url.startsWith('/uploads/')) return path.join(UPLOAD_DIR, url.slice('/uploads/'.length));
  for (const d of ['dist', 'public']) { const f = path.join(ROOT, d, url); if (fs.existsSync(f)) return f; }
  return null;
}
function imageSize(buf) {
  if (buf.length < 30) return null;
  if (buf.readUInt32BE(0) === 0x89504e47) return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    const t = buf.toString('ascii', 12, 16);
    if (t === 'VP8 ') return [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff];
    if (t === 'VP8L') { const v = buf.readUInt32LE(21); return [(v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1]; }
    if (t === 'VP8X') return [buf.readUIntLE(24, 3) + 1, buf.readUIntLE(27, 3) + 1];
  }
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const m = buf[i + 1], len = buf.readUInt16BE(i + 2);
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [buf.readUInt16BE(i + 7), buf.readUInt16BE(i + 5)];
      i += 2 + len;
    }
  }
  return null;
}
const aspects = new Map();
function aspect(url) {
  if (aspects.has(url)) return aspects.get(url);
  let ar = 0.8;
  try { const f = localPath(url); const sz = f && imageSize(fs.readFileSync(f)); if (sz && sz[0] && sz[1]) ar = +(sz[0] / sz[1]).toFixed(3); } catch {}
  aspects.set(url, ar);
  return ar;
}

// ---------- what the homepage rack shows ----------
const modelsFor = (pid) => all('SELECT * FROM product_models WHERE product_id = ?', pid);
// The 3D engine shows one rack model per hanger and up to two colourways close up.
function rackModel(p) {
  const ms = modelsFor(p.id);
  const ready = p.colors.map((c) => ({ c, m: ms.find((m) => m.color === c.name && m.detail_url) })).filter((x) => x.m);
  if (!ready.length || !ready[0].m.rack_url) return null;
  const two = ready.slice(0, 2);
  return {
    lo: ready[0].m.rack_url, hi: ready[0].m.detail_url, alt: (two[1] || two[0]).m.detail_url, scale: p.rack_scale || 1, h: p.rack_h || 226,
    colors: two.map(({ c }) => { const img = c.image || p.images[0] || ''; return { label: c.name, sw: c.hex || '#ccc', img, ar: aspect(img) }; })
  };
}
export function rackItems({ includeDrafts = false } = {}) {
  const extra = Object.fromEntries(all('SELECT id, rack_scale, rack_h FROM products WHERE rack_slot IS NOT NULL').map((r) => [r.id, r]));
  return listProducts({ includeDrafts }).filter((p) => p.rack_slot != null).sort((a, b) => a.rack_slot - b.rack_slot)
    .map((p) => ({ ...p, ...extra[p.id] })).map((p) => ({ p, m: rackModel(p) })).filter((x) => x.m)
    .map(({ p, m }) => ({ ...p, rack3d: m }));
}

// ---------- talking to the 3D service ----------
const serviceUrl = () => String(getSettings().rack3d_service_url || DEFAULT_SERVICE).replace(/\/$/, '');
// auth: 'key' = call as the store's Tripo key (needed to make models from photos);
//       'token' = call as the store's service token (enough for uploaded .glb models, no AI provider needed)
async function svc(method, p, body, auth = 'key') {
  const key = getSecret('TRIPO_API_KEY');
  const token = getSecret('RACK3D_SERVICE_TOKEN');
  if (auth === 'key' && !key) throw new HttpError(400, 'Add your Tripo API key in Keys & integrations first.');
  if (auth === 'token' && !token) throw new HttpError(400, 'Add the 3D service token in Keys & integrations first.');
  let r;
  try {
    r = await fetch(serviceUrl() + p, {
      method, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(90000),
      headers: { 'Content-Type': 'application/json', ...(auth === 'key' ? { 'X-Tripo-Key': key } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) }
    });
  } catch (e) { throw new HttpError(424, `Can't reach the 3D service at ${serviceUrl()} (${e.cause?.code || e.message}).`); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new HttpError(r.status === 401 ? 400 : r.status >= 500 ? 424 : r.status, j.error || `3D service error (${r.status}).`);
  return j;
}
// File links from the service → fetch through the configured service address (works on an internal network too)
async function download(fileUrl, dest) {
  const u = new URL(fileUrl, serviceUrl());
  const r = await fetch(serviceUrl() + u.pathname, { signal: AbortSignal.timeout(120000) });
  if (!r.ok) throw new Error(`download failed (${r.status})`);
  fs.writeFileSync(dest, Buffer.from(await r.arrayBuffer()));
}
// Product image path (/uploads/…, /assets/…), URL or data URL → something the service can read
function forService(src) {
  if (typeof src !== 'string' || !src) return null;
  if (/^(data:|https?:)/.test(src)) return src;
  const f = localPath(src);
  if (!f || !fs.existsSync(f)) throw new HttpError(400, `Photo not found: ${src}`);
  const ext = path.extname(f).slice(1).toLowerCase();
  const type = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[ext] || 'application/octet-stream';
  return `data:${type};base64,${fs.readFileSync(f).toString('base64')}`;
}

function removeLocal(url) {
  if (url && url.startsWith('/uploads/models/')) fs.rmSync(path.join(MODEL_DIR, path.basename(url)), { force: true });
}

let polling = false;
export async function pollModels() {
  if (polling) return;
  polling = true;
  try {
    for (const m of all(`SELECT * FROM product_models WHERE status IN ('queued', 'processing') AND job_id != ''`)) {
      let j;
      try { j = await svc('GET', `/v1/models/${m.job_id}`, null, m.job_auth || 'key'); } catch (e) {
        if (e.status === 404) run(`UPDATE product_models SET status = 'failed', error = ?, updated_at = ? WHERE id = ?`, 'The 3D service no longer has this model. Make it again.', now(), m.id);
        continue;
      }
      if (j.status === 'ready') {
        const base = `${m.product_id}-${slug(m.color)}-${j.id.slice(-8)}-${Date.now().toString(36)}`;
        try {
          await download(j.files.rack, path.join(MODEL_DIR, `${base}-rack.glb`));
          await download(j.files.detail, path.join(MODEL_DIR, `${base}-detail.glb`));
          let preview = '';
          if (j.files.preview) await download(j.files.preview, path.join(MODEL_DIR, `${base}-preview.webp`)).then(() => { preview = `/uploads/models/${base}-preview.webp`; }, () => {});
          if (m.source === 'service') { removeLocal(m.rack_url); removeLocal(m.detail_url); removeLocal(m.preview_url); }
          run(`UPDATE product_models SET status = 'ready', stage = '', progress = 100, error = '', source = 'service', rack_url = ?, detail_url = ?, preview_url = ?, meta = ?, updated_at = ? WHERE id = ?`,
            `/uploads/models/${base}-rack.glb`, `/uploads/models/${base}-detail.glb`, preview, JSON.stringify(j.meta || {}), now(), m.id);
        } catch (e) {
          run(`UPDATE product_models SET status = 'failed', error = ?, updated_at = ? WHERE id = ?`, `Made, but couldn’t download it: ${e.message}`, now(), m.id);
        }
      } else {
        run(`UPDATE product_models SET status = ?, stage = ?, progress = ?, error = ?, updated_at = ? WHERE id = ?`,
          j.status === 'failed' ? 'failed' : j.status, j.stage || '', j.progress || 0, j.error || '', now(), m.id);
      }
    }
  } finally { polling = false; }
}

// ---------- routes ----------
export const rackStore = express.Router();
rackStore.get('/rack', (req, res) => res.json(rackItems()));

export const rackAdmin = express.Router();
rackAdmin.use('/rack', requireAdmin);

const modelOut = (m) => m && { id: m.id, color: m.color, source: m.source, status: m.status, stage: m.stage, progress: m.progress, error: m.error,
  has_files: !!(m.detail_url), rack_url: m.rack_url, detail_url: m.detail_url, preview_url: m.preview_url, meta: J(m.meta, {}), updated_at: m.updated_at };

rackAdmin.get('/rack', (req, res) => {
  const products = listProducts({ includeDrafts: true }).filter((p) => p.status !== 'archived');
  const extra = Object.fromEntries(all('SELECT id, rack_scale, rack_h FROM products').map((r) => [r.id, r]));
  const onRack = rackItems({ includeDrafts: true });
  res.json({
    service_url: serviceUrl(), default_service_url: DEFAULT_SERVICE,
    keys: { tripo: !!getSecret('TRIPO_API_KEY'), token: !!getSecret('RACK3D_SERVICE_TOKEN') },
    rack: onRack.map((p) => ({ id: p.id, name: p.name, status: p.status, image: p.rack3d.colors[0].img, scale: extra[p.id].rack_scale || 1, h: extra[p.id].rack_h || null, colors: p.rack3d.colors.map((c) => c.label) })),
    products: products.map((p) => {
      const ms = modelsFor(p.id);
      return { id: p.id, name: p.name, slug: p.slug, status: p.status, category: p.category, images: p.images, rack_slot: p.rack_slot, scale: extra[p.id].rack_scale || 1,
        on_rack: onRack.some((x) => x.id === p.id),
        colors: p.colors.map((c) => ({ name: c.name, hex: c.hex, image: c.image || p.images[0] || '', model: modelOut(ms.find((m) => m.color === c.name)) })) };
    })
  });
});

rackAdmin.put('/rack/settings', (req, res) => {
  const u = String((req.body || {}).service_url || '').trim().replace(/\/$/, '');
  if (u && !/^https?:\/\/[^\s/]+/.test(u)) throw new HttpError(400, 'Enter the service address, e.g. https://3d.example.com');
  setSetting('rack3d_service_url', u);
  res.json({ service_url: serviceUrl() });
});

rackAdmin.post('/rack/test', wrap(async (req, res) => {
  let health;
  try { health = await (await fetch(serviceUrl() + '/health', { signal: AbortSignal.timeout(10000) })).json(); } catch (e) {
    throw new HttpError(424, `Can't reach the 3D service at ${serviceUrl()}.`);
  }
  if (!getSecret('TRIPO_API_KEY')) {
    await svc('GET', '/v1/models?limit=1', null, 'token'); // checks the service token
    return res.json({ ok: true, message: `Connected to the 3D service (v${health.version}). No Tripo API key: you can upload .glb models; add a key to make models from photos.` });
  }
  const a = await svc('GET', '/v1/account');
  res.json({ ok: true, message: `Connected to the 3D service (v${health.version}). Tripo API credits: ${a.balance ?? '?'}.`, balance: a.balance });
}));

// Save the rack: ordered list of { id, scale }
rackAdmin.put('/rack', (req, res) => {
  const items = Array.isArray((req.body || {}).items) ? req.body.items : null;
  if (!items) throw new HttpError(400, 'items is required.');
  const seen = new Set();
  for (const it of items) {
    const p = get('SELECT * FROM products WHERE id = ?', Number(it.id));
    if (!p || seen.has(p.id)) throw new HttpError(400, 'Unknown or repeated product on the rack.');
    seen.add(p.id);
    if (!rackModel({ ...productOut(p), rack_scale: 1 })) throw new HttpError(400, `“${p.name}” has no finished 3D model yet.`);
  }
  tx(() => {
    run('UPDATE products SET rack_slot = NULL WHERE rack_slot IS NOT NULL');
    items.forEach((it, i) => {
      const scale = Math.max(0.5, Math.min(2, Number(it.scale) || 1));
      const h = it.h ? Math.max(120, Math.min(400, Number(it.h) | 0)) : null;
      run('UPDATE products SET rack_slot = ?, rack_scale = ?, rack_h = COALESCE(?, rack_h), updated_at = ? WHERE id = ?', i, scale, h, now(), Number(it.id));
    });
  });
  res.json({ ok: true, rack: rackItems({ includeDrafts: true }).map((p) => p.id) });
});

function rowFor(pid, color) {
  const p = get('SELECT * FROM products WHERE id = ?', Number(pid));
  if (!p) throw new HttpError(404, 'Product not found.');
  const out = productOut(p);
  const c = out.colors.find((x) => x.name === color) || (!out.colors.length && color === '' ? { name: '' } : null);
  if (!c) throw new HttpError(400, 'That colour is not one of this product’s colours.');
  const m = get('SELECT * FROM product_models WHERE product_id = ? AND color = ?', p.id, c.name);
  if (m && ['queued', 'processing'].includes(m.status) && m.job_id) throw new HttpError(409, 'A model for this colour is already being made.');
  return { p, out, c, m };
}

function recordJob(p, c, m, j, auth) {
  if (m) run(`UPDATE product_models SET status = ?, stage = ?, progress = ?, error = '', job_id = ?, job_auth = ?, updated_at = ? WHERE id = ?`, j.status, j.stage || '', j.progress || 0, j.id, auth, now(), m.id);
  else run(`INSERT INTO product_models (product_id, color, source, status, stage, progress, job_id, job_auth, created_at, updated_at) VALUES (?, ?, 'service', ?, ?, ?, ?, ?, ?, ?)`, p.id, c.name, j.status, j.stage || '', j.progress || 0, j.id, auth, now(), now());
  return get('SELECT * FROM product_models WHERE product_id = ? AND color = ?', p.id, c.name);
}

// Make a model from photos: { product_id, color, views: { front, left?, back?, right? }, quality? }
rackAdmin.post('/rack/models', wrap(async (req, res) => {
  const b = req.body || {};
  const { p, c, m } = rowFor(b.product_id, String(b.color ?? ''));
  const v = b.views || {};
  const images = {};
  for (const k of ['front', 'left', 'back', 'right']) { const s = forService(v[k]); if (s) images[k] = s; }
  if (!images.front) images.front = forService(c.image || productOut(p).images[0]);
  if (!images.front) throw new HttpError(400, 'Add a front photo.');
  const j = await svc('POST', '/v1/models', { images, name: `${p.name}${c.name ? ' — ' + c.name : ''}`, external_id: `product-${p.id}-${slug(c.name)}`, quality: b.quality === 'standard' ? 'standard' : 'detailed' });
  res.json(modelOut(recordJob(p, c, m, j, 'key')));
}));

// Upload a model you already have: { product_id, color, glb: data URL }
rackAdmin.post('/rack/models/import', wrap(async (req, res) => {
  const b = req.body || {};
  if (typeof b.glb !== 'string' || !b.glb.startsWith('data:')) throw new HttpError(400, 'Choose a .glb file.');
  const { p, c, m } = rowFor(b.product_id, String(b.color ?? ''));
  const j = await svc('POST', '/v1/models', { glb: b.glb, name: `${p.name}${c.name ? ' — ' + c.name : ''} (upload)`, external_id: `product-${p.id}-${slug(c.name)}` }, 'token');
  res.json(modelOut(recordJob(p, c, m, j, 'token')));
}));

const modelRow = (id) => { const m = get('SELECT * FROM product_models WHERE id = ?', Number(id)); if (!m) throw new HttpError(404, 'Model not found.'); return m; };

// Turn a finished model round (re-optimised from the original, no credits)
rackAdmin.post('/rack/models/:id/rotate', wrap(async (req, res) => {
  const m = modelRow(req.params.id);
  if (!m.job_id || m.source !== 'service') throw new HttpError(400, 'Only models made by the 3D service can be turned.');
  const deg = Number((req.body || {}).degrees);
  const turned = ((Number(J(m.meta, {}).rotated) || 0) + (Number.isFinite(deg) ? deg : 180)) % 360;
  const j = await svc('POST', `/v1/models/${m.job_id}/reprocess`, { rotate_y: turned }, m.job_auth || 'key');
  run(`UPDATE product_models SET status = ?, stage = 'optimising', progress = ?, error = '', updated_at = ? WHERE id = ?`, j.status, j.progress || 90, now(), m.id);
  res.json(modelOut(get('SELECT * FROM product_models WHERE id = ?', m.id)));
}));

rackAdmin.post('/rack/models/:id/retry', wrap(async (req, res) => {
  const m = modelRow(req.params.id);
  if (m.status !== 'failed' || !m.job_id) throw new HttpError(409, 'Only failed models can be retried.');
  const j = await svc('POST', `/v1/models/${m.job_id}/retry`, null, m.job_auth || 'key');
  run(`UPDATE product_models SET status = ?, stage = ?, progress = 0, error = '', updated_at = ? WHERE id = ?`, j.status, j.stage || '', now(), m.id);
  res.json(modelOut(get('SELECT * FROM product_models WHERE id = ?', m.id)));
}));

rackAdmin.delete('/rack/models/:id', (req, res) => {
  const m = modelRow(req.params.id);
  if (m.source === 'service') { removeLocal(m.rack_url); removeLocal(m.detail_url); removeLocal(m.preview_url); }
  run('DELETE FROM product_models WHERE id = ?', m.id);
  // a product without a usable model can't stay on the rack
  const p = get('SELECT * FROM products WHERE id = ?', m.product_id);
  if (p && p.rack_slot != null && !rackModel({ ...productOut(p), rack_scale: 1 })) run('UPDATE products SET rack_slot = NULL WHERE id = ?', p.id);
  res.json({ ok: true });
});

export function startRack() {
  seedBuiltin();
  setInterval(() => pollModels().catch((e) => console.error('[rack3d]', e.message)), Number(process.env.RACK3D_POLL_MS || 5000)).unref();
}
