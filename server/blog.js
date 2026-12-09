// Blog: posts table, a few starter posts on first run, the public API (/api/blog) and the back-office API (/api/admin/blog).
import express from 'express';
import { db, all, get, run, now } from './db.js';
import { slugify } from './seed.js';

db.exec(`
CREATE TABLE IF NOT EXISTS blog_posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT UNIQUE NOT NULL, title TEXT NOT NULL, excerpt TEXT DEFAULT '', body TEXT DEFAULT '',
  cover TEXT DEFAULT '', tag TEXT DEFAULT '', status TEXT DEFAULT 'published',
  seo_title TEXT DEFAULT '', seo_description TEXT DEFAULT '',
  published_at TEXT, updated_at TEXT
);`);
if (!all('PRAGMA table_info(blog_posts)').some((c) => c.name === 'faq')) db.exec("ALTER TABLE blog_posts ADD COLUMN faq TEXT DEFAULT '[]'");

// FAQ is edited in the back office as plain text:  "Q: question" line, then "A: answer" line(s), blank line between items
export const faqFromText = (t) => String(t || '').split(/\n\s*\n/).map((blk) => {
  const q = (blk.match(/^\s*Q:\s*(.+)$/im) || [])[1];
  const a = (blk.match(/^\s*A:\s*([\s\S]+)$/im) || [])[1];
  return q && a ? { q: q.trim(), a: a.trim().replace(/\s*\n\s*/g, ' ') } : null;
}).filter(Boolean).slice(0, 12);
const faqOf = (p) => { try { return JSON.parse(p.faq || '[]'); } catch { return []; } };

const STARTER = [
  {
    slug: 'how-to-choose-the-right-size', tag: 'Sizing', cover: '/assets/home/season-playwear.png',
    title: 'How to choose the right size for your little one',
    excerpt: 'Our labels show your child’s height in centimetres. Here’s how to measure in a minute and pick a size that fits now — and still fits next month.',
    body: [
      'Buying clothes for a growing child can feel like guesswork. The good news: our sizing is simple. Every Pairo Kids label shows the **height of the child in centimetres**, so once you know how tall your little one is, you’re most of the way there.',
      '## Step 1: Measure their height',
      'Stand your child against a wall with no shoes on and heels together. Place a book flat on top of their head, mark the wall, and measure from the floor to the mark. For babies, measure lying down from the top of the head to the heel.',
      '## Step 2: Match it to our labels',
      '- **70 cm** — about 6–9 months\n- **80 cm** — about 9–12 months\n- **90 cm** — about 1–2 years\n- **100 cm** — about 2–3 years',
      '## Step 3: Between sizes? Size up',
      'Little ones grow quickly, and our sets are cut with room to move. If your child is between two sizes, the bigger one will fit comfortably now and last longer.',
      '## Still not sure?',
      'Try our [size finder](/fit) — enter height and weight and it shows the size that fits and what’s in stock. You can also see the full chart in our [Size guide](/help/size-guide).',
    ].join('\n\n'),
  },
  {
    slug: 'easy-mix-and-match-outfits', tag: 'Style', cover: '/assets/home/mix-denim.png',
    title: '5 easy mix & match outfits for everyday play',
    excerpt: 'A few well-chosen pieces can make a whole week of outfits. Here are five simple combinations that look great and are made for busy days.',
    body: [
      'Getting a little one dressed shouldn’t take long. The secret is choosing pieces that all work together — then every morning is easy.',
      '## 1. Denim and a bright tee',
      'Denim shorts or jeans go with almost everything. Pair them with a bold printed tee for a playful look, or a plain white tee for something classic.',
      '## 2. A soft co-ord set',
      'Matching top-and-bottom sets are the easiest outfit of all — one decision and you’re done. Switch the top with a plain tee to make a second outfit from the same set.',
      '## 3. Cargo shorts for adventures',
      'Pockets for treasures, room to climb. Cargo shorts with a graphic tee are perfect for the park.',
      '## 4. Florals with a neutral',
      'Let one piece do the talking. A floral or printed top looks lovely with cream, beige or denim bottoms.',
      '## 5. Layer up for cooler days',
      'Add a light jacket or hoodie over any tee-and-shorts set when the evening gets chilly.',
      '## Our tip',
      'Pick two or three colours you love and build around them. Everything will match — even when little ones choose their own outfit! Browse the [Boys](/shop/boys-clothing), [Girls](/shop/girls-clothing) and [Kids](/shop/kids-clothing) collections.',
    ].join('\n\n'),
  },
  {
    slug: 'caring-for-kids-clothes', tag: 'Care', cover: '/assets/home/story-stack.png',
    title: 'Caring for kids’ clothes: keep them soft and bright',
    excerpt: 'Little clothes go through a lot. A few simple washing habits keep colours bright, fabrics soft and the fit just right for longer.',
    body: [
      'Kids’ clothes get muddy, sticky and splashed — that’s what they’re for! A little care on wash day helps them look good for longer.',
      '## Wash cold, inside out',
      'Turning clothes inside out protects prints and colours. A cold or cool wash is gentler on fabric and helps keep the fit.',
      '## Skip the bleach',
      'Bleach can weaken fibres and fade colours. For tough stains, treat the spot first and let it soak before washing.',
      '## Go easy on the dryer',
      'High heat can shrink cotton. Air-dry where you can, or use a low setting.',
      '## Treat stains quickly',
      '- **Food and juice:** rinse with cold water as soon as you can.\n- **Grass and mud:** let mud dry, brush it off, then wash.\n- **Crayon:** scrape off what you can before washing.',
      '## Store them well',
      'Fold knitwear rather than hanging it, so it keeps its shape. Keep outgrown pieces clean and folded — they make great hand-me-downs.',
    ].join('\n\n'),
  },
  {
    slug: 'summer-dressing-tips', tag: 'Seasonal', cover: '/assets/home/season-summer.png',
    title: 'Summer dressing tips for little ones',
    excerpt: 'Hot days call for light layers and breathable fabrics. Simple ideas to keep your child cool, comfortable and ready to play all summer.',
    body: [
      'When the weather heats up, comfort comes first. Here’s how to dress little ones for long, sunny days.',
      '## Choose breathable fabrics',
      'Soft cotton lets air move and absorbs sweat, which helps keep skin comfortable. Loose fits are cooler than tight ones.',
      '## Go light in colour',
      'Lighter colours reflect sunlight, so whites, creams and pastels feel cooler than dark shades on bright days.',
      '## Think about sun protection',
      'A hat and light sleeves help protect delicate skin when you’re outside. Plan outdoor play for the cooler parts of the day where you can.',
      '## Pack a spare',
      'Summer means ice cream, water play and sweaty adventures. A spare tee and shorts in your bag makes any spill easy.',
      '## Keep them hydrated',
      'Offer water often — little ones don’t always notice when they’re thirsty.',
      'Find light, breathable sets in our [summer collection](/shop?q=summer).',
    ].join('\n\n'),
  },
];

// first run: add the starter posts (dated a few days apart so the list has an order)
if (!get('SELECT COUNT(*) AS n FROM blog_posts').n) {
  const day = 24 * 3600 * 1000;
  STARTER.forEach((p, i) => {
    const t = new Date(Date.now() - i * 4 * day).toISOString();
    run(`INSERT INTO blog_posts (slug, title, excerpt, body, cover, tag, status, published_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'published', ?, ?)`,
      p.slug, p.title, p.excerpt, p.body, p.cover, p.tag, t, t);
  });
}

const STARTER_FAQ = {
  'how-to-choose-the-right-size': [
    { q: 'What if my child is between two sizes?', a: 'Choose the bigger size. Our sets have room to move, so the larger size fits comfortably now and lasts longer as they grow.' },
    { q: 'How do I measure a baby who can’t stand yet?', a: 'Lay them on a flat surface and measure from the top of the head to the heel, with their legs gently straightened.' },
    { q: 'What if the size isn’t right?', a: 'Unworn pieces with their tags can be returned within 30 days for a full refund — see our Shipping & returns page.' },
  ],
  'easy-mix-and-match-outfits': [
    { q: 'How many pieces make a week of outfits?', a: 'Around three tops and three bottoms in matching colours can make more than a week of different combinations.' },
    { q: 'Can I split a co-ord set?', a: 'Yes! Wear the top and bottom together for an easy outfit, or pair each piece with something else for a fresh look.' },
    { q: 'Which colours are easiest to mix?', a: 'Neutrals like cream, beige, grey and denim go with almost anything — add one bright or printed piece to finish the look.' },
  ],
  'caring-for-kids-clothes': [
    { q: 'Can I tumble dry kids’ clothes?', a: 'If you need to, use a low heat setting. Air-drying is gentlest and helps keep the fit and colours.' },
    { q: 'How do I remove food stains?', a: 'Rinse with cold water as soon as possible, treat the spot, and let it soak before washing as normal.' },
    { q: 'Why wash clothes inside out?', a: 'It protects prints and colours from rubbing in the machine, so they look newer for longer.' },
  ],
  'summer-dressing-tips': [
    { q: 'What fabric is best for hot weather?', a: 'Soft, breathable cotton in a loose fit helps air move and keeps little ones more comfortable.' },
    { q: 'Are light or dark colours better in summer?', a: 'Light colours reflect more sunlight, so whites, creams and pastels usually feel cooler on bright days.' },
    { q: 'What should I pack for a summer day out?', a: 'A spare tee and shorts, a hat, and plenty of water — summer days are full of spills and splashes.' },
  ],
};
for (const [slug, items] of Object.entries(STARTER_FAQ)) {
  run(`UPDATE blog_posts SET faq = ? WHERE slug = ? AND (faq IS NULL OR faq = '' OR faq = '[]')`, JSON.stringify(items), slug);
}

const LIST_COLS = 'id, slug, title, excerpt, cover, tag, published_at, LENGTH(body) AS body_len';

// ---------- public ----------
export const blogPublic = express.Router();
blogPublic.get('/', (req, res) => {
  res.json(all(`SELECT ${LIST_COLS} FROM blog_posts WHERE status = 'published' ORDER BY published_at DESC`));
});
blogPublic.get('/:slug', (req, res) => {
  const p = get(`SELECT * FROM blog_posts WHERE slug = ? AND status = 'published'`, req.params.slug);
  if (!p) return res.status(404).json({ error: 'Post not found.' });
  const related = all(`SELECT ${LIST_COLS} FROM blog_posts WHERE status = 'published' AND id != ? ORDER BY (tag = ?) DESC, published_at DESC LIMIT 3`, p.id, p.tag);
  res.json({ ...p, faq: faqOf(p), related });
});

// ---------- back office ----------
export const blogAdmin = express.Router();
const vals = (b) => {
  const title = String(b.title || '').trim();
  if (!title) { const e = new Error('Please add a title.'); e.status = 400; throw e; }
  return {
    title, slug: slugify(b.slug || title), excerpt: String(b.excerpt || '').trim().slice(0, 400), body: String(b.body || ''),
    cover: String(b.cover || '').trim(), tag: String(b.tag || '').trim().slice(0, 40), status: b.status === 'draft' ? 'draft' : 'published',
    seo_title: String(b.seo_title || ''), seo_description: String(b.seo_description || ''),
    faq: JSON.stringify(Array.isArray(b.faq) ? b.faq : faqFromText(b.faq_text)),
  };
};
blogAdmin.get('/', (req, res) => res.json(all('SELECT * FROM blog_posts ORDER BY COALESCE(published_at, updated_at) DESC')
  .map((p) => ({ ...p, faq_text: faqOf(p).map((x) => `Q: ${x.q}\nA: ${x.a}`).join('\n\n') }))));
blogAdmin.post('/', (req, res) => {
  const v = vals(req.body || {});
  if (get('SELECT 1 FROM blog_posts WHERE slug = ?', v.slug)) return res.status(400).json({ error: 'Another post already uses that URL.' });
  const t = now();
  const r = run(`INSERT INTO blog_posts (slug, title, excerpt, body, cover, tag, status, seo_title, seo_description, faq, published_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    v.slug, v.title, v.excerpt, v.body, v.cover, v.tag, v.status, v.seo_title, v.seo_description, v.faq, v.status === 'published' ? t : null, t);
  res.json({ id: Number(r.lastInsertRowid) });
});
blogAdmin.put('/:id', (req, res) => {
  const id = Number(req.params.id);
  const old = get('SELECT * FROM blog_posts WHERE id = ?', id);
  if (!old) return res.status(404).json({ error: 'Post not found.' });
  const v = vals(req.body || {});
  if (get('SELECT 1 FROM blog_posts WHERE slug = ? AND id != ?', v.slug, id)) return res.status(400).json({ error: 'Another post already uses that URL.' });
  const t = now();
  run(`UPDATE blog_posts SET slug = ?, title = ?, excerpt = ?, body = ?, cover = ?, tag = ?, status = ?, seo_title = ?, seo_description = ?, faq = ?, published_at = ?, updated_at = ? WHERE id = ?`,
    v.slug, v.title, v.excerpt, v.body, v.cover, v.tag, v.status, v.seo_title, v.seo_description, v.faq,
    old.published_at || (v.status === 'published' ? t : null), t, id);
  res.json({ ok: true });
});
blogAdmin.delete('/:id', (req, res) => { run('DELETE FROM blog_posts WHERE id = ?', Number(req.params.id)); res.json({ ok: true }); });
