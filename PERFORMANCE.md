# Performance & Bundle Optimization

## Route & Vendor Code Splitting
- All 14 primary workspace screens in `apps/web/src/App.tsx` are code-split via `React.lazy` and wrapped in `<Suspense>`, keeping initial login and shell startup lightweight.
- Vendor libraries in `apps/web/vite.config.ts` are separated into bounded chunks (`vendor-react`, `vendor-recharts`, `vendor-d3`, `vendor-firebase`, `vendor-icons`), keeping all output bundles well below the `800 kB` threshold (`index` ~`73 kB` gzipped).

## Runtime & Asset Caching
- Production static serving caches immutable hashed JS/CSS assets (`maxAge: 7d`) while keeping `sw.js`, `manifest.json`, and HTML files `no-cache` for instant updates.
- Workbox (`vite-plugin-pwa`) precaches static shell assets and applies `CacheFirst` / `StaleWhileRevalidate` strategies for fonts and icons while explicitly excluding `/api/*`, `/flux/*`, `/healthz`, and `/readyz` from caching so financial data stays live.

## Database Resilience
- `src/db/workspace.ts` wraps workspace persistence in atomic PostgreSQL transactions (`db.transaction`) with exponential backoff retries (`withDbRetry`) on transient connection errors, and `server.ts` drains active pools cleanly on `SIGTERM`/`SIGINT`.
