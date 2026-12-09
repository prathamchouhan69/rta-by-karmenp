# ṚTA by KARM — Accounting & Money Law Verification Report

Generated: 2026-12-09
Mode Verified: Practice / Mock Zoho Proxy (`mode: "practice"`, `zohoConfigured: false`)
Money Law Policy: **Zero Local Money Math** — Zoho Books is the sole source of truth for all totals, taxes, discounts, balances, and GST filings.

---

## Accounting Matrix (A1–A16)

| ID | Accounting Rule / Invariant | Verification Method | Status | Evidence |
|---|---|---|---|---|
| A1 | Golden invoice `INV-KE-270031` preserves exact value `₹64,944.84` end-to-end | Proxy test + Playwright `/money` & `/documents` | PASS | Exact string `"64944.84"` formatted as `₹64,944.84` |
| A2 | `lossless-json` parses Zoho payloads without IEEE-754 float coercion | `apps/proxy/src/zoho-client.mjs` + proxy suite | PASS | Decimals serialized as verbatim strings |
| A3 | Indian lakh/crore grouping uses pure string-slicing (`packages/shared/src/groupDigits.ts`) | Code audit + zero-math scan | PASS | Zero `Number()`, `parseFloat()`, `Intl.NumberFormat` on money |
| A4 | Zero local money math across all frontend & shared modules | `npm run scan:money` + ESLint `karm-money/no-local-money-math` | PASS | 14 targets + 86 Flux files, 0 violations |
| A5 | Scanner accuracy proven against adversarial fixtures | `node --test scripts/zero-math-scan.test.mjs` | PASS | 26/26 bad fixtures caught, 16/16 good fixtures clean |
| A6 | Document draft editor never computes subtotal, tax, discount, or grand total | Playwright Round 2 (`ZohoDocumentEditorModal.tsx`) | PASS | Shows `"Total will be calculated by Zoho Books"` + `"Save as draft in Zoho"` |
| A7 | All 13 Zoho accounting kinds supported via proxy + UI catalog | `zoho-documents-catalog.ts` + `apps/proxy/src/server.test.mjs` | PASS | Invoices, Estimates, Sales Orders, Retainer Invoices, Credit Notes, Customer Payments, Delivery Challans, Bills, Vendor Credits, Purchase Orders, Vendor Payments, Expenses, Journals |
| A8 | 7 Zoho Books accounting reports explicitly labelled `"Lives in Zoho Books"` | `Documents.tsx` + `DOCUMENT_MATRIX.md` | PASS | No local P&L, Balance Sheet, Trial Balance, or GSTR calculation |
| A9 | Money dashboard displays honest `"GST lives in Zoho Books"` tile | Playwright Round 2 (`/money`) | PASS | No client-side CGST/SGST/IGST aggregation |
| A10 | `DELETE` restricted exclusively to `draft` status; non-draft rejected (`409` + `error.hint`) | `apps/proxy/src/server.test.mjs` | PASS | Verified in practice proxy suite |
| A11 | Void / delete UI actions require typing exact document number | `Documents.tsx` | PASS | Exact-match confirmation gate enforced |
| A12 | Idempotency key prevents duplicate accounting writes under concurrency | `apps/proxy/src/server.test.mjs` | PASS | Durable idempotency reservation verified |
| A13 | Offline queue (`rta_zoho_offline_v1`) preserves `4xx` errors (no infinite retry) and backs off `5xx` up to 8 attempts | `apps/web/src/lib/offline-queue.test.ts` (4/4) | PASS | FIFO + `failed_4xx` + exponential backoff verified |
| A14 | Chart CSV exports emit verbatim Zoho string values without re-aggregation | `ChartFrame.tsx` + `Charts.tsx` | PASS | 25/25 charts export raw string fields |
| A15 | Live Zoho Books API reconciliation against production org (`INV-KE-270031` live fetch) | Live OAuth (`accounts.zoho.in` -> `books.zoho.in`) | NOT RUN | Live Zoho credentials not configured in this container |
| A16 | Live Zoho Books draft creation, native Zoho PDF fetch, and draft deletion acceptance | Live OAuth write approval flow | NOT RUN | Live Zoho credentials not configured in this container |

---

## Accounting Verification Totals

- **Total:** 16
- **Passed:** 14
- **Failed:** 0
- **Not Run:** 2 (`A15`, `A16` — require live Zoho Books credentials)
