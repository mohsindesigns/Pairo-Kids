// Fake Tripo API for local testing (no credits): accepts uploads, "generates" by returning a real garment GLB
// turned to face +Z like Tripo output. Usage (from services/3d): node test/fake-tripo.mjs [port] [glb path]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';

const PORT = Number(process.argv[2] || 4591);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const SRC = process.argv[3] || path.join(REPO, 'public/models/work-overshirt-1.glb');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.readBinary(fs.readFileSync(SRC));
for (const n of doc.getRoot().listScenes()[0].listChildren()) n.setRotation([0, -Math.SQRT1_2, 0, Math.SQRT1_2]).setScale([2, 2, 2]);
const RAW = Buffer.from(await io.writeBinary(doc));
const tasks = new Map();
let n = 0;
http.createServer((req, res) => {
  const chunks = []; req.on('data', (c) => chunks.push(c)); req.on('end', () => {
    const send = (j) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(j)); };
    if (req.url === '/raw.glb') { res.writeHead(200); return res.end(RAW); }
    if (req.url === '/v3/account/balance') return send({ code: 0, data: { balance: 1000, frozen: 0 } });
    if (req.url === '/v3/files') return send({ code: 0, data: { file_token: 'file_' + (++n) } });
    if (req.url.startsWith('/v3/generation/')) { const id = 'task_' + (++n); tasks.set(id, 0); console.log('generate', req.url.split('/').pop(), Buffer.concat(chunks).length, 'bytes'); return send({ code: 0, data: { task_id: id } }); }
    if (req.url.startsWith('/v3/tasks/')) {
      const id = req.url.split('/').pop(); const k = (tasks.get(id) || 0) + 1; tasks.set(id, k);
      const steps = Number(process.env.FAKE_STEPS || 4);
      if (k < steps) return send({ code: 0, data: { status: 'running', progress: Math.round((k / steps) * 100) } });
      return send({ code: 0, data: { status: 'success', progress: 100, credits_consumed: 40, output: { pbr_model_url: `http://127.0.0.1:${PORT}/raw.glb` } } });
    }
    res.writeHead(404); res.end('{}');
  });
}).listen(PORT, () => console.log('fake tripo on', PORT));
