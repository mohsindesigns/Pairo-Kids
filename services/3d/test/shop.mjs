// Integration: the store's back office → the 3D service → (fake) Tripo → model downloaded into the store → homepage rack.
// Usage (from services/3d): node test/shop.mjs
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
const SVC_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'offcut-3d-svc-'));
const SHOP_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'offcut-3d-shop-'));
const FAKE = 4491, SVC = 4492, SHOP = 4493;

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.readBinary(fs.readFileSync(path.join(REPO, 'public/models/pocket-tee-1.glb')));
for (const n of doc.getRoot().listScenes()[0].listChildren()) n.setRotation([0, -Math.SQRT1_2, 0, Math.SQRT1_2]).setScale([2, 2, 2]);
const RAW = Buffer.from(await io.writeBinary(doc));

let mode = 'ok', polls = 0;
const generations = [];
const fake = http.createServer((req, res) => {
  const chunks = []; req.on('data', (c) => chunks.push(c)); req.on('end', () => {
    const send = (s, j) => { res.writeHead(s, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(j)); };
    if (req.url === '/raw.glb') { res.writeHead(200); return res.end(RAW); }
    if (req.url === '/v3/account/balance') return send(200, { code: 0, data: { balance: 777, frozen: 0 } });
    if (req.url === '/v3/files') return send(200, { code: 0, data: { file_token: 'file_x' } });
    if (req.url.startsWith('/v3/generation/')) { generations.push(JSON.parse(Buffer.concat(chunks).toString())); return send(200, { code: 0, data: { task_id: 'task_' + generations.length } }); }
    if (req.url.startsWith('/v3/tasks/')) {
      if (mode === 'fail') return send(200, { code: 0, data: { status: 'failed', error_message: 'no garment found' } });
      if (++polls % 3) return send(200, { code: 0, data: { status: 'running', progress: 40 } });
      return send(200, { code: 0, data: { status: 'success', progress: 100, credits_consumed: 30, output: { pbr_model_url: `http://127.0.0.1:${FAKE}/raw.glb` } } });
    }
    send(404, {});
  });
}).listen(FAKE);

const logs = { svc: '', shop: '' };
const svc = spawn(process.execPath, ['src/index.js', '--port', String(SVC)], { cwd: SVC_DIR, stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...process.env, DATA_DIR: SVC_DATA, TRIPO_API_BASE: `http://127.0.0.1:${FAKE}/v3`, POLL_MS: '100', ALLOW_PRIVATE_URLS: '1', SERVICE_TOKENS: 'shop-token' } });
const shop = spawn(process.execPath, ['server/index.js', '--port', String(SHOP)], { cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...process.env, DATA_DIR: SHOP_DATA, ADMIN_EMAIL: 'o@t.local', ADMIN_PASSWORD: 'owner-pass-12345', APP_SECRET: 'x', RACK3D_SERVICE_URL: `http://127.0.0.1:${SVC}`, RACK3D_POLL_MS: '200', TRIPO_API_KEY: 'tsk_shop_key', RACK3D_SERVICE_TOKEN: 'shop-token' } });
svc.stdout.on('data', (d) => (logs.svc += d)); svc.stderr.on('data', (d) => (logs.svc += d));
shop.stdout.on('data', (d) => (logs.shop += d)); shop.stderr.on('data', (d) => (logs.shop += d));
await new Promise((r) => setTimeout(r, 3500));

let cookie = '';
const call = async (m, p, b) => {
  const r = await fetch(`http://127.0.0.1:${SHOP}/api${p}`, { method: m, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: b ? JSON.stringify(b) : undefined });
  const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
  return { status: r.status, j: await r.json().catch(() => ({})) };
};
const out = []; const ok = (n, c, i = '') => out.push(`${c ? 'PASS' : 'FAIL'}  ${n}${i ? '  — ' + i : ''}`);
const modelOf = async (pid, color) => (await call('GET', '/admin/rack')).j.products.find((p) => p.id === pid).colors.find((c) => c.name === color).model;
const waitModel = async (pid, color, pred = (m) => m && ['ready', 'failed'].includes(m.status)) => {
  for (let i = 0; i < 200; i++) { const m = await modelOf(pid, color); if (pred(m)) return m; await new Promise((r) => setTimeout(r, 150)); }
  throw new Error('timeout');
};

let rack = (await call('GET', '/rack')).j;
ok('homepage rack starts with the 10 launch models', rack.length === 10 && rack[0].rack3d.lo === '/models/rack/long-overcoat.glb' && rack[9].rack3d.hi === '/models/pocket-tee-1.glb' && rack[0].rack3d.scale === 1.3, rack.length);
ok('admin rack needs login', (await call('GET', '/admin/rack')).status === 401);
await call('POST', '/admin/login', { email: 'o@t.local', password: 'owner-pass-12345' });
let a = (await call('GET', '/admin/rack')).j;
ok('admin sees rack + keys', a.rack.length === 10 && a.keys.tripo && a.keys.token && a.products.length >= 10);
let r = await call('POST', '/admin/rack/test', {});
ok('test connection reaches service + Tripo balance', r.status === 200 && r.j.balance === 777, r.j.message || r.j.error);

// a brand-new product, made 3D from its photo
const np = (await call('POST', '/admin/products', { name: 'Sunny Tee', price: '19.00', status: 'active', images: ['/assets/products/pocket-tee-2.webp'],
  variants: [{ size: '2Y', color: 'Lemon', color_hex: '#F4D35E', image: '/assets/products/pocket-tee-2.webp', stock: 5 }, { size: '3Y', color: 'Lemon', color_hex: '#F4D35E', image: '/assets/products/pocket-tee-2.webp', stock: 5 }] })).j;
ok('putting a product without a model on the rack is refused', (await call('PUT', '/admin/rack', { items: [...a.rack.map((x) => ({ id: x.id, scale: x.scale })), { id: np.id, scale: 1 }] })).status === 400);
r = await call('POST', '/admin/rack/models', { product_id: np.id, color: 'Lemon', views: { front: '/assets/products/pocket-tee-2.webp' } });
ok('make 3D → job started', r.status === 200 && ['queued', 'processing'].includes(r.j.status), JSON.stringify(r.j).slice(0, 160));
ok('second request while making is refused', (await call('POST', '/admin/rack/models', { product_id: np.id, color: 'Lemon' })).status === 409);
let m = await waitModel(np.id, 'Lemon');
ok('model ready + downloaded into the store', m.status === 'ready' && m.rack_url.startsWith('/uploads/models/') && fs.existsSync(path.join(SHOP_DATA, 'uploads/models', path.basename(m.rack_url))), m.error || m.rack_url);
ok('generation used detailed texture', generations.at(-1).texture_quality === 'detailed');
const f = await fetch(`http://127.0.0.1:${SHOP}${m.detail_url}`);
ok('store serves the detail model', f.status === 200 && Buffer.from(await f.arrayBuffer()).readUInt32LE(0) === 0x46546c67);

// arrange: new product first, drop the overcoat, make the tee bigger
const order = [{ id: np.id, scale: 1.2 }, ...a.rack.slice(1).map((x) => ({ id: x.id, scale: x.scale }))];
r = await call('PUT', '/admin/rack', { items: order });
rack = (await call('GET', '/rack')).j;
ok('rack saved in the new order', r.status === 200 && rack.length === 10 && rack[0].id === np.id && rack[0].rack3d.scale === 1.2 && !rack.some((p) => p.slug === 'long-overcoat'), rack.map((p) => p.slug).join(','));
ok('new piece shows its photo + colour on the rack', rack[0].rack3d.colors[0].label === 'Lemon' && rack[0].rack3d.colors[0].img === '/assets/products/pocket-tee-2.webp' && rack[0].rack3d.lo === m.rack_url);

// remake a launch model: the old one stays live until the new one is ready
const hoodie = rack.find((p) => p.slug === 'heavy-hoodie');
r = await call('POST', '/admin/rack/models', { product_id: hoodie.id, color: hoodie.colors[0].name });
rack = (await call('GET', '/rack')).j;
ok('while remaking, the launch model stays on the rack', rack.find((p) => p.id === hoodie.id).rack3d.lo === '/models/rack/heavy-hoodie.glb');
m = await waitModel(hoodie.id, hoodie.colors[0].name);
rack = (await call('GET', '/rack')).j;
ok('after remaking, the rack uses the new model', m.source === 'service' && rack.find((p) => p.id === hoodie.id).rack3d.lo === m.rack_url, m.rack_url);
ok('launch files in /public untouched', fs.existsSync(path.join(REPO, 'public/models/rack/heavy-hoodie.glb')));

// turn round (free)
const before = m.meta.rotated;
r = await call('POST', `/admin/rack/models/${m.id}/rotate`, { degrees: 180 });
const gens = generations.length;
m = await waitModel(hoodie.id, hoodie.colors[0].name, (x) => x.status === 'ready' && x.meta.rotated !== before);
ok('turn round re-optimises without a new generation', m.meta.rotated === (before + 180) % 360 && generations.length === gens, `${before} → ${m.meta.rotated}`);

// upload own .glb
const pt = rack.find((p) => p.slug === 'pocket-tee');
const glb = 'data:model/gltf-binary;base64,' + RAW.toString('base64');
r = await call('POST', '/admin/rack/models/import', { product_id: pt.id, color: pt.colors[1].name, glb });
m = await waitModel(pt.id, pt.colors[1].name);
ok('upload own .glb → optimised + ready', r.status === 200 && m.status === 'ready' && m.rack_url.startsWith('/uploads/models/'), m.error || '');

// failure is reported, old model kept
mode = 'fail';
const vest = rack.find((p) => p.slug === 'gull-knit-vest');
await call('POST', '/admin/rack/models', { product_id: vest.id, color: vest.colors[0].name });
m = await waitModel(vest.id, vest.colors[0].name);
rack = (await call('GET', '/rack')).j;
ok('failed remake shows the reason and keeps the old model live', m.status === 'failed' && /no garment found/.test(m.error) && rack.find((p) => p.id === vest.id).rack3d.lo === '/models/rack/gull-knit-vest.glb', m.error);
mode = 'ok';
r = await call('POST', `/admin/rack/models/${m.id}/retry`, {});
m = await waitModel(vest.id, vest.colors[0].name, (x) => x.status === 'ready' && x.source === 'service');
ok('retry → ready', m.status === 'ready');

// editing a product keeps its place on the rack
const full = (await call('GET', `/admin/products/${np.id}`)).j;
await call('PUT', `/admin/products/${np.id}`, { ...full, price: '21.00', rack_slot: '' });
rack = (await call('GET', '/rack')).j;
ok('saving a product keeps its rack position', rack[0].id === np.id);

// deleting the only model takes the piece off the rack
const nm = await modelOf(np.id, 'Lemon');
await call('DELETE', `/admin/rack/models/${nm.id}`);
rack = (await call('GET', '/rack')).j;
ok('deleting its model takes the piece off the rack + removes files', !rack.some((p) => p.id === np.id) && !fs.existsSync(path.join(SHOP_DATA, 'uploads/models', path.basename(nm.rack_url))));
ok('rack 2D sizes kept for launch pieces', rack.find((p) => p.slug === 'heavy-hoodie').rack3d.h === 234);

// a store with no Tripo API key (e.g. a Tripo website plan): uploads still work through the service token
shop.kill();
await new Promise((r) => setTimeout(r, 800));
const shop2 = spawn(process.execPath, ['server/index.js', '--port', String(SHOP)], { cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...process.env, DATA_DIR: SHOP_DATA, ADMIN_EMAIL: 'o@t.local', ADMIN_PASSWORD: 'owner-pass-12345', APP_SECRET: 'x', RACK3D_SERVICE_URL: `http://127.0.0.1:${SVC}`, RACK3D_POLL_MS: '200', RACK3D_SERVICE_TOKEN: 'shop-token', TRIPO_API_KEY: '' } });
shop2.stdout.on('data', (d) => (logs.shop += d)); shop2.stderr.on('data', (d) => (logs.shop += d));
await new Promise((r) => setTimeout(r, 3000));
cookie = '';
await call('POST', '/admin/login', { email: 'o@t.local', password: 'owner-pass-12345' });
a = (await call('GET', '/admin/rack')).j;
ok('no Tripo key: admin shows key missing, token present', a.keys.tripo === false && a.keys.token === true);
r = await call('POST', '/admin/rack/test', {});
ok('no Tripo key: test connection still passes', r.status === 200 && /upload \.glb/.test(r.j.message), r.j.message || r.j.error);
const tee = a.products.find((p) => p.slug === 'boxy-tee');
ok('no Tripo key: making from photos asks for a key', (await call('POST', '/admin/rack/models', { product_id: tee.id, color: tee.colors[0].name })).status === 400);
r = await call('POST', '/admin/rack/models/import', { product_id: tee.id, color: tee.colors[0].name, glb });
m = await waitModel(tee.id, tee.colors[0].name, (x) => x && x.source === 'service' && ['ready', 'failed'].includes(x.status));
ok('no Tripo key: upload .glb → ready on the rack', r.status === 200 && m.status === 'ready' && m.rack_url.startsWith('/uploads/models/'), m.error || r.j.error || '');
const before2 = m.meta.rotated;
await call('POST', `/admin/rack/models/${m.id}/rotate`, { degrees: 180 });
m = await waitModel(tee.id, tee.colors[0].name, (x) => x.status === 'ready' && x.meta.rotated !== before2);
ok('no Tripo key: turn round works', m.meta.rotated === (before2 + 180) % 360);
rack = (await call('GET', '/rack')).j;
ok('no Tripo key: rack uses the uploaded model', rack.find((p) => p.id === tee.id).rack3d.lo === m.rack_url);
shop2.kill();

console.log(out.join('\n'));
console.log(`\n${out.filter((x) => x.startsWith('PASS')).length}/${out.length} passed`);
if (out.some((x) => x.startsWith('FAIL'))) console.log('--- shop\n' + logs.shop.slice(-2000) + '\n--- service\n' + logs.svc.split('\n').filter((l) => !/GLib|^$/.test(l)).slice(-20).join('\n'));
svc.kill(); fake.close();
setTimeout(() => { for (const d of [SVC_DATA, SHOP_DATA]) try { fs.rmSync(d, { recursive: true, force: true }); } catch {} process.exit(0); }, 600);
