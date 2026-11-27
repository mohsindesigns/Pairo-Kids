// AI writing helpers (Claude). Used by the back office and by email personalisation.
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import { getSettings } from './db.js';
import { getSecret } from './secrets.js';
import { HttpError } from './errors.js';

export const MODEL = 'claude-opus-5-5';
export const aiEnabled = () => !!getSecret('ANTHROPIC_API_KEY');

const SCHEMAS = {
  email: z.object({ subject: z.string(), body: z.string() }),
  product: z.object({ description: z.string(), details: z.array(z.string()), seo_title: z.string(), seo_description: z.string() }),
  seo: z.object({ seo_title: z.string(), seo_description: z.string() }),
  page: z.object({ title: z.string(), body: z.string() })
};

function system() {
  const s = getSettings();
  return [
    `You write for ${s.store_name || 'a children’s clothing shop'}, an online store selling soft, sturdy clothes for babies and toddlers (newborn to 5 years).`,
    `Brand voice: ${s.ai_brand_voice || 'warm, playful and reassuring, written for busy parents; simple words, short sentences, never cheesy or pushy.'}`,
    'Use British/US spelling consistently with any text you are given. Never invent facts about materials, certifications, prices, delivery times or policies that are not in the input — leave them general instead.',
    'Body text is plain Markdown: short paragraphs, **bold** sparingly, "- " bullet lists, and [link text](url) links. No headings above ##, no HTML.'
  ].join('\n');
}

async function ask(kind, prompt) {
  const key = getSecret('ANTHROPIC_API_KEY');
  if (!key) throw new HttpError(400, 'Add your Claude (Anthropic) API key under Settings → Keys & integrations to use AI writing.');
  const client = new Anthropic({ apiKey: key });
  const schema = SCHEMAS[kind];
  let res;
  try {
    res = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: zodOutputFormat(schema) },
      system: system(),
      messages: [{ role: 'user', content: prompt }]
    });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new HttpError(400, 'The Claude API key was rejected. Check it under Keys & integrations.');
    if (e instanceof Anthropic.RateLimitError) throw new HttpError(429, 'Claude is busy right now — try again in a minute.');
    if (e instanceof Anthropic.APIError) throw new HttpError(502, 'Claude API error: ' + e.message);
    throw e;
  }
  if (res.stop_reason === 'refusal') throw new HttpError(422, 'Claude declined to write this. Try rephrasing the brief.');
  const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  let data;
  try { data = schema.parse(JSON.parse(text)); } catch { throw new HttpError(502, 'Claude returned an unexpected format — please try again.'); }
  return data;
}

export const VARS_HELP = 'Placeholders you may use (keep the double braces exactly): {{first_name}}, {{customer_name}}, {{store_name}}, {{order_number}}, {{order_total}}, {{order_items}} (renders the item list), {{order_button}} (renders a "View your order" button), {{tracking_button}}, {{carrier}}, {{tracking_number}}, {{shipping_method}}, {{restore_button}} (button that refills their bag), {{shop_button}}, {{review_button}}, {{support_email}}.';

export function writeEmail({ purpose, current, brief }) {
  return ask('email', [
    `Write a customer email for this automation: ${purpose}.`,
    VARS_HELP,
    'Put each *_button / {{order_items}} placeholder on its own line. Keep it under 140 words. Subject under 60 characters, no emoji spam (one emoji max).',
    current ? `Current version to improve:\nSubject: ${current.subject}\n\n${current.body}` : '',
    brief ? `Extra instructions from the shop owner: ${brief}` : ''
  ].filter(Boolean).join('\n\n'));
}

export function writeCustomerEmail({ brief, customer }) {
  return ask('email', `Write a one-off email from the shop to ${customer.name || 'a customer'} (${customer.email}). It is personal, not marketing. Do not use placeholders.\n\nWhat it should say: ${brief}`);
}

export function writeProduct({ name, category, colors, sizes, description, details, notes }) {
  return ask('product', [
    `Write product copy for: ${name}${category ? ` (${category})` : ''}.`,
    colors && colors.length ? `Colours: ${colors.join(', ')}.` : '', sizes && sizes.length ? `Sizes: ${sizes.join(', ')}.` : '',
    description ? `Existing description:\n${description}` : '', details ? `Existing details:\n${details}` : '',
    notes ? `Owner notes: ${notes}` : '',
    'description: 2–3 sentences for parents. details: 3–6 short bullet facts (materials/care/fit) — only facts given or safely generic. seo_title: under 60 characters including the product name. seo_description: 140–158 characters.'
  ].filter(Boolean).join('\n'));
}

export function writeSeo({ kind, title, text }) {
  return ask('seo', `Write the SEO title (under 60 characters) and meta description (140–158 characters) for this ${kind}: "${title}".\n\nContent:\n${String(text || '').slice(0, 6000)}`);
}

export function writePage({ title, brief, current }) {
  return ask('page', `Write a web page for the shop titled "${title}".\n\n${brief ? 'Brief: ' + brief : ''}\n${current ? 'Current text to improve:\n' + current : ''}\n\nUse ## subheadings where helpful. Where a fact is unknown (addresses, exact numbers), write [ADD …] as a visible placeholder for the owner.`);
}

export async function personalize({ subject, body, context }) {
  return ask('email', [
    'Lightly personalise this transactional email for the specific customer and order below. Keep every fact, every link and every {{...}}_button / {{order_items}} placeholder exactly as given. Keep the length similar. Do not add offers or discounts.',
    `Customer and order context (JSON): ${JSON.stringify(context)}`,
    `Subject: ${subject}\n\n${body}`
  ].join('\n\n'));
}

export async function testKey() {
  const key = getSecret('ANTHROPIC_API_KEY');
  if (!key) throw new HttpError(400, 'No Claude API key saved.');
  try { await new Anthropic({ apiKey: key }).models.retrieve(MODEL); return true; }
  catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new HttpError(400, 'The Claude API key was rejected.');
    if (e instanceof Anthropic.APIError) throw new HttpError(502, 'Claude API error: ' + e.message);
    throw e;
  }
}
