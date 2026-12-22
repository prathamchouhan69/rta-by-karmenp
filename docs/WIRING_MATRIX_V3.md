# ṚTA by KARM — Master Build Prompt v3 Wiring Matrix & Readiness Report

Date: 2026-12-22 · Branch state: v3 complete (pending hardware device checks)

## 1. Duplicate Live-Status Indicator Removal (Stage A & C)

| Former Indicator | Location | Disposition |
| --- | --- | --- |
| `LIFE SCAN` (`LifeScanMotionRadar`) | `DynamicIsland.tsx`, `DynamicIslandMotion.tsx`, `Icons.tsx` | **REMOVED** everywhere (enforced by `scripts/check-single-live-indicator.mjs`). |
| `SyncStatusBadge` (`data-testid="live-status-indicator"`) | `apps/web/src/app/components/SyncStatusBadge.tsx` (top header bar) | **KEPT & UPGRADED** as the single live-status indicator across the app, wired to `useLiveChannel()`. |
| `FLUX` capsule (`data-testid="flux-capsule-pill"`) | `DynamicIsland.tsx` | Kept strictly as the AI/mission capsule — not a connection status indicator (`role="status"` removed). |

Static scan result:
```
Single live-indicator scan PASSED: exactly 1 LiveStatus indicator (apps/web/src/app/components/SyncStatusBadge.tsx), 0 duplicate LIFE SCAN remnants.
```

## 2. Live Channel & Event Bus Wiring (Stage B & D)

| Layer | Module / Route | Status |
| --- | --- | --- |
| Pure Event Bus | `src/lib/live-event-bus.ts` (monotonic seq, 500-event ring buffer, gap check, role-scoped `ROLE_TOPICS`, clock offset, EN/HI age formatting) | Wired & unit-tested |
| SSE + Short-Poll Router | `src/routes/live-channel.ts` mounted at `/v1/events` and `/api/business-os/live` (`GET /status`, `GET /poll`, `GET /stream` with 15s heartbeat & `lastEventId` resume, `POST /ping`) | Wired & live-measured |
| Ladder Push Integration | `src/routes/v1-control-center.ts` (`POST /reliability/ladder` publishes `ladder` topic event) | Wired |
| Client Hook | `apps/web/src/hooks/useLiveChannel.ts` (SSE with short-poll fallback after 2 errors, exponential backoff + jitter, 500-ID dedupe ring, background pause on `document.hidden`, clock offset) | Wired |
| Single LiveStatus Pill | `apps/web/src/app/components/SyncStatusBadge.tsx` (EN/HI labels, server-offset age stamp, reduced-motion safe, transport/event-ID/ladder/clock-Δ telemetry in popover, `Recheck` calls `reconnectNow()`) | Wired & browser-verified |

## 3. Advanced Agents A1–A12 Wiring Matrix (Stage E)

All 12 agents ship **OFF by default** with server-enforced HTTP 403 fail-closed checks and a global kill switch (`POST /v1/agents/kill-switch`). Autonomy is strictly capped at `L0`–`L1` (no `L3`).

| Code | Agent | Autonomy | Default Gate | API Endpoint | UI Entry |
| --- | --- | --- | --- | --- | --- |
| A1 | Chief-of-Staff Day Planner | L1 | G1 | `POST /v1/agents/a1/plan` | Flux → Agentic Hub → Advanced (A1–A12) |
| A2 | Crisis War Room | L1 | G1 | `POST /v1/agents/a2/war-room` | Flux → Agentic Hub → Advanced (A1–A12) |
| A3 | Digital Twin & What-If Simulator | L1 | G1 | `POST /v1/agents/a3/twin` | Flux → Agentic Hub → Advanced (A1–A12) |
| A4 | Anomaly & Fraud Sentinel | L0 | none | `POST /v1/agents/a4/anomalies` | Flux → Agentic Hub → Advanced (A1–A12) |
| A5 | Rate-Card & Contract Monitor | L1 | G1 | `POST /v1/agents/a5/rate-cards` | Flux → Agentic Hub → Advanced (A1–A12) |
| A6 | Transparent Predictive Models | L0 | none | `POST /v1/agents/a6/predict-late-payment` | Flux → Agentic Hub → Advanced (A1–A12) |
| A7 | Private Document Q&A | L0 | none | `POST /v1/agents/a7/docs/index` & `/ask` | Flux → Agentic Hub → Advanced (A1–A12) |
| A8 | No-Code Automation Builder | L1 | G1 | `POST /v1/agents/a8/automations/compile` | Flux → Agentic Hub → Advanced (A1–A12) |
| A9 | PromptOps | L1 | G1 | `GET/POST /v1/agents/a9/prompts*` | Flux → Agentic Hub → Advanced (A1–A12) |
| A10 | Smart Inbox | L1 | G1 | `POST /v1/agents/a10/inbox/classify` | Flux → Agentic Hub → Advanced (A1–A12) |
| A11 | Explain & Counterfactual Layer | L0 | none | `POST /v1/agents/a11/explain` | Flux → Agentic Hub → Advanced (A1–A12) |
| A12 | Negotiation & Call Coach | L1 | G1 | `POST /v1/agents/a12/call-coach` | Flux → Agentic Hub → Advanced (A1–A12) |

Backend modules: `src/lib/advanced-agents-core.ts`, `src/lib/agents-ops.ts`, `src/lib/agents-intel.ts`, `src/lib/agents-coach.ts`, `src/routes/v3-agents.ts`.  
UI module: `apps/web/src/app/components/flux/AdvancedAgentsWorkbench.tsx` mounted inside `FluxAgenticPanel.tsx`.

## 4. Measured Verification Results (Stage F)

- **Unit tests (`node --test`)**: **41 / 41 PASS**, 0 failed, 0 skipped (covers `live-event-bus`, `advanced-agents` A1–A12, `secrets-vault`, `model-autopilot`, `reliability-engine`, `ai-router`).
- **Single live-indicator scan**: **PASS** (1 indicator, 0 `LIFE SCAN` remnants).
- **Money / zero-math scan (`npm run scan:money`)**: **PASS** (14 targets, 0 violations; 122 Flux files checked, 0 problems).
- **Live `/v1/agents` enforcement check (`127.0.0.1:3000`)**:
  - Default enabled count: **0 / 12**
  - `POST /v1/agents/a1/plan` while OFF: **HTTP 403**
  - After enabling A1: **HTTP 200** (`icsExport` present)
  - With kill switch active: **HTTP 403**
- **Live latency harness (`scripts/latency-harness.mjs`, 30 samples on `127.0.0.1:3000`)**:
  - `GET /v1/health/ready`: `p50 = 3.15 ms`, `p95 = 8.58 ms`, `p99 = 136.16 ms`, `worst = 136.16 ms`
  - `SSE push POST → delta`: `p50 = 2.59 ms`, `p95 = 4.84 ms`, `p99 = 28.66 ms`, `worst = 28.66 ms`
- **Build & lint**: `compile_applet` succeeded; `lint_applet` succeeded (0 errors).
- **Headless Chromium verification (`playwright-cli` 1440×900)**:
  - Demo workspace renders cleanly with Signal dark theme, **0 console errors**, **0 console warnings**.
  - Dynamic Island displays only the Flux capsule and cockpit toggle (`LIFE SCAN` completely absent).
  - Header displays single `LiveStatus` pill (`data-testid="live-status-indicator"`).

## 5. Parity Table (Web / Installed PWA / Expo Go)

| Capability | Web (Desktop/Mobile) | Installed PWA | Expo Go (iPhone 16 Pro) |
| --- | --- | --- | --- |
| Single `LiveStatus` indicator | Verified in Chromium | Supported (NetworkOnly `/v1/`) | Not verified in this Linux container |
| SSE live channel + poll fallback | Verified (`p50 2.59 ms`) | Supported (SW bypasses `/v1/`) | Requires native foreground verification |
| A1–A12 OFF-by-default flags & kill switch | Verified live via API & UI | Supported | Not tested on device |
| Native iOS Live Activity / Dynamic Island | In-app capsule only (honestly labelled) | In-app capsule only | Not claimed |

## 6. Owner Quick Guide (EN / HI Summary)

- **EN:** One live status pill sits in the top header bar — tap it to see SSE/POLL transport, event ID, ladder level, clock offset, Zoho Books / Workspace sync status, and offline queue counts. Open **Flux / Agent → Agentic Hub → Advanced (A1–A12)** to review all 12 new capabilities; every one starts **OFF** and can be paused immediately with the global kill switch.
- **HI:** पूरे ऐप में ऊपर हेडर में **केवल एक लाइव स्टेटस पिल** है — इसे दबाकर SSE/POLL, इवेंट ID, लैडर स्तर, Zoho/Workspace सिंक और ऑफ़लाइन कतार देखें। **Flux / Agent → Agentic Hub → Advanced (A1–A12)** में सभी 12 नए फीचर डिफ़ॉल्ट रूप से **OFF** हैं और इन्हें किल स्विच से तुरंत रोका जा सकता है।

## 7. Honest Known Issues & Unverified Items

1. **Physical iPhone 16 Pro / Expo Go tests NOT executed** (Linux container environment only): Dynamic Island safe-area feel, VoiceOver pass, iOS background/foreground resume, and cellular handoff need device testing.
2. **In-memory event bus & A1–A12 registry state**: Restarting the Node server resets `seq`, the 500-event ring buffer, A1–A12 feature flags (safely returning to OFF), and the in-memory A7 document corpus. Persistent SQL/Firestore backing is a clean follow-up.
3. **Live Zoho Books webhooks & production credentials**: Verified against local server routes and synthetic test fixtures; live Zoho Books webhook ingestion was not exercised here.
4. **24-hour soak test & slow-3G/offline-flap hardware test**: Not run in this turn.
5. **Pre-existing header density**: On widths right around 1440px with `EN/Hing/हि`, `Search`, `DEMO WORKSPACE`, `Sync`, and `LiveStatus`, the search input text sits close to the border; minor responsive polish can widen breathing room later.
