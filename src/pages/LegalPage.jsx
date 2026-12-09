import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { mdToHtml } from '../lib/seo.js';
import { HelpHero, HI } from '../components/HelpLayout.jsx';

const META = {
  privacy: { eyebrow: 'Legal · Privacy', tone: 'sky', icon: HI.card, text: 'What we collect when you shop with Pairo Kids, why we need it, and how we keep it safe.' },
  terms: { eyebrow: 'Legal · Terms', tone: 'lilac', icon: HI.tag, text: 'The simple rules for buying from Pairo Kids — orders, prices, delivery and returns.' },
};
const slugify = (t) => t.toLowerCase().replace(/<[^>]+>/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Privacy policy / Terms of service: hero, a jump-to list built from the page's ## headings, then the text
// (all text is edited in Back office → Pages).
export default function LegalPage({ page, slug }) {
  const m = META[slug] || META.terms;
  const { html, toc } = useMemo(() => {
    const toc = [];
    const out = mdToHtml(page.body || '').replace(/<h2[^>]*>(.*?)<\/h2>/g, (_, t) => {
      const id = slugify(t); toc.push({ id, t: t.replace(/<[^>]+>/g, '') });
      return `<h2 class="h2" id="${id}">${t}</h2>`;
    });
    return { html: out, toc };
  }, [page.body]);
  const updated = page.updated_at ? new Date(page.updated_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  return (
    <div className="wrap page hp">
      <HelpHero eyebrow={m.eyebrow} title={page.title} text={m.text} icon={m.icon} tone={m.tone} />
      <div className="lg-grid">
        <aside className="lg-side">
          {updated && <p className="lg-updated">Last updated<br /><strong>{updated}</strong></p>}
          {toc.length > 1 && (
            <nav aria-label="On this page">
              <p className="lg-side-title">On this page</p>
              <ol className="lg-toc">{toc.map((x, i) => <li key={x.id}><a href={'#' + x.id}><span>{i + 1}</span>{x.t}</a></li>)}</ol>
            </nav>
          )}
          <div className="lg-help">
            <strong>Questions?</strong>
            <p>We’re happy to explain anything on this page.</p>
            <Link to="/pages/contact" className="btn btn-primary btn-sm">Contact us</Link>
          </div>
        </aside>
        <article className="prose cms lg-body" dangerouslySetInnerHTML={{ __html: html }} />
      </div>
    </div>
  );
}
