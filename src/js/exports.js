/* =============================================================================
   FILE OUT
   ========================================================================== */
function download(blobOrUrl, name) {
  const url = typeof blobOrUrl === 'string' ? blobOrUrl : URL.createObjectURL(blobOrUrl);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  if (typeof blobOrUrl !== 'string') setTimeout(() => URL.revokeObjectURL(url), 4000);
}
function canvasBlob(canvas) { return new Promise(res => canvas.toBlob(res, 'image/png')); }

async function savePng() {
  if (!ensureVerified()) return;
  const c = document.createElement('canvas');
  renderToCanvas(c, currentModel, currentOptsCache, CFG.exportPx);
  download(await canvasBlob(c), fileStub() + '.png');
  say('saved', 'Scan-verified PNG downloaded.');
}
function saveSvg() {
  if (!ensureVerified()) return;
  const svg = renderToSvg(currentModel, currentOptsCache);
  download(new Blob([svg], { type: 'image/svg+xml' }), fileStub() + '.svg');
  say('saved', 'Scan-verified SVG downloaded.');
}
async function copyPng() {
  if (!ensureVerified()) return;
  const c = document.createElement('canvas');
  renderToCanvas(c, currentModel, currentOptsCache, 1200);
  // The Mac app hands the image straight to the system pasteboard; a browser
  // uses the Clipboard API.
  const bridge = nativeBridge('cnfClipboard');
  if (bridge) { bridge.postMessage({ kind: 'png', data: c.toDataURL('image/png') }); say('saved', 'On the clipboard.'); return; }
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': canvasBlob(c) })]);
    say('saved', 'On the clipboard.');
  } catch (e) { say('oops', 'Clipboard refused — use PNG instead.'); }
}
function nativeBridge(name) {
  try { return window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers[name] || null; } catch (e) { return null; }
}
/** Copy text everywhere the app offers a Copy button. */
function copyText(text, done) {
  const bridge = nativeBridge('cnfClipboard');
  if (bridge) { bridge.postMessage({ kind: 'text', data: String(text) }); say('saved', done); return; }
  const fallback = () => {
    const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.className = 'sr';
    document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
    ta.remove(); ok ? say('saved', done) : say('oops', 'Clipboard refused — select the text and copy it by hand.');
  };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(String(text)).then(() => say('saved', done), fallback);
  else fallback();
}

/* ---------- minimal PDF writer (no dependencies) -------------------------- */
function buildPdf(pages) {
  // pages: [{w,h,ops:[],images:{name:{jpeg:Uint8Array,w,h}}}]
  const objs = [];
  const add = (s) => (objs.push(s), objs.length); // returns 1-based obj number
  const enc = new TextEncoder();
  const chunks = [];
  let pos = 0;
  const out = (s) => { const b = typeof s === 'string' ? enc.encode(s) : s; chunks.push(b); pos += b.length; };

  const nPages = pages.length;
  const catalogN = 1, pagesN = 2, fontN = 3;
  let next = 4;
  const pageMeta = pages.map(p => {
    const meta = { pageN: next++, contentN: next++, imgs: [], forms: [] };
    for (const name in (p.images || {})) meta.imgs.push({ name, n: next++ });
    for (const name in (p.forms || {})) meta.forms.push({ name, n: next++ });
    return meta;
  });

  const body = {};
  body[catalogN] = `<< /Type /Catalog /Pages ${pagesN} 0 R >>`;
  body[pagesN] = `<< /Type /Pages /Kids [${pageMeta.map(m => m.pageN + ' 0 R').join(' ')}] /Count ${nPages} >>`;
  body[fontN] = `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>`;

  pages.forEach((p, i) => {
    const m = pageMeta[i];
    const xobj = m.imgs.concat(m.forms).map(x => `/${x.name} ${x.n} 0 R`).join(' ');
    const resources = `<< /Font << /F1 ${fontN} 0 R >> ${xobj ? '/XObject << ' + xobj + ' >>' : ''} >>`;
    body[m.pageN] = `<< /Type /Page /Parent ${pagesN} 0 R /MediaBox [0 0 ${f2(p.w)} ${f2(p.h)}] ` +
      `/Resources ${resources} /Contents ${m.contentN} 0 R >>`;
    const stream = p.ops.join('\n');
    body[m.contentN] = { dict: `<< /Length ${enc.encode(stream).length} >>`, stream: enc.encode(stream) };
    m.imgs.forEach(x => {
      const im = p.images[x.name];
      body[x.n] = {
        dict: `<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB ` +
          `/BitsPerComponent 8 /Filter /DCTDecode /Length ${im.jpeg.length} >>`,
        stream: im.jpeg
      };
    });
    // A form is the code drawn once and then stamped wherever it is needed —
    // a hundred stickers cost one copy of the geometry, not a hundred.
    m.forms.forEach(x => {
      const fm = p.forms[x.name];
      const s = enc.encode(fm.ops.join('\n'));
      body[x.n] = {
        dict: `<< /Type /XObject /Subtype /Form /FormType 1 /BBox [0 0 ${f2(fm.w)} ${f2(fm.h)}] ` +
          `/Resources ${resources.replace(new RegExp('/' + x.name + ' \\d+ 0 R'), '')} /Length ${s.length} >>`,
        stream: s
      };
    });
  });

  const maxObj = next - 1;
  out('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  const offsets = new Array(maxObj + 1).fill(0);
  for (let i = 1; i <= maxObj; i++) {
    offsets[i] = pos;
    const o = body[i];
    if (typeof o === 'string') out(`${i} 0 obj\n${o}\nendobj\n`);
    else { out(`${i} 0 obj\n${o.dict}\nstream\n`); out(o.stream); out('\nendstream\nendobj\n'); }
  }
  const xref = pos;
  let x = `xref\n0 ${maxObj + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= maxObj; i++) x += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  out(x);
  out(`trailer\n<< /Size ${maxObj + 1} /Root ${catalogN} 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  let total = 0; chunks.forEach(c => total += c.length);
  const buf = new Uint8Array(total); let off = 0;
  chunks.forEach(c => { buf.set(c, off); off += c.length; });
  return new Blob([buf], { type: 'application/pdf' });
}

function logoJpeg(bgHex) {
  if (!logoImg) return null;
  // Same shape as the logo itself; compose() places it without stretching.
  const aspect = logoImg.naturalWidth / logoImg.naturalHeight || 1;
  const W = aspect >= 1 ? 768 : Math.max(16, Math.round(768 * aspect)), H = aspect >= 1 ? Math.max(16, Math.round(768 / aspect)) : 768;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgHex; ctx.fillRect(0, 0, W, H);
  ctx.drawImage(logoImg, 0, 0, W, H);
  const url = c.toDataURL('image/jpeg', 0.92);
  const bin = atob(url.split(',')[1]);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return { jpeg: arr, w: W, h: H };
}

const PAGE = { letter: [612, 792], a4: [595.28, 841.89] };

function pdfPageForCode(model, opts, paper, widthMm, opts2) {
  const [pw, ph] = PAGE[paper] || PAGE.letter;
  const geo = buildGeometry(model, opts);
  const lay = layout(geo, opts);
  const wpt = (widthMm / 25.4) * 72;
  const scale = wpt / lay.w;
  const ox = (pw - lay.w * scale) / 2;
  const oy = (ph - lay.h * scale) / 2;
  const ops = [], res = [];
  const images = {};
  const lj = logoJpeg(opts.transparent ? '#ffffff' : opts.bg);
  if (lj) images.Im1 = lj;
  const painter = PdfPainter(ops, scale, ox, oy, ph, res);
  compose(painter, geo, lay, { ...opts, transparent: false }, lj ? 'Im1' : null);
  if (opts2 && opts2.marks) cropMarks(ops, ox, oy, lay.w * scale, lay.h * scale, ph);
  ops.push('q', '0.55 0.55 0.6 rg', 'BT', '/F1 7 Tf', `1 0 0 1 ${f2(ox)} ${f2(28)} Tm`,
    `(${pdfText('Made with ' + brandName() + ' - CnF Works - offline, no expiry')}) Tj`, 'ET', 'Q');
  return { w: pw, h: ph, ops, images };
}
function cropMarks(ops, x, y, w, h, pageH) {
  const Y = (v) => pageH - v, L = 12, G = 5;
  ops.push('q', '0 0 0 RG', '0.5 w');
  const corners = [[x, y, -1, -1], [x + w, y, 1, -1], [x, y + h, -1, 1], [x + w, y + h, 1, 1]];
  for (const [cx, cy, sx, sy] of corners) {
    ops.push(`${f2(cx + sx * G)} ${f2(Y(cy))} m ${f2(cx + sx * (G + L))} ${f2(Y(cy))} l S`);
    ops.push(`${f2(cx)} ${f2(Y(cy + sy * G))} m ${f2(cx)} ${f2(Y(cy + sy * (G + L)))} l S`);
  }
  ops.push('Q');
}

function savePdf() {
  if (!ensureVerified()) return;
  const page = pdfPageForCode(currentModel, currentOptsCache, 'letter', CFG.printMm, { marks: true });
  download(buildPdf([page]), fileStub() + '.pdf');
  say('saved', `Print-ready PDF at ${CFG.printMm} mm, crop marks included.`);
}

function saveSheet() {
  if (!ensureVerified()) return;
  const opts = { ...currentOptsCache, transparent: false };
  const [pw, ph] = PAGE.letter;
  const geo = buildGeometry(currentModel, opts);
  const lay = layout(geo, opts);
  const cellW = (CFG.printMm / 25.4) * 72;
  const gap = 14, marginPt = 36;
  const cols = Math.max(1, Math.floor((pw - marginPt * 2 + gap) / (cellW + gap)));
  const cellH = cellW * (lay.h / lay.w);
  const rows = Math.max(1, Math.floor((ph - marginPt * 2 + gap) / (cellH + gap)));
  const ops = [], images = {}, forms = {};
  const lj = logoJpeg(opts.bg);
  if (lj) images.Im1 = lj;

  // draw the code once into a form, in its own local coordinate space…
  const cellScale = cellW / lay.w;
  const formOps = [];
  compose(PdfPainter(formOps, cellScale, 0, 0, cellH, []), geo, lay, opts, lj ? 'Im1' : null);
  forms.Fm1 = { w: cellW, h: cellH, ops: formOps };

  // …then stamp it into every cell.
  const totalW = cols * cellW + (cols - 1) * gap, totalH = rows * cellH + (rows - 1) * gap;
  const startX = (pw - totalW) / 2, startY = (ph - totalH) / 2;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const ox = startX + c * (cellW + gap);
      const oy = ph - (startY + r * (cellH + gap)) - cellH;
      ops.push('q', `1 0 0 1 ${f2(ox)} ${f2(oy)} cm`, '/Fm1 Do', 'Q');
    }
  }
  ops.push('q', '0.55 0.55 0.6 rg', 'BT', '/F1 7 Tf', `1 0 0 1 ${f2(marginPt)} 22 Tm`,
    `(${pdfText(cols * rows + ' codes at ' + CFG.printMm + 'mm - ' + brandName() + ' - CnF Works')}) Tj`, 'ET', 'Q');
  download(buildPdf([{ w: pw, h: ph, ops, images, forms }]), fileStub() + '-sheet.pdf');
  say('saved', `Sticker sheet: ${cols * rows} to a page.`);
}

/* ---------- store-only ZIP writer ----------------------------------------- */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function zip(files) { // [{name, data:Uint8Array}]
  const now = new Date();
  const DOS_TIME = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const DOS_DATE = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const enc = new TextEncoder();
  const locals = [], central = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    const crc = crc32(f.data), len = f.data.length;
    const lh = new Uint8Array(30 + name.length);
    const dv = new DataView(lh.buffer);
    dv.setUint32(0, 0x04034b50, true); dv.setUint16(4, 20, true); dv.setUint16(6, 0x0800, true);
    dv.setUint16(8, 0, true); dv.setUint16(10, DOS_TIME, true); dv.setUint16(12, DOS_DATE, true);
    dv.setUint32(14, crc, true); dv.setUint32(18, len, true); dv.setUint32(22, len, true);
    dv.setUint16(26, name.length, true); dv.setUint16(28, 0, true);
    lh.set(name, 30);
    locals.push(lh, f.data);
    const ch = new Uint8Array(46 + name.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true); cv.setUint16(10, 0, true); cv.setUint16(12, DOS_TIME, true); cv.setUint16(14, DOS_DATE, true);
    cv.setUint32(16, crc, true); cv.setUint32(20, len, true); cv.setUint32(24, len, true);
    cv.setUint16(28, name.length, true); cv.setUint32(42, offset, true);
    ch.set(name, 46);
    central.push(ch);
    offset += lh.length + len;
  }
  let cdSize = 0; central.forEach(c => cdSize += c.length);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true);
  ev.setUint32(12, cdSize, true); ev.setUint32(16, offset, true);
  return new Blob([...locals, ...central, end], { type: 'application/zip' });
}
