# ṚTA by KARM — Proxy API Contract

## Non-Negotiables
- Client devices never hold Zoho Books secrets or refresh tokens.
- All JSON responses from Zoho Books are parsed losslessly using `lossless-json` (`apps/proxy/src/zoho-client.mjs`), keeping money fields verbatim as branded `ZohoMoney` strings with trailing zeros intact (`100.50` stays `"100.50"`).
- Write bodies (`POST`/`PUT`) accept raw inputs only (`customer_id`, `date`, `due_date`, `line_items` with `item_id`, `quantity`, `rate`, `discount`, `tax_id`, `place_of_supply`, `notes`, `terms`). Any payload containing `total`, `sub_total`, `tax_total`, `balance`, `round_off`, or `tax_amount` is rejected with `HTTP 422` (`COMPUTED_FIELD`).
- Every write requires an `Idempotency-Key` header. Replays return the stored response; concurrent identical requests wait on the in-flight promise.
- Practice mode (`ZOHO_MODE=mock`) is labelled `"mode": "practice"` on responses and never mixed with live Zoho data. Golden invoice `INV-KE-270031` renders verbatim `₹64,944.84`.
- All write activity is recorded in the append-only `"ṚTA by KARM activity log"` (`GET /api/v1/audit`), clearly distinguished from Zoho's accounting audit trail.

## Standard Response Envelopes

### Success
```json
{
  "ok": true,
  "mode": "practice",
  "asOf": "2026-12-08T12:00:00.000Z",
  "data": {}
}
```

### Error
```json
{
  "ok": false,
  "mode": "practice",
  "asOf": "2026-12-08T12:00:00.000Z",
  "error": {
    "code": "COMPUTED_FIELD",
    "message": "Computed field \"total\" must be supplied by Zoho Books, not the client",
    "hint": "Send raw line inputs only; totals and taxes are calculated by Zoho Books."
  }
}
```

## Endpoints

| Route | Methods | Auth | Notes |
|---|---|---|---|
| `/api/v1/health` | `GET` | Public | Returns `{ ok, mode, asOf, data: { mode, service, authenticated, zohoConfigured } }` — exposes no secrets or org IDs. |
| `/api/v1/auth/session` | `GET`, `POST` | Public | Session check & passphrase login (`HttpOnly`, `SameSite=Strict`, `Secure` on HTTPS, brute-force lockout). |
| `/api/v1/auth/signout` | `POST` | Public | Clears `karm_session` cookie. |
| `/api/v1/audit` | `GET` | Session | Append-only ṚTA by KARM activity log. |
| `/api/v1/:entity` | `GET`, `POST` | Session | Supports `invoices`, `estimates`, `salesorders`, `deliverychallans`, `creditnotes`, `customerpayments`, `retainerinvoices`, `purchaseorders`, `bills`, `vendorcredits`, `vendorpayments`, `expenses`, `journals`, `contacts`, `items`, `taxes`, `bankaccounts`, `banktransactions`. |
| `/api/v1/:entity/:id` | `GET`, `PUT`, `DELETE` | Session | `DELETE` permitted for drafts only with explicit `X-Confirm-Action: delete-<entity>:<id>` and `Idempotency-Key`. |
| `/api/v1/:entity/:id/pdf` | `GET` | Session | Proxies Zoho Books' own PDF (`accept=pdf`) in live mode; returns a valid practice-mode PDF preview in practice mode. |
| `/api/v1/invoices/:id/email` | `POST` | Session | Sends invoice email via Zoho Books with `Idempotency-Key`. |
| `/api/v1/invoices/:id/status/:status` | `POST` | Session | `sent`, `void`, `draft`, `open`. `void` requires `X-Confirm-Action: void-invoice:<id>`. |
| `/api/v1/reports/:report` | `GET` | Session | `profitandloss`, `balancesheet`, `cashflow`, `agedreceivables`, `agedpayables`, `taxsummary` (live Zoho only; practice mode returns `available: false`). |
| `/api/v1/flux/status`, `/briefing`, `/ask` | `GET`, `POST` | Session | Gateway-unified Flux intelligence endpoints. |

## Mock Failure Switches (`tools/mock-zoho`)
- Header `x-mock-fail`: `401`, `429`, `500`/`5xx`, `latency` (8s), `drop`, `token-store-down`.
- Stateful control: `POST /__mock/fault` with `{ "mode": "429" | "5xx" | "401" | "latency" | "drop" | "token-store-down" }` (`429` defaults to 60s, `5xx` to 30s) and `POST /__mock/reset`.

*Verification note: Contract verified against the local practice proxy and mock Zoho server; real live Zoho Books API endpoints are marked `unverified` in this checkout until owner credentials are supplied via `SETUP_ME.md`.*
