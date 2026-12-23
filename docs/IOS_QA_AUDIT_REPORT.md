# iOS QA & Release Readiness Audit — ṚTA by KARM

**Date:** 2026-12-22  
**Auditor Role:** Senior iOS QA Engineer & Release Auditor  
**App & Stack (Verified from Repo):**
- **Mobile app:** React Native `0.88.1` + Expo SDK `58.1.1` (`apps/mobile/`), plus native Swift ActivityKit/WidgetKit extension source (`apps/mobile/ios-live-activity/`). **Not** a SwiftUI/Core Data project — XCTest/XCUITest do not exist in this repo.
- **Web app:** React + Vite SPA (`apps/web/`).
- **Shared financial math & formatting:** `@karm/shared` (`packages/shared/src/document-math.ts`, `packages/shared/src/groupDigits.ts`).
- **Backend / Sync:** Express 5 (`server.ts`, `src/routes/business-os.ts`, `apps/proxy/`) + PostgreSQL/Drizzle (optional) + Firebase Firestore + Zoho Books OAuth API.
- **Mobile Storage:** `AsyncStorage` (plaintext JSON cache & sync queue) + `expo-secure-store` (PIN hash & optional auth token).
- **Authentication:** Web uses Google/Firebase Auth (`requireAuth` on `/api/db/*`). Mobile currently uses a local 4-digit privacy PIN only (no user login screen yet).

**Status:** **NO-GO** for Apple App Store submission until the Critical and High items below are approved, fixed, and re-verified on a real iOS device / Xcode build.  
**Rule Compliance:** Per Rules 1 & 4, **zero financial, storage-schema, sync, or security logic was modified** in this pass. Only the explicitly requested **Haptics & Tactile Feedback** settings UX was implemented in `apps/mobile`, alongside runnable proof-of-bug and property-based tests.

---

## Phase 1: Architecture & Money/Date Handling Map

| Area | File(s) | Storage / Arithmetic | Notes |
| --- | --- | --- | --- |
| Document GST & invoice math | `packages/shared/src/document-math.ts` | IEEE-754 JS `number`, `Math.round((n + Number.EPSILON) * 100) / 100` | Float rounding defects proven (`FIN-002`, `FIN-003`, `FIN-004`). |
| Amount-to-words (INR) | `packages/shared/src/document-math.ts:87-101` | Float subtraction for paise; `Math.max(0, amount)` | Silently zeros negatives (`FIN-004`). |
| IST dates & day diffs | `packages/shared/src/document-math.ts:279-313` | `Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata' })`, `Date.UTC` | Valid FY boundary; invalid calendar rollover (`FIN-001`). |
| Zoho money display formatting | `packages/shared/src/groupDigits.ts` | Pure string slicing (zero floats, zero `Number()`) | Clean design. Passes large/negative string tests. |
| Mobile pipeline & fuel math | `apps/mobile/src/lib/mobileLogic.ts` | IEEE-754 JS `number` | Early rounding drift in fuel calc (`MOB-001`). |
| Mobile storage & offline queue | `apps/mobile/src/data/mobileStore.ts` | `AsyncStorage` (plaintext) + `SecureStore` | Silent catch blocks, `.slice(-40)` queue drop, no encryption at rest for business cache. |
| Mobile sync & conflict handling | `apps/mobile/App.tsx:120-197` | Last-write-wins `POST /api/business-os/sync` | Missing `Authorization` header, no version/ETag conflict detection. |
| Backend Business OS routes | `server.ts:814-848`, `src/routes/business-os.ts` | Express routers mounted without `requireAuth` | Critical security blocker (`SEC-002`). |
| Native iOS Dynamic Island | `apps/mobile/ios-live-activity/*.swift` | SwiftUI + WidgetKit + ActivityKit | Zero force-unwraps found; not compiled in Linux container. |

---

## Phase 2 & 3: Findings (Ordered by Severity)

### [SEC-002] Critical — Business OS, Sync, Live Events, and Zoho Snapshot Routes Lack Auth Middleware
- **Severity:** Critical
- **File & Line:** `server.ts:814-848`, `src/routes/business-os.ts:253`, `src/routes/business-os.ts:1622`, `apps/mobile/App.tsx:147-151`
- **What is wrong:** `/api/business-os` (including `POST /sync`, `GET /zoho/mobile-snapshot`, `POST /secrets/connect-zoho`, `DELETE /team/:id`), `/v1/events`, `/v1/agents`, and `/v1` are mounted without `requireAuth`. Any caller on the internet who knows the public URL can read Zoho invoices/bills or overwrite synced tasks/deals. Additionally, `apps/mobile/App.tsx:147` omits `Authorization: Bearer <token>` on `persistAndSync` even though `flushOfflineSyncMobile` (`mobileStore.ts:488`) sends it.
- **Proof:** Verified by reading `server.ts:814-848` (no `requireAuth` in middleware chain; contrast with lines `306-471` where `/api/db/*` routes enforce `requireAuth`).
- **Proposed Fix (Awaiting Approval):**
  ```diff
  --- a/server.ts
  +++ b/server.ts
  - app.use('/api/business-os', createBusinessOsRouter({ ... }));
  + app.use('/api/business-os', requireAuth, createBusinessOsRouter({ ... }));
  ```
  Plus attach `const token = await getSecureSessionToken();` and `Authorization: Bearer ${token}` in `apps/mobile/App.tsx:147` and build a mobile sign-in flow (or signed device token) before enabling the gate.
- **Plain-language explanation:** Lock down all business data endpoints on the server so only signed-in users can view invoices, change secrets, or sync records.
- **Status:** Open — **Awaiting approval (Rule 4: security/sync)**.

---

### [DATA-001] Critical — Offline Sync Queue Silently Drops Edits Over 40 Items & Swallows Storage Errors
- **Severity:** Critical
- **File & Line:** `apps/mobile/src/data/mobileStore.ts:355-361`, `438-448`, `450-456`, `499-511`
- **What is wrong:**
  1. `enqueueOfflineSyncMobile` keeps only `.slice(-40)` items — the **oldest offline changes are permanently deleted** with no warning.
  2. All `AsyncStorage.setItem` failures (e.g., low iPhone storage) are silently caught (`/* ignore storage errors */`), falsely implying data was saved.
  3. `persistAndSync` (`App.tsx:153`) sets `lastSyncedAt` even if a newer mutation is already in flight or failed.
- **Proof:** Code inspection of `apps/mobile/src/data/mobileStore.ts:442`:
  `const next = [...list, { id: ..., payload }].slice(-40);`
- **Proposed Fix (Awaiting Approval):**
  - Remove `.slice(-40)` cap (or warn & block new writes when queue exceeds limit with an export option).
  - Return `{ ok: boolean; error?: string }` from `saveCachedMobileData` / `enqueueOfflineSyncMobile` and surface a warning banner on low storage.
  - Track a monotonic mutation counter / `inFlightId` in `App.tsx` so stale responses never overwrite `lastSyncedAt`.
- **Plain-language explanation:** Ensure offline edits are never silently discarded and alert the user immediately if the phone runs out of storage while saving.
- **Status:** Open — **Awaiting approval (Rule 4: storage/sync)**.

---

### [SEC-003] High — Local PIN Uses Non-Cryptographic 32-bit Hash & Business Data Is Unencrypted in AsyncStorage
- **Severity:** High
- **File & Line:** `apps/mobile/src/lib/mobileLogic.ts:203-212`, `apps/mobile/src/data/mobileStore.ts:207-212, 340, 357`
- **What is wrong:**
  1. `hashPinLocal` uses FNV-1a (32-bit non-cryptographic hash) with a static hardcoded salt. For a 4-digit PIN (10,000 combinations), the PIN is trivially recovered in milliseconds if SecureStore is inspected.
  2. Cached business records (receivables, payables, client/vendor lists, deal values, meeting notes) are stored as plaintext JSON in `AsyncStorage`.
- **Proof:** Code inspection of `mobileLogic.ts:203-212` and `mobileStore.ts:357`.
- **Proposed Fix (Awaiting Approval):**
  - Replace FNV-1a with per-device random salt + `expo-crypto` SHA-256 / PBKDF2-like stretching (and add lockout backoff after 5 failed attempts).
  - Keep sensitive financial snapshots strictly server-fetched or encrypted before persisting to disk (or exclude from iCloud backup if cached).
- **Plain-language explanation:** Strengthen the privacy PIN so it cannot be guessed offline, and protect sensitive company figures stored on the phone.
- **Status:** Open — **Awaiting approval (Rule 4: security/storage)**.

---

### [FIN-003] High — `round2()` Fails on Everyday IEEE-754 Midpoints & Negative Numbers
- **Severity:** High
- **File & Line:** `packages/shared/src/document-math.ts:4-8`
- **What is wrong:** `Math.round((num + Number.EPSILON) * 100) / 100` uses binary floating-point arithmetic. `Number.EPSILON` fails to push binary-underrepresented decimals past `.5`, and `Math.round` rounds negative midpoints toward `+∞` instead of half-away-from-zero.
- **Proof:** Proven by `scripts/document-math-audit.test.mjs` (`PROOF [FIN-003]`):
  - `round2(4.015)` → **`4.01`** (expected `4.02`)
  - `round2(16.025)` → **`16.02`** (expected `16.03`)
  - `round2(35.855)` → **`35.85`** (expected `35.86`)
  - `round2(10005.005)` → **`10005`** (expected `10005.01`)
  - `round2(-1.005)` → **`-1`** (expected `-1.01`)
- **Proposed Fix (Awaiting Approval):**
  Replace with decimal-string / BigInt integer-paise half-away-from-zero rounding (matching `groupDigits.ts`'s zero-float discipline), e.g., parse decimal string or scale exact rational digits before rounding.
- **Plain-language explanation:** Use exact integer paise (no decimals) for every rupee rounding step so invoices never drop a paisa on values like ₹4.015 or ₹35.855.
- **Status:** Open — **Proof test passing, awaiting approval (Rule 4: calculations)**.

---

### [FIN-002] High — Intra-State CGST+SGST Split Drifts by ₹0.01 vs Inter-State IGST
- **Severity:** High
- **File & Line:** `packages/shared/src/document-math.ts:161-166`
- **What is wrong:** Computing `cgstAmount` and `sgstAmount` independently by rounding `(lineTaxable * (gstPercent / 2)) / 100` double-rounds odd-paisa total tax upward compared to `igstAmount`.
- **Proof:** Proven by `scripts/document-math-audit.test.mjs` (`PROOF [FIN-002]`):
  For ₹1.00 @ 5% GST: `cgst_sgst` yields **₹0.06** tax (₹0.03 + ₹0.03), while `igst` yields **₹0.05** tax.
- **Question for Accountant / Owner (Rule 5):** Should GST be rounded to total tax first (`totalTaxPaise = round(taxable * gst%)`) with `cgst = floor(totalTax / 2)` and `sgst = totalTax - cgst` (or per-line Zoho Books convention matching GST portal), or rounded independently per half-rate?
- **Status:** Open — **Listed as accountant question + awaiting approval**.

---

### [FIN-001] High — `parseIstDate()` Silently Rolls Over Invalid Calendar Dates (Leap Year Bug)
- **Severity:** High
- **File & Line:** `packages/shared/src/document-math.ts:292-306`
- **What is wrong:** `Date.UTC(y, m - 1, d)` automatically overflows invalid days instead of returning `null`.
- **Proof:** Proven by `scripts/document-math-audit.test.mjs` (`PROOF [FIN-001]`):
  - `parseIstDate('29/02/2025')` (non-leap year!) → returns **`2025-03-01`** instead of `null`.
  - `parseIstDate('31/02/2026')` → returns **`2026-03-03`** instead of `null`.
- **Proposed Fix (Awaiting Approval):**
  ```diff
  const dt = new Date(Date.UTC(year, month - 1, day));
  + if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) return null;
  ```
- **Plain-language explanation:** Reject impossible invoice dates like Feb 29 on non-leap years instead of quietly turning them into March 1.
- **Status:** Open — **Proof test passing, awaiting approval (Rule 4: calculations/dates)**.

---

### [MOB-001] Medium — Mobile Fuel Trip Calculator Rounds Early & Loses ₹3.67 on Float Multiplication
- **Severity:** Medium
- **File & Line:** `apps/mobile/src/lib/mobileLogic.ts:182-187`
- **What is wrong:** `litresNeeded` is rounded to 1 decimal BEFORE multiplying by `dieselPriceInr`, and `33.3 * 95` evaluates to `3163.4999999999995` in JS float.
- **Proof:** Proven by `apps/mobile/src/lib/mobileLogic.test.ts` (`PROOF [MOB-001]`):
  `100 km / 3 km/L × ₹95` → exact **₹3,166.67**, current code outputs **₹3,163** (**₹3.67 drift**).
- **Proposed Fix (Awaiting Approval):** Compute `fuelCostInr` from unrounded `distance / mileage * price` (in paise), and round `litresNeeded` only for display.
- **Status:** Open — **Proof test passing, awaiting approval**.

---

### [FIN-004] Medium — `amountInWordsINR()` Silently Clamps Negative Amounts to "Zero Only"
- **Severity:** Medium
- **File & Line:** `packages/shared/src/document-math.ts:92`
- **What is wrong:** `Math.max(0, amount)` turns credit notes, refunds, or negative adjustments into `"Rupees Zero Only"`.
- **Proof:** Proven by `scripts/document-math-audit.test.mjs` (`PROOF [FIN-004]`): `amountInWordsINR(-500.25)` → `"Rupees Zero Only"`.
- **Question for Accountant (Rule 5):** Should credit notes render `"Minus Rupees ... Only"` or should negative inputs throw an error?
- **Status:** Open — **Listed as accountant question + awaiting approval**.

---

### [APP-001] High (Apple Review Blocker) — Missing `PrivacyInfo.xcprivacy` & Missing Privacy/Support URLs
- **Severity:** High
- **File & Line:** Repository-wide (confirmed absent via `find`), `apps/mobile/app.json`
- **What is wrong:** Apple requires a Privacy Manifest (`PrivacyInfo.xcprivacy`) declaring Required Reason APIs (e.g., `NSPrivacyAccessedAPICategoryUserDefaults` used by AsyncStorage, file timestamps, etc.). No Privacy Policy URL or Support URL is linked in `MoreSettingsScreen.tsx` or `app.json`.
- **Proof:** `find . -name 'PrivacyInfo.xcprivacy'` returned zero matches.
- **Status:** Open — Required before App Store submission.

---

### [APP-002] High (Apple Review Blocker — Guideline 5.1.1(v)) — No In-App Account Deletion Flow
- **Severity:** High
- **File & Line:** `apps/mobile/src/screens/MoreSettingsScreen.tsx`, `apps/web/src/app/screens/Settings.tsx`
- **What is wrong:** If user accounts/Google Sign-In are enabled for App Store reviewers, Guideline 5.1.1(v) mandates an in-app option to delete the account and associated server data (not just reset local sample data).
- **Status:** Open — Confirm whether mobile uses accounts at submission; add in-app deletion if yes.

---

### [APP-003] Medium (Apple Review / Live Activities) — `NSSupportsLiveActivities` Absent in Current `apps/mobile/app.json`
- **Severity:** Medium
- **File & Line:** `apps/mobile/app.json:20-23`
- **What is wrong:** `apps/mobile/ios-live-activity/` ships native ActivityKit Swift code, yet `app.json` currently lacks `NSSupportsLiveActivities: true` and `NSSupportsLiveActivitiesFrequentUpdates: true`.
- **Proof:** Direct read of `apps/mobile/app.json:20-23`.
- **Status:** Open — Add before creating a native EAS/Xcode build.

---

### [SEC-001] Medium — `sanitizeApiBaseUrl()` Defaults to Plaintext `http://`
- **Severity:** Medium
- **File & Line:** `apps/mobile/src/lib/mobileLogic.ts:192-197`
- **What is wrong:** Entering a bare host (`api.example.com`) prepends `http://` instead of `https://`, violating App Transport Security (ATS) HTTPS-only expectations in production builds.
- **Proof:** Proven by `apps/mobile/src/lib/mobileLogic.test.ts` (`PROOF [SEC-001]`).
- **Proposed Fix (Awaiting Approval):** Default non-private/non-localhost hosts to `https://` and allow `http://` only for `localhost` / RFC1918 LAN IPs in dev.
- **Status:** Open — **Awaiting approval**.

---

### [APP-004] Medium (Release Readiness / Guideline 2.1) — Default Hardcoded Sample Books & Missing Mobile Export/Backup
- **Severity:** Medium
- **File & Line:** `apps/mobile/src/data/mobileStore.ts:214-336`, `apps/mobile/src/screens/MoreSettingsScreen.tsx`
- **What is wrong:**
  1. Fresh installs display `DEFAULT_MOBILE_DATA` (`Karm Enterprises`, `Dilip Buildcon Ltd`, sample rupee totals) without a clear "Demo Mode / Sample Data" badge when offline — Apple reviewers may reject under Guideline 2.1 if they cannot distinguish demo vs real data.
  2. Mobile Settings has "Reset Sample Data" but no **Export JSON/CSV Backup & Restore** action on device (even though the server has `scripts/verify-backups.mjs`).
- **Status:** Open.

---

### [SYNC-001] Medium — Last-Write-Wins Snapshot Sync Overwrites Concurrent Web/Mobile Edits
- **Severity:** Medium
- **File & Line:** `apps/mobile/App.tsx:127-151`, `src/routes/business-os.ts:253`
- **What is wrong:** `persistAndSync` posts the entire `tasks` and `deals` array with no version number, timestamp cursor, or conflict merge. Editing on mobile offline and web online will silently overwrite one side.
- **Status:** Open — **Awaiting approval**.

---

## Phase 3: Apple App Review Guidelines Checklist

| Guideline / Area | Status | Notes |
| --- | --- | --- |
| 2.1 App Completeness | **Needs Work** | Provide dedicated reviewer demo credentials, live backend, and clearly label offline sample books (`APP-004`). |
| 5.1.1 Privacy Manifest (`PrivacyInfo.xcprivacy`) | **Missing** | Required before TestFlight / App Store archive (`APP-001`). |
| 5.1.1(v) Account Deletion | **Needs Work** | Required if app allows account creation/login (`APP-002`). |
| Public APIs & Swift Safety | **Pass (source review)** | Zero force-unwraps or private APIs found in `apps/mobile/ios-live-activity/*.swift`. |
| Deployment Target & iPad Sizes | **Not Verified** | `supportsTablet: true` set; iPad multitasking & iPhone 16 Pro/SE layouts untested in Xcode Simulator. |
| Permissions (`Info.plist`) | **Needs Work** | Add `NSSupportsLiveActivities` if shipping Dynamic Island; add `NSFaceIDUsageDescription` only if biometrics are compiled in. |
| Security (ATS / HTTPS / Keychain) | **Needs Work** | Fix `SEC-001`, `SEC-002`, `SEC-003`. |
| Accessibility (VoiceOver / Dark Mode / Dynamic Type) | **Partial Pass** | Good `accessibilityRole`/`accessibilityLabel` coverage (including new Haptics switches); Dynamic Type scaling and VoiceOver rotor not yet tested on physical iPhone. |
| Metadata & Screenshots | **Not Verified** | Confirm App Store Connect copy/screenshots match final shipped build (no unbuilt Face ID/WidgetKit claims). |

---

## Phase 5: Manual Accountant Verification Checklist (Sample Books)

Have your accountant verify these exact figures from `REFERENCE_DOCUMENTS` (`apps/proxy/src/document-system.test.mjs`) against Zoho Books / GST portal:
1. `INV-KE-270031`: Qty `4`, Taxable `₹55,038.00`, CGST `₹4,953.42`, SGST `₹4,953.42`, Total **`₹64,944.84`**.
2. `INV-KE-270032` & `KE-CM-QT260026`: Taxable `₹14,311.66`, Total **`₹16,887.76`**.
3. `KE-CM-QT260025B`: Qty `5`, Taxable `₹67,400.00`, CGST `₹6,066.00`, SGST `₹6,066.00`, Total **`₹79,532.00`**.
4. `KE-CM-QT-260054` (36,285 sq ft × ₹45 + 18% GST): Taxable `₹16,32,825.00`, CGST `₹1,46,954.25`, SGST `₹1,46,954.25`, Total **`₹19,26,733.50`**.
5. Amount-in-words check for `₹19,26,733.50`: *"Indian Rupee Nineteen Lakh Twenty-Six Thousand Seven Hundred Thirty-Three and Fifty Paise Only"*.
6. Odd-paisa test (`₹1.00` @ `5%` GST): decide intra-state CGST+SGST rounding rule (`₹0.06` vs `₹0.05`).
7. Credit note / negative amount test: decide display rule (`amountInWordsINR`).
8. Indian FY rollover: `2026-03-31 23:59:59 IST` → `31/03/2026`, `2026-04-01 00:00:00 IST` → `01/04/2026`.
9. Backup & Restore drill: export full Postgres/JSON snapshot, wipe test workspace, restore, and confirm document totals match paisa-for-paisa.

---

## Test Verification Summary

### Tested in This Session
- `apps/mobile/src/lib/hapticPrefs.test.ts` — **3/3 PASS** (defaults, master/channel toggle gating, intensity role mapping).
- `apps/mobile/src/lib/mobileLogic.test.ts` — **9/9 PASS** (including empty/zero/crore invariants + `MOB-001` & `SEC-001` proof tests).
- `scripts/document-math-audit.test.mjs` — **8/8 PASS** (250 randomized property-based invoices, zero/exempt/crore, IST FY boundary, leap year, string-slicing formatters + `FIN-001`–`FIN-004` proof tests).
- `npm --prefix apps/mobile run typecheck` — **PASS** (`tsc --noEmit`).
- `lint_applet` & `compile_applet` — see final run below.

### NOT Tested (Honest Limitations in Linux Container)
- Physical iPhone 16 Pro Taptic Engine feel (`Light`/`Medium`/`Heavy` haptic motors & Settings switches).
- Xcode Swift compilation, signing, TestFlight archive, Dynamic Island / Apple Music coexistence, and `PrivacyInfo.xcprivacy` validation.
- XCUITest / Detox end-to-end flows (crash mid-save, low storage simulation, killed-process sync recovery).
- Code coverage percentage report (no Istanbul/c8 config installed yet in workspace).
- Live Zoho Books OAuth token refresh, webhooks, and concurrent multi-device Postgres writes.
- VoiceOver / Dynamic Type XL rendering on physical iOS and iPad split-screen sizes.

### Remaining Risks & Go / No-Go Recommendation
- **Recommendation: NO-GO for App Store submission right now.**
- **Must resolve before submission:** `SEC-002` (server auth on `/api/business-os`), `DATA-001` (offline queue truncation + silent storage catch), `SEC-003` (strong PIN hashing + encryption strategy), `FIN-001`/`FIN-002`/`FIN-003` (calendar rollover & exact integer-paise rounding), `APP-001` (`PrivacyInfo.xcprivacy` + Privacy Policy URL), `APP-002` (account deletion if accounts exist), and physical TestFlight QA with your accountant.
