// OFFCUT 3D service — product photos in, web-ready 3D garment models out.
// Each client calls it with its own Tripo key (X-Tripo-Key); optional service tokens gate who may use it.
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { get, all, run, now, loadJob, updateJob, seal, ownerOf, newId, FILES_DIR } from './db.js';
import { enqueue, load, publicJob, resumeAll, cleanup, workDir, fileDir } from './jobs.js';
import * as tripo from './tripo.js';
import { BadInput, readInput, toPng, isGlb, assertPublicUrl } from './inputs.js';

const VERSION = '1.0.0';
const TOKENS = String(process.env.SERVICE_TOKENS || '').split(',').map((s) => s.trim()).filter(Boolean);
const MAX_ACTIVE = Number(process.env.MAX_ACTIVE_PER_CLIENT || 10);
const VIEWS = ['front', 'left', 'back', 'right'];

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const baseUrl = (req) => (process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true);
app.use((req, res, next) => {
  res.set({ 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, X-Tripo-Key, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS', 'Access-Control-Max-Age': '86400' });
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.get('/health', (req, res) => res.json({ ok: true, version: VERSION, queue: load() }));
app.use('/files', express.static(FILES_DIR, {
  index: false, dotfiles: 'deny', immutable: true, maxAge: '365d',
  setHeaders: (res, p) => { if (p.endsWith('.glb')) res.type('model/gltf-binary'); }
}));

// --- auth
// Service token from Authorization: Bearer <token> ('' when none was sent)
function access(req) {
  const m = /^Bearer\s+(.+)$/i.exec(req.get('authorization') || '');
  const token = m ? m[1].trim() : '';
  if (TOKENS.length && !TOKENS.includes(token)) throw new HttpError(401, 'Missing or wrong service token (Authorization: Bearer <token>).');
  return token;
}
// Who is calling: their Tripo key if they sent one, else their service token (enough to upload and optimise
// their own .glb models without any AI provider). needKey = this call uses Tripo.
function client(req, { needKey = false } = {}) {
  const token = access(req);
  const key = String(req.get('x-tripo-key') || '').trim();
  if (key.length >= 8) return { key, owner: ownerOf(key) };
  if (needKey || !token) throw new HttpError(401, 'Send your Tripo API key in the X-Tripo-Key header.');
  return { key: '', owner: ownerOf('token:' + token) };
}
function ownJob(req, owner) {
  const j = loadJob(String(req.params.id));
  if (!j || j.owner !== owner) throw new HttpError(404, 'Model not found.');
  return j;
}

const v1 = express.Router();
v1.use(express.json({ limit: '120mb' })); // a 70MB .glb is ~95MB as a base64 data URL

v1.get('/', (req, res) => res.json({
  service: 'offcut-3d', version: VERSION,
  auth: { 'X-Tripo-Key': 'your Tripo API key — needed to make models from photos; uploading your own .glb works without it', ...(TOKENS.length ? { Authorization: 'Bearer <service token> (required)' } : {}) },
  endpoints: {
    'POST /v1/models': 'Create a model. Body: { images: { front, left?, back?, right? } | [front, …] | front, name?, external_id?, quality?: "detailed"|"standard", model_version?, rotate_y?, callback_url? } — images are data URLs or public URLs. Or { glb: <.glb data URL or URL> } to optimise a model you already have (no AI credits).',
    'GET /v1/models': 'List your models (?status=, ?external_id=, ?limit=).',
    'GET /v1/models/:id': 'Status, progress and file links.',
    'POST /v1/models/:id/retry': 'Run a failed model again.',
    'POST /v1/models/:id/reprocess': 'Re-optimise a finished model, e.g. { rotate_y: 180 } to turn it round. No AI credits used.',
    'DELETE /v1/models/:id': 'Delete a model and its files.',
    'GET /v1/account': 'Your Tripo credit balance (also checks the key).'
  },
  files: { rack: 'light GLB (~20k triangles, 512px textures)', detail: 'close-up GLB (~50k triangles, 1024px textures)', preview: 'render image', source: 'original AI output' }
}));

v1.get('/account', wrap(async (req, res) => {
  const { key } = client(req, { needKey: true });
  const b = await tripo.balance(key);
  res.json({ ok: true, provider: 'tripo', balance: b.balance ?? null, frozen: b.frozen ?? null });
}));

const parseRotate = (v) => {
  if (v == null || v === '' || v === 'auto') return 'auto';
  const n = Number(v);
  if (!Number.isFinite(n)) throw new BadInput('rotate_y must be "auto" or a number of degrees.');
  return ((n % 360) + 360) % 360;
};

v1.post('/models', wrap(async (req, res) => {
  const { key, owner } = client(req);
  const b = req.body || {};
  const busy = get(`SELECT COUNT(*) n FROM jobs WHERE owner = ? AND status IN ('queued', 'processing')`, owner).n;
  if (busy >= MAX_ACTIVE) throw new HttpError(429, `You already have ${busy} models in progress. Wait for some to finish.`);

  const opts = { rotate_y: parseRotate(b.rotate_y) };
  if (b.quality) opts.quality = b.quality === 'standard' ? 'standard' : 'detailed';
  if (b.model_version) {
    if (!tripo.TRIPO_MODELS.includes(b.model_version)) throw new BadInput(`model_version must be one of: ${tripo.TRIPO_MODELS.join(', ')}.`);
    opts.model = b.model_version;
  }
  if (b.face_limit) opts.face_limit = Math.max(5000, Math.min(2000000, Number(b.face_limit) | 0));
  if (b.callback_url) await assertPublicUrl(String(b.callback_url));

  const id = newId();
  const staged = {};
  let kind = 'generate', views = [];
  if (b.glb) {
    kind = 'import';
    const glb = await readInput(b.glb, 150 * 1048576, 'glb');
    if (!isGlb(glb)) throw new BadInput('glb must be a binary glTF (.glb) file.');
    staged['source.glb'] = glb;
  } else {
    let imgs = b.images;
    if (typeof imgs === 'string') imgs = { front: imgs };
    else if (Array.isArray(imgs)) imgs = Object.fromEntries(imgs.slice(0, 4).map((s, i) => [VIEWS[i], s]).filter(([, s]) => s));
    if (!imgs || typeof imgs !== 'object' || !imgs.front) throw new BadInput('Send at least a front image: { images: { front: "<data URL or URL>" } }.');
    views = VIEWS.filter((v) => imgs[v]);
    if (!key) throw new HttpError(401, 'Making a model from photos uses Tripo: send your Tripo API key in the X-Tripo-Key header. (Uploading your own .glb works without one.)');
    for (const v of views) staged[`${v}.png`] = await toPng(await readInput(imgs[v], 20 * 1048576, `${v} image`), `${v} image`);
  }

  const dir = workDir(id);
  fs.mkdirSync(dir, { recursive: true });
  for (const [f, buf] of Object.entries(staged)) fs.writeFileSync(path.join(dir, f), buf);
  run(`INSERT INTO jobs (id, owner, kind, status, name, external_id, opts, views, key_enc, callback_url, created_at, updated_at)
       VALUES (?, ?, ?, 'queued', ?, ?, ?, ?, ?, ?, ?, ?)`,
    id, owner, kind, String(b.name || '').slice(0, 120), String(b.external_id || '').slice(0, 120), JSON.stringify(opts), JSON.stringify(views),
    kind === 'generate' ? seal(key) : '', String(b.callback_url || ''), now(), now());
  enqueue(id);
  res.status(202).location(`/v1/models/${id}`).json(publicJob(loadJob(id), baseUrl(req)));
}));

v1.get('/models', wrap(async (req, res) => {
  const { owner } = client(req);
  const where = ['owner = ?'], args = [owner];
  if (req.query.status) { where.push('status = ?'); args.push(String(req.query.status)); }
  if (req.query.external_id) { where.push('external_id = ?'); args.push(String(req.query.external_id)); }
  const limit = Math.max(1, Math.min(200, Number(req.query.limit) || 50));
  const rows = all(`SELECT id FROM jobs WHERE ${where.join(' AND ')} ORDER BY created_at DESC LIMIT ${limit}`, ...args);
  res.json({ models: rows.map((r) => publicJob(loadJob(r.id), baseUrl(req))) });
}));

v1.get('/models/:id', wrap(async (req, res) => {
  const { owner } = client(req);
  res.json(publicJob(ownJob(req, owner), baseUrl(req)));
}));

v1.post('/models/:id/retry', wrap(async (req, res) => {
  const { key, owner } = client(req);
  const j = ownJob(req, owner);
  if (j.status !== 'failed') throw new HttpError(409, 'Only failed models can be retried.');
  const hasInputs = j.kind === 'import' || fs.existsSync(path.join(fileDir(j.id), 'source.glb')) || fs.existsSync(path.join(workDir(j.id), 'source.glb'))
    || j.views.every((v) => fs.existsSync(path.join(workDir(j.id), `${v}.png`)));
  if (!hasInputs) throw new HttpError(410, 'The photos for this model are gone. Create a new model instead.');
  if (j.kind === 'generate' && !key && !fs.existsSync(path.join(fileDir(j.id), 'source.glb')) && !fs.existsSync(path.join(workDir(j.id), 'source.glb'))) throw new HttpError(401, 'Retrying this model uses Tripo: send your Tripo API key in the X-Tripo-Key header.');
  updateJob(j.id, { status: 'queued', error: '', progress: 0, key_enc: j.kind === 'generate' ? seal(key) : '', finished_at: null });
  enqueue(j.id);
  res.status(202).json(publicJob(loadJob(j.id), baseUrl(req)));
}));

v1.post('/models/:id/reprocess', wrap(async (req, res) => {
  const { owner } = client(req);
  const j = ownJob(req, owner);
  if (j.status !== 'ready') throw new HttpError(409, 'Only finished models can be reprocessed.');
  if (!fs.existsSync(path.join(fileDir(j.id), 'source.glb'))) throw new HttpError(410, 'The original model file is gone.');
  updateJob(j.id, { status: 'queued', progress: 90, opts: { ...j.opts, rotate_y: parseRotate((req.body || {}).rotate_y) }, finished_at: null });
  enqueue(j.id);
  res.status(202).json(publicJob(loadJob(j.id), baseUrl(req)));
}));

v1.delete('/models/:id', wrap(async (req, res) => {
  const { owner } = client(req);
  const j = ownJob(req, owner);
  if (j.status === 'processing') throw new HttpError(409, 'This model is being made right now. Delete it when it finishes.');
  fs.rmSync(fileDir(j.id), { recursive: true, force: true });
  fs.rmSync(workDir(j.id), { recursive: true, force: true });
  run('DELETE FROM jobs WHERE id = ?', j.id);
  res.json({ ok: true });
}));

app.use('/v1', v1);
app.use((req, res) => res.status(404).json({ error: 'Not found. See GET /v1 for the API.' }));
app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Request too large.' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Body must be JSON.' });
  if (err instanceof tripo.TripoError) return res.status(err.status === 401 || err.status === 403 ? 401 : 424).json({ error: err.message }); // 424: Cloudflare hides 502 bodies
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? 'Something went wrong.' : err.message });
});

const portArg = process.argv.indexOf('--port');
const PORT = Number(portArg > 0 ? process.argv[portArg + 1] : process.env.PORT || 4000);
app.listen(PORT, () => {
  console.log(`[3d] listening on :${PORT}${TOKENS.length ? ` (${TOKENS.length} service token${TOKENS.length > 1 ? 's' : ''})` : ' (open: no SERVICE_TOKENS set)'}`);
  resumeAll();
  cleanup();
  setInterval(cleanup, 6 * 3600000).unref();
});
