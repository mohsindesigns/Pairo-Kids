// Job store (node:sqlite) + small crypto helpers for keeping the client's AI key while a job runs.
import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const DATA_DIR = path.resolve(process.env.DATA_DIR || './data');
export const FILES_DIR = path.join(DATA_DIR, 'files');
export const WORK_DIR = path.join(DATA_DIR, 'work');
for (const d of [DATA_DIR, FILES_DIR, WORK_DIR]) fs.mkdirSync(d, { recursive: true });

const db = new DatabaseSync(path.join(DATA_DIR, 'service.db'));
db.exec(`PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;
CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  kind TEXT NOT NULL,                 -- 'generate' (photos → Tripo) or 'import' (client's own model)
  status TEXT NOT NULL,               -- queued | processing | ready | failed
  stage TEXT DEFAULT '',              -- uploading | generating | downloading | optimising
  progress INTEGER DEFAULT 0,
  error TEXT DEFAULT '',
  name TEXT DEFAULT '',
  external_id TEXT DEFAULT '',
  opts TEXT DEFAULT '{}',
  views TEXT DEFAULT '[]',            -- which photo views were given
  key_enc TEXT DEFAULT '',            -- client's Tripo key, encrypted, wiped when the job ends
  tripo_task TEXT DEFAULT '',
  callback_url TEXT DEFAULT '',
  files TEXT DEFAULT '{}',
  meta TEXT DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  finished_at TEXT
);
CREATE INDEX IF NOT EXISTS jobs_owner ON jobs(owner, created_at);
CREATE INDEX IF NOT EXISTS jobs_status ON jobs(status);`);

export const now = () => new Date().toISOString();
export const get = (sql, ...a) => db.prepare(sql).get(...a);
export const all = (sql, ...a) => db.prepare(sql).all(...a);
export const run = (sql, ...a) => db.prepare(sql).run(...a);

const J = (s, d) => { try { return JSON.parse(s); } catch { return d; } };
export function loadJob(id) {
  const j = get('SELECT * FROM jobs WHERE id = ?', id);
  if (!j) return null;
  return { ...j, opts: J(j.opts, {}), views: J(j.views, []), files: J(j.files, {}), meta: J(j.meta, {}) };
}
export function updateJob(id, patch) {
  const keys = Object.keys(patch);
  if (!keys.length) return;
  const vals = keys.map((k) => (patch[k] && typeof patch[k] === 'object' ? JSON.stringify(patch[k]) : patch[k]));
  run(`UPDATE jobs SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`, ...vals, now(), id);
}

// Secret for encrypting keys at rest: SERVICE_SECRET env, else generated once into the data folder.
function secret() {
  if (process.env.SERVICE_SECRET) return crypto.createHash('sha256').update(process.env.SERVICE_SECRET).digest();
  const f = path.join(DATA_DIR, '.secret');
  if (!fs.existsSync(f)) fs.writeFileSync(f, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
  return crypto.createHash('sha256').update(fs.readFileSync(f, 'utf8').trim()).digest();
}
const KEY = secret();
export function seal(text) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  const enc = Buffer.concat([c.update(String(text), 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString('base64')).join('.');
}
export function unseal(s) {
  if (!s) return '';
  const [iv, tag, enc] = s.split('.').map((b) => Buffer.from(b, 'base64'));
  const d = crypto.createDecipheriv('aes-256-gcm', KEY, iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]).toString('utf8');
}
// A client is identified by its AI key (never stored in plain form)
export const ownerOf = (key) => crypto.createHash('sha256').update('owner:' + key).digest('hex').slice(0, 32);
export const newId = () => 'm_' + crypto.randomBytes(12).toString('hex');
