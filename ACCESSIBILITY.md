# Accessibility Compliance Checklist (WCAG 2.1 AA / Apple HIG)

- **Skip Navigation & Landmarks**: `Shell.tsx` renders a keyboard-focusable `<a href="#main-content" class="skip-link">Skip to main content</a>`, semantic `<aside>`, `<header>`, `<nav>`, and `<main id="main-content">` regions.
- **Keyboard & Focus Management**:
  - Command Palette (`Cmd/Ctrl+K`) supports Arrow Up/Down, Enter, and Escape dismissal with visible active selection rings.
  - All modals (`Modal`, `ConfirmActionModal`, `PWAInstallButton` guide modal, `GlobalQuickAction`) trap overlay click / Escape dismissal and declare `role="dialog"` and `aria-modal="true"`.
- **Touch Targets & Mobile Safe Areas**:
  - Interactive inputs and primary actions maintain `min-height: 44px` (`k-input`, `k-select`, touch controls) and bottom navigation uses `env(safe-area-inset-bottom)` with `viewport-fit=cover`.
- **Reduced Motion & Status Announcements**:
  - Supports `@media (prefers-reduced-motion: reduce)` and user-toggled `reducedMotion` mode in Settings.
  - Live network status (`OfflineIndicator`) and splash screens expose `role="status"` and `aria-live="polite"`.
