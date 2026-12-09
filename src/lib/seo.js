// Keeps <head> (title, description, Open Graph, canonical, JSON-LD) in sync as the SPA navigates.
// The production server also writes these tags into the HTML for crawlers — see server/content.js.
import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { api } from './api.js';

function setMeta(attr, key, value) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!value) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('meta'); el.setAttribute(attr, key); document.head.appendChild(el); }
  el.setAttribute('content', value);
}

export function applyMeta(m) {
  if (!m) return;
  document.title = m.title;
  setMeta('name', 'description', m.description);
  setMeta('name', 'robots', m.noindex ? 'noindex' : '');
  setMeta('property', 'og:title', m.title);
  setMeta('property', 'og:description', m.description);
  setMeta('property', 'og:image', m.image);
  setMeta('property', 'og:type', m.type);
  setMeta('property', 'og:url', m.canonical);
  let link = document.head.querySelector('link[rel="canonical"]');
  if (!link) { link = document.createElement('link'); link.rel = 'canonical'; document.head.appendChild(link); }
  link.href = m.canonical;
  let ld = document.head.querySelector('script[data-seo="ld"]');
  if (m.jsonld) {
    if (!ld) { ld = document.createElement('script'); ld.type = 'application/ld+json'; ld.dataset.seo = 'ld'; document.head.appendChild(ld); }
    ld.textContent = JSON.stringify(m.jsonld);
  } else if (ld) ld.remove();
}

export function useSeo() {
  const { pathname } = useLocation();
  useEffect(() => {
    let live = true;
    api('/meta?path=' + encodeURIComponent(pathname)).then((m) => { if (live) applyMeta(m); }).catch(() => {});
    if (window.gtag) window.gtag('event', 'page_view', { page_path: pathname });
    return () => { live = false; };
  }, [pathname]);
}

// Tiny safe Markdown → HTML for CMS pages (escapes everything first)
export function mdToHtml(md) {
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/\[([^\]]+)\]\(((?:https?:\/\/|\/|mailto:)[^)\s]*)\)/g, '<a href="$2" class="txtlink">$1</a>');
  return String(md || '').split(/\n{2,}/).map((b) => {
    const t = b.trim();
    if (!t) return '';
    // image on its own line: ![caption](/path.png) — only site paths or https images
    const im = t.match(/^!\[([^\]]*)\]\(((?:https:\/\/|\/)[^)\s]+)\)$/);
    if (im) return `<figure class="md-fig"><img src="${esc(im[2])}" alt="${esc(im[1])}" loading="lazy">${im[1] ? `<figcaption>${esc(im[1])}</figcaption>` : ''}</figure>`;
    // quote: every line starts with "> "
    if (t.split('\n').every((l) => /^>\s?/.test(l))) return `<blockquote class="md-quote"><p>${inline(t.split('\n').map((l) => l.replace(/^>\s?/, '')).join(' '))}</p></blockquote>`;
    if (/^###\s/.test(t)) return `<h3 class="h3">${inline(t.slice(4))}</h3>`;
    if (/^##\s/.test(t)) return `<h2 class="h2">${inline(t.slice(3))}</h2>`;
    if (t.split('\n').every((l) => /^[-*]\s/.test(l))) return `<ul>${t.split('\n').map((l) => `<li>${inline(l.slice(2))}</li>`).join('')}</ul>`;
    if (t.split('\n').every((l) => /^\d+\.\s/.test(l))) return `<ol>${t.split('\n').map((l) => `<li>${inline(l.replace(/^\d+\.\s/, ''))}</li>`).join('')}</ol>`;
    return `<p>${inline(t).replace(/\n/g, '<br>')}</p>`;
  }).join('');
}
