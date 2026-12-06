#!/usr/bin/env node
/* Build the portable one-file app and the native app's local resources from
   the same source. No npm install, network, or runtime dependency is needed. */
'use strict';

const fs = require('fs');
const path = require('path');
const ROOT = __dirname;
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const version = read('VERSION').trim();
const runtime = path.join(ROOT, '.build', 'PhuckQR');
const scripts = [
  'core', 'payloads', 'geometry', 'painters', 'compose', 'model',
  'verification', 'render', 'looks', 'exports', 'batch', 'decode', 'relay', 'wiring'
];

function assetData(file) {
  const type = file.endsWith('.webp') ? 'image/webp' : 'image/png';
  return `data:${type};base64,${fs.readFileSync(path.join(ROOT, file)).toString('base64')}`;
}

function inlineFonts(css) {
  let count = 0;
  const output = css.replace(/url\('\.\.\/fonts\/([^']+)'\)/g, (_, file) => {
    count++;
    const font = fs.readFileSync(path.join(ROOT, 'fonts', file)).toString('base64');
    return `url('data:font/ttf;base64,${font}')`;
  });
  if (count !== 4) throw new Error(`Expected four local fonts, found ${count}`);
  return output;
}

const banner = `/*! PHUCK QR v${version} — CnF Works © 2026 — MIT\n` +
  ' * Bundled: qrcode-generator (Kazuhiko Arase, MIT) · jsQR (Cosmo Wolfe, Apache-2.0)\n' +
  ' * QR Code is a registered trademark of DENSO WAVE INCORPORATED.\n' +
  ' * Everything below runs locally. There is no network code in this file. */\n';
const vendor = banner + read('vendor/qrcode.min.js') + '\n;\n' + read('vendor/jsQR.min.js') +
  '\n;window.jsQR = window.jsQR || (typeof jsQR !== "undefined" ? jsQR : null);\n';
const css = inlineFonts(read('src/app.css'));
const js = Object.fromEntries(scripts.map(name => [name, read(`src/js/${name}.js`).replaceAll('{{VERSION}}', version)]));
const html = read('src/index.html')
  .replaceAll('{{APP_ICON}}', assetData('assets/phuckqr-favicon.png'))
  .replaceAll('{{BRAND_LOGO}}', assetData('assets/phuckqr-logo-web.webp'))
  .replaceAll('{{VERSION}}', version);

if (/\{\{[A-Z_]+\}\}/.test(html) || /\{\{[A-Z_]+\}\}/.test(Object.values(js).join(''))) {
  throw new Error('An unresolved template marker remains in the app.');
}

fs.rmSync(runtime, { recursive: true, force: true });
for (const dir of ['css', 'js', 'vendor']) fs.mkdirSync(path.join(runtime, dir), { recursive: true });
fs.writeFileSync(path.join(runtime, 'PhuckQR.html'), html);
fs.writeFileSync(path.join(runtime, 'css/app.css'), css);
fs.writeFileSync(path.join(runtime, 'vendor/qr-libs.js'), vendor);
for (const name of scripts) fs.writeFileSync(path.join(runtime, `js/${name}.js`), js[name]);
fs.cpSync(path.join(ROOT, 'fonts'), path.join(runtime, 'fonts'), { recursive: true });
// Third-party notices ride along in the Mac app (the portable file carries them in its banner).
fs.copyFileSync(path.join(ROOT, 'vendor', 'LICENSES.txt'), path.join(runtime, 'vendor', 'LICENSES.txt'));
fs.copyFileSync(path.join(ROOT, 'LICENSE'), path.join(runtime, 'LICENSE.txt'));

// Function replacers: the inlined code is full of $ signs that a string
// replacement would treat as patterns ($&, $', $1).
let portable = html.replace('<link rel="stylesheet" href="css/app.css">', () => `<style>\n${css}\n</style>`);
portable = portable.replace('<script src="vendor/qr-libs.js"></script>', () => `<script>\n${vendor}\n</script>`);
for (const name of scripts) {
  portable = portable.replace(`<script src="js/${name}.js"></script>`, () => `<script>\n${js[name]}\n</script>`);
}
if (/<(?:script|link)\b[^>]+(?:src|href)="(?:js|css|vendor)\//.test(portable)) {
  throw new Error('The portable HTML still points to a separate code file.');
}
fs.writeFileSync(path.join(ROOT, 'PhuckQR.html'), portable);
console.log(`Built Phuck QR ${version}: portable HTML and native resources from src/.`);
