# PhuckQR v1.1 — Project Pass

## Added

- A **Projects** tab for named QR setups saved locally on the Mac.
- Open and delete controls for saved projects.
- Portable `.phuckqr` project downloads and imports.
- Project files preserve form data, raw payload overrides, style settings, caption, and the selected logo image.
- `Cmd/Ctrl+Shift+O` opens the project importer.
- Test scripts now use Playwright's normal browser discovery instead of a machine-specific Chromium path.

## Preserved

- Offline, single-file runtime.
- No account, network call, upload, telemetry, watermark, or static-code expiry.
- Existing scan verification, batch exports, decode tool, vector/PDF output, and bring-your-own redirect workflow.

## Before public app packaging

- Wrap the finished HTML in the chosen macOS shell.
- Replace browser downloads with native Save dialogs and Finder reveal.
- Create the `.icns` icon, signed `PhuckQR.app`, drag-to-Applications DMG, and notarized release build.
- Run the Playwright suite after installing Chromium with `npx playwright install chromium` on the build Mac.
