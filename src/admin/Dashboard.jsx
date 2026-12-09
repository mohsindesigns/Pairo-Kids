import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { money, fmtDateTime, getCurrency } from '../lib/api.js';
import { Status, useLoad } from './ui.jsx';
import { Icon } from './icons.jsx';

// ---------- helpers ----------
const DAY = 864e5;
const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60e3).toISOString().slice(0, 10);
const addDays = (s, n) => iso(new Date(Date.parse(s + 'T12:00:00') + n * DAY));
const nice = (s, withYear) => new Date(s + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(withYear ? { year: 'numeric' } : {}) });
const short = (cents) => {
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: getCurrency().toUpperCase(), notation: 'compact', maximumFractionDigits: 1 }).format((cents || 0) / 100); }
  catch { return String(Math.round((cents || 0) / 100)); }
};
const delta = (now, prev, kind = 'pct') => {
  if (!now && !prev) return { cls: 'flat', label: '0%' };
  if (!prev) return { cls: 'up', label: 'new' };
  const p = Math.round(((now - prev) / prev) * 1000) / 10;
  return { cls: p > 0 ? 'up' : p < 0 ? 'down' : 'flat', label: (p > 0 ? '+' : '') + p + '%', kind };
};
const RANGES = [['today', 'Today'], ['7', '7 days'], ['30', '30 days'], ['month', 'This month']];
function rangeFor(key, custom) {
  const today = iso(new Date());
  if (key === 'today') return [today, today];
  if (key === '7') return [addDays(today, -6), today];
  if (key === 'month') return [today.slice(0, 8) + '01', today];
  if (key === 'custom' && custom.from && custom.to) return [custom.from, custom.to];
  return [addDays(today, -29), today];
}
const BOXES = [['kpis', 'Key numbers'], ['chart', 'Net sales chart'], ['attention', 'Needs your attention'], ['top', 'Top products'], ['recent', 'Recent orders'], ['payments', 'Sales by payment method'], ['status', 'Orders by status'], ['carts', 'Abandoned checkouts'], ['customers', 'Customers']];
const STATUS_ROWS = [['pending', 'Awaiting payment', '#A7AAAD'], ['paid', 'Paid · to pack', '#68DE7C'], ['processing', 'Packing', '#F0C33C'], ['shipped', 'Shipped', '#2271B1'], ['delivered', 'Delivered', '#2E4453'], ['cancelled', 'Cancelled', '#C3C4C7'], ['refunded', 'Refunded', '#D63638']];
const PAY_LABEL = { stripe: 'Card', card: 'Card', cod: 'Cash on delivery', manual: 'Manual', bank: 'Bank transfer', other: 'Other' };

// ---------- small charts ----------
function Spark({ values }) {
  const w = 96, h = 26, max = Math.max(1, ...values);
  const pts = values.map((v, i) => `${values.length < 2 ? w / 2 : (i / (values.length - 1)) * w},${h - 2 - (v / max) * (h - 4)}`).join(' ');
  return <svg className="dk-spark" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true"><polyline points={pts} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /></svg>;
}

function useWidth() {
  const ref = useRef(null);
  const [w, setW] = useState(700);
  useEffect(() => {
    if (!ref.current) return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

function SalesChart({ cur, prev, mode }) {
  const [ref, w] = useWidth();
  const [hover, setHover] = useState(null);
  const group = (days) => {
    if (mode === 'day') return days.map((d) => ({ ...d, label: d.date }));
    const out = [];
    days.forEach((d, i) => { if (i % 7 === 0) out.push({ date: d.date, label: d.date, net: 0, orders: 0 }); const b = out[out.length - 1]; b.net += d.net; b.orders += d.orders; });
    return out;
  };
  const a = group(cur), b = group(prev);
  const h = w < 500 ? 200 : 280, padL = 52, padR = 30, padT = 14, padB = 28;
  const iw = w - padL - padR, ih = h - padT - padB;
  const maxNet = Math.max(1, ...a.map((d) => d.net), ...b.map((d) => d.net));
  const step = Math.pow(10, Math.floor(Math.log10(maxNet))) || 1;
  const top = Math.ceil(maxNet / step) * step;
  const maxOrders = Math.max(1, ...a.map((d) => d.orders));
  const n = a.length;
  const x = (i) => padL + (n < 2 ? iw / 2 : (i / (n - 1)) * iw);
  const y = (v) => padT + ih - (v / top) * ih;
  const line = (arr) => arr.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d.net).toFixed(1)}`).join(' ');
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * top);
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / 70))));
  const bw = Math.max(2, Math.min(18, (iw / Math.max(1, n)) * 0.45));
  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.round(((e.clientX - r.left - padL) / iw) * (n - 1));
    setHover(i >= 0 && i < n ? i : null);
  };
  const hv = hover != null ? a[hover] : null, hp = hover != null ? b[hover] : null;
  return (
    <div className="dk-chart" ref={ref}>
      <svg width={w} height={h} onMouseMove={onMove} onMouseLeave={() => setHover(null)} role="img" aria-label="Net sales chart">
        {ticks.map((t) => <g key={t}><line x1={padL} x2={w - padR} y1={y(t)} y2={y(t)} stroke="#E7E7E8" /><text x={padL - 8} y={y(t) + 4} textAnchor="end" className="dk-ax">{short(t)}</text></g>)}
        <text x={w - padR + 8} y={padT + 4} className="dk-ax">{maxOrders}</text>
        <text x={w - padR + 8} y={padT + ih + 4} className="dk-ax">0</text>
        {a.map((d, i) => d.orders > 0 && <rect key={'o' + i} x={x(i) - bw / 2} y={padT + ih - (d.orders / maxOrders) * ih} width={bw} height={(d.orders / maxOrders) * ih} fill="#C5D9ED" />)}
        <path d={line(b)} fill="none" stroke="#8C8F94" strokeWidth="1.5" strokeDasharray="4 4" />
        <path d={line(a)} fill="none" stroke="#2271B1" strokeWidth="2" strokeLinejoin="round" />
        {a.map((d, i) => ((i % every === 0 && n - 1 - i >= every * 0.6) || i === n - 1) && <text key={'x' + i} x={x(i)} y={h - 8} textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'} className="dk-ax">{nice(d.label)}</text>)}
        {hv && <><line x1={x(hover)} x2={x(hover)} y1={padT} y2={padT + ih} stroke="#C3C4C7" /><circle cx={x(hover)} cy={y(hv.net)} r="4" fill="#fff" stroke="#2271B1" strokeWidth="2" /></>}
      </svg>
      {hv && (
        <div className="dk-tip" style={{ left: Math.min(w - 190, Math.max(0, x(hover) + 10)), top: Math.max(0, y(hv.net) - 30) }}>
          <span>{nice(hv.label)}{hp ? ` (vs ${nice(hp.label)})` : ''}</span>
          <strong>{money(hv.net)} · {hv.orders} {hv.orders === 1 ? 'order' : 'orders'}</strong>
          {hp && <small>Previous: {money(hp.net)}</small>}
        </div>
      )}
    </div>
  );
}

function Donut({ a, b }) {
  const t = a + b, r = 30, c = 2 * Math.PI * r, f = t ? a / t : 0;
  return (
    <svg width="76" height="76" viewBox="0 0 76 76" aria-hidden="true">
      <circle cx="38" cy="38" r={r} fill="none" stroke="#C5D9ED" strokeWidth="10" />
      {f > 0 && <circle cx="38" cy="38" r={r} fill="none" stroke="#2271B1" strokeWidth="10" strokeDasharray={`${f * c} ${c}`} transform="rotate(-90 38 38)" />}
      <text x="38" y="43" textAnchor="middle" className="dk-donut-n">{t}</text>
    </svg>
  );
}

function Box({ title, sub, meta, children, className = '' }) {
  return (
    <section className={'card ad-box dk-box ' + className}>
      <h2 className="ad-box-h">{title}{sub && <small>{sub}</small>}{meta && <span className="ad-box-meta">{meta}</span>}</h2>
      {children}
    </section>
  );
}

// ---------- page ----------
export default function Dashboard() {
  const [preset, setPreset] = useState(() => localStorage.getItem('ad-dash-range') || '30');
  const [custom, setCustom] = useState({ from: '', to: '' });
  const [draft, setDraft] = useState({ from: addDays(iso(new Date()), -13), to: iso(new Date()) });
  const [panel, setPanel] = useState(''); // '' | screen | help | custom
  const [mode, setMode] = useState('day');
  const [hidden, setHidden] = useState(() => { try { return JSON.parse(localStorage.getItem('ad-dash-hidden') || '[]'); } catch { return []; } });
  const [from, to] = rangeFor(preset, custom);
  const tz = -new Date().getTimezoneOffset();
  const [d] = useLoad(`/admin/dashboard/report?from=${from}&to=${to}&tz=${tz}`, [from, to]);
  const show = (k) => !hidden.includes(k);
  const toggleBox = (k) => { const n = hidden.includes(k) ? hidden.filter((x) => x !== k) : [...hidden, k]; setHidden(n); localStorage.setItem('ad-dash-hidden', JSON.stringify(n)); };
  const pick = (k) => { setPreset(k); localStorage.setItem('ad-dash-range', k); setPanel(''); };
  useEffect(() => { if (d && d.range.days > 60) setMode('week'); }, [d]);

  const k = useMemo(() => {
    if (!d) return null;
    const c = d.cur, p = d.prev;
    const s = (f) => c.days.map(f);
    return [
      ['Net sales', money(c.net), delta(c.net, p.net), 'vs ' + money(p.net), s((x) => x.net)],
      ['Orders', c.orders, delta(c.orders, p.orders), 'vs ' + p.orders, s((x) => x.orders)],
      ['Average order value', money(c.aov), delta(c.aov, p.aov), 'vs ' + money(p.aov), s((x) => (x.orders ? x.net / x.orders : 0))],
      ['Items sold', c.items, delta(c.items, p.items), 'vs ' + p.items, s((x) => x.items)],
      ['New customers', c.newCustomers, delta(c.newCustomers, p.newCustomers), 'vs ' + p.newCustomers, s((x) => x.newCustomers)],
      ['Refunds', money(c.refunds), { ...delta(c.refunds, p.refunds), bad: true }, 'vs ' + money(p.refunds), s((x) => x.refunds)]
    ];
  }, [d]);

  const header = (
    <>
      <header className="ad-head dk-head">
        <h1>Dashboard</h1>
        <div className="ad-actions">
          <Link to="/admin/products/new" className="btn">Add New Product</Link>
          <Link to="/admin/promotions?new=1" className="btn">Create Coupon</Link>
          <Link to="/admin/blog?new=1" className="btn">Write a Post</Link>
          <Link to="/admin/pages?new=1" className="btn">Add New Page</Link>
        </div>
        <div className="dk-tabs-r">
          <button type="button" className={'dk-meta-btn' + (panel === 'screen' ? ' on' : '')} onClick={() => setPanel(panel === 'screen' ? '' : 'screen')} aria-expanded={panel === 'screen'}>Screen Options <Icon name="chevDown" size={14} /></button>
          <button type="button" className={'dk-meta-btn' + (panel === 'help' ? ' on' : '')} onClick={() => setPanel(panel === 'help' ? '' : 'help')} aria-expanded={panel === 'help'}>Help <Icon name="chevDown" size={14} /></button>
        </div>
      </header>
      {panel === 'screen' && (
        <div className="dk-panel">
          <strong>Boxes</strong>
          <div className="dk-checks">{BOXES.map(([key, l]) => <label key={key}><input type="checkbox" checked={show(key)} onChange={() => toggleBox(key)} /> {l}</label>)}</div>
        </div>
      )}
      {panel === 'help' && (
        <div className="dk-panel dk-help">
          <p><strong>Net sales</strong> is the total of paid orders in the chosen dates (cancelled and refunded orders are left out). <strong>Average order value</strong> is net sales ÷ orders.</p>
          <p>Every number is compared with the same number of days right before your range. <strong>New customers</strong> are people whose first paid order falls in the range. <strong>Refunds</strong> are orders marked refunded in the range.</p>
          <p><strong>Abandoned checkouts</strong> are checkouts that were started but never paid; “recovered” means the customer paid after getting the reminder email.</p>
        </div>
      )}
    </>
  );

  return (
    <div className="ad-page dk">
      {header}
      <div className="dk-range">
        <div className="dk-seg" role="group" aria-label="Date range">
          {RANGES.map(([key, l]) => <button type="button" key={key} className={preset === key ? 'on' : ''} onClick={() => pick(key)}>{l}</button>)}
          <button type="button" className={preset === 'custom' ? 'on' : ''} onClick={() => setPanel(panel === 'custom' ? '' : 'custom')}><Icon name="calendar" size={14} /> Custom</button>
        </div>
        {d && <span className="dk-compare">{nice(d.range.from)}{d.range.from !== d.range.to && <> – {nice(d.range.to, true)}</>} <span className="muted">compared to</span> {nice(d.range.prevFrom)}{d.range.prevFrom !== d.range.prevTo && <> – {nice(d.range.prevTo, true)}</>} <span className="muted">(previous period)</span></span>}
        {panel === 'custom' && (
          <form className="dk-pop" onSubmit={(e) => { e.preventDefault(); if (draft.from && draft.to) { setCustom(draft); setPreset('custom'); setPanel(''); } }}>
            <label>From<input type="date" value={draft.from} max={draft.to} onChange={(e) => setDraft({ ...draft, from: e.target.value })} /></label>
            <label>To<input type="date" value={draft.to} min={draft.from} max={iso(new Date())} onChange={(e) => setDraft({ ...draft, to: e.target.value })} /></label>
            <button className="btn btn-primary" type="submit">Apply</button>
          </form>
        )}
      </div>
      <div className="dk-reports"><Link to="/admin/orders" className="dk-strong-link">View orders <Icon name="arrowRight" size={14} /></Link></div>

      {!d ? <div className="card dk-skel"><span /><span /><span /></div> : (
        <>
          {show('kpis') && (
            <section className="card dk-kpis">
              {k.map(([label, val, dl, vs, series]) => (
                <div key={label} className="dk-kpi">
                  <span className="dk-kpi-l">{label}</span>
                  <strong className="dk-kpi-v">{val}</strong>
                  <span className="dk-kpi-d"><b className={'dk-d ' + (dl.bad ? (dl.cls === 'up' ? 'down' : dl.cls === 'down' ? 'up' : dl.cls) : dl.cls)}>{dl.cls === 'up' ? '▲' : dl.cls === 'down' ? '▼' : ''} {dl.label}</b> <span className="muted">{vs}</span></span>
                  <Spark values={series} />
                </div>
              ))}
            </section>
          )}

          {show('chart') && (
            <Box title="Net sales" sub={mode === 'day' ? 'by day' : 'by week'} className="dk-chart-box">
              <div className="dk-chart-top">
                <div className="dk-chart-sum">
                  <div><span>Net sales</span><strong>{money(d.cur.net)}</strong></div>
                  <div><span>Orders</span><strong>{d.cur.orders}</strong></div>
                  <div><span>Items sold</span><strong>{d.cur.items}</strong></div>
                </div>
                <div className="dk-legend"><span><i className="dk-lg-line" /> Net sales</span><span><i className="dk-lg-dash" /> Previous period</span><span><i className="dk-lg-bar" /> Orders (right axis)</span></div>
                <div className="dk-seg dk-seg-sm">{[['day', 'Day'], ['week', 'Week']].map(([m, l]) => <button type="button" key={m} className={mode === m ? 'on' : ''} onClick={() => setMode(m)}>{l}</button>)}</div>
              </div>
              <SalesChart cur={d.cur.days} prev={d.prev.days} mode={mode} />
              {d.cur.net === 0 && d.prev.net === 0 && <p className="dk-note">No paid orders in these dates yet. The chart fills in as orders come in.</p>}
            </Box>
          )}

          {show('attention') && (
            <Box title="Needs your attention" meta="right now">
              <ul className="dk-att">
                {d.attention.map((a) => (
                  <li key={a.key}><Link to={a.to}>
                    <span className={'ad-dot ad-dot-' + (a.n ? a.tone : 'ok')} />
                    <span className="dk-att-t"><b>{a.label}</b><small>{a.n ? a.sub : 'All clear'}</small></span>
                    <em>{a.n}</em>
                  </Link></li>
                ))}
              </ul>
            </Box>
          )}

          {show('top') && (
            <Box title="Top products" sub="by net sales" meta={<Link to="/admin/products">All products</Link>}>
              {d.topProducts.length === 0 ? <p className="dk-empty"><strong>No sales in these dates.</strong> Best sellers show up here once orders come in.</p> : (
                <div className="table-wrap"><table className="tbl dk-tbl">
                  <thead><tr><th>Product</th><th className="num">Units</th><th className="num">Net sales</th><th className="dk-hide-sm">Share</th><th className="num">vs prev.</th></tr></thead>
                  <tbody>{d.topProducts.map((p, i) => {
                    const dl = delta(p.net, p.prev);
                    return (
                      <tr key={p.name}>
                        <td><span className="dk-rank">{i + 1}</span>{p.pid ? <Link to={'/admin/products/' + p.pid}>{p.name}</Link> : p.name}</td>
                        <td className="num">{p.units}</td>
                        <td className="num">{money(p.net)}</td>
                        <td className="dk-hide-sm"><span className="dk-share"><i style={{ width: Math.round((p.net / Math.max(1, d.cur.net)) * 100) + '%' }} /></span></td>
                        <td className="num"><span className={'dk-d ' + dl.cls}>{dl.label}</span></td>
                      </tr>
                    );
                  })}</tbody>
                </table></div>
              )}
            </Box>
          )}

          {show('recent') && (
            <Box title="Recent orders" meta={<Link to="/admin/orders">All orders ({d.totalOrders})</Link>}>
              {d.recent.length === 0 ? <p className="dk-empty"><strong>No orders yet.</strong> When customers check out, their orders appear here.</p> : (
                <div className="table-wrap"><table className="tbl dk-tbl">
                  <thead><tr><th>Order</th><th>Date</th><th>Status</th><th className="dk-hide-sm">Paid with</th><th className="num">Total</th></tr></thead>
                  <tbody>{d.recent.map((o) => (
                    <tr key={o.number}>
                      <td><Link to={'/admin/orders/' + o.number}>#{o.number} {o.name}</Link></td>
                      <td>{fmtDateTime(o.created_at)}</td>
                      <td><Status s={o.status} /></td>
                      <td className="dk-hide-sm">{PAY_LABEL[o.payment_method] || o.payment_method || '—'}</td>
                      <td className="num">{money(o.total, o.currency)}</td>
                    </tr>
                  ))}</tbody>
                </table></div>
              )}
            </Box>
          )}

          <div className="dk-grid">
            {show('payments') && (
              <Box title="Sales by payment method" meta={`${d.range.days} ${d.range.days === 1 ? 'day' : 'days'}`}>
                {d.payMix.length === 0 ? <p className="dk-empty">No paid orders in these dates.</p> : (
                  <ul className="dk-bars">{d.payMix.map((m) => (
                    <li key={m.method}>
                      <div className="dk-bar-top"><strong>{PAY_LABEL[m.method] || m.method}</strong><span>{money(m.net)}</span></div>
                      <span className="dk-share dk-share-lg"><i style={{ width: Math.round((m.net / Math.max(1, d.cur.net)) * 100) + '%' }} /></span>
                      <div className="dk-bar-bot muted"><span>{m.orders} {m.orders === 1 ? 'order' : 'orders'}</span><span>{Math.round((m.net / Math.max(1, d.cur.net)) * 100)}%</span></div>
                    </li>
                  ))}</ul>
                )}
              </Box>
            )}

            {show('status') && (() => {
              const tot = STATUS_ROWS.reduce((a, [s]) => a + (d.byStatus[s] || 0), 0);
              return (
                <Box title="Orders by status" meta="all time">
                  <div className="dk-pad">
                    <div className="dk-stack" aria-hidden="true">{tot === 0 ? <i style={{ flex: 1, background: '#DCDCDE' }} /> : STATUS_ROWS.map(([s, , c]) => d.byStatus[s] ? <i key={s} style={{ flex: d.byStatus[s], background: c }} /> : null)}</div>
                    <ul className="dk-legend-list">{STATUS_ROWS.map(([s, l, c]) => (
                      <li key={s}><i style={{ background: c }} /><span>{l}</span><Link to={'/admin/orders?status=' + (s === 'paid' || s === 'processing' ? 'to_fulfil' : s)}>{d.byStatus[s] || 0}</Link></li>
                    ))}</ul>
                  </div>
                </Box>
              );
            })()}

            {show('carts') && (
              <Box title="Abandoned checkouts" meta={`${d.range.days} ${d.range.days === 1 ? 'day' : 'days'}`}>
                <div className="dk-pad">
                  <div className="dk-cart-grid">
                    <div><strong>{d.carts.abandoned}</strong><span>checkouts not paid</span></div>
                    <div><strong>{d.carts.reminded}</strong><span>got a reminder email</span></div>
                    <div><strong>{d.carts.recovered} <small>({d.carts.reminded ? Math.round((d.carts.recovered / d.carts.reminded) * 1000) / 10 : 0}%)</small></strong><span>recovered</span></div>
                    <div><strong className="dk-green">{money(d.carts.recoveredValue)}</strong><span>recovered sales</span></div>
                  </div>
                  <span className="dk-prog"><i className="g" style={{ width: (d.carts.started ? (d.carts.started - d.carts.abandoned) / d.carts.started * 100 : 0) + '%' }} /><i className="b" style={{ width: (d.carts.started ? d.carts.abandoned / d.carts.started * 100 : 0) + '%' }} /></span>
                  <p className="dk-foot">{d.carts.started} checkouts started · {money(d.carts.abandonedValue)} still unpaid · <Link to="/admin/orders?status=pending">View checkouts</Link></p>
                </div>
              </Box>
            )}

            {show('customers') && (
              <Box title="Customers" meta={`${d.range.days} ${d.range.days === 1 ? 'day' : 'days'}`}>
                <div className="dk-pad">
                  <div className="dk-donut">
                    <Donut a={d.customers.newBuyers} b={d.customers.returning} />
                    <ul>
                      <li><i style={{ background: '#2271B1' }} />New <b>{d.customers.newBuyers}</b> <span className="muted">({d.customers.buyers ? Math.round((d.customers.newBuyers / d.customers.buyers) * 100) : 0}%)</span></li>
                      <li><i style={{ background: '#C5D9ED' }} />Returning <b>{d.customers.returning}</b> <span className="muted">({d.customers.buyers ? Math.round((d.customers.returning / d.customers.buyers) * 100) : 0}%)</span></li>
                    </ul>
                  </div>
                  <p className="dk-foot dk-foot-line">Ordering customers: <b>{d.customers.buyers}</b><br />New accounts: <b>{d.customers.newAccounts}</b> · total <Link to="/admin/customers">{d.customers.total} customers</Link></p>
                </div>
              </Box>
            )}
          </div>
        </>
      )}
    </div>
  );
}
