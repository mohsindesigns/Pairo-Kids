// Reading client inputs (data URLs or public http(s) URLs) safely.
import dns from 'node:dns/promises';
import net from 'node:net';
import sharp from 'sharp';

export class BadInput extends Error { constructor(m) { super(m); this.status = 400; } }

const PRIVATE = [/^0\./, /^10\./, /^127\./, /^169\.254\./, /^172\.(1[6-9]|2\d|3[01])\./, /^192\.168\./, /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./, /^::1$/, /^f[cd]/i, /^fe80/i, /^::ffff:(10|127|192\.168|169\.254)\./i];
const allowPrivate = () => process.env.ALLOW_PRIVATE_URLS === '1';

export async function assertPublicUrl(raw) {
  let u;
  try { u = new URL(raw); } catch { throw new BadInput('Not a valid URL.'); }
  if (!['http:', 'https:'].includes(u.protocol)) throw new BadInput('Only http(s) URLs are allowed.');
  if (allowPrivate()) return u;
  const host = u.hostname.replace(/^\[|\]$/g, '');
  const addrs = net.isIP(host) ? [host] : (await dns.lookup(host, { all: true }).catch(() => [])).map((a) => a.address);
  if (!addrs.length) throw new BadInput(`Could not resolve ${host}.`);
  if (addrs.some((a) => PRIVATE.some((r) => r.test(a)))) throw new BadInput('That URL points to a private address.');
  return u;
}

// data:...;base64,... or http(s) URL → Buffer (size-capped)
export async function readInput(src, maxBytes, label) {
  if (typeof src !== 'string' || !src) throw new BadInput(`${label} is missing.`);
  if (src.startsWith('data:')) {
    const m = /^data:([\w/+.-]+)?(;base64)?,(.*)$/s.exec(src);
    if (!m || !m[2]) throw new BadInput(`${label} must be a base64 data URL.`);
    const buf = Buffer.from(m[3], 'base64');
    if (buf.length > maxBytes) throw new BadInput(`${label} is too large (max ${Math.round(maxBytes / 1048576)} MB).`);
    return buf;
  }
  const u = await assertPublicUrl(src);
  const res = await fetch(u, { redirect: 'error', signal: AbortSignal.timeout(30000) }).catch((e) => { throw new BadInput(`Could not download ${label}: ${e.message}`); });
  if (!res.ok) throw new BadInput(`Could not download ${label} (HTTP ${res.status}).`);
  const len = Number(res.headers.get('content-length') || 0);
  if (len > maxBytes) throw new BadInput(`${label} is too large (max ${Math.round(maxBytes / 1048576)} MB).`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > maxBytes) throw new BadInput(`${label} is too large (max ${Math.round(maxBytes / 1048576)} MB).`);
  return buf;
}

// Any common image → upright PNG, between 256 and 2048 px on the long side
export async function toPng(buf, label) {
  let meta;
  try { meta = await sharp(buf).metadata(); } catch { throw new BadInput(`${label} is not a readable image.`); }
  if (!meta.width || !meta.height) throw new BadInput(`${label} is not a readable image.`);
  if (Math.min(meta.width, meta.height) < 256) throw new BadInput(`${label} is too small (at least 256 × 256 px).`);
  return sharp(buf).rotate().resize(2048, 2048, { fit: 'inside', withoutEnlargement: true }).png().toBuffer();
}

export const isGlb = (buf) => buf.length > 20 && buf.readUInt32LE(0) === 0x46546c67;
