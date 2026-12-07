# ṚTA by KARM — Expo Go Companion for iPhone 16 Pro

A standalone, Expo Go–compatible mobile companion built with **Expo SDK 58**, React Native, TypeScript, Safe Area / Dynamic Island insets, Haptics, Dark/Light system themes, native SVG BI charts, and offline AsyncStorage caching.

## Run on iPhone 16 Pro via Expo Go

1. Install the backend dependencies from the repository root:
   ```bash
   npm install
   ```
2. Install the mobile dependencies into their own workspace tree (the monorepo also contains a React 18 web app):
   ```bash
   npm --prefix apps/mobile install --workspaces=false --package-lock=false
   ```
3. Keep the computer and iPhone on the same Wi-Fi network. Start the KARM backend from the repository root:
   ```bash
   npm run dev
   ```
   For phone access, the backend must bind to the computer's LAN interface (`HOST=0.0.0.0` in the ignored root `.env`). Allow the development port through the computer firewall only on the private network.
4. In a second terminal, start Expo using LAN mode:
   ```bash
   cd apps/mobile && npm start -- --lan
   ```
5. Install **Expo Go** from the App Store, then scan the terminal QR code with the Camera or Expo Go app.
6. In **More → Backend Server URL**, enter `http://<computer-lan-ip>:3000` (not `localhost`; on the iPhone, `localhost` means the phone itself), save it, and tap **Test Live Connection & Readiness**.

This local setup uses Expo Go and your own computer, so there is no Expo hosting charge. The computer must remain on and both devices must stay on the same network. The mobile companion currently starts with local sample data and syncs its Business OS workspace; its screens do not yet read Zoho Books accounting records directly. To use live Zoho APIs, the backend must also have valid server-side Zoho OAuth settings and owner authentication configured in the ignored root `.env`. Never put Zoho credentials in the mobile app or a public Expo variable.

## Expo Go Compatibility & Boundaries

- **Zero custom native modules**: Uses only libraries bundled inside Expo Go (`expo-haptics`, `expo-secure-store`, `expo-status-bar`, `react-native-safe-area-context`, `react-native-screens`, `react-native-svg`, `@react-native-async-storage/async-storage`, `@expo/vector-icons`).
- **Platform limitations handled cleanly**:
  - Remote APNs push notifications and native WidgetKit Live Activities require an EAS Development Build; Expo Go uses in-app notification badges and a Dynamic Island Safe Area header instead.
  - Silent OS background fetch is replaced with foreground `AppState` auto-sync plus an `AsyncStorage` offline mutation replay queue.
