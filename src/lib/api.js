export async function api(path, opts = {}) {
  const init = { method: opts.method || (opts.body !== undefined ? 'POST' : 'GET'), headers: {}, credentials: 'same-origin' };
  if (opts.body !== undefined) {
    if (opts.raw) { init.body = opts.body; init.headers['Content-Type'] = opts.contentType; }
    else { init.body = JSON.stringify(opts.body); init.headers['Content-Type'] = 'application/json'; }
  }
  const res = await fetch('/api' + path, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(data.error || 'Request failed (' + res.status + ')'); e.status = res.status; throw e; }
  return data;
}

let _cur = 'usd';
export const setCurrency = (c) => { _cur = c || 'usd'; };
export const getCurrency = () => _cur;
export function money(cents, currency) {
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: (currency || _cur).toUpperCase() }).format((cents || 0) / 100); }
  catch { return ((cents || 0) / 100).toFixed(2); }
}

export const SIZE_ORDER = ['0-3M', '3-6M', '6-12M', '12-18M', '18-24M', '2Y', '3Y', '4Y', '5Y'];
export const sizeLabel = (s) => ({ '0-3M': '0–3 m', '3-6M': '3–6 m', '6-12M': '6–12 m', '12-18M': '12–18 m', '18-24M': '18–24 m', '2Y': '2 yrs', '3Y': '3 yrs', '4Y': '4 yrs', '5Y': '5 yrs' }[s] || s);

export const COUNTRIES = [
  ['US', 'United States'], ['CA', 'Canada'], ['GB', 'United Kingdom'], ['IE', 'Ireland'], ['AU', 'Australia'], ['NZ', 'New Zealand'],
  ['DE', 'Germany'], ['FR', 'France'], ['ES', 'Spain'], ['IT', 'Italy'], ['NL', 'Netherlands'], ['BE', 'Belgium'], ['SE', 'Sweden'],
  ['NO', 'Norway'], ['DK', 'Denmark'], ['CH', 'Switzerland'], ['AT', 'Austria'], ['PT', 'Portugal'], ['AE', 'United Arab Emirates'],
  ['SA', 'Saudi Arabia'], ['QA', 'Qatar'], ['PK', 'Pakistan'], ['IN', 'India'], ['SG', 'Singapore'], ['JP', 'Japan'], ['HK', 'Hong Kong']
];
export const countryName = (c) => (COUNTRIES.find((x) => x[0] === c) || [c, c])[1];

export const fmtDate = (s) => (s ? new Date(s).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '');
export const fmtDateTime = (s) => (s ? new Date(s).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
