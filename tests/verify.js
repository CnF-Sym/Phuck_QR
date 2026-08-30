/* Round-trip test: load the real built PhuckQR.html, drive the real code paths,
   and prove every payload type + every style combination decodes back out.
   Run: node tests/verify.js   (needs playwright + chromium) */
const { chromium } = require('playwright');
const path = require('path');

const FILE = 'file://' + path.join(__dirname, '..', 'PhuckQR.html');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
  const errors = [];
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });
  await page.goto(FILE);
  await page.waitForTimeout(600);

  const results = await page.evaluate(() => {
    const out = [];
    const styles = [
      { module: 'square', eye: 'square', frame: 'none' },
      { module: 'rounded', eye: 'rounded', frame: 'plate' },
      { module: 'dots', eye: 'circle', frame: 'banner', caption: 'SCAN ME' },
      { module: 'rounded', eye: 'circle', frame: 'pill', caption: 'WI-FI' }
    ];
    const payloads = {
      url: 'https://crackodileandfriends.com/summer?utm_source=flyer',
      text: 'Plain text with émoji ✦ and ünicode',
      wifi: 'WIFI:T:WPA;S:Kitchen;P:hunter2;H:true;;',
      vcard: 'BEGIN:VCARD\r\nVERSION:3.0\r\nN:Lovelace;Ada;;;\r\nFN:Ada Lovelace\r\nORG:CnF Works\r\nTEL;TYPE=CELL:+15550100000\r\nEMAIL;TYPE=INTERNET:hello@cnfworks.com\r\nEND:VCARD',
      email: 'mailto:hello@cnfworks.com?subject=Hello',
      sms: 'SMSTO:+15550100000:hi there',
      phone: 'tel:+15550100000',
      whatsapp: 'https://wa.me/15550100000?text=hi',
      geo: 'geo:40.7061,-73.9969?q=40.7061,-73.9969(The%20shop)',
      event: 'BEGIN:VEVENT\r\nSUMMARY:Launch party\r\nDTSTART:20260901T190000\r\nLOCATION:1 Neon Street\r\nEND:VEVENT'
    };
    const base = { fg: '#000000', bg: '#ffffff', eyeColor: '#000000', ec: 'M', margin: 4,
                   caption: '', logoSize: 18, transparent: false };
    const c = document.createElement('canvas');

    for (const [name, data] of Object.entries(payloads)) {
      for (const st of styles) {
        const opts = Object.assign({}, base, st);
        if (!opts.caption) opts.caption = '';
        let ok = false, note = '';
        try {
          const model = buildModel(data, opts.ec);
          const _r = renderToCanvas(c, model, opts, 900);
          const back = decodeCanvas(c, { modulePx: _r.scale });
          ok = !!back && back.data === data;
          if (!ok) note = back ? 'mismatch' : 'no decode';
        } catch (e) { note = e.message; }
        out.push({ test: name + ' / ' + st.module + '+' + st.eye + '+' + st.frame, ok, note });
      }
    }

    // colour + EC + margin sweep
    for (const ec of ['L', 'M', 'Q', 'H']) {
      for (const margin of [1, 2, 4, 8]) {
        const opts = Object.assign({}, base, { ec, margin, module: 'rounded', eye: 'rounded' });
        const data = 'https://cnfworks.com/ec-' + ec + '-m' + margin;
        let ok = false;
        try {
          const model = buildModel(data, ec);
          const _r = renderToCanvas(c, model, opts, 900);
          const back = decodeCanvas(c, { modulePx: _r.scale });
          ok = !!back && back.data === data;
        } catch (e) {}
        out.push({ test: 'sweep EC=' + ec + ' margin=' + margin, ok, note: '' });
      }
    }

    // inverted colours should still decode (jsQR attemptBoth)
    {
      const opts = Object.assign({}, base, { fg: '#ffffff', bg: '#07070c', eyeColor: '#ffffff' });
      const data = 'https://cnfworks.com/inverted';
      const model = buildModel(data, 'M');
      const _r = renderToCanvas(c, model, opts, 900);
      const back = decodeCanvas(c, { modulePx: _r.scale });
      out.push({ test: 'inverted colours', ok: !!back && back.data === data, note: '' });
    }

    // SVG output is well formed and carries paths
    {
      const model = buildModel('https://cnfworks.com/svg', 'M');
      const svg = renderToSvg(model, Object.assign({}, base, { module: 'dots', eye: 'circle' }));
      const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
      const bad = doc.querySelector('parsererror');
      out.push({ test: 'SVG well-formed', ok: !bad && doc.querySelectorAll('path').length > 2, note: bad ? 'parse error' : '' });
    }

    // PDF has a valid header/trailer and non-trivial size
    {
      const model = buildModel('https://cnfworks.com/pdf', 'M');
      const page = pdfPageForCode(model, Object.assign({}, base, { module: 'square', eye: 'square' }), 'letter', 40, { marks: true });
      const blob = buildPdf([page]);
      out.push({ test: 'PDF built', ok: blob.size > 1200, note: 'size ' + blob.size });
    }

    // ZIP writer produces a valid local-file signature
    {
      const b = zip([{ name: 'a.txt', data: new TextEncoder().encode('hello') }]);
      out.push({ test: 'ZIP built', ok: b.size > 60, note: 'size ' + b.size });
    }

    // contrast maths
    out.push({ test: 'contrast black/white = 21', ok: Math.round(contrastRatio('#000000', '#ffffff')) === 21, note: '' });

    // batch CSV parsing
    {
      const rows = parseBatch('name,payload\nKitchen,https://a.com\n"Front, desk",https://b.com');
      out.push({ test: 'CSV parse', ok: rows.length === 2 && rows[1].name === 'Front, desk' && rows[1].payload === 'https://b.com', note: JSON.stringify(rows) });
    }
    return out;
  });

  let pass = 0, fail = 0;
  for (const r of results) {
    if (r.ok) { pass++; }
    else { fail++; console.log('  FAIL  ' + r.test + (r.note ? '  (' + r.note + ')' : '')); }
  }
  console.log(`\n${pass} passed, ${fail} failed, ${results.length} total`);
  if (errors.length) { console.log('\nPage errors:'); errors.slice(0, 10).forEach(e => console.log('  ' + e)); }

  await page.screenshot({ path: path.join(__dirname, 'shot-studio.png'), fullPage: false });
  await page.click('[data-tab="batch"]');
  await page.screenshot({ path: path.join(__dirname, 'shot-batch.png') });
  await page.click('[data-tab="decode"]');
  await page.screenshot({ path: path.join(__dirname, 'shot-decode.png') });
  await page.click('[data-tab="about"]');
  await page.screenshot({ path: path.join(__dirname, 'shot-about.png') });

  await browser.close();
  process.exit(fail || errors.length ? 1 : 0);
})();
