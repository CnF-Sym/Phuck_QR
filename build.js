#!/usr/bin/env node
/* Welds src/ + vendor/ into a single self-contained Phuck QR HTML file.
   No build tooling, no npm install, no network. Just: node build.js */
const fs = require('fs');
const path = require('path');
const R = (p) => fs.readFileSync(path.join(__dirname, p), 'utf8');
const VERSION = R('VERSION').trim();

/* Inline the house fonts as data: URIs.
   Without this the "single self-contained file" promise is false: the relative
   fonts/ paths break the moment the file is emailed or copied to a USB stick,
   and Chrome refuses cross-file font loads over file:// even when the folder
   IS intact. Costs ~340 KB of base64 and buys a file that always looks right. */
function inlineFonts(css) {
  return css.replace(/url\('fonts\/([^']+)'\)/g, (whole, file) => {
    const abs = path.join(__dirname, 'fonts', file);
    if (!fs.existsSync(abs)) {
      console.error(`  MISSING FONT: fonts/${file} — refusing to build a half-branded file.`);
      process.exit(1);
    }
    const b64 = fs.readFileSync(abs).toString('base64');
    console.log(`  inlined fonts/${file} (${(b64.length / 1024).toFixed(0)} KB base64)`);
    return `url('data:font/ttf;base64,${b64}')`;
  });
}

// Keep CnF's supplied artwork in the portable build too. The committed,
// downscaled derivatives preserve the original untracked source artwork while
// keeping the one-file app small enough to email or carry on a USB stick.
function inlineAsset(file) {
  const abs = path.join(__dirname, file);
  if (!fs.existsSync(abs)) throw new Error(`Missing branding asset: ${file}`);
  return `data:image/png;base64,${fs.readFileSync(abs).toString('base64')}`;
}

const banner = `/*! PHUCK QR v${VERSION} — CnF Works © 2026 — MIT
 *  Bundled: qrcode-generator (Kazuhiko Arase, MIT) · jsQR (Cosmo Wolfe, Apache-2.0)
 *  QR Code is a registered trademark of DENSO WAVE INCORPORATED.
 *  Everything below runs locally. There is no network code in this file. */\n`;

const vendor = banner + R('vendor/qrcode.min.js') + '\n;\n' + R('vendor/jsQR.min.js') +
  '\n;window.jsQR = window.jsQR || (typeof jsQR !== "undefined" ? jsQR : null);\n';

const html = R('src/index.html')
  .replace('/*{{CSS}}*/', () => inlineFonts(R('src/app.css')))
  .replace('/*{{VENDOR}}*/', () => vendor)
  .replace('/*{{APP}}*/', () => R('src/app.js'))
  .replaceAll('{{BRAND_LOGO}}', inlineAsset('assets/phuckqr-brand.png'))
  .replaceAll('{{APP_ICON}}', inlineAsset('assets/phuckqr-favicon.png'))
  .replaceAll('{{VERSION}}', VERSION);

const out = path.join(__dirname, 'PhuckQR.html');
fs.writeFileSync(out, html);
const kb = (fs.statSync(out).size / 1024).toFixed(0);
console.log(`Phuck QR portable HTML — ${kb} KB, single file, fonts embedded, zero dependencies at runtime.`);
