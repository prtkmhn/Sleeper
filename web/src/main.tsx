import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import './ui/styles.css';
import './ui/water/water.css';

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => { void navigator.serviceWorker.register('/sw.js'); });
}

// Debug hook for automated browser checks (?debug in the URL).
if (new URLSearchParams(location.search).has('debug')) {
  void import('./audio/player').then(({ player }) => { (window as unknown as { __lull: unknown }).__lull = player; });
}
