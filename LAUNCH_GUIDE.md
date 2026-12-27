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

### Optional 13-Provider AI Failover Chain & Free-Usage Assistant (Render Env-Only, Advisory-Only)
All API keys are read exclusively from Render environment variables (never stored in code, Git, logs, or PostgreSQL). The app **boots cleanly with zero AI keys set** and skips unconfigured providers without crashing.

Every provider accepts **either a single key (`*_API_KEY`) OR a comma-separated pool (`*_API_KEYS=KEY_1,KEY_2,KEY_3`)** — trimmed, empty entries ignored, deduplicated — and fails over automatically on `429`, `413`, or `5xx` errors in this exact priority order:

1. **OpenRouter** (`https://openrouter.ai/api/v1`): `OPENROUTER_API_KEYS` / `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` (default `openrouter/free`).
2. **Groq** (`https://api.groq.com/openai/v1`): `GROQ_API_KEYS` / `GROQ_API_KEY`, `GROQ_MODEL` (default `openai/gpt-oss-120b`).
3. **Google Gemini** (native, `dataTrainingWarning: true`): `GEMINI_API_KEYS` / `GEMINI_API_KEY`, `GEMINI_MODEL` (default `gemini-3.8-flash`).
4. **Z.ai** (`https://api.z.ai/api/paas/v4`): `ZAI_API_KEYS` / `ZAI_API_KEY`, `ZAI_MODEL` (default `glm-4.7-flash`).
5. **Cloudflare Workers AI** (`https://api.cloudflare.com/client/v4/accounts/${CLOUDFLARE_ACCOUNT_ID}/ai/v1`): `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKENS` / `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_AI_MODEL`.
6. **SambaNova Cloud** (`https://api.sambanova.ai/v1`): `SAMBANOVA_API_KEYS` / `SAMBANOVA_API_KEY`, `SAMBANOVA_MODEL`.
7. **Cerebras** (trial credit, `https://api.cerebras.ai/v1`): `CEREBRAS_API_KEYS` / `CEREBRAS_API_KEY`, `CEREBRAS_MODEL` (default `gpt-oss-120b`).
8. **NVIDIA NIM** (prototyping only, `dataTrainingWarning: true`; **disabled in production unless `ALLOW_TRIAL_PROVIDERS=true`**): `NVIDIA_API_KEYS` / `NVIDIA_API_KEY`, `NVIDIA_MODEL`.
9. **Cohere** (trial, non-commercial, `dataTrainingWarning: true`; **disabled in production unless `ALLOW_TRIAL_PROVIDERS=true`**): `COHERE_API_KEYS` / `COHERE_API_KEY`, `COHERE_MODEL`.
10. **Mistral AI** (paid, `https://api.mistral.ai/v1`): `MISTRAL_API_KEYS` / `MISTRAL_API_KEY`, `MISTRAL_MODEL`.
11. **Anthropic Claude** (paid, native): `ANTHROPIC_API_KEYS` / `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`.
12. **Amazon Bedrock** (paid or credits, native AWS SigV4 Converse API): `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`, optional `BEDROCK_MODEL`.
13. **OmniRoute** (self-hosted gateway, last fallback, `dataTrainingWarning: true`): `OMNIROUTE_BASE_URL` (must end in `/v1`), `OMNIROUTE_API_KEYS` / `OMNIROUTE_API_KEY`, `OMNIROUTE_MODEL` (default `auto`).
- **Privacy rule:** Prompts containing customer, GST, tax, or financial data are automatically redacted (`sanitizeTextForAi`) and **never routed** to providers that may train on prompts (Gemini free tier, NVIDIA trial, Cohere trial, or OmniRoute).
- **Free-Usage Assistant limits (server-enforced, persisted across restarts, reset at midnight IST):** `FLUX_FREE_DAILY_MESSAGES` (`20` per user; authenticated Owner bypasses per-user limit), `FLUX_GLOBAL_DAILY_MESSAGES` (`200` across the whole app), `FLUX_ASSISTANT_MAX_INPUT_TOKENS` (`2000`), `FLUX_ASSISTANT_MAX_OUTPUT_TOKENS` (`1000`).
- **Flux owner password:** Set `FLUX_OWNER_PASSWORD` (12+ random chars) in Render to suppress the ephemeral in-memory secret warning.
- **Custom Free Agent Bridge Slots (`agent_bridge`):** `AI_AGENT_SLOT_{1..4}_BASE_URL`, `AI_AGENT_SLOT_{1..4}_API_KEYS` (fallback `*_API_KEY`), `AI_AGENT_SLOT_{1..4}_MODEL`, optional `AI_AGENT_SLOT_{1..4}_NAME` & `*_PROTOCOL=openai|anthropic`.

#### Deploying OmniRoute as a Separate Service (Do NOT Deploy Without Approval)
To use OmniRoute (`https://github.com/diegosouzapw/OmniRoute`) as the last-fallback gateway, deploy it as a **separate isolated service** — never bundle it inside the KARM OS web container and never create a paid disk/service without explicit owner approval:
1. **Pinned Docker image:** Use a specific immutable release tag (never `:latest`), e.g. `diegosouzapw/omniroute:<pinned-release-tag>` (verify the latest stable tag on Docker Hub / GitHub Releases before deploying).
2. **Persistent storage:** Mount a persistent volume at **`/app/data`** so OmniRoute settings, provider keys, and routing state survive restarts.
3. **Mandatory security env vars** (set privately in the host dashboard — never commit):
   - `REQUIRE_API_KEY=true` (blocks unauthenticated access to `/v1/*`)
   - `INITIAL_PASSWORD=<strong-random-32+-char-password>`
   - `JWT_SECRET=<openssl-rand-hex-32>`
   - `API_KEY_SECRET=<openssl-rand-hex-32>`
4. **Connect from KARM OS:** Generate a dedicated OmniRoute API key inside the OmniRoute dashboard, then set in KARM OS Render env:
   - `OMNIROUTE_BASE_URL=https://<your-omniroute-host>/v1` (must end in `/v1`)
   - `OMNIROUTE_API_KEYS=<your-omniroute-api-key>`
   - `OMNIROUTE_MODEL=auto`
5. **Data privacy warning:** Treat OmniRoute as a `mayTrainOnPrompts` route because upstream free backends behind it may retain prompts. KARM OS automatically blocks customer, GST, and financial prompts from being sent to OmniRoute.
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
