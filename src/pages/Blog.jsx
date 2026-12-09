import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useStore } from '../store/StoreContext.jsx';
import { IconArrow } from '../components/Icons.jsx';

const TONES = ['sky', 'rose', 'sun', 'lime', 'grape'];
export const readTime = (len) => Math.max(2, Math.round((len || 0) / 5 / 200)) + ' min read';
export const postDate = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

// Story card: image, date, title, "Read more" (used on the list and under each post)
export function StoryCard({ p, i = 0 }) {
  return (
    <Link to={'/blog/' + p.slug} className={`sc sc-${TONES[i % TONES.length]}`}>
      <span className="sc-img">{p.cover && <img src={p.cover} alt="" loading="lazy" />}{p.tag && <span className="sc-tag">{p.tag}</span>}</span>
      <span className="sc-body">
        <span className="sc-date">{postDate(p.published_at)}<span aria-hidden="true">·</span>{readTime(p.body_len)}</span>
        <strong className="sc-title">{p.title}</strong>
        <span className="sc-more">Read more <IconArrow size={15} /></span>
      </span>
    </Link>
  );
}

export function NewsletterBlock() {
  const { notify } = useStore();
  const [email, setEmail] = useState('');
  const [done, setDone] = useState(false);
  const sub = async (e) => {
    e.preventDefault();
    try { await api('/newsletter', { body: { email } }); setDone(true); notify && notify('Thanks! You’re on the list.'); } catch (err) { notify && notify(err.message, 'err'); }
  };
  return (
    <section className="nl">
      <span className="nl-star nl-star-a" aria-hidden="true">✦</span><span className="nl-star nl-star-b" aria-hidden="true">♥</span>
      <span className="nl-eyebrow">The little list</span>
      <h2 className="nl-title">New stories, drops & little surprises</h2>
      <p className="nl-text">Join our list for new posts, fresh arrivals and members-only offers — straight to your inbox.</p>
      <form className="nl-form" onSubmit={sub}>
        <input type="email" required placeholder="Your email address" aria-label="Email address" value={email} onChange={(e) => setEmail(e.target.value)} />
        <button type="submit" className="btn btn-primary">{done ? 'Joined ✓' : 'Join the list'}</button>
      </form>
    </section>
  );
}

// Blog list: "Latest stories" heading, topic filter, "Trending now" grid of story cards, newsletter block
export default function Blog() {
  const [posts, setPosts] = useState(null);
  const [sp, setSp] = useSearchParams();
  const tag = sp.get('tag') || '';
  useEffect(() => { api('/blog').then(setPosts).catch(() => setPosts([])); }, []);
  const tags = useMemo(() => [...new Set((posts || []).map((p) => p.tag).filter(Boolean))], [posts]);
  const list = (posts || []).filter((p) => !tag || p.tag === tag);

  return (
    <div className="bx">
      <header className="bx-head wrap">
        <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">Home</Link><span>/</span><span>Blog</span></nav>
        <span className="bx-eyebrow">Latest stories</span>
        <h1 className="bx-title">Blogs</h1>
        <p className="bx-sub">Sizing help, outfit ideas and easy care tips from the Pairo Kids team.</p>
      </header>

      <div className="wrap">
        <div className="bx-bar">
          <span className="bx-label"><span className="bx-dot" aria-hidden="true" />{tag ? tag : 'Trending now'}</span>
          {tags.length > 1 && (
            <div className="bx-filters" role="tablist" aria-label="Filter stories">
              <button type="button" role="tab" aria-selected={!tag} className={'bx-chip' + (!tag ? ' on' : '')} onClick={() => setSp({})}>All</button>
              {tags.map((t) => <button type="button" role="tab" key={t} aria-selected={tag === t} className={'bx-chip' + (tag === t ? ' on' : '')} onClick={() => setSp({ tag: t })}>{t}</button>)}
            </div>
          )}
        </div>

        {posts === null && <p className="muted">Loading stories…</p>}
        {posts && list.length === 0 && <p className="muted bx-empty">No stories here yet — check back soon!</p>}
        <div className="sc-grid">{list.map((p, i) => <StoryCard key={p.id} p={p} i={i} />)}</div>

        <NewsletterBlock />
      </div>
    </div>
  );
}
