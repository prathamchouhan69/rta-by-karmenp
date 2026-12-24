# ṚTA by KARM — Worldwide Access Guide (Any Network · Any Country)

Your backend uses a configurable **public HTTPS** URL (`EXPO_PUBLIC_API_URL`, e.g. your Render Free web service URL `https://<your-service>.onrender.com`), so you do **not** need to be on the same Wi-Fi to use ṚTA by KARM.

## Option 1 — Instant, No Laptop Needed (iPhone PWA)
1. Deploy your Render Free web service using `render.yaml` and `Dockerfile.production`.
2. Open your public HTTPS URL in **Safari** on your iPhone 16 Pro (works on 5G, 4G, roaming, or any Wi-Fi).
3. Tap **Share → Add to Home Screen** to install **ṚTA by KARM** full-screen (internal tasks/notes offline support only — no offline Zoho writes or cached financial data).

## Option 2 — Expo Go From Anywhere (Any Network)
1. Install **Expo Go** from the Apple App Store on your iPhone 16 Pro.
2. On your computer (Node.js installed):
   ```bash
   npm --prefix apps/mobile install --workspaces=false --package-lock=false
   EXPO_PUBLIC_API_URL=https://<your-service>.onrender.com npm --prefix apps/mobile run tunnel
   ```
   `--tunnel` works across **any** network (5G/4G/different Wi-Fi/country) — you do **not** need to be on the same Wi-Fi.
3. Scan the QR code with your iPhone Camera app.
4. Inside **More → Server**, enter your public HTTPS backend URL — **never** use `localhost` or a LAN IP when away from your home Wi-Fi.
5. Tap **Save Server URL** → **Test Live Connection**.

## Option 3 — Permanent Standalone iPhone App (No Laptop Running + Real Dynamic Island)
1. On your computer, install EAS CLI and log in:
   ```bash
   npm install -g eas-cli && eas login
   cd apps/mobile && eas build --platform ios --profile preview
   ```
2. Install the resulting build via **TestFlight / internal link** (Apple Developer account required).
3. For the **hardware Dynamic Island / Live Activity**, follow `apps/mobile/ios-live-activity/README_IPHONE_16_PRO.md`.

## Notes
- **Offline safety:** If you lose signal completely (e.g. flight or basement), edits stay queued locally and auto-sync when connectivity returns.
- **Secrets:** Always configure Zoho Books, `RTA_VAULT_MASTER_KEY`, and AI API keys only in **AI Studio → Settings → Secrets** — never on the phone.
- **Single-line live header:** Inside Expo Go, **Flux** (tap or long-press to inspect live scan state), the single **LiveStatus** pill (`/v1/events/poll`), notifications badge, and optional PIN lock sit cleanly in the Dynamic Island safe area.
