import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { mdToHtml } from '../lib/seo.js';
import NotFound from './NotFound.jsx';

export default function CmsPage() {
  const { slug } = useParams();
  const [p, setP] = useState(undefined);
  useEffect(() => { setP(undefined); api('/pages/' + slug).then(setP).catch(() => setP(null)); }, [slug]);
  if (p === null) return <NotFound />;
  if (p === undefined) return <div className="wrap page narrow"><p className="muted">Loading…</p></div>;
  return (
    <div className="wrap page narrow">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">Home</Link><span>/</span><span>{p.title}</span></nav>
      <h1 className="h1">{p.title}</h1>
      <article className="prose cms" dangerouslySetInnerHTML={{ __html: mdToHtml(p.body) }} />
    </div>
  );
}
