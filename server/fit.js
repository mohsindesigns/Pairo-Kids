// "Find their size" (measurements → size → what's in stock) and AI virtual try-on (OpenAI image edit).
// Children's photos are never written to disk or the database: they're moderated, sent to OpenAI, and discarded.
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db, all, get, run, now, getSettings, setSetting, DATA_DIR } from './db.js';
import { requireAdmin } from './auth.js';
import { getSecret } from './secrets.js';
import { HttpError } from './errors.js';
import { listProducts } from './shop.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

db.exec(`
CREATE TABLE IF NOT EXISTS tryon_usage (day TEXT NOT NULL, visitor TEXT NOT NULL, count INTEGER DEFAULT 0, PRIMARY KEY (day, visitor));
CREATE TABLE IF NOT EXISTS tryon_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT, product_id INTEGER, variant_id INTEGER,
  status TEXT, model TEXT, ms INTEGER, error TEXT DEFAULT ''
);`);

// ---------------- size chart ----------------
// Typical ranges; the shop owner edits them in Back office → Fit & try-on to match their own patterns.
export const DEFAULT_CHART = [
  { size: '0-3M', h: [50, 62], w: [3, 6], waist: [40, 44] },
  { size: '3-6M', h: [62, 68], w: [6, 8], waist: [43, 46] },
  { size: '6-12M', h: [68, 80], w: [8, 10], waist: [45, 48] },
  { size: '12-18M', h: [80, 86], w: [10, 12], waist: [47, 49] },
  { size: '18-24M', h: [86, 92], w: [12, 13], waist: [48, 50] },
  { size: '2Y', h: [92, 98], w: [13, 15], waist: [49, 51] },
  { size: '3Y', h: [98, 104], w: [15, 17], waist: [50, 52] },
  { size: '4Y', h: [104, 110], w: [17, 19], waist: [51, 53] },
  { size: '5Y', h: [110, 116], w: [19, 21], waist: [52, 54] }
];
export function getChart() {
  try { const c = JSON.parse(getSettings().size_chart || 'null'); if (Array.isArray(c) && c.length) return c; } catch {}
  return DEFAULT_CHART;
}

const LABEL = { h: 'height', w: 'weight', waist: 'waist' };
const UNIT = { h: 'cm', w: 'kg', waist: 'cm' };

// index of the size a single measurement points to (on a boundary → the bigger size)
function indexFor(chart, key, v) {
  if (!(v > 0)) return null;
  if (v < chart[0][key][0]) return { i: 0, under: true };
  for (let i = 0; i < chart.length; i++) if (v < chart[i][key][1]) return { i };
  return { i: chart.length - 1, over: v > chart[chart.length - 1][key][1] };
}

export function recommend({ height_cm, weight_kg, waist_cm }) {
  const chart = getChart();
  const m = { h: Number(height_cm) || 0, w: Number(weight_kg) || 0, waist: Number(waist_cm) || 0 };
  if (!(m.h > 0) && !(m.w > 0)) throw new HttpError(400, 'Please enter at least height or weight.');
  if (m.h && (m.h < 35 || m.h > 140)) throw new HttpError(400, 'Height looks off — please check it (in centimetres, or switch units).');
  if (m.w && (m.w < 1.5 || m.w > 40)) throw new HttpError(400, 'Weight looks off — please check it (in kilograms, or switch units).');
  if (m.waist && (m.waist < 25 || m.waist > 80)) throw new HttpError(400, 'Waist looks off — please check it (in centimetres, or switch units).');
  const picks = [];
  for (const k of ['h', 'w', 'waist']) { const r = indexFor(chart, k, m[k]); if (r) picks.push({ k, ...r }); }
  // The largest size any measurement needs wins: a little big still fits, too small never does.
  const idx = Math.max(...picks.map((p) => p.i));
  const row = chart[idx];
  const driver = picks.find((p) => p.i === idx);
  const reasons = picks.map((p) => `${LABEL[p.k]} ${m[p.k]} ${UNIT[p.k]} → ${chart[p.i].size}${p.under ? ' (our smallest size)' : ''}${p.over ? ' (above our largest size)' : ''}`);
  const top = row[driver.k][1], span = top - row[driver.k][0];
  const nearTop = m[driver.k] >= top - span * 0.25;
  const up = chart[idx + 1] ? chart[idx + 1].size : null;
  const outgrown = picks.some((p) => p.over);
  return {
    size: row.size, size_up: up, size_up_advised: !!(up && nearTop), outgrown, reasons, driver: LABEL[driver.k],
    tip: outgrown ? `Your child is above our largest size (${row.size}), so it may be snug.`
      : nearTop && up ? `They're near the top of ${row.size} — ${up} gives room to grow.`
      : `${row.size} should fit comfortably now.`
  };
}

function available(size) {
  return listProducts({}).map((p) => {
    const vs = p.variants.filter((v) => v.size === size && v.stock > 0);
    if (!vs.length) return null;
    return { ...p, fit_size: size, fit_colors: vs.map((v) => ({ variant_id: v.id, color: v.color, hex: v.color_hex, image: v.image, stock: v.stock, price: v.price })) };
  }).filter(Boolean);
}

// ---------------- try-on settings ----------------
// 2.5/2.6 models read input images at high fidelity, honour masks and accept the photo's exact size — what try-on needs.
// gpt-image-1-mini is cheapest but re-imagines the whole picture (low input fidelity only), so it's kept as a fallback.
export const TRYON_MODELS = ['gpt-image-2.5-sunburst', 'gpt-image-2.6-sunburst', 'gpt-image-2.5-flare', 'gpt-image-2.6-flare', 'gpt-image-1.5', 'gpt-image-1-mini'];
const DEFAULTS = { tryon_enabled: '0', tryon_model: 'gpt-image-2.5-sunburst', tryon_quality: 'high', tryon_per_visitor: '5', tryon_daily_cap: '100' };
const precise = (m) => /^gpt-image-2(\.\d)?/.test(m) || m === 'chatgpt-image-latest';
export function tryonSettings() {
  const s = getSettings();
  const o = {};
  for (const [k, v] of Object.entries(DEFAULTS)) o[k] = s[k] ?? v;
  return o;
}
const tryonReady = () => tryonSettings().tryon_enabled === '1' && !!getSecret('OPENAI_API_KEY');
const day = () => new Date().toISOString().slice(0, 10);
const hash = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');

// Map a product image URL to a file on disk (public assets or back-office uploads) without leaving those folders.
function garmentFile(url) {
  if (!url) return null;
  const clean = decodeURIComponent(String(url).split('?')[0]);
  const bases = clean.startsWith('/uploads/')
    ? [[path.join(DATA_DIR, 'uploads'), path.basename(clean)]]
    : [[path.join(ROOT, 'public'), clean], [path.join(ROOT, 'dist'), clean]];
  for (const [base, rel] of bases) {
    const f = path.normalize(path.join(base, rel));
    if (f.startsWith(path.normalize(base) + path.sep) && fs.existsSync(f)) return f;
  }
  return null;
}
const MIME = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };

async function openai(pathname, init) {
  const res = await fetch((process.env.OPENAI_API_BASE || 'https://api.openai.com') + '/v1' + pathname, {
    ...init, headers: { Authorization: 'Bearer ' + getSecret('OPENAI_API_KEY'), ...(init.headers || {}) },
    signal: AbortSignal.timeout(150000)
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

async function moderate(dataUrl) {
  const r = await openai('/moderations', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'omni-moderation-latest', input: [{ type: 'image_url', image_url: { url: dataUrl } }] })
  });
  if (!r.ok) throw new HttpError(424, 'Could not check the photo right now. Please try again.');
  const res = r.data.results && r.data.results[0];
  return res ? !!res.flagged : false;
}

// ---------------- public routes ----------------
export const fitStore = express.Router();

fitStore.get('/fit/chart', (req, res) => res.json(getChart()));

fitStore.post('/fit/size', (req, res) => {
  const rec = recommend(req.body || {});
  res.json({ ...rec, products: available(rec.size), products_size_up: rec.size_up_advised ? available(rec.size_up) : [] });
});

fitStore.get('/tryon/status', (req, res) => res.json({ enabled: tryonReady(), per_visitor: Number(tryonSettings().tryon_per_visitor) }));

fitStore.post('/tryon', async (req, res, next) => {
  const t0 = Date.now();
  const s = tryonSettings();
  const b = req.body || {};
  let variant = null;
  const log = (status, error = '') => run('INSERT INTO tryon_log (created_at, product_id, variant_id, status, model, ms, error) VALUES (?, ?, ?, ?, ?, ?, ?)',
    now(), variant ? variant.product_id : null, variant ? variant.id : null, status, s.tryon_model, Date.now() - t0, String(error).slice(0, 300));
  try {
    if (!tryonReady()) throw new HttpError(503, 'AI try-on is switched off right now. Please try again later.');
    if (b.consent !== true) throw new HttpError(400, 'Please confirm you are the parent or guardian and agree to the photo being processed.');
    const m = String(b.photo || '').match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
    if (!m) throw new HttpError(400, 'Please upload a JPG, PNG or WebP photo.');
    const photo = Buffer.from(m[2], 'base64');
    if (photo.length > 6 * 1024 * 1024) throw new HttpError(413, 'That photo is too large — please use one under 6 MB.');

    variant = get(`SELECT v.*, p.name AS pname, p.images, p.status AS pstatus FROM variants v JOIN products p ON p.id = v.product_id WHERE v.id = ?`, Number(b.variantId));
    if (!variant || variant.pstatus !== 'active') throw new HttpError(404, 'That product is not available.');
    const gFile = garmentFile(variant.image || JSON.parse(variant.images || '[]')[0]);
    if (!gFile) throw new HttpError(500, 'The product photo is missing.');

    // cost & abuse limits
    const visitor = hash((b.visitor || '') + '|' + (req.ip || '')).slice(0, 32);
    const used = get('SELECT count FROM tryon_usage WHERE day = ? AND visitor = ?', day(), visitor);
    if (used && used.count >= Number(s.tryon_per_visitor)) throw new HttpError(429, `You've used today's ${s.tryon_per_visitor} AI try-ons. Come back tomorrow.`);
    const total = get(`SELECT COUNT(*) AS n FROM tryon_log WHERE status = 'ok' AND substr(created_at, 1, 10) = ?`, day()).n;
    if (total >= Number(s.tryon_daily_cap)) throw new HttpError(429, 'AI try-on has reached today’s limit — please try again tomorrow.');

    // optional garment-area mask (transparent = may change) and the photo's exact size, both made in the browser
    let maskBuf = null;
    if (b.mask) {
      const mm = String(b.mask).match(/^data:image\/png;base64,([A-Za-z0-9+/=]+)$/);
      if (!mm) throw new HttpError(400, 'Invalid mask.');
      maskBuf = Buffer.from(mm[1], 'base64');
      if (maskBuf.length > 4 * 1024 * 1024) throw new HttpError(413, 'Mask too large.');
    }
    const sz = String(b.size || '').match(/^(\d{3,4})x(\d{3,4})$/);
    const W = sz ? +sz[1] : 0, H = sz ? +sz[2] : 0;
    const exact = sz && W % 16 === 0 && H % 16 === 0 && W <= 2048 && H <= 2048 && W / H <= 3 && H / W <= 3;

    if (await moderate(b.photo)) { log('blocked', 'moderation'); return res.status(422).json({ error: 'This photo can’t be used. Please choose a clear, everyday photo of your child, fully clothed.' }); }

    const isPrecise = precise(s.tryon_model);
    const fd = new FormData();
    fd.append('model', s.tryon_model);
    fd.append('prompt', [
      'Virtual try-on for a children\'s clothing shop. This is a precise local edit, not a new picture.',
      `Image 1 is a photo of a child, uploaded by their parent or guardian. Image 2 is a product photo of a garment: ${variant.pname}${variant.color ? ' in ' + variant.color : ''}.`,
      maskBuf ? 'The mask marks the child\'s clothing area. Change only that area: dress the child in exactly this garment there. Leave every pixel outside the mask untouched.' : '',
      'The garment replaces what the child wears in that part of the outfit (a tee, shirt, sweatshirt or hoodie replaces their top; a jacket or coat is worn as the outer layer; a vest goes over their top).',
      'It must look really worn by this child: sized for their body, natural folds and drape, sleeves following their arms, correct hem length, matching the photo\'s light, shadows and camera angle — never flat or pasted on. Match the garment\'s colour, pattern, fabric, logo placement and details exactly; do not add any other clothing or accessories.',
      'Hands inside the mask must be natural, complete child hands in the same position and pose as in image 1 — five fingers, correct size, no extra or merged fingers — with the new cuff ending cleanly at the wrist.',
      'Keep the child\'s face, hair, skin, body shape, pose and expression, their trousers and shoes, and the background exactly the same. Family-friendly catalogue photo; the child is fully clothed.'
    ].filter(Boolean).join(' '));
    fd.append('image[]', new Blob([photo], { type: m[1] }), 'child.' + m[1].split('/')[1]);
    fd.append('image[]', new Blob([fs.readFileSync(gFile)], { type: MIME[path.extname(gFile).toLowerCase()] || 'image/png' }), 'garment' + path.extname(gFile));
    if (maskBuf) fd.append('mask', new Blob([maskBuf], { type: 'image/png' }), 'mask.png');
    if (s.tryon_model === 'gpt-image-1.5') fd.append('input_fidelity', 'high');
    fd.append('size', exact && isPrecise ? `${W}x${H}` : !exact ? '1024x1536' : W > H * 1.15 ? '1536x1024' : H > W * 1.15 ? '1024x1536' : '1024x1024');
    fd.append('quality', s.tryon_quality);
    fd.append('n', '1');
    fd.append('output_format', 'jpeg');
    fd.append('output_compression', '85');
    fd.append('safety_identifier', visitor);

    const r = await openai('/images/edits', { method: 'POST', body: fd });
    if (!r.ok) {
      const err = r.data.error || {};
      const msg = err.message || 'HTTP ' + r.status;
      const blocked = /safety|moderation|policy|rejected/i.test(msg + ' ' + (err.code || ''));
      log(blocked ? 'blocked' : 'error', msg);
      if (blocked) return res.status(422).json({ error: 'The AI couldn’t create a try-on from this photo. Try a different, well-lit photo — or try a different photo.' });
      if (r.status === 401 || r.status === 403) return res.status(503).json({ error: 'AI try-on isn’t available right now. Please try again later.' });
      return res.status(424).json({ error: 'The try-on service is busy — please try again in a moment.' });
    }
    const b64 = r.data.data && r.data.data[0] && r.data.data[0].b64_json;
    if (!b64) { log('error', 'empty response'); return res.status(424).json({ error: 'No image came back — please try again.' }); }

    run('INSERT INTO tryon_usage (day, visitor, count) VALUES (?, ?, 1) ON CONFLICT(day, visitor) DO UPDATE SET count = count + 1', day(), visitor);
    log('ok');
    res.json({ image: 'data:image/jpeg;base64,' + b64, remaining: Math.max(0, Number(s.tryon_per_visitor) - ((used ? used.count : 0) + 1)) });
  } catch (e) {
    if (e.name === 'TimeoutError' || e.name === 'AbortError') { log('error', 'timeout'); return next(new HttpError(424, 'The try-on took too long — please try again.')); }
    // count real failures only (not "switched off" or a missing product photo the owner must fix)
    if (!(e instanceof HttpError) || (e.status >= 500 && e.status !== 503)) log('error', e.message);
    next(e);
  }
});

// Parents can flag a bad result (OpenAI child-safety guidance asks for a visible reporting route)
fitStore.post('/tryon/report', (req, res) => {
  const reason = String((req.body && req.body.reason) || '').slice(0, 500);
  run('INSERT INTO tryon_log (created_at, status, model, ms, error) VALUES (?, ?, ?, 0, ?)', now(), 'reported', tryonSettings().tryon_model, reason || 'no reason given');
  res.json({ ok: true });
});

// ---------------- back office ----------------
export const fitAdmin = express.Router();
fitAdmin.use(requireAdmin);

fitAdmin.get('/fit', (req, res) => {
  const since = new Date(Date.now() - 13 * 864e5).toISOString().slice(0, 10);
  const days = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10);
    const row = get(`SELECT SUM(status = 'ok') AS ok, SUM(status = 'blocked') AS blocked, SUM(status = 'error') AS error FROM tryon_log WHERE substr(created_at, 1, 10) = ?`, d);
    days.push({ date: d, ok: row.ok || 0, blocked: row.blocked || 0, error: row.error || 0 });
  }
  res.json({
    settings: tryonSettings(), models: TRYON_MODELS, key: !!getSecret('OPENAI_API_KEY'), chart: getChart(), default_chart: DEFAULT_CHART, days,
    top: all(`SELECT p.name, COUNT(*) AS n FROM tryon_log l JOIN products p ON p.id = l.product_id WHERE l.status = 'ok' AND substr(l.created_at, 1, 10) >= ? GROUP BY p.name ORDER BY n DESC LIMIT 5`, since),
    issues: all(`SELECT created_at, status, error FROM tryon_log WHERE status != 'ok' ORDER BY id DESC LIMIT 10`)
  });
});

fitAdmin.put('/fit/settings', (req, res) => {
  const b = req.body || {};
  if (b.tryon_model !== undefined && !/^[a-z0-9.\-]{3,60}$/i.test(b.tryon_model)) throw new HttpError(400, 'Invalid model name.');
  if (b.tryon_quality !== undefined && !['low', 'medium', 'high', 'auto'].includes(b.tryon_quality)) throw new HttpError(400, 'Invalid quality.');
  for (const k of ['tryon_per_visitor', 'tryon_daily_cap']) if (b[k] !== undefined && !(Number(b[k]) >= 0)) throw new HttpError(400, 'Limits must be 0 or more.');
  for (const k of Object.keys(DEFAULTS)) if (b[k] !== undefined) setSetting(k, String(b[k]));
  res.json(tryonSettings());
});

fitAdmin.put('/fit/chart', (req, res) => {
  const rows = (req.body && req.body.chart) || [];
  const num = (x) => Math.round(Number(x) * 10) / 10;
  const clean = rows.filter((r) => String(r.size || '').trim()).map((r) => ({
    size: String(r.size).trim(), h: [num(r.h[0]), num(r.h[1])], w: [num(r.w[0]), num(r.w[1])], waist: [num(r.waist[0]), num(r.waist[1])]
  }));
  if (!clean.length) throw new HttpError(400, 'The chart needs at least one size.');
  for (const r of clean) for (const k of ['h', 'w', 'waist']) if (!(r[k][0] > 0) || !(r[k][1] > r[k][0])) throw new HttpError(400, `Check the ${LABEL[k]} range for ${r.size}: “to” must be bigger than “from”.`);
  setSetting('size_chart', JSON.stringify(clean));
  res.json(getChart());
});

fitAdmin.post('/fit/test-key', async (req, res, next) => {
  try {
    if (!getSecret('OPENAI_API_KEY')) throw new HttpError(400, 'No OpenAI key saved yet.');
    const model = tryonSettings().tryon_model;
    const r = await openai('/models/' + encodeURIComponent(model), { method: 'GET' });
    if (r.status === 401) throw new HttpError(400, 'OpenAI rejected the key.');
    if (!r.ok) throw new HttpError(400, `The key works, but “${model}” isn’t available to your OpenAI account (${(r.data.error && r.data.error.message) || r.status}). Your organisation may need verifying in the OpenAI dashboard.`);
    res.json({ ok: true, message: `Connected — ${model} is available.` });
  } catch (e) { next(e); }
});
