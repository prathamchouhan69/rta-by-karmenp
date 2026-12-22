# Flux Dynamic Island Live Activity — iPhone 16 Pro Setup

## Honest iOS Platform Rules (Important)

1. **Why this needs a native iOS build:** Safari PWA and **Expo Go** cannot render inside the real hardware Dynamic Island outside the app. Only a compiled iOS app with a **WidgetKit + ActivityKit** extension signed with an Apple Developer account can display there.
2. **How Apple Music + Flux work together:** iOS owns the Dynamic Island layout. **No third-party app can replace or draw inside Apple Music's own Live Activity.** When both Apple Music and Flux run Live Activities at the same time:
   - iOS places **one** in the wide pill and the **other** in the detached `minimal` circle.
   - Inside **Flux's own Live Activity** (`FluxLiveActivityWidget.swift`):
     - **Left (`compactLeading`)**: Flux glowing orb badge (same visual slot as Music's badge).
     - **Right (`compactTrailing`)**: Animated 4-bar **live scanning waveform** (opposite side of Flux).
     - **Minimal (`minimal`)**: Compact Flux orb so Flux stays visible when sharing the Island with Apple Music.
     - **Long-press (`expanded`)**: Shows **exact scan target**, plain-English detail, progress bar (`checked / total`), ladder label (`L0 Normal`), alert count, and deep-link tap (`rta-karm://flux`).

## Files Included

- `FluxScanAttributes.swift` — shared ActivityKit model (add to **both** app target and Widget Extension target).
- `FluxLiveActivityWidget.swift` — SwiftUI Dynamic Island + Lock Screen banner UI (add to Widget Extension target).
- `FluxLiveActivityBridge.swift` & `FluxLiveActivityBridge.m` — React Native bridge calling `Activity<FluxScanAttributes>` (add to main app target).
- `../src/lib/fluxLiveActivity.ts` — TypeScript wrapper (`updateFluxDynamicIsland`, `endFluxDynamicIsland`).
- `../app.json` — already updated with `NSSupportsLiveActivities = true` and `NSSupportsLiveActivitiesFrequentUpdates = true`.

## Build on macOS (Xcode) for Your iPhone 16 Pro

1. Run `cd apps/mobile && npx expo prebuild --platform ios`.
2. Open `ios/*.xcworkspace` in **Xcode 16+**.
3. **File → New → Target → Widget Extension** → name it `FluxLiveActivity` (check *Include Live Activity*, uncheck *Include Configuration App Intent*).
4. Add:
   - `FluxScanAttributes.swift` to **both** the main app target and `FluxLiveActivity`.
   - `FluxLiveActivityWidget.swift` to `FluxLiveActivity` (register `FluxLiveActivityWidget()` inside its `@main struct WidgetBundle`).
   - `FluxLiveActivityBridge.swift` and `FluxLiveActivityBridge.m` to the main app target.
5. In **Signing & Capabilities**, select your Apple Developer Team for both targets and confirm **Supports Live Activities = YES** in the main app's `Info.plist`.
6. Plug in your **iPhone 16 Pro** and press **Run (⌘R)**. Long-press the Dynamic Island while scanning is active to view the live scan breakdown.

## Not Verified Here

This workspace runs in a Linux container without macOS, Xcode, or a physical iPhone 16 Pro, so Swift compilation, WidgetKit signing, Apple Music side-by-side layout, and long-press hardware gestures have **not** been compiled or tested on device here.
