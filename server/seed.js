// First-run data: settings, categories, the 10 rack products, shipping, a coupon and the admin user.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { all, get, run, tx, now, setSetting, getSettings } from './db.js';
import { hashPassword } from './auth.js';
import { seedTemplates } from './email.js';
import { seedContent } from './content.js';

export const SIZES = ['0-3M', '3-6M', '6-12M', '12-18M', '18-24M', '2Y', '3Y', '4Y', '5Y'];

const DEFAULT_SETTINGS = {
  store_name: 'Pairo Kids',
  brand_word: 'PAIRO',
  currency: 'pkr',
  tax_rate: '0',
  order_seq: '1000',
  low_stock: '3',
  announcement: 'Free delivery across Pakistan on orders over PKR 5,000 · Easy 30-day returns',
  support_email: '',
  return_policy: 'Unworn pieces with tags can be returned within 30 days for a full refund.'
};

const CATS = [
  ['Coats & Jackets', 'coats-jackets', 'Warm layers for park days and puddles.'],
  ['Knitwear', 'knitwear', 'Soft knits that never itch.'],
  ['Shirts', 'shirts', 'Little button-ups for big occasions.'],
  ['Sweats & Hoodies', 'sweats-hoodies', 'Cosy, washable, made to be lived in.'],
  ['Tees', 'tees', 'Everyday basics in soft cotton jersey.']
];

// Rack order matches the 3D models (do not reorder: slot i = 3D hanger i).
const RACK = [
  { name: 'Long Overcoat', cat: 'coats-jackets', price: 6800, from: 3, badge: 'Bestseller',
    desc: 'A proper little coat with a soft brushed lining, roomy raglan sleeves and big buttons small hands can manage.',
    colors: [['Camel', '#B98E5A', 'long-overcoat-1'], ['Charcoal', '#4A4A4C', 'long-overcoat-2']] },
  { name: 'Gull Knit Vest', cat: 'knitwear', price: 3800, from: 2,
    desc: 'A cheerful knitted vest to layer over tees and shirts. Wide neck opening for easy on, easy off.',
    colors: [['Signal', '#D9531E', 'gull-knit-vest-1'], ['Black', '#1B1B1D', 'gull-knit-vest-2']] },
  { name: 'Trucker Jacket', cat: 'coats-jackets', price: 5200, from: 3, badge: 'New',
    desc: 'A washed denim jacket softened for little arms, with snap buttons and two chest pockets for treasures.',
    colors: [['Raw Indigo', '#2B3E66', 'trucker-jacket-1'], ['Washed Black', '#3A3A3A', 'trucker-jacket-2']] },
  { name: 'Oxford Stripe Shirt', cat: 'shirts', price: 3200, from: 2,
    desc: 'A breathable cotton oxford in a classic stripe. Smart enough for birthdays, soft enough for naps.',
    colors: [['Blue Stripe', '#A9C4E6', 'oxford-stripe-shirt-1'], ['Red Stripe', '#C4544A', 'oxford-stripe-shirt-2']] },
  { name: 'Loopback Crew', cat: 'sweats-hoodies', price: 3400, from: 0,
    desc: 'A loopback cotton sweatshirt with a shoulder snap so it slips over little heads without fuss.',
    colors: [['Forest', '#2F5A45', 'loopback-crew-1'], ['Heather', '#B5B5B3', 'loopback-crew-2']] },
  { name: 'Boxy Tee', cat: 'tees', price: 1800, from: 0,
    desc: 'An everyday tee in soft, heavyweight cotton jersey that holds its shape wash after wash.',
    colors: [['Black', '#141414', 'boxy-tee-1'], ['Bone', '#EFEBE0', 'boxy-tee-2']] },
  { name: 'Heavy Hoodie', cat: 'sweats-hoodies', price: 4200, from: 2, badge: 'Bestseller',
    desc: 'Our cosiest hoodie: brushed inside, roomy hood, kangaroo pocket and ribbed cuffs that stay put.',
    colors: [['Ecru', '#EDE6D6', 'heavy-hoodie-1'], ['Charcoal', '#5B5B5D', 'heavy-hoodie-2']] },
  { name: 'Dyed Hoodie', cat: 'sweats-hoodies', price: 4200, from: 2,
    desc: 'A garment-dyed hoodie with a lived-in look from day one. Every piece is a little different.',
    colors: [['Rust', '#A44A2A', 'dyed-hoodie-1'], ['Navy', '#1F2B4A', 'dyed-hoodie-2']] },
  { name: 'Work Overshirt', cat: 'shirts', price: 3600, from: 3,
    desc: 'A sturdy cotton overshirt for climbing, digging and exploring. Wear it open as a light jacket.',
    colors: [['Olive', '#77805E', 'work-overshirt-1'], ['Sand', '#D8C7A4', 'work-overshirt-2']] },
  { name: 'Pocket Tee', cat: 'tees', price: 1600, from: 0, badge: 'Essential',
    desc: 'A soft cotton tee with a chest pocket. The one they will reach for every morning.',
    colors: [['White', '#F7F7F5', 'pocket-tee-1'], ['Stone', '#B8B8B6', 'pocket-tee-2']] }
];

const DETAILS = '100% cotton\nMachine wash cold, tumble dry low\nNickel-free snaps and buttons\nTagless neck label for sensitive skin';

const slugify = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export { slugify };

function ensureAdmin(rootDir) {
  if (get('SELECT id FROM admins LIMIT 1')) return;
  let email = process.env.ADMIN_EMAIL, pw = process.env.ADMIN_PASSWORD;
  if (!email || !pw) {
    email = email || 'admin@store.local';
    pw = crypto.randomBytes(9).toString('base64url');
    const envPath = path.join(rootDir, '.env');
    const prev = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : '';
    fs.writeFileSync(envPath, prev + (prev && !prev.endsWith('\n') ? '\n' : '') + `ADMIN_EMAIL=${email}\nADMIN_PASSWORD=${pw}\n`);
    console.log(`[seed] Created admin ${email}. The password is saved in .env (ADMIN_PASSWORD).`);
  }
  run('INSERT INTO admins (email, name, password_hash, created_at) VALUES (?, ?, ?, ?)', email.toLowerCase(), 'Store admin', hashPassword(pw), now());
}

export function seed(rootDir) {
  const s = getSettings();
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) if (s[k] === undefined) setSetting(k, v);
  ensureAdmin(rootDir);
  seedTemplates();
  seedContent();
  if (!get('SELECT 1 FROM carriers LIMIT 1')) {
    [['USPS', 'https://tools.usps.com/go/TrackConfirmAction?tLabels={tracking}'], ['UPS', 'https://www.ups.com/track?tracknum={tracking}'],
      ['FedEx', 'https://www.fedex.com/fedextrack/?trknbr={tracking}'], ['DHL Express', 'https://www.dhl.com/global-en/home/tracking/tracking-express.html?tracking-id={tracking}'],
      ['Royal Mail', 'https://www.royalmail.com/track-your-item#/tracking-results/{tracking}'], ['Local courier', '']]
      .forEach(([n, u], i) => run('INSERT INTO carriers (name, tracking_url, sort) VALUES (?, ?, ?)', n, u, i));
  }
  // older orders placed before customer records existed
  for (const o of all('SELECT DISTINCT email, name, phone FROM orders WHERE customer_id IS NULL')) {
    let c = get('SELECT id FROM customers WHERE email = ?', o.email);
    if (!c) c = { id: Number(run('INSERT INTO customers (email, name, phone, created_at) VALUES (?, ?, ?, ?)', o.email, o.name, o.phone || '', now()).lastInsertRowid) };
    run('UPDATE orders SET customer_id = ? WHERE email = ? AND customer_id IS NULL', c.id, o.email);
  }
  if (get('SELECT id FROM products LIMIT 1')) return;

  tx(() => {
    CATS.forEach(([n, sl, d], i) => run('INSERT INTO categories (name, slug, description, sort) VALUES (?, ?, ?, ?)', n, sl, d, i));
    const catId = Object.fromEntries(all('SELECT id, slug FROM categories').map((c) => [c.slug, c.id]));
    let seedN = 7;
    const rnd = () => { seedN = (seedN * 9301 + 49297) % 233280; return seedN / 233280; };

    RACK.forEach((p, slot) => {
      const images = p.colors.map((c) => `/assets/products/${c[2]}.webp`);
      const r = run(`INSERT INTO products (name, slug, description, details, category_id, price, images, status, featured, rack_slot, badge, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?)`,
        p.name, slugify(p.name), p.desc, DETAILS, catId[p.cat], p.price, JSON.stringify(images), slot < 6 ? 1 : 0, slot, p.badge || '', now(), now());
      const pid = Number(r.lastInsertRowid);
      let sort = 0;
      p.colors.forEach(([label, hex, file]) => {
        SIZES.slice(p.from).forEach((size) => {
          const sku = `${slugify(p.name).split('-').map((w) => w[0]).join('').toUpperCase()}-${slugify(label).slice(0, 3).toUpperCase()}-${size.replace(/[^0-9A-Z]/gi, '')}`;
          run('INSERT INTO variants (product_id, sku, size, color, color_hex, image, stock, sort) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            pid, sku, size, label, hex, `/assets/products/${file}.webp`, Math.floor(rnd() * 14) + 2, sort++);
        });
      });
    });

    const dom = Number(run(`INSERT INTO shipping_zones (name, countries) VALUES ('Pakistan', '["PK"]')`).lastInsertRowid);
    run('INSERT INTO shipping_rates (zone_id, name, price, free_over, min_days, max_days) VALUES (?, ?, ?, ?, ?, ?)', dom, 'Standard delivery', 25000, 500000, 3, 5);
    run('INSERT INTO shipping_rates (zone_id, name, price, free_over, min_days, max_days) VALUES (?, ?, ?, ?, ?, ?)', dom, 'Express delivery', 50000, null, 1, 2);
    const intl = Number(run(`INSERT INTO shipping_zones (name, countries) VALUES ('Rest of world', '["*"]')`).lastInsertRowid);
    run('INSERT INTO shipping_rates (zone_id, name, price, free_over, min_days, max_days) VALUES (?, ?, ?, ?, ?, ?)', intl, 'International tracked', 450000, 4000000, 7, 14);

    run(`INSERT INTO coupons (code, type, value, min_subtotal) VALUES ('WELCOME10', 'percent', 10, 0)`);
  });
  console.log('[seed] Store seeded with 10 products, shipping zones and coupon WELCOME10.');
}
