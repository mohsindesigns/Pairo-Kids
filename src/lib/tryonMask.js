// Keeps everything except the garment area exactly as in the parent's photo:
// 1) find the child's body (MediaPipe pose) and which pixels are clothes / hair / face (MediaPipe multiclass
//    segmentation) — both run in the browser, 2) build a mask of the area the new garment covers, including
//    the whole of whatever top they're wearing now, never the face or hair, 3) the AI edits only inside it,
//    4) the result is pasted back through the mask, so everything else stays pixel-for-pixel the original.
const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const POSE = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
const SEG = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/1/selfie_multiclass_256x256.tflite';
const C = { bg: 0, hair: 1, body: 2, face: 3, clothes: 4, other: 5 };

let visionP = null;
const vision = () => (visionP ||= (async () => {
  const v = await import(/* @vite-ignore */ `${MP}/vision_bundle.mjs`);
  return { v, fileset: await v.FilesetResolver.forVisionTasks(`${MP}/wasm`) };
})().catch((e) => { visionP = null; throw e; }));

let poseP = null, segP = null;
const getPose = () => (poseP ||= vision().then(({ v, fileset }) => v.PoseLandmarker.createFromOptions(fileset, { baseOptions: { modelAssetPath: POSE }, runningMode: 'IMAGE', numPoses: 1 })).catch((e) => { poseP = null; throw e; }));
const getSeg = () => (segP ||= vision().then(({ v, fileset }) => v.ImageSegmenter.createFromOptions(fileset, { baseOptions: { modelAssetPath: SEG }, runningMode: 'IMAGE', outputCategoryMask: true, outputConfidenceMasks: false })).catch((e) => { segP = null; throw e; }));

const loadImg = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });

// Photo → canvas the image API accepts: sides multiples of 16, ratio within 1:3–3:1, at least ~1.1 MP (the model's
// minimum pixel budget — small photos are upscaled) and at most 2048 px on the long side.
const MIN_PX = 1100000, MAX_SIDE = 2048;
export async function prepareImage(dataUrl) {
  const img = await loadImg(dataUrl);
  const w = img.naturalWidth, h = img.naturalHeight;
  let sx = 0, sy = 0, sw = w, sh = h;
  if (h / w > 2.9) { sh = w * 2.9; sy = (h - sh) / 2; } else if (w / h > 2.9) { sw = h * 2.9; sx = (w - sw) / 2; }
  let s = Math.min(1536 / Math.max(sw, sh), 1);
  if (sw * sh * s * s < MIN_PX) s = Math.sqrt(MIN_PX / (sw * sh));
  s = Math.min(s, MAX_SIDE / Math.max(sw, sh));
  const W = Math.ceil((sw * s) / 16) * 16, H = Math.ceil((sh * s) / 16) * 16;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  c.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, W, H);
  return { canvas: c, W, H, dataUrl: c.toDataURL('image/jpeg', 0.9) };
}

// Body landmarks + per-pixel classes. Segmentation is best-effort (falls back to body shape only).
export async function analyse(canvas) {
  const [pose, seg] = await Promise.all([
    getPose().then((lm) => lm.detect(canvas)),
    getSeg().then((s) => new Promise((res) => s.segment(canvas, (r) => {
      const m = r && r.categoryMask;
      res(m ? { data: new Uint8Array(m.getAsUint8Array()), w: m.width, h: m.height } : null);
    }))).catch(() => null)
  ]);
  const p = pose && pose.landmarks && pose.landmarks[0];
  // head and both shoulders are enough — waist-up photos work too (hips are estimated when out of frame)
  if (!p || [0, 11, 12].some((i) => !p[i] || (p[i].visibility != null && p[i].visibility < 0.3))) return { pose: null, seg };
  return { pose: p, seg };
}

async function segment(canvas) {
  const s = await getSeg();
  return new Promise((res) => s.segment(canvas, (r) => {
    const m = r && r.categoryMask;
    res(m ? { data: new Uint8Array(m.getAsUint8Array()), w: m.width, h: m.height } : null);
  }));
}

// Which part of the body this product covers
export function garmentType(product) {
  const n = `${product.name} ${product.category_slug || product.category || ''}`.toLowerCase();
  if (/overcoat|long coat|parka|raincoat/.test(n)) return 'long';
  if (/vest|gilet|tank/.test(n)) return 'vest';
  if (/jacket|coat|outerwear/.test(n)) return 'outer';
  return 'top'; // tees, shirts, sweats, hoodies, knits
}

// threshold a blurred alpha canvas → grows (dilates) the white area by ~radius px
function dilate(src, r) {
  const W = src.width, H = src.height;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.filter = `blur(${r}px)`; x.drawImage(src, 0, 0); x.filter = 'none';
  const id = x.getImageData(0, 0, W, H), d = id.data;
  for (let i = 3; i < d.length; i += 4) { const on = d[i] > 8; d[i - 3] = d[i - 2] = d[i - 1] = 255; d[i] = on ? 255 : 0; }
  x.putImageData(id, 0, 0);
  return c;
}

// Returns { api: PNG for OpenAI (transparent = may change), alpha: soft-edged canvas (white = take AI pixels) }
export function buildMask(p, W, H, type, seg) {
  const P = (i) => ({ x: p[i].x * W, y: p[i].y * H, ok: !(p[i].visibility != null && p[i].visibility < 0.3) });
  const ls = P(11), rs = P(12), nose = P(0);
  const sw = Math.hypot(ls.x - rs.x, ls.y - rs.y) || W * 0.25;
  // hips: measured if visible, otherwise estimated from the shoulders (children's torso ≈ 1.5× shoulder width)
  const hipOf = (i, s) => (P(i).ok ? P(i) : { x: s.x, y: s.y + 1.5 * sw, ok: false });
  const lh = hipOf(23, ls), rh = hipOf(24, rs);
  const mouthY = p[9] && p[10] ? ((p[9].y + p[10].y) / 2) * H : nose.y + 0.04 * H;
  const L = ls.x > rs.x ? [ls, rs] : [rs, ls];
  const Hp = lh.x > rh.x ? [lh, rh] : [rh, lh];
  const shoulderY = Math.min(ls.y, rs.y);
  const neckY = Math.max(mouthY + 0.22 * sw, shoulderY - 0.22 * sw);
  const hipY = Math.max(lh.y, rh.y);
  const kn = (i) => (p[i] && p[i].visibility > 0.3 ? p[i].y * H : 0);
  const kneeY = Math.max(kn(25), kn(26)) || hipY + 1.1 * sw;
  const bottom = type === 'long' ? kneeY + 0.15 * sw : type === 'outer' ? hipY + 0.35 * sw : hipY + 0.3 * sw;
  const out = type === 'vest' ? 0.16 * sw : 0.3 * sw;

  // 1) where the new garment will sit (from the body shape)
  const area = document.createElement('canvas'); area.width = W; area.height = H;
  const a = area.getContext('2d');
  a.fillStyle = '#fff'; a.strokeStyle = '#fff'; a.lineCap = 'round'; a.lineJoin = 'round';
  a.beginPath();
  a.moveTo(L[1].x - out, L[1].y - 0.05 * sw);
  a.quadraticCurveTo((L[0].x + L[1].x) / 2, neckY - 0.1 * sw, L[0].x + out, L[0].y - 0.05 * sw);
  a.lineTo(Hp[0].x + out * 1.3, bottom);
  a.lineTo(Hp[1].x - out * 1.3, bottom);
  a.closePath(); a.fill();
  a.beginPath(); a.ellipse((L[0].x + L[1].x) / 2, neckY + 0.12 * sw, 0.3 * sw, 0.16 * sw, 0, 0, Math.PI * 2); a.fill();
  if (type !== 'vest') {
    a.lineWidth = 0.5 * sw;
    for (const [s, e, w] of [[11, 13, 15], [12, 14, 16]]) {
      const S = P(s), E = P(e), Wr = P(w);
      if (!E.ok) continue;
      a.beginPath(); a.moveTo(S.x, S.y); a.lineTo(E.x, E.y);
      if (Wr.ok) a.lineTo(E.x + (Wr.x - E.x) * 0.9, E.y + (Wr.y - E.y) * 0.9);
      a.stroke();
    }
  }

  // 2) + every "clothes" pixel of what they wear now in that band (hood, baggy sleeves, long hems …)
  //    and 3) − hair and face pixels (exact), so the head is never touched
  let protect = null;
  const zone = handZone(p, W, H, sw, !!seg);
  if (seg) {
    const cl = document.createElement('canvas'); cl.width = seg.w; cl.height = seg.h;
    const pr = document.createElement('canvas'); pr.width = seg.w; pr.height = seg.h;
    const ci = cl.getContext('2d').createImageData(seg.w, seg.h), pi = pr.getContext('2d').createImageData(seg.w, seg.h);
    const topRow = Math.floor(((shoulderY - 0.9 * sw) / H) * seg.h), botRow = Math.ceil((bottom / H) * seg.h);
    // hand areas at segmentation size: old cuffs/sleeves hanging over the hands get replaced too
    const zs = document.createElement('canvas'); zs.width = seg.w; zs.height = seg.h;
    const zx = zs.getContext('2d'); zx.drawImage(zone, 0, 0, seg.w, seg.h);
    const zd = zx.getImageData(0, 0, seg.w, seg.h).data;
    for (let y = 0; y < seg.h; y++) for (let x = 0; x < seg.w; x++) {
      const k = y * seg.w + x, c = seg.data[k];
      if (c === C.clothes && ((y >= topRow && y <= botRow) || zd[k * 4 + 3] > 0)) ci.data[k * 4 + 3] = 255;
      if (c === C.hair || c === C.face) pi.data[k * 4 + 3] = 255;
    }
    cl.getContext('2d').putImageData(ci, 0, 0); pr.getContext('2d').putImageData(pi, 0, 0);
    a.drawImage(cl, 0, 0, W, H);
    protect = pr;
  }
  // 4) hands: the whole hand area is redrawn by the AI in one piece together with the new cuff, so an AI hand is
  //    never blended into the original hand (that produced smeared / doubled fingers and left old cuffs behind)
  a.drawImage(zone, 0, 0);

  let edit = dilate(area, Math.max(4, Math.round(sw * 0.04))); // swallow the old garment's edge
  const e = edit.getContext('2d');
  e.globalCompositeOperation = 'destination-out';
  if (protect) e.drawImage(dilate(protect, 2), 0, 0, W, H);
  else { e.beginPath(); e.ellipse(nose.x, nose.y, 0.42 * sw, (neckY - nose.y) * 0.98, 0, 0, Math.PI * 2); e.fill(); }
  e.globalCompositeOperation = 'source-over';
  // hand areas as finally editable (face/hair already cut out)
  const hands = document.createElement('canvas'); hands.width = W; hands.height = H;
  const hx = hands.getContext('2d'); hx.drawImage(zone, 0, 0); hx.globalCompositeOperation = 'destination-in'; hx.drawImage(edit, 0, 0);

  // OpenAI mask: opaque everywhere, transparent where the garment goes
  const m = document.createElement('canvas'); m.width = W; m.height = H;
  const mc = m.getContext('2d');
  mc.fillStyle = '#000'; mc.fillRect(0, 0, W, H);
  mc.globalCompositeOperation = 'destination-out'; mc.drawImage(edit, 0, 0);

  // narrow soft edge for pasting back (wide blur blends old and new into ghosts)
  const soft = document.createElement('canvas'); soft.width = W; soft.height = H;
  const sc = soft.getContext('2d');
  sc.filter = `blur(${Math.max(1.5, sw * 0.008)}px)`; sc.drawImage(edit, 0, 0);
  return { api: m.toDataURL('image/png'), alpha: soft, edit, seg, hands };
}

// Circles around each hand (wrist + finger landmarks)
function handZone(p, W, H, sw, wide) {
  const zone = document.createElement('canvas'); zone.width = W; zone.height = H;
  const z = zone.getContext('2d');
  z.fillStyle = '#fff';
  for (const ids of [[15, 17, 19, 21], [16, 18, 20, 22]]) {
    const pts = ids.filter((i) => p[i] && !(p[i].visibility != null && p[i].visibility < 0.2)).map((i) => ({ x: p[i].x * W, y: p[i].y * H }));
    if (!pts.length) continue;
    const cx = pts.reduce((s, q) => s + q.x, 0) / pts.length, cy = pts.reduce((s, q) => s + q.y, 0) / pts.length;
    const reach = Math.max(...pts.map((q) => Math.hypot(q.x - cx, q.y - cy)));
    z.beginPath(); z.arc(cx, cy, wide ? Math.max(0.42 * sw, reach + 0.25 * sw) : Math.max(0.2 * sw, reach + 0.08 * sw), 0, Math.PI * 2); z.fill();
  }
  return zone;
}

// Show the parent which area will change
export function previewArea(base, alpha) {
  const c = document.createElement('canvas'); c.width = base.width; c.height = base.height;
  const x = c.getContext('2d');
  x.drawImage(base, 0, 0);
  const t = document.createElement('canvas'); t.width = c.width; t.height = c.height;
  const tx = t.getContext('2d');
  tx.fillStyle = 'rgba(255,123,92,0.45)'; tx.fillRect(0, 0, t.width, t.height);
  tx.globalCompositeOperation = 'destination-in'; tx.drawImage(alpha, 0, 0);
  x.drawImage(t, 0, 0);
  return c.toDataURL('image/jpeg', 0.85);
}

// Original photo everywhere, AI pixels only inside the garment area — and inside it, only where there is clothing
// in the new picture or there was clothing in the old one. Background and hands the AI repainted are put back
// from the original, which removes halos and slivers at the edges.
export async function composite(base, resultUrl, mask) {
  const res = await loadImg(resultUrl);
  const W = base.width, H = base.height;
  const t = document.createElement('canvas'); t.width = W; t.height = H;
  const tx = t.getContext('2d');
  tx.drawImage(res, 0, 0, W, H);

  let alpha = mask.alpha;
  if (mask.seg && mask.edit) {
    try {
      const after = await segment(t);
      if (after) {
        const k = document.createElement('canvas'); k.width = after.w; k.height = after.h;
        const kx = k.getContext('2d'), id = kx.createImageData(after.w, after.h);
        const b = mask.seg;
        for (let y = 0; y < after.h; y++) for (let x = 0; x < after.w; x++) {
          const i = y * after.w + x;
          const bi = Math.min(b.h - 1, Math.floor((y / after.h) * b.h)) * b.w + Math.min(b.w - 1, Math.floor((x / after.w) * b.w));
          const was = b.data[bi], now = after.data[i];
          // new pixels where either picture has clothing; hands, skin and background stay original
          if (now === C.clothes || was === C.clothes) id.data[i * 4 + 3] = 255;
        }
        kx.putImageData(id, 0, 0);
        const keep = dilate(k, 2); // close tiny gaps
        const fin = document.createElement('canvas'); fin.width = W; fin.height = H;
        const fx = fin.getContext('2d');
        fx.drawImage(mask.edit, 0, 0);
        fx.globalCompositeOperation = 'destination-in'; fx.drawImage(keep, 0, 0, W, H);
        if (mask.hands) { fx.globalCompositeOperation = 'source-over'; fx.drawImage(mask.hands, 0, 0); } // hand areas: take the AI's version whole
        const soft = document.createElement('canvas'); soft.width = W; soft.height = H;
        const sx = soft.getContext('2d'); sx.filter = 'blur(1.6px)'; sx.drawImage(fin, 0, 0);
        alpha = soft;
      }
    } catch { /* fall back to the plain mask */ }
  }
  tx.globalCompositeOperation = 'destination-in'; tx.drawImage(alpha, 0, 0);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.drawImage(base, 0, 0); x.drawImage(t, 0, 0);
  return c.toDataURL('image/jpeg', 0.9);
}
