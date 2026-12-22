# ṚTA by KARM

## Web app and Expo

- The production web app caches its shell, fonts, and launch artwork after a successful online load. Live sign-in and API data still need a connection. Pending edits can defer an app update; the update prompt does not save edits for you.
- On iPhone, use Safari’s **Add to Home Screen** to install the web app. Local notification permission and delivery depend on the device and browser; this upgrade does not add remote push.
- LiveStatus is an in-app indicator. The separate Flux capsule opens Flux details. Neither overlays iOS system UI; Live Activities and Dynamic Island integration require native work in a standalone build and are not supported in Expo Go.
