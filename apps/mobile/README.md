# ṚTA by KARM — Expo Go Companion for iPhone 16 Pro

A standalone, 100% Expo Go–compatible mobile companion built with **Expo SDK 52**, React Native, TypeScript, Apple Human Interface Guidelines, Safe Area / Dynamic Island insets, Haptics, Dark/Light system themes, native SVG BI charts, and offline AsyncStorage caching.

## Run on iPhone 16 Pro via Expo Go

1. Install dependencies inside `apps/mobile`:
   ```bash
   cd apps/mobile && npm install
   ```
2. Start Expo dev server:
   ```bash
   npx expo start
   # or if your iPhone is on a different network:
   npx expo start --tunnel
   ```
3. Open the **Camera** or **Expo Go** app on your iPhone 16 Pro and scan the QR code.
4. Open the **More** tab inside the app and set **Backend Server URL** to your running `karm-os` server URL (e.g. `http://<your-lan-ip>:3000` or your hosted preview URL).

## Expo Go Compatibility & Boundaries

- **Zero custom native modules**: Uses only libraries bundled inside Expo Go (`expo-haptics`, `expo-secure-store`, `expo-status-bar`, `react-native-safe-area-context`, `react-native-screens`, `react-native-svg`, `@react-native-async-storage/async-storage`, `@expo/vector-icons`).
- **Platform limitations handled cleanly**:
  - Remote APNs push notifications and native WidgetKit Live Activities require an EAS Development Build; Expo Go uses in-app notification badges and a Dynamic Island Safe Area header instead.
  - Silent OS background fetch is replaced with foreground `AppState` auto-sync plus an `AsyncStorage` offline mutation replay queue.
