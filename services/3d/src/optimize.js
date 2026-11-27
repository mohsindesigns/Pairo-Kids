// Raw AI model → two web-ready garment GLBs in the exact shape the rack engine expects:
//   - unit height (1.0), top-centre at the origin, shoulders along Z, front facing +X
//   - rack:   ~20k triangles, 512px WebP textures   (many on screen at once)
//   - detail: ~50k triangles, 1024px WebP textures  (close-up / 360° view)
//   - quantised geometry (KHR_mesh_quantization), single binary, embedded images
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { cloneDocument, dedup, flatten, getBounds, join, prune, quantize, simplify, textureCompress, transformMesh, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

export const PRESETS = {
  rack: { tris: 20000, tex: 512 },
  detail: { tris: 50000, tex: 1024 }
};

let io;
async function getIO() {
  if (io) return io;
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
  io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  return io;
}

export function countTris(doc) {
  let n = 0;
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) {
    const idx = p.getIndices(), pos = p.getAttribute('POSITION');
    n += Math.floor((idx ? idx.getCount() : pos ? pos.getCount() : 0) / 3);
  }
  return n;
}

const rotY = (deg) => {
  const a = (deg * Math.PI) / 180, c = Math.round(Math.cos(a) * 1e9) / 1e9, s = Math.round(Math.sin(a) * 1e9) / 1e9;
  return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]; // column-major
};
function applyToAll(doc, matrix) {
  for (const m of doc.getRoot().listMeshes()) transformMesh(m, matrix);
}
const sceneOf = (doc) => doc.getRoot().getDefaultScene() || doc.getRoot().listScenes()[0];

// Bake every node transform into its mesh so the mesh data itself is in world space.
function bake(doc) {
  const root = doc.getRoot(), seen = new Set();
  for (const node of root.listNodes()) {
    let mesh = node.getMesh();
    if (!mesh) continue;
    if (seen.has(mesh)) { mesh = mesh.clone(); node.setMesh(mesh); }
    seen.add(mesh);
    transformMesh(mesh, node.getWorldMatrix());
  }
  for (const node of root.listNodes()) node.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]);
}

/**
 * Normalise a raw model. rotateY: 'auto' (Tripo faces +Z → turn it to +X; skipped if it is already side-on)
 * or a number of degrees for manual fixes.
 */
export async function normalise(buf, { rotateY = 'auto' } = {}) {
  const io = await getIO();
  const doc = await io.readBinary(new Uint8Array(buf));
  const root = doc.getRoot();
  root.listAnimations().forEach((a) => a.dispose());
  root.listSkins().forEach((s) => s.dispose());
  root.listCameras().forEach((c) => c.dispose());
  if (!root.listMeshes().length) throw new Error('The model has no geometry.');
  await doc.transform(dedup(), flatten());
  bake(doc);

  let b = getBounds(sceneOf(doc));
  let ex = b.max.map((v, i) => v - b.min[i]);
  if (!ex.every(Number.isFinite) || ex[1] <= 0) throw new Error('The model is empty or broken.');
  const turn = rotateY === 'auto' ? (ex[0] >= ex[2] ? 90 : 0) : Number(rotateY) || 0;
  if (turn) { applyToAll(doc, rotY(turn)); b = getBounds(sceneOf(doc)); ex = b.max.map((v, i) => v - b.min[i]); }

  const s = 1 / ex[1];
  const cx = (b.max[0] + b.min[0]) / 2, cz = (b.max[2] + b.min[2]) / 2;
  applyToAll(doc, [s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, -cx * s, -b.max[1] * s, -cz * s, 1]);
  await doc.transform(join(), weld(), prune());
  return { doc, turn, dims: { depth: +(ex[0] * s).toFixed(3), height: 1, width: +(ex[2] * s).toFixed(3) }, hang: measureHang(doc), sourceTris: countTris(doc) };
}

/**
 * Where a hanger should sit on a normalised garment (top at y=0, height 1, shoulders along Z).
 * Collars and hoods stick up above the shoulders, so hanging by the very top leaves the hanger bar floating
 * above the fabric. Slice the top half and find the first slice that is nearly as wide as the garment:
 *   drop = distance from the top to the shoulder line (first slice ≥ 75% of the body width a third of the way
 *   down), half = half the shoulder width just below it
 * (both in garment heights). The rack hangs the garment so the hanger sits there and fits the bar inside.
 */
export function measureHang(doc) {
  const STEP = 0.01, SLICES = 60; // top 60% of the garment
  const lo = new Float64Array(SLICES).fill(Infinity), hi = new Float64Array(SLICES).fill(-Infinity);
  const v = [0, 0, 0];
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) {
    const pos = p.getAttribute('POSITION');
    if (!pos) continue;
    for (let i = 0, n = pos.getCount(); i < n; i++) {
      pos.getElement(i, v);
      const k = Math.floor(-v[1] / STEP);
      if (k < 0 || k >= SLICES) continue;
      if (v[2] < lo[k]) lo[k] = v[2];
      if (v[2] > hi[k]) hi[k] = v[2];
    }
  }
  const w = Array.from(lo, (l, k) => (hi[k] > l ? hi[k] - l : 0));
  const body = Math.max(...w.slice(30, 40)); // the body a third of the way down
  if (!(body > 0)) return null;
  let k = w.findIndex((x) => x >= body * 0.75); // collar/hood → shoulders
  if (k < 0) k = 0;
  const below = Math.min(SLICES - 1, k + 3);
  return { drop: +Math.min(0.35, k * STEP).toFixed(3), half: +(Math.max(w[k], w[below]) / 2).toFixed(3) };
}

async function variant(base, { tris, tex }) {
  const doc = cloneDocument(base);
  for (const error of [0.002, 0.01, 0.03, 0.1]) {
    const cur = countTris(doc);
    if (cur <= tris * 1.15) break;
    await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: tris / cur, error }));
  }
  await doc.transform(
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [tex, tex], quality: 85 }),
    quantize(),
    prune(),
    dedup()
  );
  const io = await getIO();
  return { buf: Buffer.from(await io.writeBinary(doc)), tris: countTris(doc) };
}

export async function optimise(buf, opts = {}) {
  const n = await normalise(buf, opts);
  const rack = await variant(n.doc, PRESETS.rack);
  const detail = await variant(n.doc, PRESETS.detail);
  return {
    rack: rack.buf, detail: detail.buf,
    meta: { dims: n.dims, hang: n.hang, rotated: n.turn, source_tris: n.sourceTris, rack_tris: rack.tris, detail_tris: detail.tris, rack_bytes: rack.buf.length, detail_bytes: detail.buf.length }
  };
}
