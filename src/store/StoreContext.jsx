import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, setCurrency } from '../lib/api.js';

const Ctx = createContext(null);
export const useStore = () => useContext(Ctx);

const KEY = 'oc_cart_v1';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };

export function StoreProvider({ children }) {
  const [settings, setSettings] = useState({ store_name: 'Pairo Kids', brand_word: 'PAIRO', currency: 'usd' });
  const [cart, setCart] = useState(load);       // [{ variantId, qty, name, size, color, image, price, slug }]
  const [cartOpen, setCartOpen] = useState(false);
  const [customer, setCustomer] = useState(null);
  const [toast, setToast] = useState(null);
  const [content, setContent] = useState({ home: {}, pages: [], menu: [], social: {}, ga: '' });
  const tRef = useRef();

  useEffect(() => {
    api('/settings').then((s) => { setCurrency(s.currency); setSettings(s); }).catch(() => {});
    api('/account/me').then(setCustomer).catch(() => {});
    api('/content').then(setContent).catch(() => {});
  }, []);

  // Google Analytics (only when a measurement ID is set in Back office → SEO)
  useEffect(() => {
    if (!content.ga || window.gtag || location.pathname.startsWith('/admin')) return;
    const s = document.createElement('script'); s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(content.ga);
    document.head.appendChild(s);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date()); window.gtag('config', content.ga);
  }, [content.ga]);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(cart)); } catch {} }, [cart]);

  const notify = useCallback((msg, kind = 'ok') => {
    clearTimeout(tRef.current);
    setToast({ msg, kind, id: Date.now() });
    tRef.current = setTimeout(() => setToast(null), 3200);
  }, []);

  const addItem = useCallback((product, variant, qty = 1, { open = true } = {}) => {
    if (!variant || variant.stock <= 0) { notify('Sorry, that size is sold out.', 'err'); return false; }
    setCart((c) => {
      const ex = c.find((x) => x.variantId === variant.id);
      const want = Math.min(variant.stock, (ex ? ex.qty : 0) + qty);
      const line = { variantId: variant.id, qty: want, name: product.name, slug: product.slug, size: variant.size, color: variant.color,
        image: variant.image || (product.images || [])[0] || '', price: variant.price ?? product.price, stock: variant.stock };
      return ex ? c.map((x) => (x.variantId === variant.id ? line : x)) : [...c, line];
    });
    if (open) setCartOpen(true);
    return true;
  }, [notify]);

  const setQty = useCallback((variantId, qty) => setCart((c) => (qty <= 0 ? c.filter((x) => x.variantId !== variantId) : c.map((x) => (x.variantId === variantId ? { ...x, qty: Math.min(qty, x.stock || 99) } : x)))), []);
  const clearCart = useCallback(() => setCart([]), []);
  const replaceCart = useCallback((lines) => setCart(lines.map((l) => ({ variantId: l.variantId, qty: Math.min(l.qty, l.stock || l.qty), name: l.name, slug: l.slug, size: l.size, color: l.color, image: l.image, price: l.price, stock: l.stock })).filter((l) => l.qty > 0)), []);

  const value = useMemo(() => ({
    settings, cart, cartOpen, setCartOpen, addItem, setQty, clearCart, replaceCart, customer, setCustomer, toast, notify, content,
    count: cart.reduce((a, x) => a + x.qty, 0),
    subtotal: cart.reduce((a, x) => a + x.qty * x.price, 0)
  }), [settings, cart, cartOpen, addItem, setQty, clearCart, replaceCart, customer, toast, notify, content]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
