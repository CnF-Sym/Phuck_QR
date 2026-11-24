/* =============================================================================
   BATCH
   ========================================================================== */
/** RFC 4180 CSV: quoted fields may hold commas, doubled quotes and even
 *  line breaks (a vCard or a Wi-Fi note in one cell). */
function csvRows(text) {
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
      else cur += ch;
    } else if (ch === '"' && cur.trim() === '') { q = true; cur = ''; }
    else if (ch === ',') { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cur); rows.push(row); row = []; cur = '';
    } else cur += ch;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows.map(r => r.map(c => c.trim())).filter(r => r.some(c => c !== ''));
}
const PAYLOAD_COL = /^(payload|data|url|link|value|content|text|code|qr)$/i;
const NAME_COL = /^(name|label|title|caption|filename)$/i;
function parseBatch(raw) {
  const text = String(raw || '').replace(/^﻿/, '');   // Excel puts a BOM on UTF-8 CSVs
  const first = (text.split(/\r?\n/).find(l => l.trim()) || '').trim();
  if (!first) return [];
  const headCells = csvRows(first)[0] || [];
  const hasHeader = headCells.some(c => PAYLOAD_COL.test(c) || NAME_COL.test(c));
  const isCsv = hasHeader && (headCells.length > 1 || /"/.test(text));
  const rows = [];
  if (isCsv) {
    const all = csvRows(text);
    const cols = all[0].map(c => c.toLowerCase());
    const pi = cols.findIndex(c => PAYLOAD_COL.test(c));
    const ni = cols.findIndex(c => NAME_COL.test(c));
    const payloadAt = pi >= 0 ? pi : (cols.length > 1 ? (ni === 0 ? 1 : 0) : 0);
    for (const cells of all.slice(1)) {
      const p = cells[payloadAt] || '';
      if (!p) continue;
      rows.push({ name: ni >= 0 && ni !== payloadAt ? (cells[ni] || '') : '', payload: p });
    }
  } else {
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    // a lone header like "url" on the first line is a label, not a code
    for (const l of (hasHeader ? lines.slice(1) : lines)) rows.push({ name: '', payload: l });
  }
  return rows;
}
/** Spreadsheet apps run cells that start with = + - @ as formulas. A QR
 *  payload in the manifest is data, so it is quoted as text. */
function csvCell(v) {
  let s = String(v == null ? '' : v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}

let batchBusy = false, batchCancel = false;
async function runBatch() {
  if (batchBusy) return;
  try { await runBatchInner(); }
  catch (e) { $('batchLog').innerHTML = '<span class="er">Something went wrong: ' + esc(e && e.message || e) + '. Nothing was saved.</span>'; }
  finally { batchBusy = false; $('batchRun').disabled = false; $('batchStop').hidden = true; }
}
async function runBatchInner() {
  const rows = parseBatch($('batchIn').value);
  const log = $('batchLog');
  if (!rows.length) { log.innerHTML = '<span class="er">Nothing to do. Paste some lines or drop a CSV.</span>'; return; }
  batchBusy = true; batchCancel = false; $('batchRun').disabled = true; $('batchStop').hidden = false;
  log.innerHTML = `<span class="in">${rows.length} codes queued. Generating and verifying every one…</span>`;
  const withCap = $('batchCaption').checked, withSvg = $('batchSvg').checked, withSheet = $('batchSheet').checked;
  const base = currentOpts();
  const files = [];
  const sheetItems = [];
  const failed = [];
  const fileFor = [];
  const used = new Set();
  const c = document.createElement('canvas');

  const status = new Array(rows.length).fill('');
  let made = 0;
  for (let i = 0; i < rows.length; i++) {
    if (i % 5 === 0) {   // keep the window responsive and the Stop button live
      $('batchBar').style.width = Math.round((i / rows.length) * 100) + '%';
      log.innerHTML = `<span class="in">${i} / ${rows.length}</span> · <span class="ok">${made} verified</span>` +
        (failed.length ? ` · <span class="er">${failed.length} failed</span>` : '');
      await new Promise(r => setTimeout(r, 0));
    }
    if (batchCancel) break;
    const row = rows[i];
    const opts = { ...base, caption: withCap ? (row.name || '') : '', frame: withCap && row.name ? (base.frame === 'none' ? 'none' : base.frame) : (base.frame === 'banner' || base.frame === 'pill' ? 'plate' : base.frame) };
    let model = null;
    try { model = buildModel(row.payload, opts.ec); } catch (e) { }
    if (!model) { failed.push([row.payload, 'too much data']); status[i] = 'FAILED: too much data'; continue; }
    if (!verifyModel(model, opts, row.payload).pass) { failed.push([row.payload, 'failed verification']); status[i] = 'FAILED: did not scan'; continue; }
    renderToCanvas(c, model, opts, 1200);
    let stub = (row.name || row.payload).replace(/^https?:\/\//, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase().slice(0, 46) || 'code';
    let name = stub, k = 2;
    while (used.has(name)) name = stub + '-' + (k++);
    used.add(name); fileFor[i] = 'png/' + name + '.png';
    const blob = await canvasBlob(c);
    files.push({ name: 'png/' + name + '.png', data: new Uint8Array(await blob.arrayBuffer()) });
    if (withSvg) files.push({ name: 'svg/' + name + '.svg', data: new TextEncoder().encode(renderToSvg(model, opts)) });
    if (withSheet) sheetItems.push({ model, opts });
    status[i] = 'verified'; made++;
  }

  if (withSheet && sheetItems.length) {
    const pdf = await contactSheet(sheetItems);
    files.push({ name: 'contact-sheet.pdf', data: new Uint8Array(await pdf.arrayBuffer()) });
  }
  if (!made) {
    log.innerHTML = batchCancel ? '<span class="er">Stopped. Nothing was saved.</span>' : '<span class="er">Nothing scanned back. Try “Fix it for me” in Studio, then run it again.</span>';
  } else {
    const manifest = ['name,payload,file,status'];
    rows.forEach((r, i) => manifest.push([csvCell(r.name), csvCell(r.payload), csvCell(status[i] === 'verified' ? fileFor[i] : ''), csvCell(status[i] || 'skipped (stopped)')].join(',')));
    files.push({ name: 'manifest.csv', data: new TextEncoder().encode('\uFEFF' + manifest.join('\r\n')) });
    download(zip(files), (CFG.presentationMode === 'home' ? 'phuck-qr' : 'qr-codes') + '-batch.zip');
    log.innerHTML = `<span class="ok">${made} code${made === 1 ? '' : 's'} generated and verified.</span>` +
      (batchCancel ? `<br><span class="er">Stopped early — the ZIP has what was finished.</span>` : '') +
      (failed.length ? `<br><span class="er">${failed.length} refused to scan and were left out:</span><br>` +
        failed.slice(0, 20).map(f => `<span class="er">· ${esc(f[0].slice(0, 60))} — ${f[1]}</span>`).join('<br>') + (failed.length > 20 ? `<br><span class="er">· …and ${failed.length - 20} more (see manifest.csv)</span>` : '') : '') +
      `<br><span class="in">ZIP downloaded. manifest.csv lists every row and its result.</span>`;
  }
  $('batchBar').style.width = '100%';
  batchBusy = false; $('batchRun').disabled = false; $('batchStop').hidden = true;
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
    if (y + cellH > ph - marginPt) { if (col) { y += rowH + gap; col = 0; rowH = 0; } if (y + cellH > ph - marginPt) { flushPage(); y = startY; col = 0; rowH = 0; } }
    const ox = marginPt + col * (cellW + gap);
    const painter = PdfPainter(ops, cellW / lay.w, ox, y, ph, []);
    compose(painter, geo, lay, { ...it.opts, transparent: false }, lj ? 'Im1' : null);
    col++;
    rowH = Math.max(rowH, cellH);   // codes with and without captions differ in height
    if (col >= cols) { col = 0; y += rowH + gap; rowH = 0; }
    idx++;
  }
  flushPage();
  pages.forEach((p, i) => p.ops.push('q', '0.55 0.55 0.6 rg', 'BT', '/F1 8 Tf',
    `1 0 0 1 ${f2(40)} ${f2(ph - 34)} Tm`, `(${pdfText(brandName() + ' contact sheet - page ' + (i + 1) + ' of ' + pages.length)}) Tj`, 'ET', 'Q'));
  return buildPdf(pages);
}
