import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
try { process.loadEnvFile(path.join(ROOT, '.env')); } catch { /* no .env yet */ }

const { ensureAppSecret, getSecret } = await import('./secrets.js');
ensureAppSecret(path.join(ROOT, '.env'), fs, process.env.DATA_DIR || path.join(ROOT, 'server', 'data'));

const { default: express } = await import('express');
const { get } = await import('./db.js');
const { seed } = await import('./seed.js');
const { default: storeRoutes } = await import('./routes-store.js');
const { default: adminRoutes, UPLOAD_DIR } = await import('./routes-admin.js');
const { default: adminMore } = await import('./routes-admin-more.js');
const { fitStore, fitAdmin } = await import('./fit.js');
const { rackStore, rackAdmin, startRack } = await import('./rack.js');
const { verifyWebhook, markPaid, cancelOrder, sweepAbandoned } = await import('./shop.js');
const { processJobs } = await import('./email.js');
const { metaFor, injectHead, sitemap, robots } = await import('./content.js');

seed(ROOT);
startRack();

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true);
const originOf = (req) => process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`;

// Stripe webhook needs the raw body, so it goes before express.json()
app.post('/api/stripe/webhook', express.raw({ type: '*/*', limit: '1mb' }), (req, res) => {
  const secret = getSecret('STRIPE_WEBHOOK_SECRET');
  const raw = req.body.toString('utf8');
  if (!secret || !verifyWebhook(raw, req.headers['stripe-signature'], secret)) return res.status(400).send('Bad signature');
  const ev = JSON.parse(raw), obj = ev.data && ev.data.object;
  const id = obj && obj.metadata && Number(obj.metadata.order_id);
  const o = id ? get('SELECT * FROM orders WHERE id = ?', id) : null;
  if (o) {
    if (ev.type === 'checkout.session.completed' || ev.type === 'checkout.session.async_payment_succeeded') {
      if (obj.payment_status === 'paid') markPaid(o, obj.payment_intent, 'stripe webhook');
    } else if (ev.type === 'checkout.session.expired' || ev.type === 'checkout.session.async_payment_failed') {
      if (o.payment_status !== 'paid') cancelOrder(o, 'Stripe checkout expired or failed.', 'stripe webhook');
    }
  }
  res.json({ received: true });
});

app.get('/api/health', (req, res) => res.json({ ok: true }));
app.post('/api/tryon', express.json({ limit: '9mb' })); // try-on photos are larger than other requests
app.use('/api/admin/rack', express.json({ limit: '120mb' })); // product photos / .glb uploads for 3D models
app.use(express.json({ limit: '2mb' }));
app.use('/api/admin', adminRoutes);
app.use('/api/admin', adminMore);
app.use('/api/admin', fitAdmin);
app.use('/api/admin', rackAdmin);
app.use('/api', fitStore);
app.use('/api', rackStore);
app.use('/api', storeRoutes);
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '30d' }));
app.get('/sitemap.xml', (req, res) => res.type('application/xml').send(sitemap(originOf(req))));
app.get('/robots.txt', (req, res) => res.type('text/plain').send(robots(originOf(req))));

// Production: serve the built site, with real <title>/meta/JSON-LD per page for search engines and link previews
const dist = path.join(ROOT, 'dist');
if (fs.existsSync(dist)) {
  const shell = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
  app.use(express.static(dist, { maxAge: '1h', index: false }));
  app.get('*', (req, res) => {
    let html = shell;
    try { html = injectHead(shell, metaFor(req.path, originOf(req))); } catch (e) { console.error('[seo]', e.message); }
    res.type('html').send(html);
  });
}

app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status >= 500 && !err.status) console.error(err); // expected HttpErrors aren't stack-dumped
  res.status(status).json({ error: status >= 500 && !err.status ? 'Something went wrong.' : err.message });
});

// `--port N` (used by `npm run dev`) wins over PORT, so a dev tool that sets PORT for Vite can't make the API steal Vite's port.
const argPort = process.argv.indexOf('--port');
const PORT = Number(argPort > -1 ? process.argv[argPort + 1] : process.env.PORT) || 3001;
app.listen(PORT, () => console.log(`[server] API on http://localhost:${PORT}${getSecret('STRIPE_SECRET_KEY') ? '' : '  (payments off: add the Stripe key in Back office → Keys & integrations)'}`));

setInterval(() => sweepAbandoned().catch((e) => console.error('[sweep]', e)), 10 * 60 * 1000);
setInterval(() => processJobs().catch((e) => console.error('[email jobs]', e)), 60 * 1000);
