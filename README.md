# Phuck QR ⚡

**© 2026 CnF Works · [CnFWorks.com](https://cnfworks.com) · v1.4.0**

A QR code factory that runs entirely on your machine. One HTML file. No account, no upload, no network call, no watermark, no expiry, no "3 free codes this month". Open it on a plane and it works exactly the same.

Lives beside [Phuck PDF](https://github.com/CnF-Sym/Phuck_PDF) and [Phuck HEIC](https://github.com/CnF-Sym/Phuck_HEIC) in the CnF Works family of free tools for the file formats that get in the way.

## Quick Start

Double-click **`Run Phuck QR.command`**.

That's it. It opens `PhuckQR.html` in your browser and you're generating codes. You can also just double-click `PhuckQR.html` directly, email it to someone, or drop it on a USB stick — it is a single self-contained file with everything inside it.

## Scan-Verified Export

This is the part the paid tools won't do.

Every code is **decoded back out of the finished image** before you are allowed to save it. Logo too big, contrast too weak, dots too round, quiet zone too tight — all the ways a pretty QR code quietly stops working — get caught here instead of on a thousand printed stickers.

The badge under the preview tells you where you stand:

| Badge | Meaning |
|---|---|
| **SCAN VERIFIED** | Decoded cleanly, with room to spare. Print it. |
| **SCANS — BUT TIGHT** | Readable, but it failed the small-and-blurry probe or the contrast is under 4:1. Exports still work; don't push it further. |
| **WILL NOT SCAN** | It did not decode. Exports are disabled until you fix it, and the badge says which setting to blame. |

## What's In It

**Content types** — Link (with a UTM builder), plain text, Wi-Fi, contact card (vCard 3.0), email, SMS, phone, WhatsApp, place, calendar event. Every type is a proper form that compiles a real payload; the **Raw payload** panel shows you the exact string being encoded and lets you edit it by hand.

**Look** — code and background colours, scan-checked horizontal / vertical / diagonal gradients, transparent background, square / rounded / dot modules, square / rounded / circle corner eyes, separate eye colour, centre logo with automatic error-correction bump to H, four frame styles, captions, quiet zone.

**Print & precision** — error correction, PNG size up to 4000 px, and a printed-width readout that tells you the real DPI, the physical size of one module, and the distance the code will scan from.

**Exports** — PNG, true vector SVG, print PDF with crop marks, and a sticker-sheet PDF that fills a page with the same code. All vector, all watermark-free.

**Batch** — paste a list or drop a CSV (`name,payload`), get a ZIP of PNGs, SVGs, a contact-sheet PDF and a `manifest.csv` recording which rows verified and which failed. No row limit, no upload, no plan.

**Projects** — name and save complete QR setups on the Mac, then reopen, replace or delete them later. Download a portable, plain-text `.phuckqr` project to back it up or move it to another machine; it preserves payload forms, style, caption and any selected logo.

**Decode** — drop any QR image (or paste one with ⌘V) to read it back. Check the artwork your designer sent back still scans, or see where a stranger's code actually goes before your phone opens it.

**Activity** — a local, clearable timeline remembers created and decoded codes. It is on by default, stays on the machine, is capped at 40 items, and can be disabled because QR content can include private information such as Wi-Fi credentials.

**Link preview** — decoded web links show the actual target domain before opening. The app flags plain HTTP, unusual ports, IP-address links, embedded login text, and punycode/lookalike domain syntax. This is an offline address check, not a fake promise that a website is malware-free.

**Never Expires** — the honest answer to "dynamic" QR codes. See below.

## About Dynamic Codes

The paid tools' one real trick is the dynamic code: change where it points after it's printed. They do it by pointing the code at *their* server, which is exactly why the code dies the day you stop paying.

The **Never Expires** tab does the same thing without the landlord. You point the code at a page on a domain you control, and the app writes that page for you — one `index.html` with a single line to edit when you want a new destination. Free hosts work fine.

What you give up is scan analytics, which require somebody logging every person who scans. This app is not going to do that to you or to them.

If you want a code that works even if your host vanishes, don't use that tab — encode the destination directly in Studio. That code outlives everybody.

## Keyboard

`⌘S` PNG · `⌘⇧S` SVG · `⌘P` PDF · `⌘⇧O` import a project · `⌘V` paste an image straight into Decode.

## Office / Home

One switch in the masthead changes the whole application, not a line of copy.

- **Home** is the black-and-neon original, with Phuck QR's impatient 1980s New York cabbie doing the commentary.
- **Office** becomes **Phriendly QR**: a clean blue-and-white surface and dry, meeting-safe wording. The product name changes everywhere it is visible — the wordmark, the browser tab, the About tab and the footer — so nothing gives you away on a shared screen.

Both modes do identical work. Switching never resets your payload, design settings, logo, saved projects or history. Your choice is remembered, along with your colours, shape, error correction and export sizes.

## Brand Fonts

Three faces, three jobs, all under the SIL Open Font License:

- **Titan One** — the wordmark and buttons (the bubble)
- **Caveat** — taglines and the status line (the scrawl)
- **Archivo** — tabs, labels, small caps and figures (the clean one)

They live in `fonts/` and **are committed**, so a clean clone builds a byte-identical `PhuckQR.html`. `build.js` embeds them into that file as data URIs, which is why the single-file promise actually holds: relative font paths broke the moment the file was emailed, and Chrome refuses cross-file font loads over `file://` even when the folder is intact.

Small text is Archivo's job on purpose. The previous wordmark face was also doing 12px label duty, which is why those labels used to look soft.

## Building From Source

You don't need to build anything to use the app — `PhuckQR.html` is already built and committed.

If you edit `src/app.js`, `src/app.css` or `src/index.html`, weld it back into the single file with:

```
node build.js
```

No npm install, no bundler, no network. `build.js` inlines the stylesheet, the two vendored libraries, the four font files and the app into `PhuckQR.html`, and stamps the version from the `VERSION` file. It refuses to build if a font is missing rather than quietly shipping a half-branded file.

## Releasing

`Build PhuckQR App.command` produces an ad-hoc signed app, which is fine locally. **A public release must be Developer ID signed and notarized**, or macOS tells people the app is damaged and most of them stop there:

```bash
export CODESIGN_IDENTITY="Developer ID Application: YOUR NAME (TEAMID)"
export NOTARY_PROFILE=cnfworks
./macos/make_dmg.sh
```

## Native Mac app and DMG

The portable HTML file is still the simplest version, but the repository now includes a zero-dependency Cocoa/WebKit wrapper in `macos/`. On a Mac, double-click **Build PhuckQR App.command** to create `dist/PhuckQR.app`, or **Make PhuckQR DMG.command** for a drag-to-Applications DMG. See `macos/README.md` for signing and notarization.

```
PhuckQR/
  PhuckQR.html            ← the whole product, single file
  Run Phuck QR.command    ← double-click launcher
  build.js                ← welds src/ + vendor/ into PhuckQR.html
  src/
    index.html            markup
    app.css               the 1992 neon visual system
    app.js                payloads, geometry, renderers, exports
  vendor/
    qrcode.min.js         encoder  (Kazuhiko Arase, MIT)
    jsQR.min.js           decoder  (Cosmo Wolfe, Apache-2.0)
  VERSION                 single source of truth for the version number
  fonts/                  house fonts (OFL, committed, embedded at build)
  tests/
    verify.js             round-trip + geometry checks
    exports.js            drives the real UI, validates real files
```

## Tests

```
npm install playwright && npx playwright install chromium
node tests/verify.js     # every payload type × every style, generated then decoded back
node tests/exports.js    # clicks the real buttons, checks the PNG/SVG/PDF/ZIP that come out
```

`verify.js` builds every payload type in every module/eye/frame combination, sweeps error correction and quiet zone, and decodes each one back out of the rendered pixels. `exports.js` drives the actual interface, captures the actual downloads, and confirms the PDF opens, the ZIP unpacks and the exported PNG round-trips through the app's own decoder. The test scripts use Playwright's installed Chromium rather than a machine-specific browser path.

## How It's Built

One geometry model, three renderers. The QR matrix is turned into a single list of path commands in module units, and that same list is drawn by the canvas painter (screen and PNG), the SVG painter and the PDF painter. There is no second QR engine and no second shape implementation, so what you see on screen is exactly what lands in the vector file.

The PDF writer and the ZIP writer are written from scratch in about 120 lines between them — no `pdf-lib`, no `JSZip`. The sticker sheet draws the code once as a PDF form object and stamps it, so a page of 20 stickers costs one copy of the geometry rather than twenty.

Nothing in the file makes a network request. There is no telemetry, no analytics, no font CDN and no update check.

## Licences

PHUCK QR is **MIT** licensed. It bundles:

- **qrcode-generator** by Kazuhiko Arase — MIT
- **jsQR** by Cosmo Wolfe — Apache-2.0
- **Titan One** by Rodrigo Fuenzalida — SIL Open Font License 1.1 (shipped unmodified)
- **Caveat** by The Caveat Project Authors — SIL Open Font License 1.1 (subset; see `fonts/README.txt`)
- **Archivo** by Omnibus-Type — SIL Open Font License 1.1 (subset; see `fonts/README.txt`)

QR Code is a registered trademark of DENSO WAVE INCORPORATED. CnF Works is not affiliated with, endorsed by, or connected to Denso Wave.
