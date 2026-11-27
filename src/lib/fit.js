// The child's saved measurements (this browser only), unit conversion, and photo resizing for try-on.
const KEY = 'oc_child_v1';

export function loadChild() {
  try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; }
}
export function saveChild(c) {
  try { localStorage.setItem(KEY, JSON.stringify(c)); window.dispatchEvent(new Event('oc-child')); } catch {}
}
export function clearChild() {
  try { localStorage.removeItem(KEY); window.dispatchEvent(new Event('oc-child')); } catch {}
}

export const toCm = (v, unit) => (v === '' || v == null ? null : unit === 'in' ? +v * 2.54 : +v);
export const toKg = (v, unit) => (v === '' || v == null ? null : unit === 'lb' ? +v * 0.453592 : +v);
export const round1 = (n) => Math.round(n * 10) / 10;

// Anonymous id for try-on limits (no personal data)
export function visitorId() {
  try {
    let v = localStorage.getItem('oc_vid');
    if (!v) { v = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('oc_vid', v); }
    return v;
  } catch { return 'anon'; }
}

// Shrink a photo in the browser (max 1024 px, JPEG) and strip its metadata (location etc.) before anything is sent
export function resizePhoto(file, max = 1024) {
  return new Promise((resolve, reject) => {
    if (!/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type) && !/\.(jpe?g|png|webp|heic)$/i.test(file.name)) return reject(new Error('Please choose a photo (JPG, PNG or WebP).'));
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve({ dataUrl: c.toDataURL('image/jpeg', 0.86), w: c.width, h: c.height });
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That photo couldn’t be opened — try a JPG or PNG.')); };
    img.src = url;
  });
}
