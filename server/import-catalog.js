// Imports the Pairo Kids catalog (server/catalog/pairo-kids-final-catalog.json) into the store database.
// Safe to re-run: categories, products (by slug) and variants (by SKU) are updated in place, never duplicated.
//   npm run import:catalog            → products go live (status "active")
//   npm run import:catalog -- --draft → products are imported as drafts
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { all, get, run, tx, now, setSetting } from './db.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const FILE = path.join(here, 'catalog', 'pairo-kids-final-catalog.json');
const PUBLIC = path.join(here, '..', 'public');
const STATUS = process.argv.includes('--draft') ? 'draft' : 'active';

const CATEGORIES = {
  'Boys Clothing': ['boys-clothing', 'Shirt and shorts sets, tees and cargo outfits for little boys.'],
  'Girls Clothing': ['girls-clothing', 'Ruffles, florals, denim and sparkle for little girls.'],
  'Kids Clothing': ['kids-clothing', 'Easy summer sets for every little one.']
};

// The garment's CM label is the child's height. Map it onto the store's size chart (server/fit.js)
// so the shop size filter, baby/toddler filter and "Find their size" all work with these products.
const SIZE_BY_CM = { 70: '6-12M', 80: '12-18M', 90: '18-24M', 100: '3Y' };

const HEX = {
  cream: '#EFE6D2', grey: '#9A9A9A', 'sky blue': '#8EC5E8', charcoal: '#3F4144', white: '#F7F7F5', black: '#1B1B1D',
  lime: '#C6E14B', mocha: '#8A6A52', olive: '#6B7045', yellow: '#F6E27A', 'blush beige': '#EBD3C4', pink: '#F2A7C3',
  blue: '#7FA7D9', 'light pink': '#F6CFDC', 'bright pink': '#EC5C9A', lavender: '#C9B6E4', peach: '#F7C4A5',
  'light blue': '#AFD3EE', navy: '#22304F', aqua: '#7FD6D2', 'pastel blue': '#BCD8F0', 'pastel peach': '#F8D3BC',
  'multicolor pastel': '#E8C9E0'
};
const hexFor = (color) => HEX[color.split('/')[0].trim().toLowerCase()] || '';

const catalog = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const missing = catalog.filter((p) => !fs.existsSync(path.join(PUBLIC, p.image)));
if (missing.length) {
  console.error(`[import] ${missing.length} image(s) missing under public/, e.g. ${missing[0].image}`);
  process.exit(1);
}

const details = (p) => [
  `${p.subcategory} · ${p.color}`,
  'Sizes (garment label → child height & age):',
  ...p.size_variations.map((v) => `• ${v.size} cm — approx. ${v.age}`),
  'Machine wash cold, inside out. Do not bleach.'
].join('\n');

const stats = { categories: 0, created: 0, updated: 0, variants: 0 };

tx(() => {
  const catId = {};
  let sort = (get('SELECT MAX(sort) AS m FROM categories')?.m ?? -1) + 1;
  for (const [name, [slug, description]] of Object.entries(CATEGORIES)) {
    let c = get('SELECT id FROM categories WHERE slug = ?', slug);
    if (!c) { c = { id: Number(run('INSERT INTO categories (name, slug, description, sort) VALUES (?, ?, ?, ?)', name, slug, description, sort++).lastInsertRowid) }; stats.categories++; }
    catId[name] = c.id;
  }

  for (const p of catalog) {
    const vals = [p.name, p.description, details(p), catId[p.category], p.sale_price * 100, p.original_price * 100,
      JSON.stringify(p.images?.length ? p.images : [p.image]), STATUS, `${p.subcategory}, ${p.category}`, now()];
    let prod = get('SELECT id FROM products WHERE slug = ?', p.slug);
    if (prod) {
      run('UPDATE products SET name=?, description=?, details=?, category_id=?, price=?, compare_at=?, images=?, status=?, tags=?, updated_at=? WHERE id=?', ...vals, prod.id);
      stats.updated++;
    } else {
      prod = { id: Number(run('INSERT INTO products (name, description, details, category_id, price, compare_at, images, status, tags, updated_at, slug, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)', ...vals, p.slug, now()).lastInsertRowid) };
      stats.created++;
    }

    p.size_variations.forEach((v, i) => {
      const size = SIZE_BY_CM[v.size];
      if (!size) throw new Error(`No size mapping for ${v.size} cm (${v.sku})`);
      const row = [prod.id, size, p.color, hexFor(p.color), v.image || p.image, v.stock, i];
      const existing = get('SELECT id FROM variants WHERE sku = ?', v.sku);
      if (existing) run('UPDATE variants SET product_id=?, size=?, color=?, color_hex=?, image=?, stock=?, sort=?, price=NULL WHERE id=?', ...row, existing.id);
      else run('INSERT INTO variants (product_id, size, color, color_hex, image, stock, sort, sku) VALUES (?,?,?,?,?,?,?,?)', ...row, v.sku);
      stats.variants++;
    });
  }
  setSetting('currency', 'pkr');
});

const live = all(`SELECT c.name, COUNT(p.id) AS n FROM categories c JOIN products p ON p.category_id = c.id AND p.status = 'active' GROUP BY c.id ORDER BY c.sort`);
console.log(`[import] ${stats.created} created, ${stats.updated} updated, ${stats.variants} variants, ${stats.categories} new categories. Status: ${STATUS}. Currency: PKR.`);
console.log('[import] Active products per category:', live.map((r) => `${r.name} ${r.n}`).join(' · '));
