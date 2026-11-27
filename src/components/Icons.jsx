import React from 'react';

const S = (p) => ({ width: p.size || 20, height: p.size || 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: p.sw || 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true });

export const IconBag = (p) => <svg {...S(p)}><path d="M5 8h14l-1.2 11.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8L5 8Z" /><path d="M9 8V6.5a3 3 0 0 1 6 0V8" /></svg>;
export const IconSearch = (p) => <svg {...S(p)}><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>;
export const IconUser = (p) => <svg {...S(p)}><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>;
export const IconClose = (p) => <svg {...S(p)}><path d="M6 6l12 12M18 6 6 18" /></svg>;
export const IconMenu = (p) => <svg {...S(p)}><path d="M4 7h16M4 12h16M4 17h16" /></svg>;
export const IconArrow = (p) => <svg {...S(p)}><path d="M5 12h14M13 6l6 6-6 6" /></svg>;
export const IconBack = (p) => <svg {...S(p)}><path d="M19 12H5M11 6l-6 6 6 6" /></svg>;
export const IconMinus = (p) => <svg {...S(p)}><path d="M5 12h14" /></svg>;
export const IconPlus = (p) => <svg {...S(p)}><path d="M12 5v14M5 12h14" /></svg>;
export const IconTruck = (p) => <svg {...S(p)}><path d="M3 6h11v10H3zM14 10h4l3 3v3h-7" /><circle cx="7" cy="18" r="2" /><circle cx="17.5" cy="18" r="2" /></svg>;
export const IconHeart = (p) => <svg {...S(p)}><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" /></svg>;
export const IconLeaf = (p) => <svg {...S(p)}><path d="M5 19c0-8 5-14 15-14 0 10-6 15-14 15" /><path d="M5 19 13 11" /></svg>;
export const IconReturn = (p) => <svg {...S(p)}><path d="M9 14 4 9l5-5" /><path d="M4 9h11a5 5 0 0 1 0 10h-4" /></svg>;
export const IconLock = (p) => <svg {...S(p)}><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>;
export const IconCheck = (p) => <svg {...S(p)}><path d="m5 12 5 5 9-10" /></svg>;
export const IconStar = (p) => <svg {...S(p)} fill="currentColor" stroke="none"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9L12 3.5Z" /></svg>;
