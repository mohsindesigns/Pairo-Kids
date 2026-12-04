// Editable homepage content, CMS pages and SEO helpers.
import { all, get, run, now, getSettings, setSetting } from './db.js';

export const HOME_DEFAULTS = {
  hero_eyebrow: 'AW26 · Rack 01',
  hero_line1: 'Soft little clothes',
  hero_line2: 'for big adventures.',
  hero_side: 'Sizes newborn – 5Y · Hover the rail to browse, click any piece to spin it in 360°.',
  marquee: 'Rack 01 ✿ Newborn to 5 years ✿ Soft on little skin ✿ Made to be played in',
  baby_title: 'Baby', baby_eyebrow: '0 – 24 months', baby_text: 'Snaps, soft seams & easy changes',
  toddler_title: 'Toddler', toddler_eyebrow: '2 – 5 years', toddler_text: 'Built for climbing, running & everything else',
  featured_eyebrow: 'The collection', featured_title: 'Little favourites',
  values: [
    { title: 'Soft on skin', text: 'Breathable cotton & tagless labels' },
    { title: 'Made to be played in', text: 'Reinforced knees & nickel-free snaps' },
    { title: 'Free delivery', text: 'Across Pakistan on orders over PKR 5,000' },
    { title: 'Easy returns', text: '30 days, no fuss' }
  ],
  campaign_eyebrow: 'Campaign', campaign_title: 'Rack 01', campaign_text: 'Ten little pieces made for crawling, climbing, puddle-jumping and nap time.',
  feature_eyebrow: 'Featured · Heavy Hoodie, Ecru', feature_quote: 'Ten pieces. One rail. Everything wears with everything.', feature_button: 'Shop the hoodie',
  look_eyebrow: 'Lookbook', look_title: 'Try the look', look_text: 'Six outfits pulled straight off the rack. Drag the lineup, or tap a look to bring it forward.'
};

export function getHome() {
  let saved = {};
  try { saved = JSON.parse(getSettings().content_home || '{}'); } catch {}
  return { ...HOME_DEFAULTS, ...saved };
}
export function saveHome(data) {
  const clean = {};
  for (const k of Object.keys(HOME_DEFAULTS)) if (data[k] !== undefined) clean[k] = data[k];
  setSetting('content_home', JSON.stringify(clean));
  return getHome();
}

const PAGES = [
  ['about', 'Our story', 'We make soft, sturdy clothes for little ones from newborn to five.\n\n## Why we started\n\n[ADD your story — who you are and why you started the shop]\n\n## What we care about\n\n- Fabrics that feel kind on sensitive skin\n- Pieces that survive the playground and the washing machine\n- Clothes that are easy to put on wriggly little bodies', 0],
  ['shipping-returns', 'Shipping & returns', '## Shipping\n\nOrders are packed within 1–2 working days. Shipping options and prices for your country are shown at checkout. As soon as your parcel leaves us you can follow it from [Track your order](/track).\n\n## Returns\n\nUnworn pieces with tags can be returned within 30 days for a full refund. To start a return, contact us with your order number.', 1],
  ['contact', 'Contact us', 'We’re a small team and we read every message.\n\n**Email:** [ADD your support email]\n\nPlease include your order number if your message is about an order.', 2],
  ['privacy', 'Privacy policy', '[ADD your privacy policy. It should explain what personal data you collect (name, email, address), why, how long you keep it, and that payments are processed by Stripe.]', 3],
  ['terms', 'Terms of service', '[ADD your terms of service.]', 4]
];

export function seedContent() {
  if (get('SELECT 1 FROM pages LIMIT 1')) return;
  for (const [slug, title, body, sort] of PAGES) run('INSERT INTO pages (slug, title, body, status, show_in_footer, sort, updated_at) VALUES (?, ?, ?, ?, 1, ?, ?)', slug, title, body, 'published', sort, now());
}

// ---------- SEO ----------
export const SEO_KEYS = ['seo_title_template', 'seo_home_title', 'seo_home_description', 'seo_og_image', 'seo_keywords', 'ga_measurement_id', 'google_site_verification', 'social_instagram', 'social_facebook', 'social_tiktok', 'social_pinterest', 'seo_noindex'];
export const SEO_DEFAULTS = {
  seo_title_template: '{title} · {store}',
  seo_home_title: 'Soft kids’ clothes, newborn to 5 years',
  seo_home_description: 'Soft, sturdy clothes for babies and toddlers aged 0–5. Spin every piece in 3D, pick a size and check out securely.',
  seo_og_image: '/assets/campaign/campaign-1.webp'
};
export function seoSettings() {
  const s = getSettings();
  const o = { store_name: s.store_name };
  for (const k of SEO_KEYS) o[k] = s[k] ?? SEO_DEFAULTS[k] ?? '';
  return o;
}

const clip = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s; };
const strip = (md) => String(md || '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[#*_>`-]/g, ' ');

// What the <head> should say for a URL path (used server-side for crawlers and by the SPA)
export function metaFor(pathname, origin) {
  const seo = seoSettings();
  const t = (title) => (title ? seo.seo_title_template.replace('{title}', title).replace('{store}', seo.store_name) : seo.store_name);
  const absU = (u) => (u && !/^https?:/.test(u) ? origin + u : u);
  let m = { title: `${seo.store_name} — ${seo.seo_home_title}`, description: seo.seo_home_description, image: absU(seo.seo_og_image), type: 'website', jsonld: null, noindex: seo.seo_noindex === '1' };
  const path = decodeURIComponent(pathname.split('?')[0]);
  let x;
  if ((x = path.match(/^\/product\/([^/]+)/))) {
    const p = get(`SELECT p.*, c.name AS cname FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE p.slug = ? AND p.status = 'active'`, x[1]);
    if (p) {
      const imgs = JSON.parse(p.images || '[]');
      const stock = get('SELECT SUM(stock) AS s FROM variants WHERE product_id = ?', p.id).s || 0;
      m = { ...m, title: p.seo_title || t(p.name), description: p.seo_description || clip(p.description, 158), image: absU(imgs[0]), type: 'product',
        jsonld: { '@context': 'https://schema.org', '@type': 'Product', name: p.name, description: p.description, image: imgs.map(absU), category: p.cname || undefined, brand: { '@type': 'Brand', name: seo.store_name },
          offers: { '@type': 'Offer', price: (p.price / 100).toFixed(2), priceCurrency: (getSettings().currency || 'usd').toUpperCase(), availability: stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock', url: origin + path } } };
    }
  } else if ((x = path.match(/^\/shop\/([^/]+)/))) {
    const c = get('SELECT * FROM categories WHERE slug = ?', x[1]);
    if (c) m = { ...m, title: c.seo_title || t(c.name), description: c.seo_description || c.description || m.description };
  } else if (path === '/shop') {
    m = { ...m, title: t('Shop all') };
  } else if ((x = path.match(/^\/pages\/([^/]+)/))) {
    const pg = get(`SELECT * FROM pages WHERE slug = ? AND status = 'published'`, x[1]);
    if (pg) m = { ...m, title: pg.seo_title || t(pg.title), description: pg.seo_description || clip(strip(pg.body), 158) };
  } else if (/^\/(checkout|cart|order|account|admin|track)/.test(path)) {
    m = { ...m, title: t(path.split('/')[1].replace(/^\w/, (c) => c.toUpperCase())), noindex: true };
  }
  if (path === '/') m.jsonld = { '@context': 'https://schema.org', '@type': 'Organization', name: seo.store_name, url: origin,
    sameAs: [seo.social_instagram, seo.social_facebook, seo.social_tiktok, seo.social_pinterest].filter(Boolean) };
  m.canonical = origin + (path === '/' ? '/' : path);
  return m;
}

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function injectHead(html, meta) {
  const seo = seoSettings();
  const tags = [
    `<title>${esc(meta.title)}</title>`,
    `<meta name="description" content="${esc(meta.description)}">`,
    `<link rel="canonical" href="${esc(meta.canonical)}">`,
    meta.noindex ? '<meta name="robots" content="noindex">' : '',
    `<meta property="og:type" content="${meta.type}">`, `<meta property="og:title" content="${esc(meta.title)}">`,
    `<meta property="og:description" content="${esc(meta.description)}">`, meta.image ? `<meta property="og:image" content="${esc(meta.image)}">` : '',
    `<meta property="og:url" content="${esc(meta.canonical)}">`, `<meta property="og:site_name" content="${esc(seo.store_name)}">`,
    '<meta name="twitter:card" content="summary_large_image">',
    seo.google_site_verification ? `<meta name="google-site-verification" content="${esc(seo.google_site_verification)}">` : '',
    meta.jsonld ? `<script type="application/ld+json">${JSON.stringify(meta.jsonld).replace(/</g, '\\u003c')}</script>` : ''
  ].filter(Boolean).join('\n');
  return html.replace(/<title>[\s\S]*?<\/title>/, '').replace(/<meta name="description"[^>]*>/, '').replace('</head>', tags + '\n</head>');
}

export function sitemap(origin) {
  const urls = [['/', 1.0], ['/shop', 0.9]];
  for (const c of all('SELECT slug FROM categories')) urls.push(['/shop/' + c.slug, 0.8]);
  for (const p of all(`SELECT slug, updated_at FROM products WHERE status = 'active'`)) urls.push(['/product/' + p.slug, 0.8, p.updated_at]);
  for (const p of all(`SELECT slug, updated_at FROM pages WHERE status = 'published'`)) urls.push(['/pages/' + p.slug, 0.5, p.updated_at]);
  urls.push(['/help/size-guide', 0.4]);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(([u, pr, lm]) =>
    `  <url><loc>${esc(origin + u)}</loc>${lm ? `<lastmod>${String(lm).slice(0, 10)}</lastmod>` : ''}<priority>${pr.toFixed(1)}</priority></url>`).join('\n')}\n</urlset>\n`;
}

export function robots(origin) {
  if (seoSettings().seo_noindex === '1') return 'User-agent: *\nDisallow: /\n';
  return `User-agent: *\nDisallow: /admin\nDisallow: /checkout\nDisallow: /cart\nDisallow: /order/\nDisallow: /account\nDisallow: /api/\n\nSitemap: ${origin}/sitemap.xml\n`;
}
