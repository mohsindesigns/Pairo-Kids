// API keys saved from the back office are encrypted (AES-256-GCM) with APP_SECRET from .env.
// A key saved in the back office wins over the same name in .env.
import crypto from 'node:crypto';
import { get, run } from './db.js';

export const KEYS = {
  STRIPE_SECRET_KEY: { label: 'Stripe secret key', group: 'Payments', hint: 'sk_test_… or sk_live_…' },
  STRIPE_WEBHOOK_SECRET: { label: 'Stripe webhook signing secret', group: 'Payments', hint: 'whsec_…' },
  ANTHROPIC_API_KEY: { label: 'Claude (Anthropic) API key', group: 'AI', hint: 'sk-ant-… — powers AI writing and email personalisation' },
  OPENAI_API_KEY: { label: 'OpenAI API key', group: 'AI', hint: 'sk-… — powers the AI virtual try-on' },
  TRIPO_API_KEY: { label: 'Tripo API key', group: '3D', hint: 'tsk_… — makes 3D models of your products (billed to this key)' },
  RACK3D_SERVICE_TOKEN: { label: '3D service token', group: '3D', hint: 'Access token for the Pairo Kids 3D service' },
  RESEND_API_KEY: { label: 'Resend API key', group: 'Email', hint: 're_… — easiest way to send email' },
  SMTP_PASS: { label: 'SMTP password', group: 'Email', hint: 'Only if you send through SMTP' }
};

function aesKey() {
  const s = process.env.APP_SECRET;
  if (!s) throw new Error('APP_SECRET is missing from .env');
  return crypto.createHash('sha256').update(s).digest();
}

export function setSecret(name, value) {
  if (!KEYS[name]) throw new Error('Unknown key');
  if (!value) { run('DELETE FROM settings WHERE key = ?', 'secret.' + name); return; }
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', aesKey(), iv);
  const enc = Buffer.concat([c.update(String(value), 'utf8'), c.final()]);
  const blob = [iv, c.getAuthTag(), enc].map((b) => b.toString('base64')).join('.');
  run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', 'secret.' + name, blob);
}

function fromDb(name) {
  const r = get('SELECT value FROM settings WHERE key = ?', 'secret.' + name);
  if (!r) return '';
  try {
    const [iv, tag, enc] = r.value.split('.').map((x) => Buffer.from(x, 'base64'));
    const d = crypto.createDecipheriv('aes-256-gcm', aesKey(), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(enc), d.final()]).toString('utf8');
  } catch { return ''; }
}

export function getSecret(name) { return fromDb(name) || process.env[name] || ''; }

export function describeSecrets() {
  return Object.entries(KEYS).map(([name, meta]) => {
    const db = fromDb(name), env = process.env[name] || '';
    const v = db || env;
    return { name, ...meta, set: !!v, source: db ? 'back office' : env ? '.env file' : null, preview: v ? '••••' + v.slice(-4) : '' };
  });
}

// Make sure .env has an APP_SECRET (called once at boot).
export function ensureAppSecret(envPath, fs, dataDir) {
  if (process.env.APP_SECRET) return;
  // In production keep it on the persistent data volume (a container's .env is lost on redeploy)
  if (process.env.NODE_ENV === 'production' && dataDir) {
    const f = dataDir + '/.app-secret';
    fs.mkdirSync(dataDir, { recursive: true });
    if (!fs.existsSync(f)) fs.writeFileSync(f, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
    process.env.APP_SECRET = fs.readFileSync(f, 'utf8').trim();
    return;
  }
  const s = crypto.randomBytes(32).toString('hex');
  const prev = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : '';
  fs.writeFileSync(envPath, prev + (prev && !prev.endsWith('\n') ? '\n' : '') + `# Encrypts API keys saved in the back office. Don't change or lose it.\nAPP_SECRET=${s}\n`);
  process.env.APP_SECRET = s;
}
