// Local demo: fake Tripo + 3D service + store (built site) with one AI-pipeline model hung first on the rack.
// Usage (from services/3d, after `npm run build` in the repo): node test/demo.mjs   → http://localhost:4593
import http from 'node:http';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';

const SVC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = path.resolve(SVC_DIR, '../..');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.readBinary(fs.readFileSync(path.join(REPO, 'public/models/work-overshirt-2.glb')));
// pretend this is raw AI output: facing +Z (Tripo's convention), off-centre and 3× too big
for (const n of doc.getRoot().listScenes()[0].listChildren()) n.setRotation([0, -Math.SQRT1_2, 0, Math.SQRT1_2]).setScale([3, 3, 3]).setTranslation([2, 1, 0]);
const RAW = Buffer.from(await io.writeBinary(doc));
let polls = 0;
http.createServer((req, res) => { req.resume(); req.on('end', () => {
  const send = (j) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(j)); };
  if (req.url === '/raw.glb') { res.writeHead(200); return res.end(RAW); }
  if (req.url === '/v3/account/balance') return send({ code: 0, data: { balance: 500 } });
  if (req.url === '/v3/files') return send({ code: 0, data: { file_token: 'f' } });
  if (req.url.startsWith('/v3/generation/')) return send({ code: 0, data: { task_id: 't' } });
  if (req.url.startsWith('/v3/tasks/')) return send(++polls % 4 ? { code: 0, data: { status: 'running', progress: polls * 10 % 100 } } : { code: 0, data: { status: 'success', output: { pbr_model_url: 'http://127.0.0.1:4591/raw.glb' } } });
}); }).listen(4591);
const SVC_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'demo-svc-')), SHOP_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'demo-shop-'));
spawn(process.execPath, ['src/index.js', '--port', '4592'], { cwd: SVC_DIR, stdio: 'ignore', env: { ...process.env, DATA_DIR: SVC_DATA, TRIPO_API_BASE: 'http://127.0.0.1:4591/v3', POLL_MS: '300', ALLOW_PRIVATE_URLS: '1' } });
spawn(process.execPath, ['server/index.js', '--port', '4593'], { cwd: REPO, stdio: 'ignore', env: { ...process.env, DATA_DIR: SHOP_DATA, ADMIN_EMAIL: 'demo@test.local', ADMIN_PASSWORD: 'demo-password-1', APP_SECRET: 'demo', RACK3D_SERVICE_URL: 'http://127.0.0.1:4592', RACK3D_POLL_MS: '500', TRIPO_API_KEY: 'tsk_demo' } });
await new Promise((r) => setTimeout(r, 3500));
let cookie = '';
const call = async (m, p, b) => { const r = await fetch('http://127.0.0.1:4593/api' + p, { method: m, headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: b && JSON.stringify(b) }); const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0]; return r.json(); };
await call('POST', '/admin/login', { email: 'demo@test.local', password: 'demo-password-1' });
const a = await call('GET', '/admin/rack');
const shirt = a.products.find((p) => p.slug === 'work-overshirt');
await call('POST', '/admin/rack/models', { product_id: shirt.id, color: shirt.colors[0].name });
for (let i = 0; i < 100; i++) { const m = (await call('GET', '/admin/rack')).products.find((p) => p.id === shirt.id).colors[0].model; if (m.status === 'ready') { console.log('model ready', m.rack_url, JSON.stringify(m.meta.dims), 'rotated', m.meta.rotated); break; } await new Promise((r) => setTimeout(r, 300)); }
const order = [shirt.id, ...a.rack.map((x) => x.id).filter((id) => id !== shirt.id)];
await call('PUT', '/admin/rack', { items: order.map((id) => ({ id, scale: a.rack.find((x) => x.id === id).scale })) });
console.log('demo running on http://localhost:4593 (admin: demo@test.local / demo-password-1)');
