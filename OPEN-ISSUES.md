# Phuck QR — Open Issues

Updated: 2026-12-06 (v1.5.0)

This file tracks the remaining work required before Phuck QR is ready for public distribution.

## Blocking release issues

- [x] Build the 1.5.0 native wrapper on the MacBook. `dist/PhuckQR.app` (Nov 24) is 1.5.0, carries the new wrapper code and bundles the current `src/js`.
- [ ] Click through the 1.5.0 wrapper once: Edit/Window menus, file pickers, Copy image / Copy payload, double-clicking a `.phuckqr` file.

- [x] Install/select a matching Apple Swift/Xcode toolchain so the native wrapper compiles reliably.
- [x] Install Playwright and run `tests/verify.js` successfully.
- [x] Run `tests/exports.js` successfully and inspect all generated files.
- [x] Dec 6, 2026: rebuilt `PhuckQR.html` from `src/` (identical to the committed file) and re-ran all three suites in Chrome: verify 62/62, behaviour 62/62, exports 10/10.
- [x] Build and verify the final app as arm64-only (the build script rejects x86_64).
- [x] Sign the app with a Developer ID Application certificate.
- [x] Notarize with `notarytool` (release.command, zip route).
- [x] Staple the notarization ticket (the app in `dist/` carries it).
- [ ] Run `spctl --assess` against the final DMG/app.
- [x] Publish a SHA-256 checksum beside the final zip (`dist/PhuckQR.zip.sha256` matches the zip).

## Build and packaging

- [x] Portable HTML rebuild embeds fonts and branding assets.
- [x] Native bundle display name is `Phuck QR`.
- [x] Native bundle has the Utilities category.
- [x] Build script recreates a clean app bundle.
- [x] Build script checks for arm64 output and rejects x86_64 code.
- [x] Release DMG mode requires `CODESIGN_IDENTITY`.
- [ ] Decide whether the native binary should move fully to Swift Package Manager for consistency with Phuck Duplicates and Phuck Shrink.
- [ ] Add an explicit release-mode check that the notarization profile is present.
- [ ] Ensure final release filenames consistently use `Phuck QR` in user-facing documentation while keeping machine-safe filenames where necessary.
- [x] Keep generated `dist/`, screenshots, and test output out of the public source repository unless intentionally published (`.gitignore`).

## Browser and functional QA

- [ ] Verify all payload types: link, text, Wi-Fi, contact card, email, SMS, phone, WhatsApp, place, and calendar event.
- [ ] Verify styled QR output across module shapes, eye shapes, frames, captions, gradients, logos, transparency, and all error-correction levels.
- [ ] Verify every saved PNG, SVG, PDF, sticker sheet, and batch ZIP.
- [ ] Verify project save, open, replace, delete, and portable `.phuckqr` import/export.
- [ ] Verify decode workflow for dropped images and pasted images.
- [x] Verify batch CSV parsing with quoted commas, Unicode, empty rows, and malformed rows.
- [x] Verify the link preview warnings and confirm no link is opened unintentionally.
- [x] Verify local activity history can be disabled and cleared.
- [ ] Verify offline operation with networking unavailable.

## UI and accessibility QA

- [x] Inspect the app at 760×620, the current minimum window size.
- [ ] Inspect the app on a 13-inch MacBook display.
- [ ] Test light/dark system appearance and Home/Office modes.
- [ ] Test increased text size and keyboard-only navigation.
- [ ] Confirm every input has a visible label or accessible label.
- [ ] Confirm focus states remain visible against the dark/neon theme.
- [ ] Confirm long URLs, long captions, long project names, and long CSV rows do not break layout.
- [ ] Confirm error messages are visible, actionable, and not only shown through color.
- [ ] Confirm the native wrapper opens external HTTP/HTTPS links only in the default browser.

## Documentation and brand

- [x] Official display naming is `Phuck QR`.
- [ ] Update remaining public prose that uses `PhuckQR` or all-caps naming where the spaced display name is intended.
- [ ] Add a concise first-launch guide for both the portable HTML file and native app.
- [ ] Add a clean release README with system requirements, privacy statement, and supported formats.
- [x] Include third-party notices for qrcode-generator, jsQR, and bundled fonts in the release artifact. The Mac app gets `vendor/LICENSES.txt`, `LICENSE.txt` and the font OFL files from `build.js` (next build); the portable file names them in its banner.
- [ ] Verify QR/DENSO WAVE trademark wording remains accurate.
- [ ] Prepare workplace-safe screenshots and release copy.

## Definition of done

Phuck QR is ready when the portable file passes the browser suite, the native app passes manual QA, the final arm64 app is Developer ID signed and notarized, Gatekeeper accepts the DMG, checksums are published, and the public documentation matches the shipped version.
