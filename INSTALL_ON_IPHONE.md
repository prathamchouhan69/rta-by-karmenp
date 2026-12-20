# Install ṚTA by KARM on iPhone

Follow these steps in **Safari on iPhone** (iOS 17+ recommended) to install **ṚTA by KARM** as a full-screen Home Screen app.

> **Important:** Apple requires using **Safari** (not Chrome or an in-app browser) to add a Progressive Web App to the iPhone Home Screen.

## Step-by-Step Installation

1. **Open Safari** on your iPhone and navigate to your **ṚTA by KARM** HTTPS URL.
2. **Wait for the page to finish loading** so the manifest and startup icons register.
3. **Tap the Share button** (the square with an upward arrow) in Safari's bottom toolbar.
4. Scroll down the Share sheet and tap **Add to Home Screen**.
5. Confirm the name reads **ṚTA by KARM** and tap **Add** in the top-right corner.
6. Return to your iPhone Home Screen and tap the **ṚTA by KARM** icon to open in full-screen standalone mode (`/today?source=pwa`).

## What Works on iPhone PWA

- **Full-screen standalone view** with safe-area padding for the Dynamic Island / notch and Home Indicator (`100dvh`, `env(safe-area-inset-*)`).
- **Offline draft queue (`rta_zoho_offline_v1`)**: Drafts saved without signal are stored safely in IndexedDB as *"Waiting for Zoho"* and sent FIFO once connectivity returns. Totals are always calculated by Zoho Books — never on the phone.
- **Native Zoho PDF viewing**: Invoices, quotations, and challans render locally via `pdf.js` with **Download** and iOS **Share** sheet support.
- **Calm mode & battery friendliness**: Respects iOS **Reduce Motion** automatically; you can also toggle **Calm static mode** in Settings or Motion Lab.
- **Safe updates**: When a new version is deployed, **ṚTA by KARM** shows a *"New version ready — refresh"* toast instead of reloading while you are filling a form.

## Honest Platform Caveats (PWA vs Native iOS App)

- **Face ID / Touch ID lock:** Safari PWAs cannot call Apple's native `LocalAuthentication` framework directly. The built-in `/lock` screen provides a local privacy PIN screen; hardware biometric sign-in requires configuring WebAuthn Passkeys on your HTTPS origin or building a native iOS wrapper on a Mac with Xcode.
- **Background sync:** iOS Safari suspends background service workers when the app is closed. Re-open **ṚTA by KARM** when back in coverage and tap **Send queued drafts** if needed.
- **Haptics:** iOS Safari does not expose `navigator.vibrate`; visual spring feedback is used instead.

## Verify Your iPhone Setup

After launching from the Home Screen icon, open **Self-Test** (`/selftest`) from the menu to confirm standalone mode, safe-area insets, IndexedDB storage, WebGL2/fallback status, and Zoho proxy reachability. Tap **Share results** to copy or send the diagnostic summary.

## Run on iPhone 16 Pro with Expo Go

This repository also includes a full **Expo SDK 58** native companion in `apps/mobile/` synced 1:1 with the **Signal**, **Studio (Lavender)**, and **Classic (Gold)** themes.

1. Install **Expo Go** from the App Store on your iPhone 16 Pro.
2. On your computer, install mobile packages and start Expo:
   ```bash
   npm --prefix apps/mobile install --workspaces=false --package-lock=false
   npm --prefix apps/mobile run tunnel
   ```
3. Scan the QR code with the iPhone Camera app to launch **ṚTA by KARM** inside Expo Go.
4. In the app, go to **More → Server** and tap **Shared HTTPS** (or enter your LAN IP) → **Test Live Connection**.

