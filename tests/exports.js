/* Drives the real UI, captures real downloads, and checks the files open.
   Run: node tests/exports.js */
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const OUT = path.join(__dirname, 'out');
const FILE = 'file://' + path.join(__dirname, '..', 'PhuckQR.html');

(async () => {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch();
  const ctx = await b.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 1100 } });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(FILE);
  await p.waitForTimeout(800);

  const grab = async (label, action) => {
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 25000 }), action()]);
    const name = dl.suggestedFilename();
    const dest = path.join(OUT, name);
    await dl.saveAs(dest);
    console.log(`  ${label} -> ${name} (${fs.statSync(dest).size} bytes)`);
    return dest;
  };

  // styled code so the exports exercise curves, eyes and a caption
  await p.click('#foldCustom > summary');   // shapes live under "Colours & shapes"
  await p.click('#segModule [data-v="rounded"]');
  await p.click('#segEye [data-v="circle"]');
  await p.fill('#caption', 'SCAN ME');
  await p.selectOption('#frame', 'banner');
  await p.waitForTimeout(700);

  const png = await grab('PNG   ', () => p.click('#savePng'));
  const svg = await grab('SVG   ', () => p.click('#saveSvg'));
  const pdf = await grab('PDF   ', () => p.click('#savePdf'));
  const sheet = await grab('SHEET ', () => p.click('#saveSheet'));

  await p.click('[data-tab="batch"]');
  await p.fill('#batchIn', 'name,payload\nKitchen,WIFI:T:WPA;S:Kitchen;P:hunter2;;\nSite,https://cnfworks.com\nCard,tel:+15550100000');
  const zipf = await grab('ZIP   ', () => p.click('#batchRun'));

  await p.click('[data-tab="relay"]');
  const relay = await grab('RELAY ', () => p.click('#relayMake'));

  // round-trip: read the exported PNG back through the app's own decoder
  await p.click('[data-tab="decode"]');
  await p.setInputFiles('#decFile', png);
  await p.waitForTimeout(1200);
  const decoded = await p.textContent('#decResult .payload').catch(() => null);
  console.log(`  DECODE-> ${JSON.stringify((decoded || '').slice(0, 60))}`);

  await ctx.close(); await b.close();

  const checks = [];
  const head = (f, n) => fs.readFileSync(f).subarray(0, n).toString('latin1');
  checks.push(['PNG magic', head(png, 8).includes('PNG')]);
  checks.push(['PNG non-trivial', fs.statSync(png).size > 4000]);
  checks.push(['SVG root', fs.readFileSync(svg, 'utf8').trim().startsWith('<svg')]);
  checks.push(['SVG has paths', (fs.readFileSync(svg, 'utf8').match(/<path/g) || []).length > 3]);
  checks.push(['PDF header', head(pdf, 5) === '%PDF-']);
  checks.push(['PDF trailer', fs.readFileSync(pdf).toString('latin1').includes('%%EOF')]);
  checks.push(['Sheet header', head(sheet, 5) === '%PDF-']);
  checks.push(['ZIP magic', head(zipf, 2) === 'PK']);
  checks.push(['Relay html', fs.readFileSync(relay, 'utf8').includes('location.replace')]);
  checks.push(['Decoded PNG matches', (decoded || '').startsWith('https://crackodileandfriends.com')]);

  let bad = 0;
  for (const [n, ok] of checks) { if (!ok) { bad++; console.log('  FAIL ' + n); } }
  console.log(`\n${checks.length - bad} passed, ${bad} failed`);
  if (errs.length) { console.log('Page errors:'); errs.forEach(e => console.log('  ' + e)); }
  process.exit(bad || errs.length ? 1 : 0);
})();
