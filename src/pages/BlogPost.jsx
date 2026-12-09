import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { mdToHtml } from '../lib/seo.js';
import { IconArrow } from '../components/Icons.jsx';
import NotFound from './NotFound.jsx';
import { StoryCard, NewsletterBlock, readTime, postDate } from './Blog.jsx';

const slugify = (t) => t.toLowerCase().replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function ShareStory({ title }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title, url });
      else { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    } catch { /* cancelled */ }
  };
  return (
    <button type="button" className="bd-share" onClick={share}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" /></g></svg>
      {copied ? 'Link copied' : 'Share story'}
    </button>
  );
}

function Overview({ p, toc }) {
  return (
    <div className="bd-ov">
      <p className="bd-ov-title">Article overview</p>
      <dl className="bd-ov-meta">
        <div><dt>Author</dt><dd><span className="bd-avatar" aria-hidden="true">P</span>Pairo Kids team</dd></div>
        <div><dt>Published</dt><dd>{postDate(p.published_at)}</dd></div>
        <div><dt>Reading time</dt><dd>{readTime(p.body ? p.body.length : 0)}</dd></div>
        {p.tag && <div><dt>Topic</dt><dd><Link to={'/blog?tag=' + encodeURIComponent(p.tag)} className="bd-ov-tag">{p.tag}</Link></dd></div>}
      </dl>
      {toc.length > 1 && (
        <>
          <p className="bd-ov-title bd-ov-toc-title">Table of contents</p>
          <ol className="bd-toc">{toc.map((x, i) => <li key={x.id}><a href={'#' + x.id}><span>{String(i + 1).padStart(2, '0')}</span>{x.t}</a></li>)}</ol>
        </>
      )}
    </div>
  );
}

// Blog post: share + title, big cover, article with a sticky "Article overview / Table of contents" sidebar,
// a shop callout, numbered FAQ, "Related stories" and the newsletter block
export default function BlogPost() {
  const { slug } = useParams();
  const [p, setP] = useState(undefined);
  const [openQ, setOpenQ] = useState(0);
  useEffect(() => { setP(undefined); setOpenQ(0); api('/blog/' + slug).then(setP).catch(() => setP(null)); }, [slug]);

  const { html, toc } = useMemo(() => {
    const toc = [];
    if (!p || !p.body) return { html: '', toc };
    const out = mdToHtml(p.body).replace(/<h2[^>]*>(.*?)<\/h2>/g, (_, t) => {
      const id = slugify(t) || 'section-' + (toc.length + 1); toc.push({ id, t: t.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&') });
      return `<h2 class="h2" id="${id}">${t}</h2>`;
    });
    return { html: out, toc };
  }, [p]);

  if (p === null) return <NotFound />;
  if (p === undefined) return <div className="wrap page narrow"><p className="muted">Loading…</p></div>;
  const faq = Array.isArray(p.faq) ? p.faq : [];

  return (
    <article className="bd">
      <header className="wrap bd-head">
        <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">Home</Link><span>/</span><Link to="/blog">Blog</Link><span>/</span><span>{p.tag || 'Story'}</span></nav>
        <ShareStory title={p.title} />
        <h1 className="bd-title">{p.title}</h1>
        {p.excerpt && <p className="bd-ex">{p.excerpt}</p>}
      </header>

      {p.cover && (
        <div className="wrap">
          <figure className="bd-cover"><img src={p.cover} alt="" /><span className="bd-cover-ring" aria-hidden="true" /></figure>
        </div>
      )}

      <div className="wrap bd-layout">
        <div className="bd-main">
          <div className="bd-ov-inline"><Overview p={p} toc={toc} /></div>
          <div className="prose cms bd-body" dangerouslySetInnerHTML={{ __html: html }} />

          <aside className="bd-callout">
            <div>
              <h3>Find their new favourite</h3>
              <p>Soft, easy-to-pair sets for Boys, Girls and Kids — with free delivery across Pakistan on orders over PKR 5,000.</p>
            </div>
            <Link to="/shop" className="btn btn-primary btn-lg">Shop the collection <IconArrow size={18} /></Link>
          </aside>
        </div>
        <aside className="bd-side"><Overview p={p} toc={toc} /></aside>
      </div>

      {faq.length > 0 && (
        <section className="wrap bd-faq">
          <div className="bd-sec-head">
            <span className="bd-eyebrow">Questions</span>
            <h2 className="bd-h2">Frequently asked questions</h2>
          </div>
          <div className="bd-faq-list">
            {faq.map((x, i) => (
              <div key={i} className={'bd-q' + (openQ === i ? ' open' : '')}>
                <button type="button" className="bd-q-btn" aria-expanded={openQ === i} onClick={() => setOpenQ(openQ === i ? -1 : i)}>
                  <span className="bd-q-n">{String(i + 1).padStart(2, '0')} //</span>
                  <span className="bd-q-t">{x.q}</span>
                  <span className="bd-q-ic" aria-hidden="true" />
                </button>
                <div className="bd-q-a"><p>{x.a}</p></div>
              </div>
            ))}
          </div>
        </section>
      )}

      {p.related && p.related.length > 0 && (
        <section className="wrap bd-related">
          <div className="bd-sec-head bd-sec-row">
            <div>
              <span className="bd-eyebrow">Discover more</span>
              <h2 className="bd-h2">Related stories</h2>
            </div>
            <Link to="/blog" className="btn btn-ghost">All stories <IconArrow size={16} /></Link>
          </div>
          <div className="sc-grid">{p.related.map((r, i) => <StoryCard key={r.id} p={r} i={i + 1} />)}</div>
        </section>
      )}

      <div className="wrap"><NewsletterBlock /></div>
    </article>
  );
}
