# Dashboard Figures & Zoho Source Map — ṚTA by KARM (`/money`)

Every monetary figure rendered on `/money` (`apps/web/src/app/screens/Money.tsx`) obeys the **Zero Local Money Math Law** (Decision 2). No client code adds, subtracts, multiplies, divides, rounds, or runs `Intl.NumberFormat` on money.

| Card # | Dashboard Card | Figure / Field Displayed | Authoritative Zoho Source | Calculation Rule |
| --- | --- | --- | --- | --- |
| 1 | Outstanding receivables per customer | Per-customer `outstanding_receivable_amount` or invoice `balance` (Zoho order, top 8 + See all) | `GET /api/v1/contacts?contact_type=customer` & `GET /api/v1/invoices` | Verbatim Zoho text, grouped via string-only `groupDigits.ts`; geometry coordinates only in `displayGeometry.ts` |
| 2 | Invoices needing attention | Overdue & draft invoices (`invoice_number`, `customer_name`, `balance` / `total_formatted`) incl. golden `INV-KE-270031` = `₹64,944.84` | `GET /api/v1/invoices` | Sorted by status priority (`overdue` first); verbatim Zoho text |
| 3 | GST position | `"GST lives in Zoho Books"` tile + **Open in Zoho Books** (or verbatim `reports/taxsummary` lines when live Zoho returns them) | `GET /api/v1/reports/taxsummary` or direct Zoho Books link | Never computed locally |
| 4 | Revenue over time | One plotted point per Zoho invoice (`date`, `total_formatted` / `total`) | `GET /api/v1/invoices` | One point per invoice — **zero local monthly summing** |
| 5 | Cash & bank balances | Each bank/cash account balance (`balance` verbatim text) | `GET /api/v1/bankaccounts` / `GET /api/v1/summary` | Verbatim Zoho text per account; no local sum |
| 6 | Customer concentration blocks | Treemap rectangle sizes by Zoho invoice/customer balance | `GET /api/v1/invoices` / `GET /api/v1/contacts` | Rectangle coordinates via `displayGeometry.ts`; labels show verbatim Zoho text |
| 7 | Material mix | Item & quarry stock category distribution | `GET /api/v1/items` & operational site stock | Non-money item/batch counts |
| 8 | Transport & trips | Fleet trip counts across active corridors | Operational fleet dispatch ledger | Non-money trip counts |
| 9 | Counts | Invoices by status (`overdue`, `sent`, `draft`, `paid`), open bills count, offline queue size | `GET /api/v1/invoices`, `GET /api/v1/bills`, IndexedDB `rta_zoho_offline_v1` | Integer record counts only |

## Fallback & Offline States
- **Loading:** `<WaitingLoader role="status" />` while fetching Zoho proxy data.
- **Error:** `<RetryStateBanner>` showing exact proxy error `message` + `hint` and a **Retry** button.
- **Offline / Cached:** Shows `"As of <timestamp>"` badge using the proxy envelope's `asOf` or cached snapshot timestamp.
- **Card Order Persistence:** Users can reorder all 9 Overview cards via Move Up / Move Down controls; order is saved locally in `localStorage` (`rta_money_card_order_v1`).
