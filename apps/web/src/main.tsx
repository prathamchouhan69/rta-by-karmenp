import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/index.css';
import App from './App';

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

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  window.location.reload();
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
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
      .register('/sw.js', { type: 'classic' })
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
        window.addEventListener('rta-sw-apply-update', () => {
          reg.waiting?.postMessage({ type: 'SKIP_WAITING' });
        });
      })
      .catch((err) => {
        console.warn('Service worker registration failed:', err);
      });
  });
}
