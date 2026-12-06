# Phuck QR: Technical Manual

How it's built and why. For whoever changes it next.

## 1. What it is
A QR code factory that runs entirely on your machine, as one self-contained HTML file (`PhuckQR.html`) and a thin Mac wrapper. Every code is decoded back out of the finished image before export is allowed ("scan-verified"). Version 1.5.0, MIT.

## 2. Built with
Plain JavaScript, no framework, no runtime dependencies. `build.js` assembles `src/` plus embedded fonts and branding into the single `PhuckQR.html`. The Mac wrapper is Swift (`macos/`) hosting the page in a WKWebView. Tests use Playwright and Chromium.

## 3. Files
```
src/index.html, app.css        the page
src/js/                        core, model, payloads (every content type), render, painters, geometry,
                               looks, compose, decode, verification, exports, batch, relay, wiring
build.js                       builds PhuckQR.html
tests/verify.js, exports.js, behaviour.js
macos/                         PhuckQRApp, main, CnFWebKit, CnFLibraries, Info.plist, build/dmg/zip scripts
vendor/  fonts/  assets/       third-party pieces and branding
```

## 4. Rules and decisions
- **One file, offline.** No account, upload, network call, watermark or expiry. It must work on a plane.
- **A code that does not scan cannot be exported.** The verification probe (decode, small-and-blurry probe, contrast of at least 4:1) gates every export. "Fix it for me" changes as little as possible and re-checks after each step; black on white is the last resort.
- **Every quick look must scan clean** and is in the test suite.
- **Relay is bring-your-own.** It only generates a small redirect page for you to host; the app never contacts anything (`relay.js`).
- **Native wrapper keeps no web leftovers.** `CnFWebKit` uses an ephemeral session so cookies and caches never land in `~/Library`; app data goes to `CnF-Libraries-Installs` (`CnFLibraries.swift`).

## 5. Who can reach it
- **No network calls from the app code.** The only web links are the credit link and placeholder text; clicking an http(s) link opens it in the default browser, not in the app (`PhuckQRApp.swift`).
- **No server, no secrets.**
- **Files:** reads what you open (`.phuckqr`), writes exports where you choose.

## 6. Testing
`tests/verify.js` (134 checks in Chromium, passing), `tests/exports.js` (every export format generated and inspected), `tests/behaviour.js`. Run with Playwright installed.

## 7. Known loose ends
1.5.0 is built, Developer ID signed, notarized and stapled (`dist/`, Nov 24 2026). Still open: one manual click-through of the wrapper's menus, pickers, clipboard and `.phuckqr` opening, plus the QA lists in `OPEN-ISSUES.md`. A public repo exists (`CnF-Sym/Phuck_QR`).

(Written Nov 27 2026 from the source and the existing README / OPEN-ISSUES. The user-facing steps are in `README.md`. Release blockers are tracked in `OPEN-ISSUES.md`.)

> **Live facts** (where it runs, whether it's signed, network use, where its keys live): see GYST's program register (GYST → Settings → Storage → Open program register). It is generated from the Mac, so it stays current. This manual keeps the *why*.

## Where things live (standard: GYST/Docs/Program Standards.md)

**Outside CnF-Libraries-Installs:** nothing it keeps. It holds no keys or secrets. On quit it removes what macOS drops in `~/Library` under its bundle ID (`CnFLibraries.removeSystemLeftovers`); macOS may recreate a tiny empty preferences file, which never grows.
