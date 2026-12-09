// Reset a back-office password from the command line (for when you're locked out and email isn't set up).
//   npm run admin:reset                      → new random password for the store owner
//   npm run admin:reset -- you@shop.com      → reset that admin
//   npm run admin:reset -- you@shop.com "My new password"
// Signs that admin out everywhere and, for the .env admin, updates ADMIN_PASSWORD in .env too.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { get, run } from './db.js';
import { hashPassword } from './auth.js';

const [emailArg, pwArg] = process.argv.slice(2);
const admin = emailArg
  ? get('SELECT id, email FROM admins WHERE email = ?', emailArg.trim().toLowerCase())
  : get(`SELECT id, email FROM admins ORDER BY (role = 'owner') DESC, id LIMIT 1`);
if (!admin) { console.error(`No back-office user found${emailArg ? ' with email ' + emailArg : ''}.`); process.exit(1); }

const pw = pwArg || 'Pairo-' + crypto.randomBytes(6).toString('base64url') + '-' + crypto.randomInt(10, 99);
if (pw.length < 10) { console.error('Please use a password with at least 10 characters.'); process.exit(1); }

run('UPDATE admins SET password_hash = ? WHERE id = ?', hashPassword(pw), admin.id);
run(`DELETE FROM sessions WHERE kind = 'admin' AND user_id = ?`, admin.id);

const envPath = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.env');
if (fs.existsSync(envPath)) {
  let env = fs.readFileSync(envPath, 'utf8');
  const envEmail = (env.match(/^ADMIN_EMAIL=(.*)$/m) || [])[1];
  if (envEmail && envEmail.trim().toLowerCase() === admin.email && /^ADMIN_PASSWORD=.*$/m.test(env)) {
    fs.writeFileSync(envPath, env.replace(/^ADMIN_PASSWORD=.*$/m, 'ADMIN_PASSWORD=' + pw));
  }
}

console.log('\n  Back-office password reset ✓');
console.log('  Email:    ' + admin.email);
console.log('  Password: ' + pw);
console.log('\n  Sign in at /admin, then change it under Store settings.\n');
