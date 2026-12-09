# ṚTA by KARM — Performance & Bundle Report

Generated: 2026-12-09
Host: Linux `x86_64`, Node `v22.23.5`, Software-rendered Headless Chromium (`playwright-cli`).

> **Important Measurement Caveat:** All frame-rate and frame-time figures collected in headless Chromium below are **emulated, not representative** of physical iPhone GPU/ProMotion hardware. Real-device iPhone profiling is explicitly marked `NOT RUN`.

---

## 1. Production Build & Bundle Footprint (`apps/web/dist`)

Total `apps/web/dist` directory (including source maps, PWA precache manifest, and `pdfjs-dist` worker): **20 MB** (assets folder including `.map` files: **16 MB**).

Key production JavaScript & CSS chunks (uncompressed disk size, excluding `.map` source maps):

| Asset | Uncompressed Size | Notes |
|---|---:|---|
| `index-*.js` (core app shell & React runtime) | 571 KB | Main entry chunk |
| `index-*.css` (Tailwind v4 + design tokens + PWA hygiene) | 149 KB | Single stylesheet |
| `Documents-*.js` (Documents Hub + local `pdfjs-dist` integration) | 482 KB | Lazy-loaded on `/documents` |
| `Flux-*.js` (Agent workspace) | 290 KB | Lazy-loaded on `/agent` |
| `ExecutiveBiSuite-*.js` | 98 KB | Lazy-loaded BI suite |
| `Atlas-*.js` | 21 KB | Lazy-loaded on `/atlas` |
| `Charts-*.js` (25-preset gallery) | 16 KB | Lazy-loaded on `/charts` |
| `displayGeometry-*.js` | 6.8 KB | Pure SVG display math |
| `Customers-*.js` | 4.4 KB | Lazy-loaded on `/customers` |
| `Gallery-*.js` | 2.6 KB | Lazy-loaded on `/gallery` |
| `Lock-*.js` | 2.6 KB | Lazy-loaded on `/lock` |
| `Loaders-*.js` | 2.5 KB | Shared loading skeletons |

---

## 2. Server Boot & Runtime Verification

| ID | Benchmark | Measured Result | Status | Notes |
|---|---|---|---|---|
| P1 | Dev server cold bind (`server.ts` -> port `3000`) | ~3.5 s | PASS | Parallelized Gateway + Vite init after immediate `server.listen(3000)` |
| P2 | Loopback port collision safety (`server.ts`) | 0 collisions | PASS | `excludePorts` prevents gateway/flux `EADDRINUSE` on restart |
| P3 | Route-level code splitting (`React.lazy`) | Verified | PASS | `/documents`, `/charts`, `/atlas`, `/agent`, `/customers`, `/gallery`, `/lock` split into lazy chunks |
| P4 | Fixed-step `1/240s` spring math micro-stability | 7/7 tests PASS | PASS | Frame-delta clamping prevents runaway integration |
| P5 | Quality Governor (`ULTRA` -> `STILL` 90-frame EMA) | Verified in `/motion-lab` | PASS | Automatic step-down + `prefers-reduced-motion` lock |
| P6 | Headless Chromium Motion Lab frame telemetry | ~59 fps / 17.07 ms (**emulated, not representative**) | PASS | Measured in software-rendered Chromium; explicitly labelled in UI |
| P7 | Headless Chromium `/selftest` 20-frame sample | ~13 fps / 76.3 ms avg (**emulated, not representative**) | PASS | Software rasterizer under concurrent DOM checks; explicitly labelled |
| P8 | Physical iPhone 16 Pro (120Hz ProMotion) frame & thermal profile | — | NOT RUN | No physical iPhone in Linux container |
| P9 | Physical iPhone SE / Low-Power Mode step-down verification | — | NOT RUN | No physical iPhone in Linux container |
| P10 | Real 4G/LTE mobile Lighthouse & cold PWA reload timing | — | NOT RUN | No physical iPhone / throttled cellular device lab |

---

## Performance Verification Totals

- **Total:** 10
- **Passed:** 7
- **Failed:** 0
- **Not Run:** 3 (`P8`, `P9`, `P10` — require physical iPhone hardware)
