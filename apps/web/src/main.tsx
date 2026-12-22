import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/index.css';
import App from './App';
import { hasUnsavedInput, trackUnsavedInput } from './lib/reload-safety';

declare global {
  interface Window {
    gm_authFailure?: () => void;
  }
}

window.gm_authFailure = () => {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
};
const origError = console.error.bind(console);
console.error = (...args: unknown[]) => {
  if (args.some((a) => typeof a === 'string' && /OverQuotaMapError|QuotaExceededError/.test(a))) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
  origError(...args);
};

trackUnsavedInput();
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

window.addEventListener('vite:preloadError', (event) => {
  if (hasUnsavedInput() || !navigator.onLine) return;
  try {
    const key = 'karm_chunk_reload_ts';
    if (Date.now() - Number(sessionStorage.getItem(key) || '0') < 30_000) return;
    sessionStorage.setItem(key, String(Date.now()));
    event.preventDefault();
    window.location.reload();
  } catch {
    // Let the error boundary handle the error when storage is unavailable.
  }
});

if ('serviceWorker' in navigator) {
  const registerWorker = () => {
    if (import.meta.env.DEV) {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => {
          for (const reg of regs) {
            void reg.unregister();
          }
        })
        .catch(() => {});
      return;
    }

    navigator.serviceWorker
      .register('/sw.js', { type: 'classic', updateViaCache: 'none' })
      .then((reg) => {
        const notifyUpdate = () => {
          window.dispatchEvent(new CustomEvent('rta-sw-update-ready'));
        };
        if (reg.waiting) notifyUpdate();
        reg.addEventListener('updatefound', () => {
          const worker = reg.installing;
          if (!worker) return;
          worker.addEventListener('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) {
              notifyUpdate();
            }
          });
        });
        let requestedUpdate = false;
        let lastUpdateCheck = Date.now();
        window.addEventListener('rta-sw-apply-update', () => {
          if (!reg.waiting || hasUnsavedInput()) return;
          requestedUpdate = true;
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        });
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          if (requestedUpdate && !hasUnsavedInput()) window.location.reload();
          requestedUpdate = false;
        });
        document.addEventListener('visibilitychange', () => {
          if (document.hidden || !navigator.onLine || Date.now() - lastUpdateCheck < 60_000) return;
          lastUpdateCheck = Date.now();
          void reg.update().catch(() => {});
        });
      })
      .catch((err) => {
        console.warn('Service worker registration failed:', err);
      });
  };
  if (document.readyState === 'complete') registerWorker();
  else window.addEventListener('load', registerWorker, { once: true });
}
