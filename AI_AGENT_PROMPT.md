# AI Agent Prompt: RTA by KARM - Production Hardening & Remote Access

## Objective
Transform the current local-only RTA by KARM app into a production-ready, globally accessible application that meets Apple App Store testing standards.

---

## 1. Global Remote Access (Access from Anywhere)

### 1.1 Reverse Proxy / Tunneling
- **Implement Cloudflare Tunnel (cloudflared)** for zero-config HTTPS access from anywhere
  - Auto-provision tunnel on startup
  - Persistent subdomain (e.g., `rta-karm.yourdomain.com`)
  - No port forwarding, no static IP needed
- **Fallback: Tailscale Funnel** for peer-to-peer access without public DNS
- **Production: Deploy to Railway/Render/Fly.io** with managed HTTPS

### 1.2 Network Configuration
- Bind server to `0.0.0.0:3000` (already done)
- Add `APP_PUBLIC_URL` env var for CORS/CSRF
- Configure `ALLOWED_ORIGINS` for mobile/web clients
- Add health check endpoint `/healthz` for load balancers

### 1.3 Mobile-Optimized Access
- PWA manifest with `display: standalone` for "Add to Home Screen" on iOS
- Service worker for offline-first caching
- iOS Safari viewport fix (safe-area-inset)
- Touch-friendly targets (44x44pt minimum)

---

## 2. Bug Fixes & Glitch Resolution

### 2.1 Known Issues to Fix
- [ ] **Port conflicts**: Graceful handling when ports 3000/8787/8788 in use (auto-increment or kill)
- [ ] **Memory leaks**: Vite HMR in production mode, WebSocket connections not cleaned
- [ ] **Race conditions**: Gateway startup before Flux ready, DB connections before migrations
- [ ] **TypeScript errors**: Run `npm run typecheck` - fix all strict mode violations
- [ ] **ESLint warnings**: Run `npm run lint` - zero warnings policy
- [ ] **Bundle size**: Chunks >800kB - implement code splitting (dynamic imports)
- [ ] **CSS warnings**: Tailwind dynamic class interpolation causing minification warnings

### 2.2 Runtime Stability
- Add structured logging (pino) with levels: error/warn/info/debug
- Implement graceful shutdown (SIGTERM/SIGINT) with connection draining
- Add request ID correlation for tracing
- Circuit breaker for external dependencies (Zoho, OpenRouter)
- Retry with exponential backoff for DB/gateway calls

### 2.3 Data Integrity
- Validate all inputs with Zod schemas
- Add database transaction wrappers
- Implement optimistic locking for concurrent edits
- Add audit logging for all mutations

---

## 3. Apple App Store Testing Standards

### 3.1 Functional Testing (XCTest / Playwright)
- [ ] **Launch time**: Cold start < 3s, warm start < 1s
- [ ] **Memory**: < 150MB baseline, no leaks over 1hr session
- [ ] **CPU**: < 5% idle, < 30% under load
- [ ] **Network**: Handles 3G/4G/5G/WiFi switching, offline queue
- [ ] **Background/Foreground**: State preservation, proper resume

### 3.2 UI/UX Testing (iOS Human Interface Guidelines)
- [ ] **Safe areas**: Notch, Dynamic Island, home indicator
- [ ] **Dynamic Type**: All text scales with system font size
- [ ] **Dark/Light mode**: Automatic, no hardcoded colors
- [ ] **VoiceOver**: Full accessibility labels, traits, hints
- [ ] **Reduce Motion**: Respects `prefers-reduced-motion`
- [ ] **Touch targets**: Minimum 44x44pt, comfortable spacing
- [ ] **Orientation**: Portrait primary, landscape supported where meaningful

### 3.3 PWA-Specific (for "Add to Home Screen")
- [ ] **Manifest**: name, short_name, icons (192, 512, maskable), start_url, display, theme_color
- [ ] **Service Worker**: Cache-first for static, network-first for API
- [ ] **Offline page**: Branded fallback when no connectivity
- [ ] **Install prompt**: Custom beforeinstallprompt handling
- [ ] **Badge API**: Notification badges on home screen icon

### 3.4 Performance Benchmarks (Web Vitals)
- [ ] **LCP** < 2.5s (Largest Contentful Paint)
- [ ] **FID** < 100ms (First Input Delay)
- [ ] **CLS** < 0.1 (Cumulative Layout Shift)
- [ ] **TTFB** < 600ms (Time to First Byte)
- [ ] **INP** < 200ms (Interaction to Next Paint)

### 3.5 Security (App Transport Security)
- [ ] HTTPS only (TLS 1.2+)
- [ ] Certificate pinning for API endpoints
- [ ] CSP headers: `default-src 'self'; script-src 'self' 'unsafe-inline'`
- [ ] HSTS, X-Frame-Options, X-Content-Type-Options
- [ ] Secure cookies: `SameSite=Strict; Secure; HttpOnly`
- [ ] No mixed content

### 3.6 Test Automation
```bash
# Required test suite commands
npm run verify           # TypeScript + ESLint + Tests + Build + E2E
npm run test:e2e         # Playwright: chromium, firefox, webkit, mobile chrome, mobile safari
npm run lighthouse       # CI: performance, accessibility, best practices, SEO, PWA
npm run test:a11y        # axe-core automated accessibility
npm run test:load        # k6: 100 VUs, 5min, p95 < 500ms
```

### 3.7 Device Matrix (Test on)
- iPhone 16 Pro (iOS 18) - primary
- iPhone 16 Pro Max (iOS 18)
- iPhone 15 (iOS 17)
- iPad Pro 13" (iPadOS 18)
- Safari macOS (desktop parity)

---

## 4. Deliverables

### 4.1 Code Changes
- `Dockerfile.production` - Multi-stage, non-root, distroless base
- `docker-compose.prod.yml` - With Cloudflare Tunnel sidecar
- `.github/workflows/ci.yml` - Full pipeline: lint, typecheck, test, build, deploy
- `scripts/deploy.sh` - One-command production deploy
- `apps/web/public/manifest.json` - PWA manifest
- `apps/web/public/sw.js` - Workbox service worker
- `apps/web/src/hooks/useNetworkStatus.ts` - Online/offline detection
- `apps/web/src/components/InstallPrompt.tsx` - iOS install guidance

### 4.2 Documentation
- `DEPLOYMENT.md` - Production deployment guide
- `TESTING.md` - Test plan with test cases
- `ACCESSIBILITY.md` - WCAG 2.1 AA compliance checklist
- `PERFORMANCE.md` - Benchmarks and optimization guide

### 4.3 Verification Checklist
Run and confirm all pass:
```bash
npm run verify                 # Must pass 100%
npm run lighthouse -- --ci     # All scores > 90
npm run test:e2e -- --project=mobile-safari  # Zero flaky tests
npm run test:a11y              # Zero violations
```

---

## 5. Constraints
- **No breaking changes** to existing API contracts
- **Backward compatible** with current `.env` format
- **Zero-downtime deploy** capability
- **Observable**: Metrics (Prometheus), Logs (Loki), Traces (Tempo)
- **Rollback**: < 30 seconds via `docker compose down && docker compose up -d`

---

## 6. Priority Order
1. **P0**: Global access (Cloudflare Tunnel + PWA)
2. **P0**: Security hardening (HTTPS, CSP, ATS)
3. **P1**: Bug fixes (typecheck, lint, memory, races)
4. **P1**: Performance (bundle split, caching, LCP)
5. **P2**: Accessibility (VoiceOver, Dynamic Type, Reduce Motion)
6. **P2**: Test automation (E2E matrix, Lighthouse CI, load)
7. **P3**: Polish (install prompt, offline page, badges)

---

## 7. Acceptance Criteria
- [ ] App accessible from iPhone 16 Pro on cellular (no WiFi)
- [ ] "Add to Home Screen" works, launches fullscreen
- [ ] `npm run verify` passes in CI
- [ ] Lighthouse PWA score > 90
- [ ] Zero accessibility violations (axe-core)
- [ ] All E2E tests pass on mobile Safari
- [ ] Cold start < 3s on 3G throttling
- [ ] No console errors/warnings in production build

---

**Execute this systematically. Report progress per section. Stop and ask if any requirement is unclear.**