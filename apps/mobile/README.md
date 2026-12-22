# ṚTA by KARM — Expo Go App for iPhone 16 Pro

A complete **Expo SDK 58** companion built for **iPhone 16 Pro** via **Expo Go**, featuring:

- **Exact Web App Themes & Colors**: Live instant switching between **Signal** (dark `#050508` + cyan `#38E8FF` + violet `#A78BFA`), **Studio** (light lavender `#EEE8F5` + teal `#0E7490` + indigo `#5D3AFF`), **Classic** (obsidian `#0A0906` + gold `#E0B45C`), and **System** auto-switching.
- **Today (Command Deck)**: Weighted pipeline KPIs, 90-day multi-scenario revenue forecast SVG chart, attainment rings, **interactive Today’s Plan checklist** (add, toggle, delete), pipeline funnel bars, and risk radar.
- **Flux AI Command Hub**: Grounded Executive Q&A, **GSTIN Lookup**, **Fuel & Trip Margin Calculator**, **MSME Schemes**, **Daily Briefing**, and **Tamper-Evident Audit Trail** (wired to `/flux/v1/*` with offline fallbacks).
- **Pipeline & Money**: Live deal search, stage filter chips, **New Deal** bottom sheet, Advance / Lost / Reopen actions, plus **Cash Balance, Monthly Billings SVG Chart, and Receivables Aging**.
- **Meetings Studio**: Extract decisions, risks, actions, and a shareable follow-up email draft (via the native iOS Share sheet), approve straight into Today’s Plan, and browse saved meeting history.
- **More / Settings**: One-tap **Shared HTTPS**, **Dev HTTPS**, and **LAN IP** backend presets, **Read-Only Zoho & AI Keys Status** (only 4 Zoho codes required + optional AI agent keys; zero secret values or inputs on phone), **4-digit Local Privacy PIN Lock** (`expo-secure-store`), Operations snapshot (Clients, Vendors, Fleet, Materials), and offline mutation sync queue.

## Run on iPhone 16 Pro via Expo Go

1. Install **Expo Go** from the Apple App Store on your iPhone 16 Pro.
2. On your computer (Mac/Windows/Linux with Node.js), open the project folder and install mobile dependencies:
   ```bash
   npm --prefix apps/mobile install --workspaces=false --package-lock=false
   ```
3. Start Expo Go dev server:
   - **Same Wi-Fi**: `npm --prefix apps/mobile start -- --lan`
   - **Different network / 5G**: `npm --prefix apps/mobile run tunnel`
4. Open your iPhone **Camera** app and scan the QR code printed in the terminal to launch **ṚTA by KARM** inside Expo Go.
5. Open **More → Server** inside the app:
   - Choose **Shared HTTPS** (`https://ais-pre-pbtcbrxf6qbywogbbjlgei-821355262312.asia-east1.run.app`) or **Dev HTTPS** (`https://ais-dev-pbtcbrxf6qbywogbbjlgei-821355262312.asia-east1.run.app`) to connect over Wi-Fi or 5G with zero LAN setup, **or** enter `http://<your-computer-lan-ip>:3000` if running the backend locally.
   - Tap **Save Server URL** → **Test Live Connection**.
6. Once connected, the single-line top header displays **Flux** (tap or long-press to see what Flux is scanning), the single **LiveStatus** pill (`LIVE`/`SYNCING`/`PAUSED`/`OFFLINE` polling `/v1/events/poll`), attention badge, and optional PIN lock.

## Honest Expo Go Boundaries

- **Zero custom native modules**: Uses only libraries bundled in Expo Go SDK 58 (`expo-haptics`, `expo-secure-store`, `expo-status-bar`, `react-native-safe-area-context`, `react-native-screens`, `react-native-svg`, `@react-native-async-storage/async-storage`, `@expo/vector-icons`).
- **Face ID / APNs Push / Hardware Dynamic Island**: Require a native Xcode/EAS Development Build (`apps/mobile/ios-live-activity/`). Expo Go uses a local `expo-secure-store` 4-digit PIN lock, in-app single-line live header, Dynamic Island safe-area spacing, and foreground `AppState` auto-sync.
- **Secrets**: Never enter Zoho or AI API keys inside the mobile app — configure them only in **AI Studio → Settings → Secrets** or your server `.env`.
