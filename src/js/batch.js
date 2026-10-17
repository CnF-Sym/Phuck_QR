/* =============================================================================
   BATCH
   ========================================================================== */
function parseBatch(raw) {
  const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (!lines.length) return [];
  const head = lines[0].toLowerCase();
  const isCsv = head.includes(',') && /name|label|payload|data|url|value|content/.test(head);
  const rows = [];
  const splitCsv = (line) => {
    const out = []; let cur = '', q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"') q = true;
      else if (ch === ',') { out.push(cur); cur = ''; }
      else cur += ch;
    }
    out.push(cur); return out.map(s => s.trim());
  };
  if (isCsv) {
    const cols = splitCsv(lines[0]).map(c => c.toLowerCase());
    const pi = cols.findIndex(c => /payload|data|url|value|content|link/.test(c));
    const ni = cols.findIndex(c => /name|label|title|caption/.test(c));
    for (let i = 1; i < lines.length; i++) {
      const cells = splitCsv(lines[i]);
      const p = cells[pi >= 0 ? pi : (cols.length > 1 ? 1 : 0)] || '';
      if (!p) continue;
      rows.push({ name: (ni >= 0 ? cells[ni] : '') || '', payload: p });
    }
  } else {
    for (const l of lines) rows.push({ name: '', payload: l });
  }
  return rows;
}

let batchBusy = false;
async function runBatch() {
  if (batchBusy) return;
  const rows = parseBatch($('batchIn').value);
  const log = $('batchLog');
  if (!rows.length) { log.innerHTML = '<span class="er">Nothing to do. Paste some lines or drop a CSV.</span>'; return; }
  batchBusy = true; $('batchRun').disabled = true;
  log.innerHTML = `<span class="in">${rows.length} codes queued. Generating and verifying every one…</span>`;
  const withCap = $('batchCaption').checked, withSvg = $('batchSvg').checked, withSheet = $('batchSheet').checked;
  const base = currentOpts();
  const files = [];
  const sheetItems = [];
  const failed = [];
  const used = new Set();
  const c = document.createElement('canvas');

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const opts = { ...base, caption: withCap ? (row.name || '') : '', frame: withCap && row.name ? (base.frame === 'none' ? 'none' : base.frame) : (base.frame === 'banner' || base.frame === 'pill' ? 'plate' : base.frame) };
    let model = null;
    try { model = buildModel(row.payload, opts.ec); } catch (e) { }
    if (!model) { failed.push([row.payload, 'too much data']); continue; }
    if (!verifyModel(model, opts, row.payload).pass) { failed.push([row.payload, 'failed verification']); continue; }
    renderToCanvas(c, model, opts, 1200);
    let stub = (row.name || row.payload).replace(/^https?:\/\//, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase().slice(0, 46) || 'code';
    let name = stub, k = 2;
    while (used.has(name)) name = stub + '-' + (k++);
    used.add(name);
    const blob = await canvasBlob(c);
    files.push({ name: 'png/' + name + '.png', data: new Uint8Array(await blob.arrayBuffer()) });
    if (withSvg) files.push({ name: 'svg/' + name + '.svg', data: new TextEncoder().encode(renderToSvg(model, opts)) });
    if (withSheet) sheetItems.push({ model, opts });
    if (i % 5 === 0 || i === rows.length - 1) {
      $('batchBar').style.width = Math.round(((i + 1) / rows.length) * 100) + '%';
      log.innerHTML = `<span class="in">${i + 1} / ${rows.length}</span> · <span class="ok">${files.length ? used.size : 0} verified</span>` +
        (failed.length ? ` · <span class="er">${failed.length} failed</span>` : '');
      await new Promise(r => setTimeout(r, 0));
    }
  }

  if (withSheet && sheetItems.length) {
    const pdf = await contactSheet(sheetItems);
    files.push({ name: 'contact-sheet.pdf', data: new Uint8Array(await pdf.arrayBuffer()) });
  }
  const manifest = ['name,payload,status'];
  rows.forEach(r => manifest.push(`"${(r.name || '').replace(/"/g, '""')}","${r.payload.replace(/"/g, '""')}",` +
    (failed.find(f => f[0] === r.payload) ? 'FAILED' : 'verified')));
  files.push({ name: 'manifest.csv', data: new TextEncoder().encode(manifest.join('\n')) });

  if (!files.length) { log.innerHTML = '<span class="er">Everything failed. Loosen the styling and try again.</span>'; }
  else {
    download(zip(files), 'phuck-qr-batch.zip');
    log.innerHTML = `<span class="ok">${used.size} codes generated and verified.</span>` +
      (failed.length ? `<br><span class="er">${failed.length} refused to scan and were left out:</span><br>` +
        failed.slice(0, 20).map(f => `<span class="er">· ${esc(f[0].slice(0, 60))} — ${f[1]}</span>`).join('<br>') : '') +
      `<br><span class="in">ZIP downloaded. manifest.csv lists every row and its result.</span>`;
  }
  $('batchBar').style.width = '100%';
  batchBusy = false; $('batchRun').disabled = false;
}

async function contactSheet(items) {
  const [pw, ph] = PAGE.letter;
  const cellW = (CFG.printMm / 25.4) * 72, gap = 16, marginPt = 40;
  const cols = Math.max(1, Math.floor((pw - marginPt * 2 + gap) / (cellW + gap)));
  const pages = [];
  let ops = [], images = {}, idx = 0, rowH = 0, startY = marginPt + 26;
  const lj = logoJpeg(currentOpts().bg);
  let col = 0, y = startY;
  const flushPage = () => { if (ops.length) pages.push({ w: pw, h: ph, ops, images: lj ? { Im1: lj } : {} }); ops = []; };
  for (const it of items) {
    const geo = buildGeometry(it.model, it.opts);
    const lay = layout(geo, it.opts);
    const cellH = cellW * (lay.h / lay.w);
    if (y + cellH > ph - marginPt) { flushPage(); y = startY; col = 0; }
    const ox = marginPt + col * (cellW + gap);
    const painter = PdfPainter(ops, cellW / lay.w, ox, y, ph, []);
    compose(painter, geo, lay, { ...it.opts, transparent: false }, lj ? 'Im1' : null);
    col++;
    if (col >= cols) { col = 0; y += cellH + gap; }
    rowH = cellH;
    idx++;
  }
  flushPage();
  pages.forEach((p, i) => p.ops.push('q', '0.55 0.55 0.6 rg', 'BT', '/F1 8 Tf',
    `1 0 0 1 ${f2(40)} ${f2(ph - 34)} Tm`, `(PHUCK QR contact sheet - page ${i + 1} of ${pages.length}) Tj`, 'ET', 'Q'));
  return buildPdf(pages);
}
