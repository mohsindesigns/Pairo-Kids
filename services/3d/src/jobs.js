// Job runner: photos → Tripo → download → optimise → files. Runs in-process with a small concurrency limit
// and survives restarts (queued/processing jobs are picked up again on boot).
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { all, run, loadJob, updateJob, unseal, now, WORK_DIR, FILES_DIR } from './db.js';
import * as tripo from './tripo.js';
import { optimise } from './optimize.js';
import { readInput, assertPublicUrl } from './inputs.js';

const CONCURRENCY = Math.max(1, Number(process.env.CONCURRENCY || 2));
const POLL_MS = Number(process.env.POLL_MS || 4000);
const TIMEOUT_MS = Number(process.env.GENERATION_TIMEOUT_MIN || 20) * 60000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const active = new Set();
const queue = [];
export const load = () => ({ running: active.size, waiting: queue.length, concurrency: CONCURRENCY });
export function enqueue(id) {
  if (active.has(id) || queue.includes(id)) return;
  queue.push(id);
  pump();
}
function pump() {
  while (active.size < CONCURRENCY && queue.length) {
    const id = queue.shift();
    active.add(id);
    work(id).catch((e) => console.error('[job]', id, e)).finally(() => { active.delete(id); pump(); });
  }
}

export const workDir = (id) => path.join(WORK_DIR, id);
export const fileDir = (id) => path.join(FILES_DIR, id);

async function pollTripo(id, key, task) {
  const t0 = Date.now();
  let netErrors = 0;
  for (;;) {
    let t;
    try { t = await tripo.getTask(key, task); netErrors = 0; } catch (e) {
      if (e.status && e.status !== 429 && e.status < 500) throw e;
      if (++netErrors > 8) throw e;
      await sleep(POLL_MS * 2);
      continue;
    }
    if (t.status === 'success') return t;
    if (['failed', 'cancelled', 'banned', 'expired', 'unknown'].includes(t.status)) {
      const err = new Error(t.error_message ? `Tripo could not make this model: ${t.error_message}` : `Tripo could not make this model (${t.status}).`);
      err.tripoFailed = true;
      throw err;
    }
    updateJob(id, { stage: 'generating', progress: 6 + Math.round((Number(t.progress) || 0) * 0.78) });
    if (Date.now() - t0 > TIMEOUT_MS) throw new Error('Tripo took too long to make this model. Try again.');
    await sleep(POLL_MS);
  }
}

async function work(id) {
  let job = loadJob(id);
  if (!job || job.status === 'ready' || job.status === 'failed') return;
  const wdir = workDir(id), fdir = fileDir(id);
  fs.mkdirSync(fdir, { recursive: true });
  const kept = path.join(fdir, 'source.glb');
  const staged = path.join(wdir, 'source.glb');
  try {
    updateJob(id, { status: 'processing', error: '' });
    let source, preview = null;
    if (fs.existsSync(kept)) source = fs.readFileSync(kept);          // reprocess / retry after generation
    else if (fs.existsSync(staged)) source = fs.readFileSync(staged);  // import, or generated before a restart
    else {
      const key = unseal(job.key_enc);
      if (!key) throw new Error('The job lost its API key (the service restarted). Retry it with your key.');
      let task = job.tripo_task;
      if (!task) {
        updateJob(id, { stage: 'uploading', progress: 2 });
        const tokens = {};
        for (const v of job.views) tokens[v] = await tripo.uploadImage(key, fs.readFileSync(path.join(wdir, `${v}.png`)), `${v}.png`);
        updateJob(id, { progress: 5 });
        task = await tripo.createTask(key, tokens, job.opts);
        updateJob(id, { tripo_task: task, stage: 'generating', progress: 6 });
      }
      const t = await pollTripo(id, key, task);
      const out = t.output || {};
      const url = out.pbr_model_url || out.model_url || out.pbr_model || out.model;
      if (!url) throw new Error('Tripo finished but returned no model file.');
      updateJob(id, { stage: 'downloading', progress: 86, meta: { ...job.meta, credits: t.credits_consumed ?? null, tripo_model: job.opts.model || tripo.TRIPO_MODELS[0] } });
      source = await readInput(url, 400 * 1048576, 'Tripo model'); // links expire after 5 minutes: fetch now
      fs.mkdirSync(wdir, { recursive: true });
      fs.writeFileSync(staged, source);
      const img = out.rendered_image_url || out.rendered_image;
      if (img) preview = await readInput(img, 20 * 1048576, 'preview').catch(() => null);
    }

    updateJob(id, { stage: 'optimising', progress: 92 });
    job = loadJob(id);
    const r = await optimise(source, { rotateY: job.opts.rotate_y ?? 'auto' });
    fs.writeFileSync(path.join(fdir, 'rack.glb'), r.rack);
    fs.writeFileSync(path.join(fdir, 'detail.glb'), r.detail);
    if (!fs.existsSync(kept)) fs.writeFileSync(kept, source);
    if (preview) await sharp(preview).resize(800, 800, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toFile(path.join(fdir, 'preview.webp')).catch(() => {});
    const files = { rack: `/files/${id}/rack.glb`, detail: `/files/${id}/detail.glb`, source: `/files/${id}/source.glb` };
    if (fs.existsSync(path.join(fdir, 'preview.webp'))) files.preview = `/files/${id}/preview.webp`;
    updateJob(id, { status: 'ready', stage: '', progress: 100, error: '', files, meta: { ...job.meta, ...r.meta }, key_enc: '', finished_at: now() });
    fs.rmSync(wdir, { recursive: true, force: true });
  } catch (e) {
    const patch = { status: 'failed', stage: '', error: String(e.message || e).slice(0, 500), key_enc: '', finished_at: now() };
    if (e.tripoFailed) patch.tripo_task = ''; // a retry has to start a new generation
    updateJob(id, patch);
  }
  notify(id);
}

// Public shape of a job. base = absolute origin for file links.
export function publicJob(j, base = '') {
  const files = {};
  for (const [k, v] of Object.entries(j.files || {})) files[k] = base + v;
  return {
    id: j.id, kind: j.kind, status: j.status, stage: j.stage || null, progress: j.progress, error: j.error || null,
    name: j.name, external_id: j.external_id || null, views: j.views, options: j.opts, files, meta: j.meta,
    created_at: j.created_at, updated_at: j.updated_at, finished_at: j.finished_at || null
  };
}

async function notify(id) {
  const j = loadJob(id);
  if (!j || !j.callback_url) return;
  try {
    await assertPublicUrl(j.callback_url);
    await fetch(j.callback_url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': 'offcut-3d' }, body: JSON.stringify({ event: `model.${j.status}`, model: publicJob(j, process.env.PUBLIC_URL || '') }), signal: AbortSignal.timeout(10000) });
  } catch (e) { console.warn('[callback]', id, e.message); }
}

export function resumeAll() {
  for (const j of all(`SELECT id, kind, key_enc FROM jobs WHERE status IN ('queued', 'processing') ORDER BY created_at`)) {
    const canRun = j.kind === 'import' || j.key_enc || fs.existsSync(path.join(fileDir(j.id), 'source.glb')) || fs.existsSync(path.join(workDir(j.id), 'source.glb'));
    if (canRun) enqueue(j.id);
    else updateJob(j.id, { status: 'failed', stage: '', error: 'Interrupted by a restart. Retry it with your key.', finished_at: now() });
  }
}

// Remove finished jobs (and their files) after FILE_TTL_DAYS; 0 keeps them forever.
export function cleanup() {
  const days = Number(process.env.FILE_TTL_DAYS ?? 30);
  if (!(days > 0)) return 0;
  const cutoff = new Date(Date.now() - days * 86400000).toISOString();
  const old = all(`SELECT id FROM jobs WHERE status IN ('ready', 'failed') AND COALESCE(finished_at, updated_at) < ?`, cutoff);
  for (const { id } of old) {
    fs.rmSync(fileDir(id), { recursive: true, force: true });
    fs.rmSync(workDir(id), { recursive: true, force: true });
    run('DELETE FROM jobs WHERE id = ?', id);
  }
  return old.length;
}
