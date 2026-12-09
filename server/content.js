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
  ['about', 'Our story', 'Pairo Kids began with a simple idea: little clothes should be as comfortable to wear as they are fun to look at — and easy for parents too.\n\nEvery day, children run, climb, crawl, dance and discover. We design for those days. Our sets are soft against the skin, cut with room to move, and made to be pulled on quickly on busy mornings.\n\n## What makes us different\n\n- **Comfort first** — soft, breathable fabrics and gentle finishes for sensitive skin.\n- **Made for play** — stretchy fits and sturdy seams that keep up with busy little ones.\n- **Easy to pair** — colours and prints that mix and match, so every piece works harder.\n- **Simple sizing** — our labels show your child’s height in centimetres, so finding the right fit is easy.\n\n## Our promise to you\n\nWe want every order to make you smile. If something isn’t right, unworn pieces with tags can be returned within 30 days for a full refund — and our team is always happy to help you find the perfect size.', 0],
  ['shipping-returns', 'Shipping & returns', '## Shipping\n\n- **Processing time:** orders are packed within 1–2 working days. Orders placed on weekends or public holidays are packed on the next working day.\n- **Delivery across Pakistan:** Standard delivery takes 3–5 working days and is free on orders over PKR 5,000. Express delivery takes 1–2 working days.\n- **International:** we ship worldwide with tracked delivery in 7–14 days.\n- **Prices:** the exact delivery options and prices for your address are shown at checkout before you pay.\n- **Tracking:** as soon as your parcel leaves us you can follow it from [Track your order](/track).\n\n## Returns\n\n- Unworn, unwashed pieces with their original tags can be returned within **30 days** of delivery for a full refund.\n- To start a return, [contact us](/pages/contact) with your order number and the pieces you’d like to send back.\n- For hygiene reasons we can’t accept items that have been worn, washed or have had their tags removed.\n- Refunds go back to your original payment method once your return has arrived and been checked.\n\n## Damaged or wrong items\n\nIf something arrives damaged or isn’t what you ordered, [contact us](/pages/contact) as soon as possible with your order number and a photo, and we’ll put it right.', 1],
  ['contact', 'Contact us', 'We’re a small team and we read every message. The quickest way to reach us is the form above — we’ll reply by email.\n\nIf your message is about an order, please include your **order number** (it’s in your confirmation email) so we can help straight away.', 2],
  ['privacy', 'Privacy policy', 'This policy explains what personal information Pairo Kids collects when you visit our website or place an order, why we collect it, and the choices you have. We only collect what we need to run the store and look after your orders.\n\n## Information we collect\n\n- **Order details:** your name, email address, phone number and delivery address, plus the items you buy.\n- **Account details:** if you create an account, your name, email address and a securely hashed password.\n- **Messages:** what you send us through the Contact us form, including your name and email address.\n- **Newsletter:** your email address, if you choose to sign up.\n- **Size finder:** the height and weight you enter to get a size recommendation.\n- **Basic usage data:** technical information such as your browser type and pages visited, used to keep the site working and secure.\n\n## Payments\n\nCard payments are processed securely by **Stripe**. Your full card details go directly to Stripe and are never stored on our servers. Stripe handles your payment information under its own privacy policy.\n\n## Virtual try-on photos\n\nOur optional try-on feature lets a parent or guardian upload a photo of their child to preview an outfit. You must confirm you are the parent or guardian before uploading. Photos are checked for safety and sent to our image-processing provider (OpenAI) to create the preview — they are **never saved** to our servers or database and are discarded once the preview is made.\n\n## How we use your information\n\n- To process, pack and deliver your orders, and to send order and delivery updates.\n- To handle returns, refunds and your questions.\n- To run your account if you have one.\n- To send our newsletter, only if you signed up — you can unsubscribe at any time.\n- To keep our website safe and working well, and to prevent fraud.\n\n## Sharing your information\n\nWe never sell your personal information. We only share it with the services that help us run the store — for example our payment provider (Stripe), delivery couriers, our email provider and, for the try-on feature, our image-processing provider — and only as much as they need to do their job. We may also share information if the law requires it.\n\n## Cookies and local storage\n\nWe use your browser’s storage to remember things like your shopping bag and to keep you signed in. If we use analytics to understand how the site is used, it is limited to that purpose.\n\n## How long we keep it\n\nWe keep order records for as long as we need them for accounting, tax and returns. Contact messages and account details are kept until they are no longer needed or you ask us to delete them. Newsletter details are removed when you unsubscribe.\n\n## Your choices and rights\n\n- Ask for a copy of the personal information we hold about you.\n- Ask us to correct or delete your information.\n- Unsubscribe from our newsletter at any time.\n\nTo make a request, [contact us](/pages/contact).\n\n## Children’s privacy\n\nOur store is for parents and guardians shopping for their children. We don’t knowingly collect personal information directly from children.\n\n## Changes to this policy\n\nWe may update this policy from time to time. The “Last updated” date at the top of this page shows when it last changed.', 3],
  ['terms', 'Terms of service', 'These terms apply when you browse or buy from the Pairo Kids website. By placing an order, you agree to them. Please read them carefully — and if anything is unclear, [contact us](/pages/contact).\n\n## Placing an order\n\n- When you place an order, you’ll receive a confirmation email with your order number.\n- Your order is accepted once payment is confirmed.\n- We may cancel an order — for example if an item is out of stock or there is a pricing error — and if we do, you’ll receive a full refund.\n\n## Prices and payment\n\n- All prices are shown in Pakistani Rupees (PKR).\n- Delivery charges are shown at checkout before you pay.\n- Payments are processed securely by Stripe.\n- We try hard to keep prices accurate. If we find a mistake after you order, we’ll contact you before going ahead.\n\n## Product information\n\nWe do our best to show our products accurately, including colours and sizes. Colours can look slightly different depending on your screen. Our labels show the child’s height in centimetres — please check our [Size guide](/help/size-guide) before ordering.\n\n## Delivery\n\nWe deliver across Pakistan and internationally. Delivery times are estimates and can occasionally be affected by couriers or events outside our control. Full details are on our [Shipping & returns](/pages/shipping-returns) page.\n\n## Returns and refunds\n\nUnworn, unwashed pieces with their original tags can be returned within 30 days of delivery for a full refund. See [Shipping & returns](/pages/shipping-returns) for how to start a return.\n\n## Accounts\n\nIf you create an account, please keep your password safe. You’re responsible for activity on your account. We may suspend accounts that are misused.\n\n## Virtual try-on\n\nThe try-on feature creates an approximate preview for fun and guidance only — the real fit and colour may differ. Only a parent or guardian may upload a photo of a child, and photos must not include anything inappropriate.\n\n## Our content\n\nAll text, photos, designs and logos on this website belong to Pairo Kids and may not be copied or used without our permission.\n\n## Liability\n\nWe’re responsible for providing the products you order as described. We’re not responsible for delays or losses caused by events outside our reasonable control. Nothing in these terms affects your rights under applicable law.\n\n## Changes to these terms\n\nWe may update these terms from time to time. The version shown on this page when you place your order is the one that applies.', 4]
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
  } else if (path === '/blog') {
    m = { ...m, title: t('Blog'), description: 'Sizing help, style ideas and care tips for little ones from the Pairo Kids team.' };
  } else if ((x = path.match(/^\/blog\/([^/]+)/))) {
    const bp = get(`SELECT * FROM blog_posts WHERE slug = ? AND status = 'published'`, x[1]);
    if (bp) m = { ...m, title: bp.seo_title || t(bp.title), description: bp.seo_description || bp.excerpt || clip(strip(bp.body), 158), image: absU(bp.cover) || m.image, type: 'article',
      jsonld: { '@context': 'https://schema.org', '@type': 'BlogPosting', headline: bp.title, description: bp.excerpt, image: bp.cover ? [absU(bp.cover)] : undefined,
        datePublished: bp.published_at, dateModified: bp.updated_at, author: { '@type': 'Organization', name: seo.store_name }, mainEntityOfPage: origin + path } };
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
  try {
    urls.push(['/blog', 0.6]);
    for (const b of all(`SELECT slug, updated_at FROM blog_posts WHERE status = 'published'`)) urls.push(['/blog/' + b.slug, 0.5, b.updated_at]);
  } catch { /* blog table not created yet */ }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(([u, pr, lm]) =>
    `  <url><loc>${esc(origin + u)}</loc>${lm ? `<lastmod>${String(lm).slice(0, 10)}</lastmod>` : ''}<priority>${pr.toFixed(1)}</priority></url>`).join('\n')}\n</urlset>\n`;
}

export function robots(origin) {
  if (seoSettings().seo_noindex === '1') return 'User-agent: *\nDisallow: /\n';
  return `User-agent: *\nDisallow: /admin\nDisallow: /checkout\nDisallow: /cart\nDisallow: /order/\nDisallow: /account\nDisallow: /api/\n\nSitemap: ${origin}/sitemap.xml\n`;
}
