# Native iOS Wrapper Build Status

**Status:** `SKIPPED(no Mac)`  
**Host OS Detected (`uname -s`):** `Linux`  
**Date:** 2026-12-09  

No Mac with Xcode was available, so the native wrapper was not built. The PWA is the product.

## What Ships Instead

- **ṚTA by KARM** is delivered as a complete iPhone-ready Progressive Web App (`apps/web/public/manifest.json`, `apps/web/index.html`, Workbox service worker, safe-area layout, `InstallCoach`, and `/INSTALL_ON_IPHONE.md`).
- If a macOS workstation with Xcode and an Apple Developer account is available later, a thin `WKWebView` / Capacitor wrapper can point at the deployed HTTPS PWA origin without changing any accounting, proxy, or UI code.

## Summary

- **Total:** 1
- **Passed:** 0
- **Failed:** 0
- **Not Run / Skipped:** 1 (`SKIPPED(no Mac)`)
