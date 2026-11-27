import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import './styles.css';

// No StrictMode: it double-mounts in dev, which would start the WebGL scene twice.
// three.js + the 3D rack engine load lazily with the home page (see components/RackHero.jsx).
createRoot(document.getElementById('root')).render(<BrowserRouter><App /></BrowserRouter>);
