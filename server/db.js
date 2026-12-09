// SQLite database (Node's built-in node:sqlite — no native build needed).
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = process.env.DATA_DIR || path.join(here, 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

export const db = new DatabaseSync(path.join(DATA_DIR, 'store.db'));
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

export const all = (sql, ...p) => db.prepare(sql).all(...p).map((r) => ({ ...r }));
export const get = (sql, ...p) => { const r = db.prepare(sql).get(...p); return r ? { ...r } : null; };
export const run = (sql, ...p) => db.prepare(sql).run(...p);

export function tx(fn) {
  db.exec('BEGIN');
  try { const r = fn(); db.exec('COMMIT'); return r; }
  catch (e) { db.exec('ROLLBACK'); throw e; }
}

export const now = () => new Date().toISOString();

db.exec(`
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);

CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL, slug TEXT UNIQUE NOT NULL, description TEXT DEFAULT '',
  sort INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL, slug TEXT UNIQUE NOT NULL,
  description TEXT DEFAULT '', details TEXT DEFAULT '',
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  price INTEGER NOT NULL,              -- cents
  compare_at INTEGER,                  -- cents, optional "was" price
  images TEXT DEFAULT '[]',            -- JSON array of URLs
  status TEXT DEFAULT 'active',        -- active | draft | archived
  featured INTEGER DEFAULT 0,
  rack_slot INTEGER,                   -- position on the homepage 3D rack (NULL = not on it)
  badge TEXT DEFAULT '',
  created_at TEXT, updated_at TEXT
);

CREATE TABLE IF NOT EXISTS variants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  sku TEXT, size TEXT NOT NULL, color TEXT DEFAULT '', color_hex TEXT DEFAULT '',
  image TEXT DEFAULT '', price INTEGER, stock INTEGER DEFAULT 0, sort INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT UNIQUE NOT NULL, name TEXT DEFAULT '', phone TEXT DEFAULT '',
  password_hash TEXT, created_at TEXT
);

CREATE TABLE IF NOT EXISTS admins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT UNIQUE NOT NULL, name TEXT DEFAULT '', password_hash TEXT NOT NULL, created_at TEXT
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY, kind TEXT NOT NULL, user_id INTEGER NOT NULL, expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  number INTEGER UNIQUE NOT NULL,
  token TEXT NOT NULL,
  customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
  email TEXT NOT NULL, phone TEXT DEFAULT '', name TEXT NOT NULL,
  address TEXT NOT NULL,               -- JSON
  subtotal INTEGER, discount INTEGER DEFAULT 0, shipping INTEGER DEFAULT 0, tax INTEGER DEFAULT 0, total INTEGER,
  currency TEXT,
  status TEXT DEFAULT 'pending',       -- pending | paid | processing | shipped | delivered | cancelled | refunded
  payment_status TEXT DEFAULT 'unpaid',-- unpaid | paid | refunded | failed
  payment_method TEXT DEFAULT 'stripe',
  stripe_session TEXT, stripe_payment_intent TEXT,
  shipping_method TEXT, shipping_rate_id INTEGER,
  carrier TEXT DEFAULT '', tracking_number TEXT DEFAULT '', tracking_url TEXT DEFAULT '',
  coupon_code TEXT DEFAULT '', notes TEXT DEFAULT '',
  stock_released INTEGER DEFAULT 0,
  created_at TEXT, updated_at TEXT
);

CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER, variant_id INTEGER,
  name TEXT, sku TEXT, size TEXT, color TEXT, image TEXT,
  price INTEGER, qty INTEGER
);

CREATE TABLE IF NOT EXISTS order_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  type TEXT, message TEXT, actor TEXT, created_at TEXT
);

CREATE TABLE IF NOT EXISTS shipping_zones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL, countries TEXT NOT NULL DEFAULT '["*"]'
);

CREATE TABLE IF NOT EXISTS shipping_rates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  zone_id INTEGER NOT NULL REFERENCES shipping_zones(id) ON DELETE CASCADE,
  name TEXT NOT NULL, price INTEGER NOT NULL DEFAULT 0, free_over INTEGER,
  min_days INTEGER, max_days INTEGER, active INTEGER DEFAULT 1
);

CREATE TABLE IF NOT EXISTS coupons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE NOT NULL, type TEXT NOT NULL,  -- percent | fixed | free_shipping
  value INTEGER DEFAULT 0, min_subtotal INTEGER DEFAULT 0,
  usage_limit INTEGER, used_count INTEGER DEFAULT 0, expires_at TEXT, active INTEGER DEFAULT 1
);

CREATE TABLE IF NOT EXISTS subscribers (email TEXT PRIMARY KEY, created_at TEXT);
`);

// ---------- v3 additions (safe to run on existing databases) ----------
function addColumn(table, col, def) {
  if (!all(`PRAGMA table_info(${table})`).some((c) => c.name === col)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
}
addColumn('products', 'seo_title', "TEXT DEFAULT ''");
addColumn('products', 'seo_description', "TEXT DEFAULT ''");
addColumn('products', 'tags', "TEXT DEFAULT ''");
addColumn('categories', 'image', "TEXT DEFAULT ''");
addColumn('categories', 'seo_title', "TEXT DEFAULT ''");
addColumn('categories', 'seo_description', "TEXT DEFAULT ''");
addColumn('categories', 'show_in_menu', 'INTEGER DEFAULT 1');
addColumn('customers', 'notes', "TEXT DEFAULT ''");
addColumn('customers', 'tags', "TEXT DEFAULT ''");
addColumn('customers', 'blocked', 'INTEGER DEFAULT 0');
addColumn('coupons', 'once_per_customer', 'INTEGER DEFAULT 0');
addColumn('coupons', 'description', "TEXT DEFAULT ''");
addColumn('admins', 'role', "TEXT DEFAULT 'owner'");
addColumn('orders', 'packed_at', 'TEXT');
addColumn('orders', 'shipped_at', 'TEXT');
addColumn('orders', 'delivered_at', 'TEXT');
addColumn('orders', 'paid_at', 'TEXT');

// ---------- 3D rack: models made by the Pairo Kids 3D service (or the built-in ones) ----------
addColumn('products', 'rack_scale', 'REAL DEFAULT 1');   // relative garment size on the rack
addColumn('products', 'rack_h', 'INTEGER');              // photo height on the 2D (no-WebGL) rack
db.exec(`CREATE TABLE IF NOT EXISTS product_models (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  color TEXT NOT NULL DEFAULT '',
  source TEXT DEFAULT 'service',      -- service | builtin
  status TEXT NOT NULL DEFAULT 'ready', -- queued | processing | ready | failed (latest job)
  stage TEXT DEFAULT '', progress INTEGER DEFAULT 0, error TEXT DEFAULT '',
  job_id TEXT DEFAULT '',
  rack_url TEXT DEFAULT '', detail_url TEXT DEFAULT '', preview_url TEXT DEFAULT '', -- current files (kept while a new one is made)
  meta TEXT DEFAULT '{}',
  created_at TEXT, updated_at TEXT,
  UNIQUE(product_id, color)
);`);
addColumn('product_models', 'job_auth', "TEXT DEFAULT 'key'"); // identity that made the job at the 3D service: key (Tripo) | token

db.exec(`
CREATE TABLE IF NOT EXISTS contact_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL, email TEXT NOT NULL, topic TEXT DEFAULT '', order_number TEXT DEFAULT '',
  message TEXT NOT NULL, status TEXT DEFAULT 'new', created_at TEXT
);`);

db.exec(`
CREATE TABLE IF NOT EXISTS pages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT UNIQUE NOT NULL, title TEXT NOT NULL, body TEXT DEFAULT '',
  seo_title TEXT DEFAULT '', seo_description TEXT DEFAULT '',
  status TEXT DEFAULT 'published', show_in_footer INTEGER DEFAULT 1, sort INTEGER DEFAULT 0, updated_at TEXT
);
CREATE TABLE IF NOT EXISTS promotions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL, type TEXT NOT NULL DEFAULT 'percent',   -- percent | fixed
  value INTEGER NOT NULL DEFAULT 0,                             -- percent, or cents
  scope TEXT NOT NULL DEFAULT 'all',                            -- all | category | product
  target_ids TEXT DEFAULT '[]', badge TEXT DEFAULT 'Sale',
  starts_at TEXT, ends_at TEXT, active INTEGER DEFAULT 1, created_at TEXT
);
CREATE TABLE IF NOT EXISTS carriers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL, tracking_url TEXT DEFAULT '', active INTEGER DEFAULT 1, sort INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS email_templates (
  key TEXT PRIMARY KEY, name TEXT, subject TEXT, body TEXT,
  enabled INTEGER DEFAULT 1, delay_hours REAL DEFAULT 0, ai_personalize INTEGER DEFAULT 0, updated_at TEXT
);
CREATE TABLE IF NOT EXISTS email_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  to_email TEXT, subject TEXT, html TEXT, template TEXT, order_id INTEGER, customer_id INTEGER,
  status TEXT, error TEXT DEFAULT '', ai INTEGER DEFAULT 0, created_at TEXT
);
CREATE TABLE IF NOT EXISTS email_jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  template TEXT NOT NULL, order_id INTEGER, to_email TEXT, send_at TEXT NOT NULL,
  status TEXT DEFAULT 'scheduled', created_at TEXT
);
`);

export function getSettings() {
  const o = {};
  for (const r of all('SELECT key, value FROM settings')) o[r.key] = r.value;
  return o;
}
export function setSetting(k, v) {
  run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', k, String(v ?? ''));
}
