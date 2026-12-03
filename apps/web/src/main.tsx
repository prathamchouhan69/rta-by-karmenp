import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/index.css';
import App from './App';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const swType = import.meta.env.DEV ? 'module' : 'classic';
    navigator.serviceWorker.register('/sw.js', { type: swType }).catch((err) => {
      console.warn('Service worker registration failed:', err);
    });
  });
}
