# Testing & Quality Assurance Guide

## Automated Verification Commands
- **Unit & Helper Tests (Backend + Pure Frontend Logic)**:
  ```bash
  npm test
  npx tsx --test apps/web/src/lib/*.test.ts
  ```
- **Strict TypeScript Check**:
  ```bash
  npm run typecheck
  ```
- **Zero-Warning Lint Policy**:
  ```bash
  npm run lint -- --max-warnings=0
  ```
- **Production Build & Service Worker Precache**:
  ```bash
  npm run build
  ```
- **Gateway E2E Smoke Check**:
  ```bash
  npm run test:e2e
  ```
- **Full Combined Pipeline**:
  ```bash
  npm run verify
  ```

## PWA & Offline Behavior Verification
1. Open the app over `http://localhost:3000` or HTTPS.
2. Verify `/manifest.json` loads with `display: "standalone"`, `192x192` (`any`), `512x512` (`any`), and `512x512` (`maskable`) PNG icons plus `180x180` `apple-touch-icon.png`.
3. Confirm `/sw.js` registers cleanly and `/offline.html` is precached for offline navigation fallback.
4. Toggle network offline in browser DevTools to verify `OfflineIndicator` renders `Offline mode active` and recovers smoothly on reconnect.
