# ṚTA by KARM / KARM OS — Authoritative Launch Guide ($0 Target Stack)

> **Launch Status Notice:** This guide documents the final single-service free-tier deployment architecture. Do **not** treat the app as fully production-ready until every item under **Account-Level Pre-Launch Checks** and the **Neon Database Migration** has been completed and verified.

## 1. Final Hosting Architecture

- **Web + API (Single Origin):** One **Render Free** web service built from `Dockerfile.production` (`render.yaml`, region `singapore`). Runs `server.ts`, which serves both the compiled React/Vite PWA (`apps/web/dist`) and all API routes on Render's `PORT` (`/healthz` health check, `/readyz` readiness).
- **Database:** **Neon Free PostgreSQL** (external, persistent). Render Free's local filesystem is ephemeral; do not rely on local JSON files for durable business state.
- **Files & Single Verified Backup:** Firm **Google Workspace Drive** (private folder, zero public URLs). No Zoho WorkDrive, no Oracle Cloud, no keep-alive services, and no paid add-ons.
- **Auth:** **Firebase Authentication** (`rta-by-karm-69`, Email/Password + Google Sign-In) with server-side token verification and persisted `workspace_members` RBAC.
- **Mobile Testing:** **Expo Go** reading `EXPO_PUBLIC_API_URL` (no obsolete hardcoded hosted URLs).

> **Do NOT deploy `Dockerfile`** to Render for the main app: `Dockerfile` runs the API-only gateway (`8787`) and omits `apps/web/dist`. Always use `Dockerfile.production` (configured in `render.yaml`).

---

## 2. Private Dashboard Secrets (Names Only — Never Commit Values)

Enter these privately in **Render Dashboard → Environment** (or your local `.env` for isolated testing):

### Required for Core Launch
- `DATABASE_URL` — Neon Free PostgreSQL connection string (`sslmode=require`)
- *(No `FIREBASE_SERVICE_ACCOUNT_JSON` needed: `src/lib/firebase-admin.ts` verifies ID tokens using `projectId` and public keys only.)*
- `SESSION_SECRET` — Random server session secret
- `SETUP_CODE` — Server gateway bootstrap code (never expose to browsers/staff)
- `RTA_VAULT_MASTER_KEY` — Persistent AES-256-GCM master key (16+ random chars) for the v2 secrets vault
- `KARM_OWNER_EMAIL` — `prathamchouhan73@gmail.com,karmenterprises69@gmail.com`
- `ENFORCE_BUSINESS_OS_AUTH` — `true` (mandatory)

### Required for Zoho Books (Writes Enabled at Launch After Scope Verification)
- `ZOHO_ORG_ID`
- `ZOHO_CLIENT_ID`
- `ZOHO_CLIENT_SECRET`
- `ZOHO_REFRESH_TOKEN`
- `ZOHO_DC` — `in`
- `ZOHO_WRITE_ENABLED` — `true` in `render.yaml` for launch (gated strictly by RBAC, preview, confirmation, idempotency, and the in-app approval queue). Keep `false` locally during development and verify Zoho OAuth write scopes before deploying live.

### Required for Private Google Drive Uploads & Single Verified Backup
- `GOOGLE_DRIVE_CLIENT_ID`
- `GOOGLE_DRIVE_CLIENT_SECRET`
- `GOOGLE_DRIVE_REFRESH_TOKEN`
- `GOOGLE_DRIVE_FOLDER_ID` — Private firm folder ID (do NOT enable link sharing)
- `BACKUP_ENCRYPTION_KEY` — 16+ random chars for AES-256-GCM backup encryption. **Store a recovery copy in the Owner's password manager — never inside the backup or repo.**
- `BACKUP_CRON_SECRET` — 16+ random chars shared with GitHub Actions

### GitHub Actions Secrets (`.github/workflows/backup-hourly.yml`)
- `KARM_API_URL` — Final Render HTTPS URL (`https://<service>.onrender.com`)
- `BACKUP_CRON_SECRET` — Same value configured in Render

### Optional Universal Free-Tier AI Multi-Key Pool (Render Env-Only, Strict `$0`, Advisory-Only)
All API keys are read exclusively from Render environment variables (never stored in code, Git, logs, or PostgreSQL — DB tracks only non-reversible SHA-256 fingerprints like `gemini#slot_1:9a3f1c2e`). The app **boots cleanly with zero AI keys set** and returns `AI_NOT_CONFIGURED` until keys are configured in Render.

Every provider accepts **either a single key (`*_API_KEY`) OR a comma-separated pool (`*_API_KEYS=KEY_1,KEY_2,KEY_3`)** — trimmed, empty entries ignored, deduplicated:
- On `429` / `402` / quota error / timeout, **only that key** enters cooldown (respecting `Retry-After`) and the router retries the next healthy key in the same provider pool.
- On `401` / `403`, **only that key** is marked `disabled` (`INVALID_KEY`).
- Only when all keys of a provider are exhausted/cooling/disabled does routing move to the next provider (`free_forever` → `gateway_router` → `agent_bridge` → `free_trial`).
- When all keys across all providers are unavailable, the router returns `AI_PAUSED_FREE_QUOTA` with `earliestResetAt` — zero paid fallback.

1. **Google Gemini API** (`free_forever`, `dataTrainingWarning: true`): `GEMINI_API_KEYS=KEY_1,KEY_2,KEY_3` (fallback `GEMINI_API_KEY`; image/paid-only models blocked).
2. **Groq** (`free_forever`): `GROQ_API_KEYS=KEY_1,KEY_2` (fallback `GROQ_API_KEY`; default `openai/gpt-oss-120b`).
3. **OpenRouter** (`free_forever`): `OPENROUTER_API_KEYS=KEY_1,KEY_2` (fallback `OPENROUTER_API_KEY`; strictly `:free` models only).
4. **OmniRoute** (`gateway_router`): `OMNIROUTE_BASE_URL`, `OMNIROUTE_API_KEYS` (fallback `OMNIROUTE_API_KEY`), `OMNIROUTE_MODEL`, optional `OMNIROUTE_PROTOCOL=openai|anthropic`.
5. **Cerebras** (`free_trial`): `CEREBRAS_API_KEYS` (fallback `CEREBRAS_API_KEY`).
6. **Cloudflare Workers AI** (`free_forever`): `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKENS` (fallback `CLOUDFLARE_API_TOKEN`; 10,000 Neurons/day per token).
7. **SambaNova Cloud** (`free_forever`): `SAMBANOVA_API_KEYS` (fallback `SAMBANOVA_API_KEY`).
8. **Cohere Trial** (`free_trial`, `dataTrainingWarning: true`): `COHERE_API_KEYS` (fallback `COHERE_API_KEY`; hard-capped at 1,000 calls/month per key).
9. **NVIDIA NIM** (`free_trial`, `devPrototypeOnly: true`): `NVIDIA_NIM_API_KEYS` (fallback `NVIDIA_NIM_API_KEY`).
10. **Custom Free Agent Bridge Slots (`agent_bridge`)**: `AI_AGENT_SLOT_{1..4}_BASE_URL`, `AI_AGENT_SLOT_{1..4}_API_KEYS` (fallback `*_API_KEY`), `AI_AGENT_SLOT_{1..4}_MODEL`, optional `AI_AGENT_SLOT_{1..4}_NAME` & `*_PROTOCOL=openai|anthropic` (slot 4 also falls back to `AI_PROVIDER_4_API_KEYS` / `AI_PROVIDER_4_API_KEY`).
- **Intentionally excluded (discontinued/billing-gated free tiers):** GitHub Models free API tier, Mistral API free tier without billing, and Chutes free tier.

### Free-Tier Database Guard
- `NEON_STORAGE_LIMIT_MB` — `512`
- `NEON_WRITE_STOP_PCT` — `85`

### Expo Go Mobile Configuration
- `EXPO_PUBLIC_API_URL` — Final Render HTTPS URL (configured via Expo env / EAS profile)

---

## 3. Required Zoho Books OAuth Scopes (Verify Before Enabling Writes)

The session does not have access to inspect your live Zoho token scopes. Before setting `ZOHO_WRITE_ENABLED=true`, verify your Zoho Self-Client / OAuth grant includes the minimum scopes needed for approved workflows:
- `ZohoBooks.invoices.READ`, `ZohoBooks.invoices.CREATE`, `ZohoBooks.invoices.UPDATE`, `ZohoBooks.invoices.DELETE` (for Owner-approved delete/send/void)
- `ZohoBooks.bills.READ`, `ZohoBooks.bills.CREATE`, `ZohoBooks.bills.UPDATE`, `ZohoBooks.bills.DELETE`
- `ZohoBooks.contacts.READ`, `ZohoBooks.contacts.CREATE`, `ZohoBooks.contacts.UPDATE`, `ZohoBooks.contacts.DELETE`
- `ZohoBooks.estimates.READ`, `ZohoBooks.estimates.CREATE`, `ZohoBooks.estimates.UPDATE`, `ZohoBooks.estimates.DELETE`
- `ZohoBooks.purchaseorders.READ`, `ZohoBooks.purchaseorders.CREATE`, `ZohoBooks.purchaseorders.UPDATE`, `ZohoBooks.purchaseorders.DELETE`
- `ZohoBooks.settings.READ` (items/taxes)
- `ZohoBooks.banking.READ` (gated server-side to Owner/Manager or Staff with `canViewBankBalances`)

> **Safe delete limitation:** Only `invoice`, `bill`, `estimate`, `purchaseorder`, `item`, `customer`, and `vendor` are allowlisted for safe delete in `/src/lib/policy-engine.ts`. Other types fail explicitly.

---

## 4. Free-Tier Limitations & Honest Safety Guarantees

1. **Render Free sleep & ephemeral disk:** Service spins down after idle periods; first request may take 30–60s. Local files written to disk disappear on restart/redeploy.
2. **GitHub Actions hourly backup delay:** Cron schedule `0 * * * *` is best-effort and may run late during GitHub load or while Render wakes up.
3. **Neon Free compute quota:** `pg_database_size(current_database())` measures **storage only** (warns at 70%, stops new writes at 85% of 512 MB). Remaining monthly **compute hours cannot be read from SQL** — monitor **Neon Console → Usage**.
4. **Google Drive 80% quota pause:** Works when Drive OAuth returns `storageQuota.usage` and `storageQuota.limit` (`drive.metadata.readonly` / `drive.file`). If the connection cannot read quota, the API explicitly reports `status: "unknown"` with an Owner alert instead of inventing a number.
5. **Single-account backup SPOF:** Launch backups live in the **same Google Workspace Drive account** as uploaded files. Losing or deleting that Google account destroys both copies. It is **not** independent multi-region disaster recovery.
6. **AI free quotas:** Published free tiers can change at any time. The router skips `paid` providers, disables same-provider multi-key rotation (`AI_ALLOW_KEY_ROTATION=false`), redacts PII/GSTIN/PAN/IFSC/emails/phones/secrets/INR amounts before dispatch, logs safe metadata only, and pauses AI when free allowances are exhausted or uncertain.
7. **Audit log retention:** Action and approval audit logs (`business_audit_logs`) are retained indefinitely (no automatic pruning).
8. **Email notifications:** Deferred by design. Launch approvals rely strictly on the durable in-app approval queue (`/api/launch/approvals`).

---

## 5. Encrypted Backup & Tested Restore Procedure

### How the Single-Latest Verified Backup Works
1. Strips secret-like keys (`password`, `token`, `secret`, `api_key`, `database_url`, etc.) recursively.
2. Encrypts the JSON manifest with **AES-256-GCM** + SHA-256 plaintext checksum using `BACKUP_ENCRYPTION_KEY`.
3. Uploads a temporary staging file to the private Drive folder.
4. Downloads the staging file back, decrypts it, and verifies both the GCM auth tag and SHA-256 checksum.
5. Promotes the verified staging file to `karm-os-latest-backup.enc`.
6. Deletes the previous backup copy **only after** promotion succeeds. On any error, deletes the staging file, preserves the last known-good backup, and persists an active Owner warning in `karm_backup_status`.

### Restore Drill Procedure (Run Against a Staging/Empty Database First)
1. Download `karm-os-latest-backup.enc` from the private Google Workspace Drive folder.
2. Retrieve `BACKUP_ENCRYPTION_KEY` from the Owner's password manager (never commit or paste it in chat).
3. Run a local verification script using `decryptAndVerifyBackupBundle` from `src/lib/backup-engine.ts` to verify the GCM tag, SHA-256 digest, `source === "karm-os"`, and `recordCount`.
4. Confirm the target database is either empty or backed up first.
5. Restore tables in dependency order: `workspace_members` → `karm_approval_requests` → `karm_files` → `business_audit_logs`.
6. Verify row counts and Owner membership access via `/api/business-os/readiness` and `/api/launch/backups/status`.

*(Automated round-trip encryption, tampering rejection, secret stripping, and failed-backup preservation are verified in `scripts/launch-hardening.test.mjs`. A live Google Drive + Neon restore drill must still be executed once Drive OAuth and Neon are provisioned.)*

---

## 6. Module Coverage Matrix (All 24 Web + 6 Mobile Screens)

| Screen / Module | Surface | Backend API / Service | Durable Store / Provider | Permission Rule | Notes / Remaining Dependency |
|---|---|---|---|---|---|
| `Dashboard` | Web | `/api/business-os/*`, `/api/v1/*` | Zoho Books + Neon | Staff+ (bank masked) | Requires Zoho live keys for live KPIs |
| `Money` | Web | `/api/launch/bank-balances/access`, Zoho proxy | Zoho Books | Owner/Manager or Staff w/ `canViewBankBalances` | Blocked with `403` for ungranted Staff |
| `Customers` | Web | Zoho Books proxy + `/api/business-os/*` | Zoho Books + Neon | Staff view; assigned edit; Mgr/Owner edit | Requires Zoho scopes |
| `Clients` | Web | `/api/business-os/*` | Neon (`operational_records`) | Staff view; assigned edit; Mgr/Owner edit | Pending DB migration |
| `Vendors` | Web | Zoho Books proxy + `/api/business-os/*` | Zoho Books + Neon | Staff view; assigned edit; Mgr/Owner edit | Requires Zoho scopes |
| `Documents` | Web | `/api/launch/files*`, `/api/launch/files/:id/download` | Google Workspace Drive + `karm_files` | Record-linked proxy download; Staff no delete; Mgr→Owner approval | Requires Drive OAuth secrets |
| `Projects` | Web | `/api/business-os/*`, `/api/launch/records/assign` | Neon (`operational_records`) | Staff view; KARM-assigned edit; drafts→Manager | Pending DB migration |
| `Fleet` | Web | `/api/business-os/*`, `/api/launch/records/assign` | Neon (`operational_records`) | Staff view; KARM-assigned edit; drafts→Manager | Pending DB migration |
| `Materials` | Web | `/api/business-os/*`, `/api/launch/records/assign` | Neon (`operational_records`) | Staff view; KARM-assigned edit; drafts→Manager | Pending DB migration |
| `Gates` | Web | `/api/business-os/*`, `/api/launch/records/assign` | Neon (`operational_records`) | Staff view; KARM-assigned edit; drafts→Manager | Pending DB migration |
| `People` | Web | `/api/launch/members*`, `/api/business-os/team*` | Neon (`workspace_members`) | Owner full; Mgr Staff-only; no last-Owner removal | Pending DB migration |
| `Workspace` | Web | `/api/business-os/*`, offline internal queue | Neon (`operational_records`) | Approved users | Internal drafts only offline |
| `CommandDeck` | Web | `/api/launch/approvals*`, `/api/launch/audit` | Neon (`karm_approval_requests`, `business_audit_logs`) | Mgr/Owner; send/void/delete→Owner; indefinite audit | Pending DB migration |
| `ZohoParity` | Web | Zoho Books proxy | Zoho Books | Owner/Manager (Staff read-only) | Requires `ZOHO_WRITE_ENABLED` review |
| `Flux` | Web | `/api/ai-suite/*`, `/api/launch/ai/policy` | Free-tier AI router + `ai_usage_logs` | Advisory only; prompt redaction active | Optional free-tier AI keys |
| `Settings` | Web | `/api/launch/storage/quota`, `/api/launch/backups/status` | Neon + Drive metadata | Owner (security/backup); Mgr (quota view) | Requires Drive OAuth & backup key |
| `Login` / `Lock` | Web | Firebase Auth + `/api/business-os/auth/google-session` | Firebase + `workspace_members` | Fails closed (`email_verified === true`) | Enable Google/Email sign-in in Firebase Console |
| `Atlas`, `Charts`, `Gallery`, `MotionLab`, `SelfTest`, `WebVitals` | Web | Client diagnostics / read-only UI | None (no mock KPIs presented as live) | Staff+ | Internal utility screens |
| `AuthSignInScreen` | Mobile | Firebase Auth | Firebase + `workspace_members` | Verified identity + approved membership | Set `EXPO_PUBLIC_API_URL` |
| `BiHomeScreen` | Mobile | `/api/business-os/*` | Zoho Books + Neon | Staff+ (bank masked) | Hide demo figures from Staff |
| `FluxAiScreen` | Mobile | `/api/ai-suite/*` | Free-tier AI router | Advisory only | Redaction active server-side |
| `MeetingsScreen` | Mobile | `/api/business-os/*` | Neon | Approved users | Internal notes only offline |
| `PipelineScreen` | Mobile | `/api/business-os/*` | Neon | Staff view; assigned edit | Pending DB migration |
| `MoreSettingsScreen` | Mobile | `EXPO_PUBLIC_API_URL` config | Local preferences | Approved users | Configure final Render URL |

---

## 7. Account-Level Pre-Launch Checks (Owner Action Required)

1. **Firebase Console (`rta-by-karm-69`):** Confirm Google Sign-In is enabled (plus Email/Password if desired for mobile), add your final Render subdomain and AI Studio domains to **Authorized domains**, and ensure Firestore database `(default)` exists with `/firestore.rules` published. Both backend (`FIREBASE_PROJECT_ID`) and client (`VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_FIRESTORE_DATABASE_ID`) default to `rta-by-karm-69` / `(default)`. No service-account private key is needed for token verification.
2. **Neon Free PostgreSQL:** Confirm plan stays on Free (no auto-upgrade), back up the existing DB before touching the legacy `workspace_members` row (`prafulrane333@gmail.com`), and run the Drizzle schema migration to create missing `*_paise` columns, `chk_*` constraints, `karm_approval_requests`, `karm_files`, `karm_backup_status`, `ai_usage_logs`, and `ai_provider_quotas`.
3. **Zoho Books:** Verify OAuth write scopes before changing `ZOHO_WRITE_ENABLED=false` to `true`. Confirm you want live writes enabled after staging tests.
4. **Google Workspace Drive:** Create a private Drive folder (no public link sharing), configure OAuth refresh token credentials in Render, and test a real encrypted backup + restore drill.
5. **Render & GitHub Actions:** Connect the repo, deploy via `render.yaml` (`Dockerfile.production`), enter all `sync: false` secrets in Render, and add `KARM_API_URL` + `BACKUP_CRON_SECRET` to GitHub Actions Secrets.
6. **Expo Go:** Set `EXPO_PUBLIC_API_URL` to the final `https://<service>.onrender.com` URL before testing.
