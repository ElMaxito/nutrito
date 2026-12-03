import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

// Earlier versions installed a service worker with an offline cache. Both are
// gone; remove leftovers so nothing can serve outdated files.
navigator.serviceWorker?.getRegistrations().then((regs) => regs.forEach((r) => r.unregister())).catch(() => {});
window.caches?.keys().then((keys) => keys.forEach((k) => caches.delete(k))).catch(() => {});

// An app left open across a deploy still runs the old code, whose lazy chunks
// (scanner, Firebase) no longer exist on the server. Vite reports that here;
// reload once to get the current version (the guard prevents a reload loop).
window.addEventListener('vite:preloadError', (event) => {
  const last = Number(sessionStorage.getItem('nutrito:reloadedAt') ?? 0);
  if (Date.now() - last < 30_000) return;
  event.preventDefault();
  sessionStorage.setItem('nutrito:reloadedAt', String(Date.now()));
  window.location.reload();
});

createRoot(document.getElementById('root')!).render(<App />);
