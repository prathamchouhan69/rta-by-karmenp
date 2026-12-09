# Document Matrix — ṚTA by KARM (`/documents`)

Total documented kinds: **23** (13 full Zoho Books accounting screens + 7 `"Lives in Zoho Books"` statutory report tiles + 3 separated Site Operational kinds).

## 1. Full Zoho Books Accounting Kinds (13)

All 13 kinds support: raw-input draft editor (**zero totals while editing**, exact sentence `"Total will be calculated by Zoho Books"`, sticky `"Save as draft in Zoho"` button), ≥3 T&C presets per kind, IndexedDB offline queue (`"Waiting for Zoho"`), UUID `Idempotency-Key`, local `pdf.js` viewer fetching Zoho's own PDF (`/api/v1/:entity/:id/pdf`), clone, and destructive confirmation by typing exact document number.

| # | Document Kind | Proxy Entity | PDF via Proxy (`pdf.js`) | Draft Editor | Special Actions | T&C Presets |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Tax Invoice | `invoices` | Yes | Yes | Send/Mark Sent, Void (confirmed), Clone, Delete Draft | 3 (Draft-labelled) |
| 2 | Quotation / Estimate | `estimates` | Yes | Yes | Convert to Invoice, Clone, Delete Draft | 3 (Owner 8-clause preserved + 2 drafts) |
| 3 | Sales Order | `salesorders` | Yes | Yes | Convert to Invoice, Clone, Delete Draft | 3 (Draft-labelled) |
| 4 | Delivery Challan | `deliverychallans` | Yes | Yes | Clone, Delete Draft | 3 (Draft-labelled) |
| 5 | Credit Note | `creditnotes` | Yes | Yes | Clone, Delete Draft | 3 (Draft-labelled) |
| 6 | Customer Payment | `customerpayments` | Yes | Yes | Clone, Delete Draft | 3 (Draft-labelled) |
| 7 | Retainer Invoice | `retainerinvoices` | Yes | Yes | Clone, Delete Draft | 3 (Draft-labelled) |
| 8 | Purchase Order | `purchaseorders` | Yes | Yes | Clone, Delete Draft | 3 (Draft-labelled) |
| 9 | Vendor Bill | `bills` | Yes | Yes | Clone, Delete Draft | 3 (Draft-labelled) |
| 10 | Vendor Credit | `vendorcredits` | Yes | Yes | Clone, Delete Draft | 3 (Draft-labelled) |
| 11 | Vendor Payment | `vendorpayments` | Yes | Yes | Clone, Delete Draft | 3 (Draft-labelled) |
| 12 | Expense | `expenses` | Yes | Yes | Clone, Delete Draft | 3 (Draft-labelled) |
| 13 | Manual Journal | `journals` | Yes | Yes | Clone, Delete Draft | 3 (Draft-labelled) |

## 2. "Lives in Zoho Books" Statutory Report Tiles (7)

| # | Report Kind | Handling |
| --- | --- | --- |
| 14 | Balance Sheet | Honest `"Lives in Zoho Books"` tile + **Open in Zoho Books** |
| 15 | Profit & Loss Statement | Honest `"Lives in Zoho Books"` tile + **Open in Zoho Books** |
| 16 | Trial Balance | Honest `"Lives in Zoho Books"` tile + **Open in Zoho Books** |
| 17 | GST Ledger & GSTR Returns | Honest `"Lives in Zoho Books"` tile + **Open in Zoho Books** |
| 18 | Audit Trail & Activity Logs | Honest `"Lives in Zoho Books"` tile + **Open in Zoho Books** |
| 19 | Customer Ledger Statements | Honest `"Lives in Zoho Books"` tile + **Open in Zoho Books** |
| 20 | Vendor Ledger Statements | Honest `"Lives in Zoho Books"` tile + **Open in Zoho Books** |

## 3. Separated Site Operational Records (3)

Kept strictly outside Zoho Books accounting documents under the **Site Operations** tab:
| # | Operational Kind | Scope |
| --- | --- | --- |
| 21 | E-way bill | Site logistics dispatch tracking |
| 22 | Work order | Quarry / road sub-contractor execution log |
| 23 | Measurement book | Civil site measurement record |
