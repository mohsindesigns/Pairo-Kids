# Pairo Kids

An online store for children's clothing, newborn to 5 years. It has the original 3D rack on the homepage, a full product catalogue, a cart, **Stripe Checkout**, customer accounts and order tracking. A back office at `/admin` covers orders, shipping, products, stock, discounts and customers.

Stack: **React 18 + Vite 5** for the storefront and back office, **three.js + GSAP** for the 3D rack, and **Node + Express** with Node's built-in **SQLite** (`node:sqlite`, no native build) for the API. Payments use **Stripe Checkout**.

> The 3D rack engine (`src/lib/rack3d.js`) and the models in `public/models` are unchanged from the original design.

## Run it

Requires Node **22.13 or newer** (24 recommended).

```bash
npm install
cp .env.example .env      # then add your Stripe keys
npm run dev               # store on http://localhost:5173, API on :3001
```

On first start the server creates `server/data/store.db` and seeds 10 products, 5 categories, shipping zones and the coupon `WELCOME10`. It also creates the back-office user. If `ADMIN_EMAIL` / `ADMIN_PASSWORD` aren't set in `.env`, it generates a password and writes it there. Sign in at **http://localhost:5173/admin**, then change the password under Settings.

## Stripe

1. Add your secret key in **Back office → Keys & integrations** (or in `.env` as `STRIPE_SECRET_KEY=sk_test_…`).
2. Set up the webhook so payments are confirmed even if the customer closes the tab:
   - **Local:** `stripe listen --forward-to localhost:3001/api/stripe/webhook`, then copy the `whsec_…` it prints into `STRIPE_WEBHOOK_SECRET`.
   - **Live:** add a webhook endpoint at `https://YOUR-DOMAIN/api/stripe/webhook` for `checkout.session.completed`, `checkout.session.expired`, `checkout.session.async_payment_succeeded` and `checkout.session.async_payment_failed`.
3. Restart the server. Pay with the test card `4242 4242 4242 4242`, any future date, any CVC.

How a purchase flows:

```
bag → /checkout (address, shipping, coupon)
    → POST /api/checkout: server re-prices everything, reserves stock, creates order #1001 "pending"
    → Stripe Checkout (card / Apple Pay / Google Pay)
    → /order/1001: marked "paid" by the webhook, or by the success page asking Stripe directly
```

If the customer cancels on Stripe, or a checkout is abandoned for over about an hour, the order is cancelled and the stock and coupon are released automatically. Refunds are issued from the order page in the back office and go through Stripe.

## Back office (`/admin`)

| Group | Section | What it does |
|---|---|---|
| | Dashboard | Revenue, orders to ship, awaiting payment, best sellers, low stock |
| **Sales** | Orders | Status tabs, search and bulk actions (packing, shipped, delivered, pick list), CSV export. Each order has a status flow (paid → packing → shipped → delivered), editable contact details and address, carrier and tracking, internal notes and a timeline. It also shows its email history: resend any automatic email, or write one, optionally drafted by AI. Full or partial Stripe refunds, cancel with restock, "mark as paid", printable packing slip |
| | Delivery | Shipments board (to pack → packing → in transit → delivered) with waiting days, late flags, average ship and transit times, bulk ship with a carrier, and a printable **pick list plus packing slips**. Zones and rates by country. Carriers with tracking-link templates (`{tracking}`) |
| | Customers | Everyone who ordered or signed up (guests too), with segments (repeat, VIP, accounts, newsletter, no orders) and CSV export. Each profile has lifetime value, orders, addresses, email history, tags, private notes, newsletter opt-in, block sign-in, and an "email this customer" option with AI drafting |
| **Catalogue** | Products | Create, edit, **duplicate**, bulk publish, draft, feature, archive or move category, CSV export. Images, variants (size × colour × stock × SKU × price override), SEO title and description, tags, badge, compare-at price, **3D rack slot**. "✨ Write with AI" drafts the description, care details and SEO |
| | Inventory | Every variant's stock, with quick +/- buttons and a low-stock filter |
| | Categories | Name, image, description, order, show in the top menu, SEO |
| **Marketing** | Coupons & promotions | **Discount codes** (percent, fixed or free shipping; minimum spend, total uses, once per customer, expiry). **Automatic sales** that apply to the whole store, chosen categories or chosen products, with start and end dates and a badge. Sale prices show on cards, product pages, the 3D rack and in the bag |
| | Email & automation | 10 automatic emails: order confirmation, new-order alert to you, shipped (with tracking), delivered, review request (+72h), abandoned checkout (+1h, with a "return to my bag" link), cancelled, refund, newsletter welcome and account welcome. Each can be switched on or off, edited with a live preview, written or rewritten by AI, and **AI-personalised per customer**. Also a sent log, a schedule queue, and Resend or SMTP setup |
| | Subscribers | Newsletter sign-ups, exportable as CSV |
| **Content** | Homepage | Every word around the 3D rack: hero, banner, age cards, featured heading, campaign, lookbook and the promise strip |
| | Pages | CMS pages (About, Shipping & returns, Contact, Privacy, Terms, plus any you add) in Markdown, with preview, AI writing, per-page SEO and footer links |
| | SEO | Homepage title and description, title pattern, share image, Google Analytics ID, Search Console verification, social profiles, "hide from search engines" switch. A page-by-page audit with Google-style previews and AI suggestions |
| **Settings** | Store settings | Store name, logo word, announcement bar, support email, currency, tax rate, return policy, your password |
| | Keys & integrations *(owner)* | Stripe secret and webhook secret, Claude API key, Resend key, SMTP password. Keys are **encrypted at rest** with `APP_SECRET`, shown masked, with one-click connection tests |
| | Staff *(owner)* | Add people as **owner** or **staff**. Staff can't see keys, staff or store settings |

### Size finder & virtual try-on (`/fit`)
- **Size finder:** parents enter height, plus weight and waist if they have them (cm/in, kg/lb). The editable size chart picks the size; if any measurement needs a bigger size, the bigger one wins, and near the top of a range it suggests sizing up. It then lists what's in stock in that size. The result is saved in the browser, so the shop gets a "Fits Ayaan · 2 yrs" filter and product pages preselect the size.
- **Try-on:**
  - **Quick preview:** works without AI. The garment cut-out is dragged and resized on the photo, entirely on the device.
  - **AI try-on:** optional, and needs a parent/guardian consent tick.
    1. The photo is resized and stripped of metadata in the browser.
    2. The server checks it with OpenAI's free moderation API.
    3. It's sent with the product image to OpenAI's image edit API (`gpt-image-1-mini`, low quality by default, about half a cent per image), together with a hashed `safety_identifier`.
    4. The result is returned to the parent.

    **Photos are never written to disk or the database.** Per-visitor and shop-wide daily caps limit cost, and parents can report a result.
- **Back office → Fit & try-on:** switch AI on or off; set the model, quality and limits; see usage and blocked or reported attempts; edit the size chart, which also drives `/help/size-guide`.
- The OpenAI key goes in **Keys & integrations**. Your OpenAI organisation may need to be verified before image models work.
- Before switching AI try-on on, add a line about it to your **Privacy** and **Terms** pages: photos of children are processed by OpenAI to create the preview and not stored. OpenAI's child-safety guidance also asks shops to prohibit misuse in their terms.

### SEO built in
- The production server writes the real `<title>`, description, canonical URL, Open Graph tags and **JSON-LD** (Product with price and stock on product pages; Organization on the homepage) into the HTML. Crawlers and link previews see them without running JavaScript.
- `/sitemap.xml` and `/robots.txt` are generated automatically. Checkout, cart, account and admin pages are `noindex`.

### AI (Claude)
Add a Claude API key under **Keys & integrations** to turn on the "✨" buttons and per-customer email personalisation. The app uses `claude-opus-5-5` with structured JSON output and server-side refusal fallback. AI only drafts: nothing is sent or saved until you click Save or Send. If the AI is unavailable, automatic emails go out exactly as written.

### Email sending
Until a provider is set up in **Email & automation → Setup**, every email is saved to the log as "not sent", so you can see what customers would have received. Resend is the easiest option (add the API key and verify your domain). SMTP works too.

## 3D rack ↔ products

The rack always shows the 10 garment models, in the order of `G3()` in `src/components/RackHero.jsx`. A product with **3D rack slot N** in the back office supplies that hanger's name, price, sizes and stock, so "Add to bag" in the 360° view adds the real variant. Colour names must match the model's colourways (e.g. *Ecru* / *Charcoal* for the Heavy Hoodie). Products without a slot appear in the shop only.

## Production

```bash
npm run build      # builds dist/
npm start          # Express serves dist/ + the API on $PORT (default 3001)
```

- Set `PUBLIC_URL=https://your-domain` so Stripe's return links are correct behind proxies.
- Keep `server/data/` on a persistent volume: it holds the database and uploaded images. You can point `DATA_DIR` elsewhere.
- Serve over HTTPS. Session cookies are `Secure` when `NODE_ENV=production`.
- Any Node host works (VPS + nginx, Coolify, Railway, Render, Fly). Static-only hosts like Netlify can't run the API.

## Project structure

```
server/
  index.js          Express app: API, Stripe webhook, serves dist/ in production
  db.js             SQLite schema + helpers
  seed.js           first-run data
  shop.js           catalogue, pricing/quotes, orders, stock, Stripe calls
  auth.js           password hashing, sessions (admin + customer)
  routes-store.js   public API: products, cart quote, checkout, orders, accounts
  routes-admin.js   back-office API
src/
  App.jsx           routes
  store/            cart, settings, customer (React context)
  components/       Layout (header, footer, cart drawer), ProductCard, RackHero (3D section)
  pages/            Home, Shop, Product, Cart, Checkout, OrderPage, Track, Account, Info
  admin/            back office (lazy-loaded)
  lib/rack3d.js     the WebGL rack engine (unchanged)
  styles.css        theme
```

## Still to do before launch

- **Photography:** the product, campaign and look images are the original adult garment shots. Upload kids' photos per product in the back office. Replace `public/assets/campaign/*` and `public/assets/looks/*` directly.
- **Email provider:** connect Resend or SMTP (Email & automation → Setup) so the automatic emails actually send.
- **Copy and policies:** product descriptions and the CMS pages contain placeholders. Pages marked "needs your details" have `[ADD …]` gaps for you to fill in.
- **Back up `APP_SECRET`:** if `.env` loses it, keys saved in the back office can't be decrypted and must be re-entered.
- **Tax:** a single flat rate in Settings. For region-based tax, consider Stripe Tax.
