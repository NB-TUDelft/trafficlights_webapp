---
summary: >-
  `2026-12-07`: recreated the platform-aware PWA install guide modeled on
  `https://www.wikivaults.com/` in `trafficlights_webapp`: early `beforeinstallprompt` /
  `appinstalled` and standalone display store (`web/src/lib/pwaInstall.ts`), dark-themed
  `InstallGuideDialog` (`web/src/components/InstallGuideDialog.tsx`, `web/src/install.css`) with
  4 auto-detected device tabs (Apple iOS, Android, Mac Safari, Desktop), one-tap native install
  button on Android and prompt-ready Desktop with fallback hint, 3 numbered steps per platform,
  Escape/outside dismissal and focus restoration, dashed `InstallBanner` on `HomePage`, and
  `Install App` footer link across all pages (hidden when standalone/installed, keeping the
  unified 117.2 px header untouched). Added 20 Vitest tests (122 passed) and verified live in
  headless Brave.
---

# Platform-aware PWA install guide (`2026-12-07`)

`2026-12-07`. Following mobile PWA installability (`100-mobile-pwa-installability.md`), the
maintainer asked to analyze the App Install guide on `https://www.wikivaults.com/` and recreate it
in both `services_zamkorus` and `trafficlights_webapp`.

## Changes

- **Store & platform detection (`web/src/lib/pwaInstall.ts`):**
  - Captures `beforeinstallprompt`, `appinstalled`, and `(display-mode: standalone)` changes early
    at startup (`web/src/main.tsx`).
  - Auto-detects Apple iOS (including touch-capable iPadOS Safari), Android, Mac Safari, and
    Desktop, and handles `ArrowLeft`/`ArrowRight`/`Home`/`End` keyboard tab navigation.
- **UI & entry points (`web/src/components/InstallGuide.tsx`,
  `web/src/components/InstallGuideDialog.tsx`, `web/src/install.css`):**
  - `InstallGuideProvider` wraps `AppRoutes` in `web/src/App.tsx` so any route can open the dialog
    and receive install status toasts.
  - Dashed `InstallBanner` renders below active sessions on `HomePage`, and an inline `Install App`
    button sits in `Footer` across `/`, `/new`, and `/s/:id`; both hide automatically when running
    in standalone mode or after `appinstalled`.
  - Modal dialog matches the dark `#030712` / `#10182b` palette, reuses `attachOutsideDismiss`
    from `TableColorMenu.tsx`, restores focus on close, and leaves `web/src/header.css` untouched.
- **Tests:**
  - Added `web/tests/pwa-install.test.ts` (13 tests) and `web/tests/install-guide.test.tsx` (7
    tests).

## Verification

- `scripts/kb.sh check`: passed.
- `nub --cwd web run lint:strict`, `ci`, `test` (18 files, 122/122 passed), `build`: all passed.
- `cargo fmt --all --check`, `cargo clippy --locked --workspace --all-targets -- -D warnings`,
  `cargo test --locked --workspace` (156/156 passed, 0 failed): all passed.
- Live headless Brave CDP verification against `target/debug/trafficlights-webapp`: confirmed
  117.2 px unified header height preserved on `/` and `/new`, banner + footer entry points,
  native `beforeinstallprompt` CTA on Desktop, tab switching across platforms, Escape dismissal,
  mobile and desktop visual screenshots inspected, and 0 console errors.
- **Known gap:** `scripts/build-wasm.sh` was not re-run because neither `crates/proto` nor
  `crates/wasm` changed (and host `wasm-bindgen` CLI is `0.2.130` vs. pinned `=0.2.129`).
