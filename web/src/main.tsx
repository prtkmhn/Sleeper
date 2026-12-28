import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { enter } from './ui/ride/enter';
import { App } from './ui/App';
import './ui/styles.css';
import './ui/water/water.css';

// Keep review tools out of a normal visit and away from personal settings.
const params = new URLSearchParams(location.search);
const Page = params.has('inspect') ? lazy(() => import('./studio/Exhibit'))
  : params.has('studio') ? lazy(() => import('./studio/Studio'))
  : params.has('music') ? lazy(() => import('./ui/music/MusicPage').then(m => ({ default: m.MusicPage })))
  : App;
// Resolve ?ocean before the first render. Starting the old sea as well
// would spend the first frames constructing a second WebGL context.
if (Page === App) enter();
createRoot(document.getElementById('root')!).render(<StrictMode><Suspense><Page /></Suspense></StrictMode>);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => { void navigator.serviceWorker.register('/sw.js'); });
}

// Debug hook for automated browser checks (?debug in the URL).
if (new URLSearchParams(location.search).has('debug')) {
  void import('./audio/player').then(({ player }) => { (window as unknown as { __lull: unknown }).__lull = player; });
}
