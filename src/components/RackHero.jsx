import '../globals.js';      // must run first: exposes THREE + gsap
import '../lib/rack3d.js';   // defines window.Rack3D (unchanged 3D engine)
import React from 'react';

// The 3D rack, 360° product view, campaign and "Try the look" sections.
// What hangs on the rack comes from the store API (props.rack, arranged in Back office → 3D rack): each item carries
// its 3D model files and colourways in item.rack3d. The static lists below are only a fallback for older APIs.
let booted = false; // play the preloader once per visit

export default class RackHero extends React.Component {
  constructor(...a) {
    super(...a);
    this.state = { hover: -1, open: false, idx: 0, color: 0, size: 0, look: 0, sm: false, gl: false, glNote: '', curLabel: '' };
    this.h = -1; this.gEl = []; this.lkEl = []; this.ring = { p: 0 }; this._rf = {}; this.busy = false;
  }

  // Static visual data for the 2D fallback rack and the 3D colourways (order = 3D model order).
  dyn() { const r = this.props.rack || []; return r.length && r.every((p) => p.rack3d) ? r : null; }

  P() {
    if (this._P) return this._P;
    const d = this.dyn();
    if (d) return (this._P = d.map((p) => ({ name: p.name, cat: p.category || '', h: p.rack3d.h, colors: p.rack3d.colors })));
    this._P = [
      { name: 'Long Overcoat', cat: 'Coats & Jackets', h: 300, colors: [
        { label: 'Camel', sw: '#B98E5A', img: '/assets/products/long-overcoat-1.webp', ar: 0.685 },
        { label: 'Charcoal', sw: '#4A4A4C', img: '/assets/products/long-overcoat-2.webp', ar: 0.451 }] },
      { name: 'Gull Knit Vest', cat: 'Knitwear', h: 226, colors: [
        { label: 'Signal', sw: '#D9531E', img: '/assets/products/gull-knit-vest-1.webp', ar: 0.525 },
        { label: 'Black', sw: '#1B1B1D', img: '/assets/products/gull-knit-vest-2.webp', ar: 0.682 }] },
      { name: 'Trucker Jacket', cat: 'Coats & Jackets', h: 206, colors: [
        { label: 'Raw Indigo', sw: '#2B3E66', img: '/assets/products/trucker-jacket-1.webp', ar: 0.922 },
        { label: 'Washed Black', sw: '#3A3A3A', img: '/assets/products/trucker-jacket-2.webp', ar: 0.78 }] },
      { name: 'Oxford Stripe Shirt', cat: 'Shirts', h: 236, colors: [
        { label: 'Blue Stripe', sw: '#A9C4E6', img: '/assets/products/oxford-stripe-shirt-1.webp', ar: 0.904 },
        { label: 'Red Stripe', sw: '#C4544A', img: '/assets/products/oxford-stripe-shirt-2.webp', ar: 0.825 }] },
      { name: 'Loopback Crew', cat: 'Sweats & Hoodies', h: 212, colors: [
        { label: 'Forest', sw: '#2F5A45', img: '/assets/products/loopback-crew-1.webp', ar: 0.822 },
        { label: 'Heather', sw: '#B5B5B3', img: '/assets/products/loopback-crew-2.webp', ar: 0.866 }] },
      { name: 'Boxy Tee', cat: 'Tees', h: 206, colors: [
        { label: 'Black', sw: '#141414', img: '/assets/products/boxy-tee-1.webp', ar: 0.725 },
        { label: 'Bone', sw: '#EFEBE0', img: '/assets/products/boxy-tee-2.webp', ar: 0.86 }] },
      { name: 'Heavy Hoodie', cat: 'Sweats & Hoodies', h: 234, colors: [
        { label: 'Ecru', sw: '#EDE6D6', img: '/assets/products/heavy-hoodie-1.webp', ar: 0.819 },
        { label: 'Charcoal', sw: '#5B5B5D', img: '/assets/products/heavy-hoodie-2.webp', ar: 0.828 }] },
      { name: 'Dyed Hoodie', cat: 'Sweats & Hoodies', h: 234, colors: [
        { label: 'Rust', sw: '#A44A2A', img: '/assets/products/dyed-hoodie-1.webp', ar: 0.797 },
        { label: 'Navy', sw: '#1F2B4A', img: '/assets/products/dyed-hoodie-2.webp', ar: 0.785 }] },
      { name: 'Work Overshirt', cat: 'Shirts', h: 230, colors: [
        { label: 'Olive', sw: '#77805E', img: '/assets/products/work-overshirt-1.webp', ar: 0.871 },
        { label: 'Sand', sw: '#D8C7A4', img: '/assets/products/work-overshirt-2.webp', ar: 0.912 }] },
      { name: 'Pocket Tee', cat: 'Tees', h: 206, colors: [
        { label: 'White', sw: '#F7F7F5', img: '/assets/products/pocket-tee-1.webp', ar: 0.715 },
        { label: 'Stone', sw: '#B8B8B6', img: '/assets/products/pocket-tee-2.webp', ar: 0.804 }] }
    ];
    return this._P;
  }

  G3() {
    const d = this.dyn();
    if (d) return d.map((p) => ({ lo: p.rack3d.lo, hi: p.rack3d.hi, alt: p.rack3d.alt, scale: p.rack3d.scale }));
    return [
      ['/models/rack/long-overcoat.glb', '/models/long-overcoat-1.glb', '/models/long-overcoat-2.glb', 1.3],
      ['/models/rack/gull-knit-vest.glb', '/models/gull-knit-vest-1.glb', '/models/gull-knit-vest-2.glb', 0.98],
      ['/models/rack/trucker-jacket.glb', '/models/trucker-jacket-1.glb', '/models/trucker-jacket-2.glb', 0.9],
      ['/models/rack/oxford-stripe-shirt.glb', '/models/oxford-stripe-shirt-1.glb', '/models/oxford-stripe-shirt-2.glb', 1.0],
      ['/models/rack/loopback-crew.glb', '/models/loopback-crew-1.glb', '/models/loopback-crew-2.glb', 0.93],
      ['/models/rack/boxy-tee.glb', '/models/boxy-tee-1.glb', '/models/boxy-tee-2.glb', 0.9],
      ['/models/rack/heavy-hoodie.glb', '/models/heavy-hoodie-1.glb', '/models/heavy-hoodie-2.glb', 1.0],
      ['/models/rack/dyed-hoodie.glb', '/models/dyed-hoodie-1.glb', '/models/dyed-hoodie-2.glb', 1.0],
      ['/models/rack/work-overshirt.glb', '/models/work-overshirt-1.glb', '/models/work-overshirt-2.glb', 1.0],
      ['/models/rack/pocket-tee.glb', '/models/pocket-tee-1.glb', '/models/pocket-tee-2.glb', 0.9]
    ].map((r) => ({ lo: r[0], hi: r[1], alt: r[2], scale: r[3] }));
  }

  // Store product (price, sizes, stock) for rack slot i
  dbP(i) { const d = this.dyn(); return d ? d[i] || null : (this.props.rack || []).find((p) => p.rack_slot === i) || null; }
  sizesFor(i) { const d = this.dbP(i); return d ? d.sizes : []; }
  variantFor(i, ci, si) {
    const d = this.dbP(i); if (!d) return null;
    const color = this.P()[i].colors[ci] ? this.P()[i].colors[ci].label : null;
    const size = d.sizes[si];
    return d.variants.find((v) => v.size === size && v.color === color) || d.variants.find((v) => v.size === size) || null;
  }
  firstInStock(i, ci) {
    const s = this.sizesFor(i);
    for (let k = 0; k < s.length; k++) { const v = this.variantFor(i, ci, k); if (v && v.stock > 0) return k; }
    return 0;
  }

  initGL() {
    if (!this.rGL || !window.Rack3D || !window.THREE || !window.Rack3D.supported()) return;
    try {
      this.glProg = 0; this.glErr = 0;
      this.eng = new window.Rack3D(this.rGL, {
        items: this.G3(),
        onProgress: (v) => { this.glProg = v; if (this.introDone && !this.state.gl) this.setState({ glNote: 'Loading 3D rack — ' + Math.round(v * 100) + '%' }); },
        onReady: () => { this.glReady = true; if (this.introDone) this.showGL(); },
        onFail: (r) => { this.dropGL('3D unavailable here (' + r + ') — showing photos'); },
        onError: () => { this.glErr++; },
        onHover: (h) => { this.h = h; this.setState({ hover: h, curLabel: h >= 0 ? 'View' : '' }); },
        onClick: (i) => this.openProduct(i, 0),
        onDrag: (d) => this.setState({ curLabel: d ? 'Drag' : '' })
      });
    } catch (e) { this.eng = null; this.setState({ glNote: '3D unavailable here (' + (e && e.message) + ') — showing photos' }); }
  }

  showGL() {
    if (!this.eng || !this.glReady || this.state.gl) return;
    if (this.state.open) { this.pendingGL = true; return; }
    this.setState({ gl: true, glNote: '' }, () => { this.eng.resize(); this.centerStrip(false); this.eng.intro(0.05); });
  }

  dropGL(note) {
    if (this.eng) { try { this.eng.dispose(); } catch (e) {} }
    this.eng = null; this.setState({ gl: false, glNote: note || '' });
  }
  useGL() { return !!(this.eng && this.state.gl); }

  // Phones: the canvas is wider than the screen (see .glsc in styles.css) so the rack keeps its desktop camera and
  // garment size; the strip is swiped sideways and starts on the middle of the rail.
  centerStrip(smooth) {
    const sc = this.rGlSc; if (!sc) return;
    const left = Math.max(0, (sc.scrollWidth - sc.clientWidth) / 2);
    if (smooth && sc.scrollTo) sc.scrollTo({ left, behavior: 'smooth' }); else sc.scrollLeft = left;
  }

  // A touch tap fires no pointermove, so the engine would pick with a stale (or no) pointer position:
  // hand it the tap position first. Its own pointerup handler then picks the garment under the finger.
  glDown(e) {
    if (e.pointerType !== 'mouse' && this.eng && this.eng._pm) this.eng._pm(e);
  }

  L() {
    if (this._L) return this._L;
    this._L = [
      { name: 'Grey Morning', img: '/assets/looks/look-1.webp', top: { p: 4, c: 1 }, bottom: { name: 'Wide Leg Denim — Light Wash', cat: 'Denim' }, shoe: { name: 'Court Low — Off White', cat: 'Footwear' } },
      { name: 'Field Day', img: '/assets/looks/look-2.webp', top: { p: 2, c: 0 }, bottom: { name: 'Pleated Trouser — Cream', cat: 'Trousers' }, shoe: { name: 'Court Low — Black', cat: 'Footwear' } },
      { name: 'Signal', img: '/assets/looks/look-3.webp', top: { p: 1, c: 0 }, bottom: { name: 'Pleated Trouser — Charcoal', cat: 'Trousers' }, shoe: { name: 'Court Low — White', cat: 'Footwear' } },
      { name: 'Off Duty', img: '/assets/looks/look-4.webp', top: { p: 6, c: 0 }, bottom: { name: 'Wide Leg Denim — Mid Wash', cat: 'Denim' }, shoe: { name: 'Chunky Runner — Off White', cat: 'Footwear' } },
      { name: 'Olive Work', img: '/assets/looks/look-5.webp', top: { p: 8, c: 0 }, bottom: { name: 'Carpenter Pant — Tan', cat: 'Trousers' }, shoe: { name: 'Suede Derby — Brown', cat: 'Footwear' } },
      { name: 'Late Train', img: '/assets/looks/look-6.webp', top: { p: 0, c: 0 }, bottom: { name: 'Wide Trouser — Charcoal', cat: 'Trousers' }, shoe: { name: 'Leather Derby — Black', cat: 'Footwear' } }
    ];
    // looks were styled with the launch pieces: point each at that product wherever it now hangs (or another piece)
    const d = this.dyn();
    if (d) {
      const LAUNCH = ['long-overcoat', 'gull-knit-vest', 'trucker-jacket', 'oxford-stripe-shirt', 'loopback-crew', 'boxy-tee', 'heavy-hoodie', 'dyed-hoodie', 'work-overshirt', 'pocket-tee'];
      this._L = this._L.map((l, i) => {
        let p = d.findIndex((x) => x.slug === LAUNCH[l.top.p]);
        if (p < 0) p = i % d.length;
        return { ...l, top: { p, c: Math.min(l.top.c, d[p].rack3d.colors.length - 1) } };
      });
    }
    return this._L;
  }

  ref(k) { return this._rf['r' + k] || (this._rf['r' + k] = (el) => { this[k] = el; }); }
  refAt(arr, i) { const k = 'a' + arr + i; return this._rf[k] || (this._rf[k] = (el) => { this[arr][i] = el; }); }
  fn(k, f) { return this._rf['f' + k] || (this._rf['f' + k] = f); }
  mod(n, m) { return ((n % m) + m) % m; }
  pad(n) { return (n < 10 ? '0' : '') + n; }
  scale() { return this.state.sm ? 0.74 : 1; }
  bigH(p) { return Math.round((340 + (p.h - 200) * 1.25) * (this.state.sm ? 0.72 : 1)); }

  componentDidMount() {
    const sm = window.innerWidth < 760;
    if (sm !== this.state.sm) this.setState({ sm: sm });
    this._onResize = () => {
      const s2 = window.innerWidth < 760;
      if (s2 !== this.state.sm) this.setState({ sm: s2 }, () => { this.layoutRack(this.state.open ? -1 : this.h, 0); this.layoutRing(); if (this.eng) this.eng.resize(); });
      else { this.layoutRack(this.state.open ? -1 : this.h, 0); this.layoutRing(); }
    };
    this._onScroll = () => { if (!this._raf) this._raf = requestAnimationFrame(() => { this._raf = 0; this.onScroll(); }); };
    window.addEventListener('resize', this._onResize);
    window.addEventListener('scroll', this._onScroll, { passive: true });
    // Touch: the browser fires pointerleave right after every lift, which makes the engine drop the hover a tap just
    // set, so the second tap (open) never lands. Keep touch leaves away from the canvas; a swipe (pointercancel,
    // the strip scrolls) clears the hover instead.
    if (this.rGlSc) {
      this._glLeave = (e) => { if (e.pointerType !== 'mouse') e.stopPropagation(); };
      this._glCancel = (e) => { if (e.pointerType !== 'mouse' && this.eng && this.eng._pl) this.eng._pl(); };
      this.rGlSc.addEventListener('pointerleave', this._glLeave, true);
      this.rGlSc.addEventListener('pointercancel', this._glCancel, true);
    }
    let n = 0;
    const wait = () => {
      if (window.gsap) this.boot();
      else if (n++ < 160) this._t = setTimeout(wait, 50);
    };
    wait();
  }

  componentWillUnmount() {
    this.dead = true;
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('scroll', this._onScroll);
    if (this.rGlSc) { this.rGlSc.removeEventListener('pointerleave', this._glLeave, true); this.rGlSc.removeEventListener('pointercancel', this._glCancel, true); }
    [this._t, this._t2, this._t3, this._t4, this._t5].forEach((t) => clearTimeout(t));
    if (this._io) this._io.disconnect();
    clearTimeout(this._t6); clearTimeout(this._t7); clearTimeout(this._t8); clearTimeout(this._t9);
    if (this.eng) { try { this.eng.dispose(); } catch (e) {} }
    if (this.g) { this.g.killTweensOf(this.ring); if (this._mqTw) this._mqTw.kill(); if (this._tagIdle) this._tagIdle.kill(); }
  }

  componentDidUpdate(pp, ps) {
    const g = this.g;
    if (!g || !ps) return;
    if (ps.look !== this.state.look && this.rPanel) {
      g.fromTo(this.rPanel.querySelectorAll('.lr'), { x: 20, opacity: 0 }, { x: 0, opacity: 1, duration: 0.7, stagger: 0.06, ease: 'expo.out', overwrite: true });
      if (this.rLookName) g.fromTo(this.rLookName, { yPercent: 60, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.6, ease: 'expo.out' });
    }
    if (ps.curLabel !== this.state.curLabel && this.rCur) {
      g.to(this.rCur, { scale: this.state.curLabel ? 1 : 0, duration: 0.45, ease: 'expo.out' });
    }
  }

  boot() {
    const g = window.gsap; this.g = g;
    const root = this.rRoot; if (!root) return;
    if (this.rCur) { this.cx = g.quickTo(this.rCur, 'x', { duration: 0.45, ease: 'power3' }); this.cy = g.quickTo(this.rCur, 'y', { duration: 0.45, ease: 'power3' }); }
    g.set(this.rPg, { transformPerspective: 1500 });
    g.set(this.rTilt, { transformPerspective: 1300 });
    this.layoutRack(-1, 0);
    this.layoutRing();
    g.set(this.gEl.filter(Boolean), { y: -180, opacity: 0 });
    g.set(this.rRail, { scaleX: 0 });
    g.set(root.querySelectorAll('.cord'), { scaleY: 0 });
    g.set(this.rCap, { opacity: 0 });

    this.P().forEach((p) => p.colors.forEach((c) => { const im = new Image(); im.src = c.img; }));

    if (this.rMq) this._mqTw = g.to(this.rMq, { xPercent: -50, duration: 32, ease: 'none', repeat: -1 });

    if ('IntersectionObserver' in window) {
      const rv = Array.prototype.slice.call(root.querySelectorAll('.rv'));
      g.set(rv, { y: 50, opacity: 0 });
      this._io = new IntersectionObserver((entries) => {
        entries.forEach((en) => {
          if (!en.isIntersecting) return;
          g.to(en.target, { y: 0, opacity: 1, duration: 1.2, ease: 'expo.out' });
          this._io.unobserve(en.target);
        });
      }, { threshold: 0.1 });
      rv.forEach((el) => this._io.observe(el));
    }
    this.onScroll();
    this.initGL();
    if (booted) { if (this.rPre) this.rPre.style.display = 'none'; this.intro(); }
    else { booted = true; this.preload(); }
  }

  preload() {
    const g = this.g, pre = this.rPre;
    if (!pre) { this.intro(); return; }
    pre.style.animation = 'none';
    const imgs = Array.prototype.slice.call(this.rStage ? this.rStage.querySelectorAll('img.gi') : []);
    const total = Math.max(1, imgs.length);
    const prog = { v: 0 };
    const imgDone = () => imgs.filter((im) => im.complete && im.naturalWidth > 0).length / total;
    const done = () => (this.eng && (performance.now() - start) < 14000) ? (this.glReady ? 1 : Math.min(0.99, this.glProg * 0.85 + imgDone() * 0.15)) : imgDone();
    const letters = pre.querySelectorAll('.pl');
    g.from(letters, { yPercent: 110, duration: 1, ease: 'back.out(2)', stagger: 0.05 });
    const start = performance.now();
    const tick = () => {
      if (this.dead) return;
      const target = Math.min(done(), (performance.now() - start) / 1300);
      prog.v += (target - prog.v) * 0.18;
      if (this.rPreN) this.rPreN.textContent = String(Math.round(prog.v * 100)).padStart(3, '0');
      if (prog.v > 0.995 || performance.now() - start > (this.eng ? 16000 : 6000)) {
        if (this.rPreN) this.rPreN.textContent = '100';
        const tl = g.timeline({ onComplete: () => { pre.style.display = 'none'; } });
        tl.to(letters, { yPercent: -110, duration: 0.7, ease: 'expo.in', stagger: 0.035 });
        tl.to(pre, { yPercent: -100, duration: 1.1, ease: 'expo.inOut' }, '-=0.2');
        tl.add(() => { if (!this.introDone) this.intro(); }, '-=0.55');
        // Safety net: background tabs pause animation frames, so make sure the page always appears
        this._t9 = setTimeout(() => {
          if (this.dead) return;
          tl.progress(1);
          pre.style.display = 'none';
          if (!this.introDone) this.intro();
        }, 3000);
        return;
      }
      this._t5 = setTimeout(tick, 30);
    };
    tick();
  }

  intro() {
    const g = this.g, root = this.rRoot;
    this.introDone = true;
    if (this.eng && this.glReady) this.showGL();
    else if (this.eng) this.setState({ glNote: 'Loading 3D rack — ' + Math.round((this.glProg || 0) * 100) + '%' });
    const tl = g.timeline();
    tl.from(this.rBgWord ? Array.from(this.rBgWord.children) : [], { yPercent: 40, opacity: 0, duration: 1.6, ease: 'expo.out', stagger: 0.05 }, 0);
    tl.from(root.querySelectorAll('.hero-line'), { yPercent: 110, duration: 1.1, ease: 'expo.out', stagger: 0.06 }, 0);
    tl.to(root.querySelectorAll('.cord'), { scaleY: 1, duration: 0.9, ease: 'expo.out' }, 0.05);
    tl.to(this.rRail, { scaleX: 1, duration: 1.3, ease: 'expo.inOut' }, 0.1);
    tl.to(this.gEl.filter(Boolean), { y: 0, opacity: 1, duration: 1.3, ease: 'expo.out', stagger: { each: 0.06, from: 'center' } }, 0.6);
    tl.add(() => { this.gEl.forEach((el, i) => this.swing(i, i % 2 ? 1 : -1, 6)); }, 0.9);
    tl.to(this.rCap, { opacity: 1, duration: 0.8 }, 1.2);
  }

  onScroll() {
    const g = this.g; if (!g) return;
    const vh = window.innerHeight || 800;
    const prog = (el) => { if (!el) return 1; const r = el.getBoundingClientRect(); return Math.max(0, Math.min(1, (vh - r.top) / (vh * 0.9))); };
    if (this.rEd) {
      const p = prog(this.rEd);
      const ins = (1 - p) * 14;
      g.set(this.rEd, { clipPath: 'inset(' + ins.toFixed(2) + '% ' + (ins * 1.2).toFixed(2) + '% ' + ins.toFixed(2) + '% ' + (ins * 1.2).toFixed(2) + '% round 28px)' });
      g.set(this.rEdImg, { scale: 1 + (1 - p) * 0.28 });
    }
    if (this.rPortImg) {
      const r = this.rPort.getBoundingClientRect();
      const c = Math.max(-1, Math.min(1, ((r.top + r.height / 2) - vh / 2) / vh));
      g.set(this.rPortImg, { yPercent: c * 7 });
    }
    if (this.rStage && this.rRk && !this.state.open) {
      const r = this.rStage.getBoundingClientRect();
      const sc = Math.max(0, Math.min(1, -r.top / (r.height || 1)));
      g.set(this.rBgWord, { yPercent: sc * -30 });
    }
  }

  swing(i, dir, amt) {
    const el = this.gEl[i]; if (!el || !this.g) return;
    const sw = el.querySelector('.sw'); if (!sw) return;
    this.g.fromTo(sw, { rotation: dir * amt }, { rotation: 0, duration: 2.2, ease: 'elastic.out(1, 0.22)', overwrite: true });
  }

  layoutRack(h, dur) {
    const g = this.g; const st = this.rStage; if (!g || !st) return;
    const P = this.P(), W = st.clientWidth, N = P.length, k = this.scale();
    const s = Math.max(20, Math.min(62, (W * 0.56) / N));
    let G = 0;
    if (h >= 0) { const c = P[h].colors[0]; G = Math.min(W * 0.24, (P[h].h * k * c.ar * 1.32) / 2 + 26 * k); }
    this.gEl.forEach((el, i) => {
      if (!el) return;
      let x = (i - (N - 1) / 2) * s, ry = -58, z = 0, sc = 1;
      if (h >= 0) {
        const d = i - h;
        if (d < 0) { x -= G; ry = 52 + Math.min(14, -d * 3); }
        else if (d > 0) { x += G; ry = -52 - Math.min(14, d * 3); }
        else { ry = 0; z = 80; sc = 1.32; }
      }
      el.style.zIndex = String(h < 0 ? N - i : (i === h ? 100 : 60 - Math.abs(i - h)));
      const v = { x: x, xPercent: -50, rotationY: ry, z: z, scale: sc, transformPerspective: 1100 };
      if (dur === 0) g.set(el, v);
      else g.to(el, Object.assign(v, { duration: dur || 1, ease: 'expo.out', overwrite: 'auto' }));
    });
  }

  hoverTo(i) {
    if (this.useGL()) { if (!this.state.open) this.eng.setHover(i); return; }
    if (this.state.open || i === this.h) return;
    const prev = this.h; this.h = i;
    this.layoutRack(i);
    const N = this.P().length, c = i < 0 ? prev : i;
    const dir = (prev < 0 || i < 0) ? 1 : Math.sign(i - prev);
    for (let j = 0; j < N; j++) {
      const d = Math.abs(j - c);
      if (d <= 3) this.swing(j, (j <= c ? -1 : 1) * dir, 7 - d * 1.6);
    }
    this.setState({ hover: i, curLabel: i >= 0 ? 'View' : '' });
  }

  tapItem(i) {
    if (this.lastPtr === 'touch' && this.h !== i) { this.hoverTo(i); return; }
    this.openProduct(i, 0);
  }

  animateName() {
    if (!this.g || !this.rPName) return;
    this.g.fromTo(Array.from(this.rPName.children), { yPercent: 100 }, { yPercent: 0, duration: 1.1, ease: 'expo.out', stagger: 0.025, overwrite: true });
  }

  openProduct(i, ci) {
    if (this.useGL()) { this.openGL(i); return; }
    if (this.state.open) { this.swapProduct(i, ci || 0, i > this.state.idx ? 1 : -1); return; }
    const g = this.g;
    this.setState({ open: true, idx: i, color: ci || 0, size: this.firstInStock(i, ci || 0), curLabel: '' });
    if (!g) { if (this.rProd) { this.rProd.style.visibility = 'visible'; this.rProd.style.opacity = '1'; } return; }
    const prod = this.rProd;
    const tl = g.timeline();
    this.gEl.forEach((el, j) => {
      if (!el) return;
      const dir = j < i ? -1 : (j > i ? 1 : 0);
      tl.to(el, { x: '+=' + (dir * 320), y: j === i ? 80 : 0, opacity: 0, filter: 'blur(10px)', duration: 0.65, ease: 'power3.in' }, 0);
    });
    tl.to(this.rRail, { scaleX: 0, duration: 0.6, ease: 'power3.in' }, 0.05);
    tl.to(this.rCap, { opacity: 0, duration: 0.3 }, 0);
    tl.to(this.rBgWord, { opacity: 0, duration: 0.4 }, 0);
    tl.set(prod, { autoAlpha: 1 }, 0.5);
    tl.fromTo(prod, { backgroundColor: 'rgba(255,248,239,0)' }, { backgroundColor: 'rgba(255,248,239,1)', duration: 0.3 }, 0.5);
    tl.add(() => this.animateName(), 0.5);
    tl.fromTo(this.rPg, { rotationY: -85, scale: 0.55, y: -40, opacity: 0 }, { rotationY: 0, scale: 1, y: 0, opacity: 1, duration: 1.3, ease: 'expo.out' }, 0.55);
    tl.fromTo(prod.querySelectorAll('.pi'), { y: 26, opacity: 0 }, { y: 0, opacity: 1, duration: 0.8, stagger: 0.06, ease: 'expo.out' }, 0.75);
    tl.fromTo([this.rGhL, this.rGhR], { opacity: 0, x: (k) => (k ? 80 : -80) }, { opacity: 0.35, x: 0, duration: 1.1, ease: 'expo.out' }, 0.8);
    tl.fromTo(prod.querySelectorAll('.tag'), { rotation: -34 }, { rotation: 0, duration: 2, ease: 'elastic.out(1, 0.28)', stagger: 0.08 }, 0.9);
    tl.fromTo(prod.querySelectorAll('.arrow, .closeb, .pcount, .hint'), { opacity: 0 }, { opacity: 1, duration: 0.6 }, 1);
    if (!this._tagIdle) this._tagIdle = g.to(this.rTags, { rotation: 3.5, duration: 2.6, ease: 'sine.inOut', yoyo: true, repeat: -1 });
  }

  openGL(i) {
    const g = this.g, prod = this.rProd;
    if (this.state.open) {
      if (i === this.state.idx) return;
      this.glSwap(i, i > this.state.idx ? 1 : -1, () => this.eng.goTo(i, i > this.state.idx ? 1 : -1));
      return;
    }
    this.setState({ open: true, idx: i, color: 0, size: this.firstInStock(i, 0), curLabel: '', hover: -1 });
    this.centerStrip(true);
    this.eng.enterProduct(i);
    const tl = g.timeline();
    tl.to(this.rCap, { opacity: 0, duration: 0.3 }, 0);
    tl.to(this.rBgWord, { opacity: 0, duration: 0.5 }, 0);
    tl.set(prod, { autoAlpha: 1 }, 0.35);
    tl.to(this.rPName, { opacity: 1, duration: 0.4 }, 0.4);
    tl.add(() => this.animateName(), 0.4);
    tl.fromTo(prod.querySelectorAll('.pi'), { y: 26, opacity: 0 }, { y: 0, opacity: 1, duration: 0.8, stagger: 0.06, ease: 'expo.out' }, 0.6);
    tl.fromTo(prod.querySelectorAll('.arrow, .closeb, .pcount'), { opacity: 0 }, { opacity: 1, duration: 0.6 }, 0.9);
  }

  glSwap(next, d, engCall) {
    const g = this.g, prod = this.rProd;
    if (this.busy) return;
    this.busy = true;
    engCall();
    g.to(prod.querySelectorAll('.pi'), { y: -14, opacity: 0, duration: 0.25, stagger: 0.02, ease: 'power2.in' });
    g.to(this.rPName ? Array.from(this.rPName.children) : [], { yPercent: -100, duration: 0.35, ease: 'power3.in', stagger: 0.01, onComplete: () => {
      this.setState({ idx: next, color: 0, size: this.firstInStock(next, 0) }, () => {
        this.animateName();
        g.fromTo(prod.querySelectorAll('.pi'), { y: 18, opacity: 0 }, { y: 0, opacity: 1, duration: 0.7, stagger: 0.05, ease: 'expo.out' });
        this._t6 = setTimeout(() => { this.busy = false; }, 500);
      });
    } });
  }

  closeGL() {
    const g = this.g;
    this.eng.exitProduct();
    this.h = -1;
    g.to(this.rProd, { autoAlpha: 0, duration: 0.4, ease: 'power2.out', onComplete: () => this.setState({ open: false, hover: -1 }) });
    g.to(this.rPName, { opacity: 0, duration: 0.4 });
    g.to(this.rCap, { opacity: 1, duration: 0.5, delay: 0.6 });
    g.to(this.rBgWord, { opacity: 1, duration: 0.8, delay: 0.3 });
  }

  closeProduct() {
    if (this.useGL()) { this.closeGL(); return; }
    const g = this.g;
    if (this.pendingGL) { this.pendingGL = false; this._t8 = setTimeout(() => this.showGL(), 900); }
    if (!g) { if (this.rProd) { this.rProd.style.visibility = 'hidden'; this.rProd.style.opacity = '0'; } this.setState({ open: false }); return; }
    this.h = -1;
    g.to(this.rProd, { autoAlpha: 0, duration: 0.45, ease: 'power2.out', onComplete: () => this.setState({ open: false, hover: -1 }) });
    g.set(this.gEl.filter(Boolean), { filter: 'blur(0px)' });
    this.layoutRack(-1, 0);
    g.fromTo(this.gEl.filter(Boolean), { y: -160, opacity: 0 }, { y: 0, opacity: 1, duration: 1.2, ease: 'expo.out', stagger: { each: 0.05, from: 'center' }, delay: 0.25 });
    g.to(this.rRail, { scaleX: 1, duration: 1, ease: 'expo.inOut', delay: 0.1 });
    g.to(this.rCap, { opacity: 1, duration: 0.5, delay: 0.6 });
    g.to(this.rBgWord, { opacity: 1, duration: 0.8, delay: 0.3 });
    this._t2 = setTimeout(() => this.gEl.forEach((el, i) => this.swing(i, i % 2 ? 1 : -1, 5)), 650);
  }

  swapProduct(next, ci, d) {
    const g = this.g; if (this.busy) return;
    if (!g) { this.setState({ idx: next, color: ci, size: this.firstInStock(next, ci) }); return; }
    this.busy = true;
    const prod = this.rProd;
    g.to(prod.querySelectorAll('.pi'), { y: -14, opacity: 0, duration: 0.25, stagger: 0.02, ease: 'power2.in' });
    g.to([this.rGhL, this.rGhR], { opacity: 0, duration: 0.25 });
    g.to(this.rPName ? Array.from(this.rPName.children) : [], { yPercent: -100, duration: 0.35, ease: 'power3.in', stagger: 0.01 });
    g.to(this.rPg, { rotationY: -d * 95, x: -d * 180, opacity: 0, duration: 0.4, ease: 'power2.in', onComplete: () => {
      this.setState({ idx: next, color: ci, size: this.firstInStock(next, ci) }, () => {
        this.animateName();
        g.fromTo(this.rPg, { rotationY: d * 95, x: d * 180, opacity: 0 }, { rotationY: 0, x: 0, opacity: 1, duration: 1.05, ease: 'expo.out', onComplete: () => { this.busy = false; } });
        g.fromTo(prod.querySelectorAll('.pi'), { y: 18, opacity: 0 }, { y: 0, opacity: 1, duration: 0.7, stagger: 0.05, ease: 'expo.out' });
        g.to([this.rGhL, this.rGhR], { opacity: 0.35, duration: 0.8, delay: 0.2 });
        g.fromTo(prod.querySelectorAll('.tag'), { rotation: d * -28 }, { rotation: 0, duration: 1.8, ease: 'elastic.out(1, 0.28)', stagger: 0.08 });
      });
    } });
  }

  stepProduct(d) {
    const N = this.P().length, next = this.mod(this.state.idx + d, N);
    if (this.useGL()) { this.glSwap(next, d, () => this.eng.step(d)); return; }
    this.swapProduct(next, 0, d);
  }

  pickColor(ci) {
    if (ci === this.state.color) return;
    if (this.useGL()) { this.eng.setColor(ci); clearTimeout(this._t7); this._t7 = setTimeout(() => this.setState({ color: ci }), 450); return; }
    const g = this.g;
    if (!g) { this.setState({ color: ci }); return; }
    g.timeline()
      .to(this.rPg, { rotationY: 90, duration: 0.3, ease: 'power2.in', onComplete: () => this.setState({ color: ci }) })
      .fromTo(this.rPg, { rotationY: -90 }, { rotationY: 0, duration: 1, ease: 'expo.out' });
  }

  addToBag(i, ci, si) {
    const d = this.dbP(i), v = this.variantFor(i, ci, si);
    if (!d || !v) return;
    if (this.props.onAdd) this.props.onAdd(d, v);
  }

  rootMove(e) { if (this.cx) { this.cx(e.clientX); this.cy(e.clientY); } }

  stageMove(e) {
    const g = this.g; if (!g || !this.rStage) return;
    const r = this.rStage.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
    if (this.useGL()) {
      g.to(this.state.open ? this.rPName : this.rBgWord, { x: px * -50, duration: 1.4, ease: 'power3.out', overwrite: 'auto' });
      return;
    }
    if (this.state.open) {
      if (this.pdrag) return;
      g.to(this.rTilt, { rotationY: px * 36, rotationX: -py * 12, duration: 0.9, ease: 'power3.out', overwrite: 'auto' });
      g.to([this.rGhL, this.rGhR], { x: px * -40, duration: 1.2, ease: 'power3.out', overwrite: 'auto' });
      g.to(this.rPName, { x: px * -60, duration: 1.4, ease: 'power3.out', overwrite: 'auto' });
    } else {
      g.to(this.rRk, { rotationY: px * 7, rotationX: -py * 4, transformPerspective: 1800, duration: 1.2, ease: 'power3.out', overwrite: 'auto' });
      g.to(this.rBgWord, { x: px * -50, duration: 1.4, ease: 'power3.out', overwrite: 'auto' });
    }
  }

  stageLeave() {
    const g = this.g;
    if (this.useGL()) { this.setState({ curLabel: '' }); return; }
    if (this.state.open) { if (g) g.to(this.rTilt, { rotationY: 0, rotationX: 0, duration: 1.2, ease: 'expo.out' }); }
    else { this.hoverTo(-1); if (g) g.to(this.rRk, { rotationY: 0, rotationX: 0, duration: 1.2, ease: 'expo.out' }); }
    this.setState({ curLabel: '' });
  }

  pDown(e) { if (this.busy || !this.g) return; this.pdrag = { x: e.clientX, dx: 0 }; this.setState({ curLabel: 'Spin' }); }
  pMove(e) {
    if (!this.pdrag) return;
    const dx = e.clientX - this.pdrag.x; this.pdrag.dx = dx;
    this.g.to(this.rPg, { rotationY: Math.max(-85, Math.min(85, dx * 0.4)), duration: 0.3, ease: 'power2.out', overwrite: 'auto' });
  }
  pUp() {
    if (!this.pdrag) return;
    const dx = this.pdrag.dx; this.pdrag = null;
    if (Math.abs(dx) > 110) this.stepProduct(dx < 0 ? 1 : -1);
    else this.g.to(this.rPg, { rotationY: 0, duration: 1.4, ease: 'elastic.out(1, 0.4)', overwrite: 'auto' });
  }

  ringR() { const W = this.rRing ? this.rRing.clientWidth : 900; return Math.min(560, Math.max(150, W * 0.44)); }

  layoutRing() {
    const g = this.g; if (!g) return;
    const N = this.L().length, R = this.ringR(), p = this.ring.p, v = this.ringV || 0;
    this.lkEl.forEach((el, i) => {
      if (!el) return;
      let d = this.mod(i - p, N); if (d > N / 2) d -= N;
      const th = d * 2 * Math.PI / N, ad = Math.abs(d);
      const b = Math.min(12, Math.max(0, ad - 0.25) * 2.4 + Math.min(8, Math.abs(v) * 55));
      g.set(el, { x: Math.sin(th) * R, xPercent: -50, z: (Math.cos(th) - 1) * R, rotationY: -th * 16, transformPerspective: 1500, opacity: Math.max(0.16, 1 - ad * 0.24), filter: 'blur(' + b.toFixed(2) + 'px) grayscale(' + Math.min(1, ad * 0.45).toFixed(2) + ')' });
      el.style.zIndex = String(Math.round(100 - ad * 10));
    });
  }

  goRing(i) {
    const N = this.L().length, cur = this.ring.p;
    let d = this.mod(i - cur, N); if (d > N / 2) d -= N;
    const target = Math.round(cur + d);
    this.setState({ look: this.mod(target, N) });
    if (!this.g) { this.ring.p = target; return; }
    this._lp = cur;
    this.g.to(this.ring, { p: target, duration: 1.3, ease: 'expo.out', overwrite: true,
      onUpdate: () => { this.ringV = this.ring.p - this._lp; this._lp = this.ring.p; this.layoutRing(); },
      onComplete: () => { this.ringV = 0; this.layoutRing(); } });
  }

  rDown(e) { if (!this.g) return; this.drag = { x: e.clientX, p: this.ring.p, m: false }; this.g.killTweensOf(this.ring); this._lp = this.ring.p; }
  rMove(e) {
    if (!this.drag) return;
    const dx = e.clientX - this.drag.x;
    if (Math.abs(dx) > 5) this.drag.m = true;
    if (!this.drag.m) return;
    const N = this.L().length;
    this.ring.p = this.drag.p - dx / (this.ringR() * 1.05);
    this.ringV = this.ring.p - this._lp; this._lp = this.ring.p;
    this.layoutRing();
    const lk = this.mod(Math.round(this.ring.p), N);
    if (lk !== this.state.look) this.setState({ look: lk });
  }
  rUp() {
    if (!this.drag) return;
    const moved = this.drag.m; this.drag = null;
    if (moved) {
      this.dragMoved = true;
      clearTimeout(this._t3); this._t3 = setTimeout(() => { this.dragMoved = false; }, 80);
      this.goRing(this.mod(Math.round(this.ring.p), this.L().length));
    }
  }

  jumpToProduct(p, c) {
    if (this.rStage) this.rStage.scrollIntoView({ behavior: 'smooth', block: 'center' });
    clearTimeout(this._t4);
    this._t4 = setTimeout(() => this.openProduct(p, c), 700);
  }

  renderVals() {
    const P = this.P(), L = this.L(), s = this.state, N = P.length, NL = L.length, k = this.scale();
    const fmt = this.props.fmt || ((c) => '$' + (c / 100).toFixed(2));
    const brand = String(this.props.brand || 'PAIRO');
    const letters = (t) => String(t).split('').map((c) => ({ c: c === ' ' ? ' ' : c }));
    const priceOf = (i) => { const d = this.dbP(i); return d ? fmt(d.price_min) : ''; };

    const rack = P.map((p, i) => ({
      img: p.colors[0].img, hpx: Math.round(p.h * k) + 'px',
      label: 'Open ' + ((this.dbP(i) || p).name),
      ref: this.refAt('gEl', i),
      enter: this.fn('en' + i, () => this.hoverTo(i)),
      open: this.fn('op' + i, () => this.tapItem(i))
    }));

    const curP = P[s.idx], cc = curP.colors[s.color] || curP.colors[0], dbCur = this.dbP(s.idx);
    const curName = dbCur ? dbCur.name : curP.name;
    const cur = { img: cc.img, bh: this.bigH(curP) + 'px', name: curName, cat: dbCur ? dbCur.category : curP.cat, alt: curName + ' in ' + cc.label,
      price: dbCur ? fmt(dbCur.price) : 'Coming soon', slug: dbCur ? dbCur.slug : null };
    const curSizes = this.sizesFor(s.idx);
    const curVar = this.variantFor(s.idx, s.color, s.size);
    const pv = { img: P[this.mod(s.idx - 1, N)].colors[0].img };
    const nx = { img: P[this.mod(s.idx + 1, N)].colors[0].img };

    const lookH = Math.round((s.sm ? 430 : 560));
    const looks = L.map((l, i) => ({
      img: l.img, h: lookH + 'px',
      label: 'Show look ' + (i + 1) + ', ' + l.name,
      ref: this.refAt('lkEl', i),
      go: this.fn('lg' + i, () => { if (!this.dragMoved) this.goRing(i); })
    }));
    const look = L[s.look];
    const tp = P[look.top.p], tc = tp.colors[look.top.c], tdb = this.dbP(look.top.p);
    const lookTop = { img: tc.img, cat: tdb ? tdb.category : tp.cat, name: (tdb ? tdb.name : tp.name) + ' — ' + tc.label, price: priceOf(look.top.p) };
    const crop = (o, y0, frac) => { const ih = 88 / frac; return { name: o.name, cat: o.cat, ih: ih.toFixed(0) + 'px', it: (-y0 * ih).toFixed(0) + 'px' }; };
    const lookItems = [crop(look.bottom, 0.5, 0.36), crop(look.shoe, 0.84, 0.18)];

    let addLabel = 'Add to bag', addDisabled = false;
    if (!dbCur) { addLabel = 'Coming soon'; addDisabled = true; }
    else if (!curVar || curVar.stock <= 0) { addLabel = 'Sold out in this size'; addDisabled = true; }

    return {
      brand, brandLetters: letters(brand), nameLetters: letters(curName),
      curLabel: s.curLabel,
      glCls: (s.gl ? 'isgl' : '') + (s.open ? ' isopen' : ''),
      capHint: s.glNote ? s.glNote : (s.gl ? 'Hover to turn · Click for 360°' : 'Hover to browse · Click to open'),
      rack,
      hoverIdx: s.hover >= 0 ? this.pad(s.hover + 1) + ' / ' + this.pad(N) : '— / ' + this.pad(N),
      hoverName: s.hover >= 0 ? (this.dbP(s.hover) || P[s.hover]).name : 'The little rack',
      hoverCat: s.hover >= 0 ? ((this.dbP(s.hover) || {}).category || P[s.hover].cat) + ' · ' + priceOf(s.hover) : 'Newborn to 5 years',
      cur, pv, nx, addLabel, addDisabled,
      prodIdx: this.pad(s.idx + 1) + ' / ' + this.pad(N),
      sizeLabel: curSizes[s.size] ? 'SIZE ' + curSizes[s.size] : 'SIZE —',
      colors: curP.colors.map((c, ci) => ({ label: c.label, sw: c.sw, cls: ci === s.color ? 'on' : '', sel: ci === s.color, pick: this.fn('pc' + s.idx + '-' + ci, () => this.pickColor(ci)) })),
      sizes: curSizes.map((z, zi) => { const v = this.variantFor(s.idx, s.color, zi); const out = !v || v.stock <= 0;
        return { label: z, cls: (zi === s.size ? 'on' : '') + (out ? ' out' : ''), sel: zi === s.size, title: out ? z + ' — sold out' : z, pick: this.fn('sz' + zi, () => this.setState({ size: zi })) }; }),
      addPiece: this.fn('addPiece', () => this.addToBag(this.state.idx, this.state.color, this.state.size)),
      viewPiece: this.fn('viewPiece', () => { const d = this.dbP(this.state.idx); if (d && this.props.onView) this.props.onView(d.slug); }),
      prevP: this.fn('prevP', () => this.stepProduct(-1)),
      nextP: this.fn('nextP', () => this.stepProduct(1)),
      closeP: this.fn('closeP', () => this.closeProduct()),
      pDown: this.fn('pDown', (e) => this.pDown(e)),
      pMove: this.fn('pMove', (e) => this.pMove(e)),
      pUp: this.fn('pUp', () => this.pUp()),
      curSpin: this.fn('curSpin', () => this.setState({ curLabel: 'Drag' })),
      curOff: this.fn('curOff', () => this.setState({ curLabel: '' })),
      curDrag: this.fn('curDrag', () => this.setState({ curLabel: 'Drag' })),
      rootMove: this.fn('rootMove', (e) => this.rootMove(e)),
      stageMove: this.fn('stageMove', (e) => this.stageMove(e)),
      stageLeave: this.fn('stageLeave', () => this.stageLeave()),
      stagePtr: this.fn('stagePtr', (e) => { this.lastPtr = e.pointerType; }),
      glDown: this.fn('glDown', (e) => this.glDown(e)),
      mqItems: [0, 1].map(() => ({ t: 'Rack 01 ✿ Newborn to 5 years ✿ Soft on little skin ✿ Made to be played in ✿ ' + brand + ' ✿ ' })),
      shopHoodie: this.fn('shopHoodie', () => this.jumpToProduct(6, 0)),
      looks, look, lookTop, lookItems,
      lookIdx: 'Look ' + this.pad(s.look + 1) + ' / ' + this.pad(NL),
      viewTop: this.fn('viewTop', () => { const lk = this.L()[this.state.look]; this.jumpToProduct(lk.top.p, lk.top.c); }),
      shopTop: this.fn('shopTop', () => { const lk = this.L()[this.state.look]; const d = this.dbP(lk.top.p); if (d && this.props.onView) this.props.onView(d.slug); }),
      prevL: this.fn('prevL', () => this.goRing(this.mod(Math.round(this.ring.p) - 1, NL))),
      nextL: this.fn('nextL', () => this.goRing(this.mod(Math.round(this.ring.p) + 1, NL))),
      rDown: this.fn('rDown', (e) => this.rDown(e)),
      rMove: this.fn('rMove', (e) => this.rMove(e)),
      rUp: this.fn('rUp', () => this.rUp()),
      rLeave: this.fn('rLeave', () => { this.rUp(); this.setState({ curLabel: '' }); }),
      rRoot: this.ref('rRoot'), rGL: this.ref('rGL'), rGlSc: this.ref('rGlSc'), rPre: this.ref('rPre'), rPreN: this.ref('rPreN'), rCur: this.ref('rCur'),
      rStage: this.ref('rStage'), rBgWord: this.ref('rBgWord'), rRk: this.ref('rRk'), rRail: this.ref('rRail'),
      rCap: this.ref('rCap'), rProd: this.ref('rProd'), rPName: this.ref('rPName'), rGhL: this.ref('rGhL'), rGhR: this.ref('rGhR'),
      rPg: this.ref('rPg'), rTilt: this.ref('rTilt'), rTags: this.ref('rTags'), rMq: this.ref('rMq'),
      rEd: this.ref('rEd'), rEdImg: this.ref('rEdImg'), rPort: this.ref('rPort'), rPortImg: this.ref('rPortImg'),
      rRing: this.ref('rRing'), rLookName: this.ref('rLookName'), rPanel: this.ref('rPanel')
    };
  }

  render() {
    const V = this.renderVals();
    const C = this.props.content || {}; // editable copy from Back office → Content → Homepage
    const t = (k, d) => (C[k] !== undefined && C[k] !== '' ? C[k] : d);
    const arrowR = <svg width="18" height="12" viewBox="0 0 18 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M1 6 H16 M11 1 L16 6 L11 11"></path></svg>;
    const arrowL = <svg width="18" height="12" viewBox="0 0 18 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M17 6 H2 M7 1 L2 6 L7 11"></path></svg>;
    return (
<div className="oc" ref={V.rRoot} onMouseMove={V.rootMove}>
<div className="pre" ref={V.rPre} aria-hidden="true">
<div className="pre-letters">{V.brandLetters.map((b, i) => <span key={i} className="pl">{b.c}</span>)}</div>
<span className="eyebrow pt">Little clothes · Newborn to 5 years</span>
<span className="pc" ref={V.rPreN}>000</span>
</div>
<div className="cur" ref={V.rCur} aria-hidden="true"><span>{V.curLabel}</span></div>

<section id="rack" aria-label="The rack" className="rack-sec">
<div className="hero-head">
  <div className="hero-copy">
    <div className="eyebrow mask"><span className="hero-line">{t('hero_eyebrow', 'AW26 · Rack 01')}</span></div>
    <h1 className="hero-title"><span className="mask"><span className="hero-line">{t('hero_line1', 'Soft little clothes')}</span></span><span className="mask"><span className="hero-line">{t('hero_line2', 'for big adventures.')}</span></span></h1>
  </div>
  <div className="hero-side mask"><span className="hero-line">{t('hero_side', 'Sizes newborn – 5Y · Hover the rail to browse, click any piece to spin it in 360°.')}</span></div>
</div>
<div className={`stage nocur ${V.glCls}`} ref={V.rStage} onMouseLeave={V.stageLeave} onMouseMove={V.stageMove} onPointerDown={V.stagePtr}>
<div className="bgword" ref={V.rBgWord} aria-hidden="true">{V.brandLetters.map((b, i) => <span key={i}>{b.c}</span>)}</div>
<div className="pname" ref={V.rPName} aria-hidden="true">{V.nameLetters.map((n, i) => <span key={i}>{n.c}</span>)}</div>
<div className="glsc" ref={V.rGlSc} onPointerDown={V.glDown}>
<canvas className="glc" ref={V.rGL} role="img" aria-label="3D clothing rack. Hover a piece to turn it towards you, click to open it in 360 degrees."></canvas>
</div>
<div className="rk" ref={V.rRk}>
<div className="cord cl"></div>
<div className="cord cr"></div>
<div className="rail" ref={V.rRail}></div>
{V.rack.map((p, i) => (
<div className="g" key={i} ref={p.ref} onMouseEnter={p.enter}>
<div className="sw">
<svg className="hook" viewBox="0 0 22 34" aria-hidden="true"><path d="M11 34 L11 20 C11 16 18 15.5 18 9 C18 4.5 15 1.5 11 1.5 C7 1.5 4.5 4 4.5 7.5" fill="none" stroke="#7A7186" strokeWidth="2.2" strokeLinecap="round"></path><path d="M12.4 20 C12.6 17.6 16.6 16.4 17.2 12" fill="none" stroke="#D9D1E4" strokeWidth="0.8" strokeLinecap="round"></path></svg>
<img className="gi" src={p.img} alt="" style={{ height: p.hpx }} draggable="false" />
</div>
<button className="ghit" type="button" onClick={p.open} onFocus={p.enter} aria-label={p.label}></button>
</div>))}
</div>
<div className="cap" ref={V.rCap}>
<span className="eyebrow hide-sm muted">{V.capHint}</span>
<div style={{ textAlign: 'center' }}>
<div className="eyebrow muted">{V.hoverIdx}</div>
<div className="cap-name">{V.hoverName}</div>
</div>
<span className="eyebrow hide-sm muted" style={{ textAlign: 'right' }}>{V.hoverCat}</span>
</div>
<div className="prod" ref={V.rProd}>
<div className="ghost gl" ref={V.rGhL}><img src={V.pv.img} alt="" draggable="false" /></div>
<div className="ghost gr" ref={V.rGhR}><img src={V.nx.img} alt="" draggable="false" /></div>
<div className="pcol">
<div className="pgw" onPointerDown={V.pDown} onPointerMove={V.pMove} onPointerUp={V.pUp} onPointerLeave={V.pUp} onPointerCancel={V.pUp} onMouseEnter={V.curSpin} onMouseLeave={V.curOff}>
<div className="flip" ref={V.rPg}>
<div className="tilt" ref={V.rTilt}>
<svg className="bhook" viewBox="0 0 22 34" aria-hidden="true"><path d="M11 34 L11 20 C11 16 18 15.5 18 9 C18 4.5 15 1.5 11 1.5 C7 1.5 4.5 4 4.5 7.5" fill="none" stroke="#7A7186" strokeWidth="2" strokeLinecap="round"></path><path d="M12.4 20 C12.6 17.6 16.6 16.4 17.2 12" fill="none" stroke="#D9D1E4" strokeWidth="0.7" strokeLinecap="round"></path></svg>
<img className="bi" src={V.cur.img} alt={V.cur.alt} style={{ height: V.cur.bh }} draggable="false" />
</div>
<div className="tags" ref={V.rTags} aria-hidden="true">
<div className="tag"><span>{V.brand}</span></div>
<div className="tag t2"><span>{V.sizeLabel}</span></div>
</div>
</div>
</div>
<div className="pinfo">
<div className="pi eyebrow muted hint3">Drag to rotate · 360°</div>
<h2 className="pi pinfo-name">{V.cur.name}</h2>
<div className="pi pinfo-price"><span className="muted">{V.cur.cat}</span> · <strong>{V.cur.price}</strong></div>
<div className="pi row" role="group" aria-label="Colour">
{V.colors.map((c, i) => <button key={i} type="button" className={`pill ${c.cls}`} aria-pressed={c.sel} onClick={c.pick}><span className="dot" style={{ background: c.sw }}></span><span>{c.label}</span></button>)}
</div>
<div className="pi row" role="group" aria-label="Size">
{V.sizes.map((z, i) => <button key={i} type="button" className={`sz ${z.cls}`} aria-pressed={z.sel} title={z.title} onClick={z.pick}>{z.label}</button>)}
</div>
<div className="pi row">
<button type="button" className="btn btn-primary btn-lg" onClick={V.addPiece} disabled={V.addDisabled}><span>{V.addLabel}</span>{arrowR}</button>
{V.cur.slug && <button type="button" className="btn btn-ghost btn-lg" onClick={V.viewPiece}>Full details</button>}
</div>
</div>
</div>
<button type="button" className="arrow al" aria-label="Previous piece" onClick={V.prevP}>{arrowL}</button>
<button type="button" className="arrow ar" aria-label="Next piece" onClick={V.nextP}>{arrowR}</button>
<button type="button" className="btn btn-ghost btn-sm closeb" onClick={V.closeP}>
<span>Back to rack</span>
<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M1 1 L11 11 M11 1 L1 11"></path></svg>
</button>
<div className="eyebrow muted pcount">{V.prodIdx}</div>
</div>
</div>
</section>

<div className="mq" aria-hidden="true">
<div className="mqt" ref={V.rMq}>{[0, 1].map((i) => <span key={i}>{C.marquee ? C.marquee + ' ✿ ' + V.brand + ' ✿ ' : V.mqItems[i].t}</span>)}</div>
</div>

{this.props.children}

<section id="campaign" aria-labelledby="campTitle" className="wrap sec">
<div className="rv sec-head">
<div>
<div className="eyebrow muted">{t('campaign_eyebrow', 'Campaign')}</div>
<h2 id="campTitle" className="display">{t('campaign_title', 'Rack 01')}<span className="accent">.</span></h2>
</div>
<p className="muted" style={{ maxWidth: 300, margin: 0 }}>{t('campaign_text', 'Ten little pieces made for crawling, climbing, puddle-jumping and nap time.')}</p>
</div>
<div className="edwrap" ref={V.rEd}>
<img ref={V.rEdImg} src="/assets/campaign/campaign-1.webp" alt="Campaign photo: the camel overcoat, indigo trucker jacket and orange knit vest" />
</div>
<div className="split" style={{ marginTop: 'clamp(60px, 8vw, 130px)' }}>
<div className="porth rv" ref={V.rPort}>
<img ref={V.rPortImg} src="/assets/campaign/campaign-2.webp" alt="Campaign photo: the ecru heavy hoodie" />
</div>
<div className="rv" style={{ flex: '1 1 360px', paddingBottom: 12 }}>
<div className="eyebrow muted">{t('feature_eyebrow', 'Featured · Heavy Hoodie, Ecru')}</div>
<p className="big-quote">{t('feature_quote', 'Ten pieces. One rail. Everything wears with everything.')}</p>
<div className="row" style={{ justifyContent: 'flex-start', marginTop: 32, gap: 12 }}>
<button type="button" className="btn btn-primary btn-lg" onClick={V.shopHoodie}><span>{t('feature_button', 'Shop the hoodie')}</span>{arrowR}</button>
<a className="btn btn-ghost btn-lg" href="#look">See the looks</a>
</div>
</div>
</div>
</section>

<section id="look" aria-labelledby="lookTitle" className="wrap sec">
<div className="rv sec-head">
<div>
<div className="eyebrow muted">{t('look_eyebrow', 'Lookbook')}</div>
<h2 id="lookTitle" className="display">{t('look_title', 'Try the look')}<span className="accent">.</span></h2>
</div>
<p className="muted" style={{ maxWidth: 300, margin: 0 }}>{t('look_text', 'Six outfits pulled straight off the rack. Drag the lineup, or tap a look to bring it forward.')}</p>
</div>
<div className="look-grid">
<div className="rv" style={{ flex: '999 1 560px', minWidth: 0 }}>
<div className="ring nocur" ref={V.rRing} onPointerDown={V.rDown} onPointerMove={V.rMove} onPointerUp={V.rUp} onPointerLeave={V.rLeave} onPointerCancel={V.rUp} onMouseEnter={V.curDrag}>
{V.looks.map((l, i) => (
<div className="lk" key={i} ref={l.ref}>
<div className="floor"></div>
<img src={l.img} alt="" style={{ height: l.h }} draggable="false" />
<button type="button" className="lkhit" onClick={l.go} aria-label={l.label}></button>
</div>))}
</div>
<div className="look-bar">
<div>
<div className="eyebrow muted">{V.lookIdx}</div>
<div ref={V.rLookName} className="look-name">{V.look.name}</div>
</div>
<div className="row" style={{ gap: 8 }}>
<button type="button" className="ctl" aria-label="Previous look" onClick={V.prevL}>{arrowL}</button>
<button type="button" className="ctl" aria-label="Next look" onClick={V.nextL}>{arrowR}</button>
</div>
</div>
</div>
<aside className="rv look-panel" ref={V.rPanel} aria-label="In this look">
<div className="look-panel-head"><span className="eyebrow">In this look</span></div>
<div className="lr">
<div className="th thc"><img src={V.lookTop.img} alt="" /></div>
<div style={{ minWidth: 0 }}>
<div className="eyebrow muted">{V.lookTop.cat}</div>
<div className="lr-name">{V.lookTop.name}</div>
<button type="button" className="txtlink" onClick={V.viewTop}>Spin it on the rack</button>
</div>
<div className="lr-price">{V.lookTop.price}</div>
</div>
{V.lookItems.map((it, i) => (
<div className="lr" key={i}>
<div className="th"><img src={V.look.img} alt="" style={{ height: it.ih, top: it.it }} /></div>
<div style={{ minWidth: 0 }}>
<div className="eyebrow muted">{it.cat} · styled with</div>
<div className="lr-name">{it.name}</div>
</div>
<div></div>
</div>))}
<button type="button" className="btn btn-primary btn-lg" style={{ width: '100%', marginTop: 18 }} onClick={V.shopTop}><span>Shop this look's top</span>{arrowR}</button>
</aside>
</div>
</section>
</div>
    );
  }
}
