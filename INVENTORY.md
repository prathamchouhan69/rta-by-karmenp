# ṚTA by KARM (`karm-os`) — Monorepo Inventory

This inventory reflects the complete **ṚTA by KARM** workspace following all eight redesign alignment decisions.

## 1. Workspaces & Packages

| Path | Package Name | Purpose |
| --- | --- | --- |
| `/` | `karm-os` | Root workspace orchestrator, `server.ts` unified Express + Vite + Gateway entrypoint, ESLint money-law plugin, and verification scripts. |
| `/packages/shared` | `@karm/shared` | Shared TypeScript helpers including pure string-slicing Indian money formatting (`groupDigits.ts`, `formatZohoMoney`, `formatIndianCompact`) and document numbering/templates. |
| `/apps/web` | `@karm/web` | React 18 + Vite 5 + Tailwind CSS Progressive Web App (`ṚTA by KARM`), local `pdfjs-dist` viewer, IndexedDB offline queue, bounded motion system, 25-preset chart gallery, and operational console. |
| `/apps/proxy` | `@karm/proxy` | Hono Zoho Books proxy using `lossless-json`, returning verbatim string money values, `mode: "practice" \| "live"`, `asOf`, `error.hint`, `/pdf`, draft-only `DELETE`, `/clone`, `convert-to-invoice`, and `retainerinvoices`. |
| `/apps/gateway` | `@karm/gateway` | Unified gateway bridging owner sessions to `/api/v1/*` proxy routes, Flux RBAC (`/flux/*`), `/readyz`, and `/metrics`. |
| `/apps/flux` | `@karm/flux` | Grounded AI assistant & 12-advisor registry with read-only Zoho Books reader, draft-only writer, and strict money/safety scanners. |
| `/tools/mock-zoho` | `@karm/mock-zoho` | Deterministic local Zoho Books mock server with golden invoice `INV-KE-270031` (`₹64,944.84`), all 13 document kinds, PDF generator, and configurable failure injection switches. |

## 2. Frontend Routes (Clean History API + Legacy Hash Fallback)

| Route | Screen Module | Purpose |
| --- | --- | --- |
| `/today` | `Today.tsx` | Command deck, morning briefing, attention queue, and daily order. |
| `/dashboard` | `Dashboard.tsx` | Operational business overview. |
| `/money` | `Money.tsx` | Strict zero-local-math ledger with 9 reorderable cards (persisted in `localStorage`), golden invoice `INV-KE-270031` (`₹64,944.84`), and honest `"GST lives in Zoho Books"` tile. |
| `/documents`, `/documents/:type`, `/documents/:type/:id` | `Documents.tsx` | All 13 Zoho accounting kinds, 7 `"Lives in Zoho Books"` report tiles, local `pdfjs-dist` Zoho PDF viewer, raw-input draft editor (zero local totals), IndexedDB offline queue, and separated Site Operations tab (E-way bill, Work order, Measurement book). |
| `/customers` | `Customers.tsx` | Zoho Books customer directory with verbatim outstanding receivables and unused credits. |
| `/vendors` | `Vendors.tsx` | Zoho Books vendor directory with verbatim outstanding payables and unused credits. |
| `/charts` | `Charts.tsx` | Complete 25-preset chart gallery (10 Tier A + 15 Tier B) matching `reports/charts/CHART_MATRIX.md` 1:1, with `<ChartFrame>`, linked legends, accessible tables, and verbatim CSV export. |
| `/atlas` | `Atlas.tsx` | Natural & architectural reference patterns powering the operating model. |
| `/agent` / `/flux` | `Flux.tsx` | Grounded Flux assistant & AI studio tools. |
| `/motion-lab` | `MotionLab.tsx` | Interactive 1/240s spring workbench, 90-frame EMA quality governor (`ULTRA→STILL`), touch-lean/gyro deck, Calm mode, and optional WebGL2 `AmbientCanvas`. |
| `/gallery` | `Gallery.tsx` | Surface, typography, token, and component showcase. |
| `/selftest` | `SelfTest.tsx` | On-device 15-check PWA, IndexedDB, WebGL2, motion, and Zoho proxy diagnostics with Share/Copy report. |
| `/lock` | `Lock.tsx` | Local device privacy lock screen (with honest note on Safari WebAuthn/native Face ID). |
| `/settings` | `Settings.tsx` | Workspace preferences, Zoho connection mode, theme, Calm mode, and iPhone install guide. |
| `/projects`, `/fleet`, `/materials`, `/gates`, `/people`, `/clients`, `/workspace`, `/vitals` | Operational screens | Preserved site execution, quarry/tipper dispatch, compliance gates, team, client CRM, Google Workspace, and vitals modules. |

## 3. Proxy & Gateway API Surface

See `/reports/zoho/API_CONTRACT.md` for full schemas and status codes. Key routes:
- `GET /healthz`, `GET /readyz`, `GET /api/v1/health` (`mode`, `asOf`)
- `GET/POST /api/v1/{invoices,estimates,salesorders,deliverychallans,creditnotes,customerpayments,retainerinvoices,purchaseorders,bills,vendorcredits,vendorpayments,expenses,journals}`
- `GET /api/v1/:entity/:id/pdf` (verbatim Zoho PDF bytes)
- `POST /api/v1/:entity/:id/clone`, `POST /api/v1/estimates/:id/convert-to-invoice`, `POST /api/v1/salesorders/:id/convert-to-invoice`
- `POST /api/v1/invoices/:id/status/sent`, `POST /api/v1/invoices/:id/status/void` (confirmation header required)
- `DELETE /api/v1/:entity/:id` (draft-only + confirmation header required)
- `GET /api/v1/contacts`, `GET /api/v1/items`, `GET /api/v1/bankaccounts`

## 4. Verification & Build Scripts

- `npm run scan:money` — Runs `/scripts/zero-math-scan.mjs` + Flux scan (0 violations required).
- `node --test scripts/zero-math-scan.test.mjs` — Validates 26 bad and 16 good money-law fixtures.
- `npx --yes tsx --test apps/web/src/motion/spring.test.ts apps/web/src/components/charts/displayGeometry.test.ts apps/web/src/lib/offline-queue.test.ts` — Pure frontend logic tests.
- `npm test -w apps/proxy`, `npm test -w apps/flux`, `npm test -w apps/gateway` — Backend contract, idempotency, RBAC, and safety tests.
- `node scripts/deploy.mjs` — Preflight & deployment command generator (never fabricates live URLs).
