import crypto from 'node:crypto';
import { get, run, now } from './db.js';

export function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const h = crypto.scryptSync(String(pw), salt, 64).toString('hex');
  return salt + ':' + h;
}
export function checkPassword(pw, stored) {
  if (!stored) return false;
  const [salt, h] = stored.split(':');
  const a = Buffer.from(h, 'hex');
  const b = crypto.scryptSync(String(pw), salt, 64);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function parseCookies(req) {
  const out = {};
  (req.headers.cookie || '').split(';').forEach((p) => {
    const i = p.indexOf('=');
    if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim());
  });
  return out;
}

const COOKIE = { admin: 'asid', customer: 'csid' };
const DAYS = { admin: 7, customer: 30 };

export function startSession(res, kind, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const exp = new Date(Date.now() + DAYS[kind] * 864e5);
  run('INSERT INTO sessions (token, kind, user_id, expires_at) VALUES (?, ?, ?, ?)', token, kind, userId, exp.toISOString());
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE[kind]}=${token}; HttpOnly; Path=/; SameSite=Lax; Expires=${exp.toUTCString()}${secure}`);
}

export function endSession(req, res, kind) {
  const t = parseCookies(req)[COOKIE[kind]];
  if (t) run('DELETE FROM sessions WHERE token = ?', t);
  res.setHeader('Set-Cookie', `${COOKIE[kind]}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`);
}

export function sessionUser(req, kind) {
  const t = parseCookies(req)[COOKIE[kind]];
  if (!t) return null;
  const s = get('SELECT * FROM sessions WHERE token = ? AND kind = ?', t, kind);
  if (!s || s.expires_at < now()) return null;
  return kind === 'admin'
    ? get(`SELECT id, email, name, COALESCE(role, 'owner') AS role FROM admins WHERE id = ?`, s.user_id)
    : get('SELECT id, email, name, phone FROM customers WHERE id = ?', s.user_id);
}

export function requireAdmin(req, res, next) {
  const a = sessionUser(req, 'admin');
  if (!a) return res.status(401).json({ error: 'Not signed in' });
  req.admin = a;
  next();
}

// Keys, staff and store settings are owner-only
export function requireOwner(req, res, next) {
  if (!req.admin || req.admin.role !== 'owner') return res.status(403).json({ error: 'Only the store owner can do this.' });
  next();
}
