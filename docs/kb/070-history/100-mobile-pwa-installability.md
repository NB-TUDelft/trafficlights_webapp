---
summary: >-
  `2026-12-06`: made `trafficlights_webapp` installable as a PWA on Android and iOS (matching the
  same fix landed in `services_zamkorus`). Generated raster PNG icons from the cartoon
  traffic-light `web/public/icon.svg` (`192x192`, `512x512`, `512x512` opaque maskable inside the
  80% safe circle, and `180x180` opaque `apple-touch-icon.png`), added explicit `width`/`height`
  to `icon.svg`, updated `manifest.webmanifest` (`id`, `scope`, PNG icons) and `web/index.html`
  (mobile/iOS meta and icon tags), added `Cache-Control` headers in `crates/server/src/lib.rs`,
  added Rust + Vitest coverage, and verified live via headless Brave CDP.
---

# Mobile PWA installability (`2026-12-06`)

`2026-12-06`. Applied the same mobile PWA installability fix diagnosed and shipped in
`services_zamkorus` so `trafficlights_webapp` installs cleanly on desktop Chrome/Brave, Android
Chrome/Brave (WebAPK / standalone app), and iOS Safari (Share -> Add to Home Screen).

## Changes

- **Icons (`web/public/`):**
  - Added explicit `width="128" height="128"` to `web/public/icon.svg` (keeping the cartoon
    traffic-light artwork unchanged).
  - Rendered vector-sharp PNG icons from `icon.svg` (`rsvg-convert`) on the app's dark `#030712`
    palette so the bright sky-blue radio waves and traffic-light faces pop on both light and dark
    launchers:
    - `web/public/icon-192.png` (`192x192` RGBA, `purpose: "any"`)
    - `web/public/icon-512.png` (`512x512` RGBA, `purpose: "any"`)
    - `web/public/icon-maskable-512.png` (`512x512` opaque RGB, `purpose: "maskable"`, artwork
      scaled inside Android's 80% safe circle)
    - `web/public/apple-touch-icon.png` (`180x180` opaque RGB for iOS's squircle mask)
- **Manifest and HTML head:**
  - Updated `web/public/manifest.webmanifest` with explicit `"id": "/"`, `"scope": "/"`, and the
    three raster PNG entries (removing the SVG `sizes: "any"` entry that Chromium parsed as `0x0`
    and Android rejected or degraded to a shortcut).
  - Updated `web/index.html` with `mobile-web-app-capable`, `apple-mobile-web-app-capable`,
    `apple-mobile-web-app-status-bar-style="black"` (matching the dark-only UI),
    `apple-mobile-web-app-title="Traffic Lights"`, PNG favicon fallback (`192x192`), and
    `apple-touch-icon` (`180x180`), keeping pinch-zoom accessible and leaving `</head>` intact for
    `CUSTOM_SCRIPT_SRC` injection.
- **Static caching (`crates/server/src/lib.rs`):**
  - Added `Cache-Control` headers on embedded static assets (`no-cache` for `index.html` and
    `manifest.webmanifest`, `public, max-age=31536000, immutable` for hashed `assets/*`,
    `public, max-age=3600` for icons) and `no-cache` on missing-asset `404` responses.
- **Tests:**
  - Added `web_assets_get_appropriate_cache_control` in `crates/server/src/lib.rs`.
  - Added `pwa_manifest_icons_and_cache_headers_are_served` in `crates/server/tests/smoke.rs`.
  - Added `web/tests/pwa-assets.test.ts` (3 tests verifying manifest fields, PNG signatures/IHDR
    dimensions, opaque RGB maskable/Apple icons, sized SVG, and HTML head tags).

## Verification

- `scripts/kb.sh check`: passed.
- `nub --cwd web run ci`, `lint:strict`, `test` (16 files, 102/102 passed), `build`: all passed.
- `cargo fmt --all --check`, `cargo clippy --locked --workspace --all-targets -- -D warnings`,
  `cargo test --locked --workspace` (156/156 passed, 0 failed): all passed.
- Live headless Brave CDP check against `target/debug/trafficlights-webapp`:
  `manifestErrors: []`, `installabilityErrors: []`, all three PNG icons parsed at exact pixel
  dimensions, `beforeinstallprompt` fired, and 0 console errors/warnings.
- **Known gap:** `scripts/build-wasm.sh` could not run on this machine because the host's
  `wasm-bindgen` CLI is `0.2.130` while `Cargo.toml` and `Dockerfile` pin `=0.2.129`. Neither
  `crates/proto` nor `crates/wasm` changed, and the existing `web/src/wasm/` bundle built with
  `0.2.129` was used unchanged.
