// End-to-end tests for the 3D service against a fake Tripo API. Usage: node test/run.mjs
import http from 'node:http';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = path.resolve(ROOT, '../..');
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'offcut-3d-'));
const FAKE = 4391, PORT = 4392;
const KEY = 'tsk_test_key_A', KEY2 = 'tsk_test_key_B', TOKEN = 'svc-token-1';

// A "raw AI output": an existing garment turned to face +Z (as Tripo delivers) and scaled ×3
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.readBinary(fs.readFileSync(path.join(REPO, 'public/models/heavy-hoodie-1.glb')));
for (const n of doc.getRoot().listScenes()[0].listChildren()) n.setRotation([0, -Math.SQRT1_2, 0, Math.SQRT1_2]).setScale([3, 3, 3]).setTranslation([5, 2, -1]);
const RAW = Buffer.from(await io.writeBinary(doc));
const PNG = await sharp({ create: { width: 600, height: 800, channels: 3, background: '#e85d3a' } }).png().toBuffer();
const TINY = await sharp({ create: { width: 100, height: 100, channels: 3, background: '#000' } }).png().toBuffer();
const dataUrl = (b, t = 'image/png') => `data:${t};base64,${b.toString('base64')}`;

// --- fake Tripo
const calls = [];
let mode = 'ok'; let hold = false; let polls = 0;
const fake = http.createServer((req, res) => {
  const chunks = []; req.on('data', (c) => chunks.push(c)); req.on('end', () => {
    const body = Buffer.concat(chunks);
    const auth = req.headers.authorization || '';
    calls.push({ m: req.method, url: req.url, auth, json: req.headers['content-type']?.includes('json') ? JSON.parse(body.toString() || '{}') : null, len: body.length });
    const send = (s, j) => { res.writeHead(s, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(j)); };
    if (req.url === '/raw.glb') { res.writeHead(200, { 'Content-Type': 'model/gltf-binary' }); return res.end(RAW); }
    if (req.url === '/render.png') { res.writeHead(200, { 'Content-Type': 'image/png' }); return res.end(PNG); }
    if (auth === 'Bearer bad-key-123') return send(401, { code: 1002, message: 'invalid api key' });
    if (req.url === '/v3/account/balance') return send(200, { code: 0, data: { balance: 1234.5, frozen: 0 } });
    if (req.url === '/v3/files') return send(200, { code: 0, data: { file_token: 'file_' + calls.length } });
    if (req.url.startsWith('/v3/generation/')) {
      const g = JSON.parse(body.toString() || '{}');
      if (req.url.endsWith('multiview-to-model') && !(Array.isArray(g.inputs) && g.inputs.length && g.inputs[0].front)) return send(400, { code: 2002, message: 'files or inputs are required for multiview_to_model' });
      if (req.url.endsWith('image-to-model') && !g.input) return send(400, { code: 2002, message: 'input is required' });
      return send(200, { code: 0, data: { task_id: 'task_' + calls.length } });
    }
    if (req.url.startsWith('/v3/tasks/')) {
      polls++;
      if (mode === 'fail') return send(200, { code: 0, data: { status: 'failed', error_message: 'image not recognised' } });
      if (hold || polls % 2 === 1) return send(200, { code: 0, data: { status: 'running', progress: 50 } });
      return send(200, { code: 0, data: { status: 'success', progress: 100, credits_consumed: 40, output: { pbr_model_url: `http://127.0.0.1:${FAKE}/raw.glb`, rendered_image_url: `http://127.0.0.1:${FAKE}/render.png` } } });
    }
    send(404, { code: 404, message: 'nope' });
  });
}).listen(FAKE);

const env = { ...process.env, DATA_DIR: DATA, TRIPO_API_BASE: `http://127.0.0.1:${FAKE}/v3`, POLL_MS: '150', ALLOW_PRIVATE_URLS: '1', SERVICE_TOKENS: TOKEN };
let srv, log = '';
async function start() {
  srv = spawn(process.execPath, ['src/index.js', '--port', String(PORT)], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  srv.stdout.on('data', (d) => (log += d)); srv.stderr.on('data', (d) => (log += d));
  for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${PORT}/health`); return; } catch { await new Promise((r) => setTimeout(r, 100)); } }
}
const stop = () => new Promise((r) => { srv.once('exit', r); srv.kill(); });
const api = async (m, p, b, key = KEY, token = TOKEN) => {
  const r = await fetch(`http://127.0.0.1:${PORT}${p}`, { method: m, headers: { 'Content-Type': 'application/json', ...(key ? { 'X-Tripo-Key': key } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: b ? JSON.stringify(b) : undefined });
  return { status: r.status, j: await r.json().catch(() => ({})), h: r.headers };
};
const until = async (id, pred = (j) => ['ready', 'failed'].includes(j.status), key = KEY) => {
  for (let i = 0; i < 300; i++) { const r = await api('GET', `/v1/models/${id}`, null, key); if (pred(r.j)) return r.j; await new Promise((x) => setTimeout(x, 100)); }
  throw new Error('timeout waiting for ' + id);
};
const out = []; const ok = (n, c, i = '') => out.push(`${c ? 'PASS' : 'FAIL'}  ${n}${i ? '  — ' + i : ''}`);

await start();
ok('health', (await (await fetch(`http://127.0.0.1:${PORT}/health`)).json()).ok === true);
ok('service token required', (await api('GET', '/v1/models', null, KEY, null)).status === 401);
ok('token alone can list (own .glb uploads)', (await api('GET', '/v1/models', null, null)).status === 200);
ok('token alone cannot make models from photos', (await api('POST', '/v1/models', { images: dataUrl(PNG) }, null)).status === 401);
ok('token alone cannot read the Tripo balance', (await api('GET', '/v1/account', null, null)).status === 401);
let r = await api('GET', '/v1/account');
ok('account shows balance', r.status === 200 && r.j.balance === 1234.5 && calls.at(-1).auth === `Bearer ${KEY}`);
r = await api('GET', '/v1/account', null, 'bad-key-123');
ok('rejected key → 401 with a clear message', r.status === 401 && /rejected the API key/.test(r.j.error), r.j.error);
ok('needs a front image', (await api('POST', '/v1/models', { images: {} })).status === 400);
r = await api('POST', '/v1/models', { images: dataUrl(TINY) });
ok('tiny image refused', r.status === 400 && /too small/.test(r.j.error), r.j.error);
ok('non-image refused', (await api('POST', '/v1/models', { images: 'data:image/png;base64,aGVsbG8=' })).status === 400);
ok('bad model_version refused', (await api('POST', '/v1/models', { images: dataUrl(PNG), model_version: 'v9' })).status === 400);

// single photo
calls.length = 0;
r = await api('POST', '/v1/models', { images: dataUrl(PNG), name: 'Heavy Hoodie — Ecru', external_id: 'p7-ecru' });
ok('create → 202 queued', r.status === 202 && r.j.id && ['queued', 'processing'].includes(r.j.status), JSON.stringify(r.j).slice(0, 200));
const id1 = r.j.id;
let j = await until(id1);
ok('single photo → ready', j.status === 'ready', j.error || '');
const gen = calls.find((c) => c.url.startsWith('/v3/generation/'));
ok('used image-to-model, align_image, detailed texture, PBR', gen && gen.url.endsWith('image-to-model') && gen.json.orientation === 'align_image' && gen.json.texture_quality === 'detailed' && gen.json.pbr === true && gen.json.input.startsWith('file_'), JSON.stringify(gen && gen.json));
ok('photo uploaded to Tripo with the client key', calls.some((c) => c.url === '/v3/files' && c.auth === `Bearer ${KEY}` && c.len > 1000));
ok('turned to face the rack (+X) and unit height', j.meta.rotated === 90 && j.meta.dims.height === 1 && j.meta.dims.width > j.meta.dims.depth, JSON.stringify(j.meta.dims));
ok('rack ≈20k tris / detail ≤50k tris', j.meta.rack_tris <= 23000 && j.meta.detail_tris <= 57500, `${j.meta.rack_tris} / ${j.meta.detail_tris}`);
ok('credits recorded', j.meta.credits === 40);
ok('file links: rack, detail, preview, source', ['rack', 'detail', 'preview', 'source'].every((k) => j.files[k] && j.files[k].startsWith('http')));
let f = await fetch(j.files.rack);
const rackBuf = Buffer.from(await f.arrayBuffer());
ok('rack.glb served with CORS + glTF type', f.status === 200 && f.headers.get('access-control-allow-origin') === '*' && f.headers.get('content-type').includes('model/gltf-binary') && rackBuf.readUInt32LE(0) === 0x46546c67);
const rj = JSON.parse(rackBuf.slice(20, 20 + rackBuf.readUInt32LE(12)));
ok('rack.glb matches engine format (webp + quantised, embedded)', rj.extensionsUsed.includes('EXT_texture_webp') && rj.extensionsUsed.includes('KHR_mesh_quantization') && rj.images.every((i) => i.bufferView != null) && rj.buffers.length === 1);
ok('key wiped once done', !(await import('node:sqlite')).DatabaseSync ? false : new (await import('node:sqlite')).DatabaseSync(path.join(DATA, 'service.db')).prepare('SELECT key_enc FROM jobs WHERE id = ?').get(id1).key_enc === '');
ok('photos removed from work folder', !fs.existsSync(path.join(DATA, 'work', id1)));

// multiview
calls.length = 0;
r = await api('POST', '/v1/models', { images: { front: dataUrl(PNG), back: dataUrl(PNG) }, quality: 'standard' });
j = await until(r.j.id);
const mv = calls.find((c) => c.url.startsWith('/v3/generation/'));
ok('front+back → multiview with inputs [{front},{back}] (Tripo v3 format)', j.status === 'ready' && mv.url.endsWith('multiview-to-model') && mv.json.input === undefined && Array.isArray(mv.json.inputs) && mv.json.inputs.length === 2 && mv.json.inputs[0].front && mv.json.inputs[1].back && mv.json.texture_quality === 'standard', JSON.stringify(mv && mv.json.inputs));

// isolation + listing
ok('another key cannot see it', (await api('GET', `/v1/models/${id1}`, null, KEY2)).status === 404);
r = await api('GET', '/v1/models?external_id=p7-ecru');
ok('list by external_id', r.j.models.length === 1 && r.j.models[0].id === id1);
ok('other key lists nothing', (await api('GET', '/v1/models', null, KEY2)).j.models.length === 0);

// reprocess (no credits)
calls.length = 0;
r = await api('POST', `/v1/models/${id1}/reprocess`, { rotate_y: 270 });
j = await until(id1, (x) => x.status === 'ready' && x.meta.rotated === 270);
ok('reprocess turns it round without calling Tripo', j.meta.rotated === 270 && !calls.some((c) => c.url.startsWith('/v3/')));

// import own model
calls.length = 0;
r = await api('POST', '/v1/models', { glb: dataUrl(RAW, 'model/gltf-binary'), name: 'own' });
j = await until(r.j.id);
ok('import own .glb → optimised, no Tripo calls', j.status === 'ready' && j.kind === 'import' && j.meta.rack_tris <= 23000 && !calls.length, j.error || '');
ok('import of a non-glb refused', (await api('POST', '/v1/models', { glb: dataUrl(PNG) })).status === 400);
r = await api('POST', '/v1/models', { glb: dataUrl(RAW, 'model/gltf-binary'), name: 'no key' }, null);
j = await until(r.j.id, undefined, null);
ok('upload own .glb with only the service token', r.status === 202 && j.status === 'ready' && j.meta.rack_tris <= 23000, j.error || r.j.error || '');
ok('token-made model is not visible to a Tripo key', (await api('GET', `/v1/models/${j.id}`)).status === 404);
r = await api('POST', `/v1/models/${j.id}/reprocess`, { rotate_y: 180 }, null);
j = await until(j.id, (x) => x.status === 'ready' && x.meta.rotated === 180, null);
ok('token alone can turn its model round', j.meta.rotated === 180);

// failure + retry
mode = 'fail';
r = await api('POST', '/v1/models', { images: dataUrl(PNG) });
j = await until(r.j.id);
ok('Tripo failure → failed with reason', j.status === 'failed' && /image not recognised/.test(j.error), j.error);
mode = 'ok';
r = await api('POST', `/v1/models/${j.id}/retry`);
j = await until(j.id);
ok('retry → ready', r.status === 202 && j.status === 'ready', j.error || '');
ok('retry of a ready model refused', (await api('POST', `/v1/models/${j.id}/retry`)).status === 409);

// survives a restart mid-generation
hold = true;
r = await api('POST', '/v1/models', { images: dataUrl(PNG) });
await until(r.j.id, (x) => x.stage === 'generating');
await stop();
hold = false;
await start();
j = await until(r.j.id);
ok('picks up a running job after a restart', j.status === 'ready', j.error || '');

// delete
r = await api('DELETE', `/v1/models/${id1}`);
ok('delete removes model + files', r.status === 200 && (await api('GET', `/v1/models/${id1}`)).status === 404 && (await fetch(j.files.rack.replace(j.id, id1))).status === 404);

// SSRF guard (checked in-process with private URLs not allowed)
delete process.env.ALLOW_PRIVATE_URLS;
const { assertPublicUrl } = await import('../src/inputs.js');
const blocked = await Promise.all(['http://127.0.0.1/x', 'http://10.0.0.5/a.png', 'http://169.254.169.254/latest', 'file:///etc/passwd'].map((u) => assertPublicUrl(u).then(() => false, () => true)));
ok('private / non-http URLs blocked', blocked.every(Boolean), JSON.stringify(blocked));

await stop(); fake.close();
console.log(out.join('\n'));
console.log(`\n${out.filter((x) => x.startsWith('PASS')).length}/${out.length} passed`);
if (out.some((x) => x.startsWith('FAIL'))) console.log(log.split('\n').filter((l) => !/GLib|^$/.test(l)).slice(-30).join('\n'));
setTimeout(() => { try { fs.rmSync(DATA, { recursive: true, force: true }); } catch {} process.exit(0); }, 500);
