import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, sizeLabel } from '../lib/api.js';

// Size guide — the same chart the size finder uses (edited in Back office → Fit & try-on)
export default function Info() {
  const [chart, setChart] = useState(null);
  useEffect(() => { api('/fit/chart').then(setChart).catch(() => setChart([])); }, []);
  return (
    <div className="wrap page narrow">
      <h1 className="h1">Size guide</h1>
      <p className="muted">Between sizes? Size up — little ones grow fast, and our pieces are cut with room to move. <Link className="txtlink" to="/fit">Or let the size finder work it out →</Link></p>
      <div className="card table-wrap">
        <table className="tbl">
          <thead><tr><th>Size</th><th>Height (cm)</th><th>Weight (kg)</th><th>Waist (cm)</th></tr></thead>
          <tbody>{(chart || []).map((r) => (
            <tr key={r.size}><td><strong>{sizeLabel(r.size)}</strong></td><td>{r.h[0]}–{r.h[1]}</td><td>{r.w[0]}–{r.w[1]}</td><td>{r.waist[0]}–{r.waist[1]}</td></tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
}
