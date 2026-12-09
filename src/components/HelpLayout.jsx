import React from 'react';
import { Link, NavLink } from 'react-router-dom';

// Shared shell for the help pages: a coloured hero, quick links between the help pages, then the page body.
const HELP_LINKS = [
  ['/track', 'Track your order'],
  ['/help/size-guide', 'Size guide'],
  ['/pages/shipping-returns', 'Shipping & returns'],
  ['/pages/contact', 'Contact us'],
];

export function HelpHero({ eyebrow, title, text, icon, tone = 'peach' }) {
  return (
    <header className={`hp-hero hp-${tone}`}>
      <nav className="crumbs hp-crumbs" aria-label="Breadcrumb"><Link to="/">Home</Link><span>/</span><span>Help</span><span>/</span><span>{title}</span></nav>
      <div className="hp-hero-in">
        <div className="hp-hero-copy">
          {eyebrow && <span className="hp-eyebrow">{eyebrow}</span>}
          <h1 className="hp-title">{title}</h1>
          {text && <p className="hp-text">{text}</p>}
        </div>
        {icon && <span className="hp-hero-ic" aria-hidden="true">{icon}</span>}
      </div>
      <span className="hp-blob hp-blob-a" aria-hidden="true" />
      <span className="hp-blob hp-blob-b" aria-hidden="true" />
    </header>
  );
}

export function HelpTabs() {
  return (
    <nav className="hp-tabs" aria-label="Help pages">
      {HELP_LINKS.map(([to, label]) => <NavLink key={to} to={to} className={({ isActive }) => 'hp-tab' + (isActive ? ' on' : '')}>{label}</NavLink>)}
    </nav>
  );
}

export default function HelpLayout({ hero, children }) {
  return (
    <div className="wrap page hp">
      <HelpHero {...hero} />
      <HelpTabs />
      <div className="hp-body">{children}</div>
    </div>
  );
}

// small line icons used across the help pages
const S = (d, vb = '0 0 24 24') => <svg viewBox={vb} aria-hidden="true"><g fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">{d}</g></svg>;
export const HI = {
  box: S(<><path d="M3 7.5L12 3l9 4.5v9L12 21l-9-4.5z" /><path d="M3 7.5L12 12l9-4.5M12 12v9" /></>),
  pack: S(<><rect x="4" y="7" width="16" height="13" rx="2" /><path d="M9 7V5a3 3 0 016 0v2" /></>),
  truck: S(<><path d="M2 6h11v10H2zM13 10h5l3 3v3h-8" /><circle cx="6.5" cy="17.5" r="1.8" /><circle cx="17.5" cy="17.5" r="1.8" /></>),
  home: S(<><path d="M3 11l9-7 9 7" /><path d="M5 10v10h14V10" /><path d="M10 20v-5h4v5" /></>),
  ruler: S(<><rect x="2" y="8" width="20" height="8" rx="2" /><path d="M6 8v3M10 8v4M14 8v3M18 8v4" /></>),
  scale: S(<><rect x="3" y="4" width="18" height="16" rx="4" /><path d="M8 9a4 4 0 018 0" /><path d="M12 9l1.5-2" /></>),
  tape: S(<><circle cx="10" cy="12" r="7" /><circle cx="10" cy="12" r="2" /><path d="M17 12h5v4h-5" /></>),
  ret: S(<><path d="M9 14L4 9l5-5" /><path d="M4 9h10a6 6 0 010 12h-3" /></>),
  tag: S(<><path d="M3 12V4h8l10 10-8 8z" /><circle cx="7.5" cy="8" r="1.4" /></>),
  card: S(<><rect x="2" y="5" width="20" height="14" rx="3" /><path d="M2 10h20M6 15h4" /></>),
  chat: S(<><path d="M4 5h16v11H9l-5 4z" /><path d="M8 9h8M8 12h5" /></>),
  search: S(<><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.2-4.2" /></>),
  mail: S(<><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M3.5 7l8.5 6 8.5-6" /></>),
  globe: S(<><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18" /></>),
  bolt: S(<><path d="M13 2L4 14h7l-1 8 9-12h-7z" /></>),
  check: S(<><path d="M5 12.5l4.5 4.5L19 7" /></>),
};

// tiny accordion for FAQs (uses the same .acc look as the product page)
export function Faq({ items }) {
  return (
    <div className="hp-faq">
      {items.map(([q, a], i) => (
        <details key={i} className="acc">
          <summary>{q}</summary>
          <div className="hp-faq-a">{a}</div>
        </details>
      ))}
    </div>
  );
}
