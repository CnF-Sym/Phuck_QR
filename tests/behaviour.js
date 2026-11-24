/* Behaviour tests for the things people actually click: quick looks, Fix it
   for me, captions, logos, private session, project files, batch CSVs, the
   export gate and the Office-mode name. Drives the real built PhuckQR.html.
   Run: node tests/behaviour.js   (needs playwright + chromium) */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const FILE = 'file://' + path.join(__dirname, '..', 'PhuckQR.html');
const results = [];
const check = (test, ok, note) => results.push({ test, ok: !!ok, note: note || '' });

async function fresh(ctx, setup) {
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });
  if (setup) await page.addInitScript(setup);
  await page.goto(FILE);
  await page.waitForTimeout(500);
  page._errors = errors;
  return page;
}
const settle = (page) => page.waitForTimeout(260);
const status = (page) => page.evaluate(() => runVerify());

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1300, height: 900 } });

  /* ---- quick looks: every preset scans clean on short and long payloads -- */
  {
    const page = await fresh(ctx);
    const looks = await page.evaluate(() => LOOKS.map(l => l.id));
    for (const id of looks) {
      for (const [label, data] of [['link', 'https://crackodileandfriends.com'], ['long', 'https://cnfworks.com/' + 'x'.repeat(180)]]) {
        const st = await page.evaluate(([id, data]) => {
          setType('text'); values.text = { text: data }; buildForm(); applyLook(id);
          return { st: runVerify(), ratio: moduleContrast(currentOpts()) };
        }, [id, data]);
        check(`look ${id} / ${label} scans clean`, st.st === 'ok', `status ${st.st}, contrast ${st.ratio.toFixed(2)}`);
      }
    }
    check('looks: no page errors', page._errors.length === 0, page._errors.join(' | '));
    await page.close();
  }

  /* ---- Fix it for me ------------------------------------------------------ */
  {
    const page = await fresh(ctx);
    const r = await page.evaluate(() => {
      CFG.fg = '#ffe94d'; CFG.bg = '#ffffff'; CFG.eyeColor = '#fffdf0'; CFG.margin = 0; CFG.module = 'dots';
      syncControls(); render(); const before = runVerify();
      const shown = !$('safeDesign').hidden;
      makeScanReliable(); const after = runVerify();
      return { before, after, shown, fg: CFG.fg, talk: $('talk').textContent, hiddenAfter: $('safeDesign').hidden };
    });
    check('fix-it: broken design is flagged', r.before === 'bad' && r.shown, r.before);
    check('fix-it: result scans clean', r.after === 'ok' && r.hiddenAfter, `${r.after} fg=${r.fg}`);
    check('fix-it: keeps a colour (not black) when it can', r.fg !== '#000000', r.fg);
    check('fix-it: says what changed', /Fixed: /.test(r.talk), r.talk);
    const r2 = await page.evaluate(() => { makeScanReliable(); return $('talk').textContent; });
    check('fix-it: clean design is left alone', /Nothing needed fixing/.test(r2), r2);
    await page.close();
  }

  /* ---- captions fit every frame and survive the scan check ----------------- */
  {
    const page = await fresh(ctx);
    const r = await page.evaluate(() => {
      const out = [];
      const cap = 'WWWW SCAN THIS FOR THE MENU AND THE WI-FI PASSWORD';
      for (const frame of ['none', 'plate', 'banner', 'pill']) {
        CFG.frame = frame; $('caption').value = cap.slice(0, 48); syncControls(); render();
        const opts = currentOpts(), geo = buildGeometry(currentModel, opts), lay = layout(geo, opts);
        const capSize = frame === 'banner' ? lay.capH * 0.56 : frame === 'pill' ? lay.capH * 0.5 : lay.capH * 0.62;
        const fitted = fitCaption(opts.caption, capSize, lay.w - 2);
        out.push({ frame, capH: lay.capH, fits: captionWidth(opts.caption, fitted) <= lay.w + 0.01, st: runVerify() });
      }
      return out;
    });
    for (const x of r) check(`caption fits: ${x.frame}`, x.fits && x.capH > 0 && x.st !== 'bad', JSON.stringify(x));
    await page.close();
  }

  /* ---- PDF text is WinAnsi, not UTF-8 soup ------------------------------- */
  {
    const page = await fresh(ctx);
    const r = await page.evaluate(() => pdfText('Café (menu) \\ “hi” – €5 😀'));
    check('pdf text encoding', r === 'Caf\\351 \\(menu\\) \\\\ \\223hi\\224 \\226 \\2005 ?', r);
    await page.close();
  }

  /* ---- payload builders ---------------------------------------------------- */
  {
    const page = await fresh(ctx);
    const r = await page.evaluate(() => {
      const ev = TYPES.find(t => t.id === 'event');
      const vc = TYPES.find(t => t.id === 'vcard');
      return {
        sec: ev.build({ title: 'X', start: '2026-09-01T19:00:30', end: '2026-09-01T18:00' }),
        min: ev.build({ title: 'X', start: '2026-09-01T19:00', end: '2026-09-01T21:00' }),
        org: vc.build({ org: 'CnF Works' })
      };
    });
    check('event: seconds handled', /DTSTART:20260901T190030\r\n/.test(r.sec) && !/DTEND/.test(r.sec), JSON.stringify(r.sec));
    check('event: end after start kept', /DTEND:20260901T210000/.test(r.min), JSON.stringify(r.min));
    check('vcard: company-only card has a name', /\r\nFN:CnF Works\r\n/.test(r.org), JSON.stringify(r.org));
    await page.close();
  }

  /* ---- batch CSV parsing + manifest safety -------------------------------- */
  {
    const page = await fresh(ctx);
    const r = await page.evaluate(() => ({
      multi: parseBatch('﻿name,payload\r\n"Card","BEGIN:VCARD\nFN:Ada\nEND:VCARD"\r\n"Desk, front",https://b.com\r\n,\r\n'),
      swapped: parseBatch('url,label\nhttps://a.com,Alpha'),
      single: parseBatch('url\nhttps://a.com\nhttps://b.com'),
      plain: parseBatch('https://a.com\n\nhttps://b.com'),
      cell: csvCell('=HYPERLINK("x")')
    }));
    check('csv: quoted line breaks + BOM', r.multi.length === 2 && r.multi[0].payload === 'BEGIN:VCARD\nFN:Ada\nEND:VCARD' && r.multi[1].name === 'Desk, front', JSON.stringify(r.multi));
    check('csv: column order from header', r.swapped.length === 1 && r.swapped[0].payload === 'https://a.com' && r.swapped[0].name === 'Alpha', JSON.stringify(r.swapped));
    check('csv: lone header line skipped', r.single.length === 2 && r.single[0].payload === 'https://a.com', JSON.stringify(r.single));
    check('csv: plain list', r.plain.length === 2, JSON.stringify(r.plain));
    check('manifest: formula cells neutralised', r.cell === `"'=HYPERLINK(""x"")"`, r.cell);
    await page.close();
  }

  /* ---- export gate: shortcuts cannot export a failing code ---------------- */
  {
    const page = await fresh(ctx);
    await page.evaluate(() => { CFG.fg = '#fafafa'; CFG.eyeColor = '#fafafa'; syncControls(); render(); });
    let downloaded = false;
    page.on('download', () => { downloaded = true; });
    await page.keyboard.press('Meta+Shift+S'); await page.keyboard.press('Control+Shift+S');
    await page.keyboard.press('Meta+P'); await page.waitForTimeout(500);
    check('export gate: failing code is not exported by shortcut', !downloaded);
    await page.evaluate(() => { applyLook('classic'); });
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }), page.keyboard.press('Control+Shift+S')]);
    check('export gate: good code exports by shortcut', /\.svg$/.test(dl.suggestedFilename()), dl.suggestedFilename());
    await page.close();
  }

  /* ---- poisoned storage + hostile project files --------------------------- */
  {
    const page = await fresh(ctx, () => {
      localStorage.setItem('phuckqr.config.v1', JSON.stringify({ fg: 42, bg: '<img src=x>', margin: 'lots', ec: 'Z', module: 'blob', privateSession: true, historyEnabled: 'yes' }));
      localStorage.setItem('phuckqr.projects.v1', JSON.stringify([null, { id: 'p1', name: 'Kept', typeId: 'url', savedAt: '2026-01-01' }]));
    });
    const r = await page.evaluate(() => ({ fg: CFG.fg, bg: CFG.bg, margin: CFG.margin, ec: CFG.ec, module: CFG.module, priv: CFG.privateSession, hist: CFG.historyEnabled, st: runVerify(), projects: readProjects().length }));
    check('storage: bad values fall back to defaults', r.fg === '#000000' && r.bg === '#ffffff' && r.margin === 4 && r.ec === 'M' && r.module === 'square', JSON.stringify(r));
    check('storage: private session never restored, history not forced on', r.priv === false && r.hist === false, JSON.stringify(r));
    check('storage: app still works', r.st === 'ok', r.st);
    check('storage: junk project rows ignored', r.projects === 1, String(r.projects));

    const imp = await page.evaluate(() => {
      const p = { schema: 'cnfworks.phuckqr', version: 1, name: 'Sent to me', typeId: 'url',
        values: { url: { url: 'https://cnfworks.com', utm: 'yes', __proto__x: 1 }, bogus: { a: 1 } },
        cfg: { fg: '#ff2f9b', historyEnabled: true, presentationMode: 'office', margin: 99 }, caption: 'Hi' };
      window.phuckqrOpenProject(JSON.stringify(p), 'sent.phuckqr');
      return { fg: CFG.fg, hist: CFG.historyEnabled, mode: CFG.presentationMode, margin: CFG.margin, url: values.url && values.url.url, utm: values.url && values.url.utm, bogus: 'bogus' in values };
    });
    check('project import: design applied', imp.fg === '#ff2f9b' && imp.url === 'https://cnfworks.com', JSON.stringify(imp));
    check('project import: personal settings untouched', imp.hist === false && imp.mode === 'home', JSON.stringify(imp));
    check('project import: values cleaned and clamped', imp.margin === 10 && imp.utm === undefined && !imp.bogus, JSON.stringify(imp));
    check('storage: no page errors', page._errors.length === 0, page._errors.join(' | '));
    await page.close();
  }

  /* ---- private session --------------------------------------------------- */
  {
    const page = await fresh(ctx, () => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.clear(); localStorage.setItem('phuckqr.projects.v1', JSON.stringify([{ id: 'old', name: 'Old one', typeId: 'url', savedAt: '2026-01-01', schema: 'cnfworks.phuckqr', version: 1 }])); } });
    page.on('dialog', d => d.accept());
    await page.click('#tab-projects');
    await page.check('#privateSession');
    await page.fill('#projectName', 'Secret');
    await page.click('#projectSave');
    const r = await page.evaluate(() => ({ stored: JSON.parse(localStorage.getItem('phuckqr.projects.v1')).map(p => p.name), list: document.querySelectorAll('[data-project-open]').length, status: $('projectStatus').textContent }));
    check('private: existing projects not wiped', r.stored.length === 1 && r.stored[0] === 'Old one', JSON.stringify(r));
    check('private: nothing new saved', !r.stored.includes('Secret'), JSON.stringify(r.stored));
    check('private: old projects still listed', r.list === 1, r.status);
    await page.evaluate(() => { CFG.fg = '#123456'; saveCfg(); });
    await page.waitForTimeout(600);
    const cfgWritten = await page.evaluate(() => (localStorage.getItem('phuckqr.config.v1') || '').includes('#123456'));
    check('private: settings not written', !cfgWritten);
    await page.reload(); await page.waitForTimeout(400);
    check('private: off again after restart', await page.evaluate(() => CFG.privateSession === false && !$('privateSession').checked));
    await page.close();
  }

  /* ---- logo keeps its shape ---------------------------------------------- */
  {
    const page = await fresh(ctx);
    const r = await page.evaluate(() => new Promise(done => {
      const c = document.createElement('canvas'); c.width = 400; c.height = 100;
      const x = c.getContext('2d'); x.fillStyle = '#ff2f9b'; x.fillRect(0, 0, 400, 100);
      const img = new Image();
      img.onload = () => { logoImg = img; logoDataUrl = c.toDataURL(); render(); const st = runVerify(); const j = logoJpeg('#ffffff'); done({ aspect: currentOpts().logoAspect, st, jw: j.w, jh: j.h, ec: currentOpts().ec }); };
      img.src = c.toDataURL();
    }));
    check('logo: wide logo keeps aspect', r.aspect === 4 && r.jw === 768 && r.jh === 192, JSON.stringify(r));
    check('logo: forces EC H and still scans', r.ec === 'H' && r.st !== 'bad', JSON.stringify(r));
    await page.close();
  }

  /* ---- decode: readable summary, links never opened by accident ---------- */
  {
    const page = await fresh(ctx);
    const r = await page.evaluate(() => {
      showDecode('WIFI:T:WPA;S:Kitchen\\;Upstairs;P:hunter2;;');
      const wifi = [...document.querySelectorAll('.facts dd')].map(d => d.textContent);
      showDecode('https://user:pw@192.168.0.1:8080/x');
      return { wifi, flags: document.querySelector('.safety').textContent, opened: false };
    });
    check('decode: Wi-Fi summary', r.wifi[0] === 'Kitchen;Upstairs' && r.wifi[1] === 'hunter2', JSON.stringify(r.wifi));
    check('decode: risky link flagged', /hidden login/.test(r.flags) && /IP address/.test(r.flags) && /port 8080/.test(r.flags), r.flags);
    const prevented = await page.evaluate(() => { const e = new Event('drop', { bubbles: true, cancelable: true }); document.querySelector('.foot').dispatchEvent(e); return e.defaultPrevented; });
    check('stray file drop cannot replace the app', prevented);
    await page.close();
  }

  /* ---- Office mode names everything Phriendly, including PDFs ------------- */
  {
    const page = await fresh(ctx);
    await page.click('#officeMode');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#savePdf')]);
    const pdf = fs.readFileSync(await dl.path()).toString('latin1');
    check('office mode: PDF says Phriendly, never Phuck', /Phriendly QR/.test(pdf) && !/phuck/i.test(pdf));
    const title = await page.title();
    check('office mode: window title', /^Phriendly QR/.test(title), title);
    await page.click('#homeMode');
    await page.close();
  }

  /* ---- batch end to end, with a failure and a stop ------------------------ */
  {
    const page = await fresh(ctx);
    await page.click('#tab-batch');
    await page.fill('#batchIn', 'name,payload\nOne,https://a.com\nToo big,' + 'x'.repeat(3200) + '\n"=cmd",https://c.com');
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.click('#batchRun')]);
    const buf = fs.readFileSync(await dl.path());
    const txt = buf.toString('latin1');
    check('batch: zip made', buf.length > 1000 && /manifest\.csv/.test(txt) && /contact-sheet\.pdf/.test(txt));
    check('batch: manifest records failure and neutralises formula', /FAILED: too much data/.test(txt) && /"'=cmd"/.test(txt));
    const log = await page.textContent('#batchLog');
    check('batch: log reports 2 verified, 1 left out', /2 codes generated/.test(log) && /1 refused/.test(log), log);
    check('batch: buttons reset', await page.evaluate(() => !$('batchRun').disabled && $('batchStop').hidden));
    check('batch: no page errors', page._errors.length === 0, page._errors.join(' | '));
    await page.close();
  }

  await browser.close();
  let pass = 0, fail = 0;
  for (const r of results) { if (r.ok) pass++; else { fail++; console.log('  FAIL  ' + r.test + (r.note ? '  (' + r.note + ')' : '')); } }
  console.log(`\n${pass} passed, ${fail} failed, ${results.length} total`);
  process.exit(fail ? 1 : 0);
})();
