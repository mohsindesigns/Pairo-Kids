import React from 'react';
import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="wrap page empty">
      <div className="empty-blob">🎈</div>
      <h1 className="h1">This page wandered off</h1>
      <p className="muted">It happens to the best of us. Let’s get you back.</p>
      <Link className="btn btn-primary btn-lg" to="/shop">Go to the shop</Link>
    </div>
  );
}
