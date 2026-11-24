/* =============================================================================
   PAINTERS
   ========================================================================== */
function CanvasPainter(ctx, scale, ox, oy) {
  const X = (v) => ox + v * scale, Y = (v) => oy + v * scale;
  return {
    kind: 'canvas',
    fillRect(x, y, w, h, r, color) {
      ctx.fillStyle = color;
      ctx.beginPath();
      const p = roundPath(x, y, w, h, [r, r, r, r]);
      trace(p, ctx, X, Y, scale);
      ctx.fill();
    },
    fillPath(path, color) {
      if (!path.length) return;
      ctx.fillStyle = color;
      ctx.beginPath();
      trace(path, ctx, X, Y, scale);
      ctx.fill('nonzero');
    },
    fillGradientPath(path, from, to, bounds, direction) {
      if (!path.length) return;
      const [x, y, w, h] = bounds;
      let x1 = x, y1 = y, x2 = x + w, y2 = y;
      if (direction === 'vertical') { x2 = x; y2 = y + h; }
      if (direction === 'diagonal') { x2 = x + w; y2 = y + h; }
      const g = ctx.createLinearGradient(X(x1), Y(y1), X(x2), Y(y2));
      g.addColorStop(0, from); g.addColorStop(1, to);
      ctx.fillStyle = g; ctx.beginPath(); trace(path, ctx, X, Y, scale); ctx.fill('nonzero');
    },
    text(str, x, y, size, color, align, maxW) {
      ctx.fillStyle = color;
      let px = size * scale;
      ctx.font = `900 ${px}px Nunito, "Avenir Next", system-ui, sans-serif`;
      // The estimate in compose is close; measuring makes it exact on canvas.
      if (maxW) { const w = ctx.measureText(str).width, lim = maxW * scale; if (w > lim) { px *= lim / w; ctx.font = `900 ${px}px Nunito, "Avenir Next", system-ui, sans-serif`; } }
      ctx.textAlign = align || 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(str, X(x), Y(y));
    },
    image(img, x, y, w, h) { ctx.drawImage(img, X(x), Y(y), w * scale, h * scale); }
  };
}
function trace(path, ctx, X, Y, scale) {
  for (const s of path) {
    if (s.c === 'M') ctx.moveTo(X(s.n[0]), Y(s.n[1]));
    else if (s.c === 'L') ctx.lineTo(X(s.n[0]), Y(s.n[1]));
    else if (s.c === 'C') ctx.bezierCurveTo(X(s.n[0]), Y(s.n[1]), X(s.n[2]), Y(s.n[3]), X(s.n[4]), Y(s.n[5]));
    else if (s.c === 'Z') ctx.closePath();
  }
}
const f2 = (v) => (Math.round(v * 1000) / 1000);
function svgD(path) {
  let d = '';
  for (const s of path) {
    if (s.c === 'M') d += `M${f2(s.n[0])} ${f2(s.n[1])}`;
    else if (s.c === 'L') d += `L${f2(s.n[0])} ${f2(s.n[1])}`;
    else if (s.c === 'C') d += `C${f2(s.n[0])} ${f2(s.n[1])} ${f2(s.n[2])} ${f2(s.n[3])} ${f2(s.n[4])} ${f2(s.n[5])}`;
    else d += 'Z';
  }
  return d;
}
function SvgPainter(out) {
  return {
    kind: 'svg',
    fillRect(x, y, w, h, r, color) { out.push(`<path fill="${color}" d="${svgD(roundPath(x, y, w, h, [r, r, r, r]))}"/>`); },
    fillPath(path, color) { if (path.length) out.push(`<path fill="${color}" fill-rule="nonzero" d="${svgD(path)}"/>`); },
    fillGradientPath(path, from, to, bounds, direction) {
      if (!path.length) return;
      const [x, y, w, h] = bounds;
      const id = 'phuckqr-gradient';
      const end = direction === 'vertical' ? [x, y + h] : direction === 'diagonal' ? [x + w, y + h] : [x + w, y];
      out.push(`<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${f2(x)}" y1="${f2(y)}" x2="${f2(end[0])}" y2="${f2(end[1])}"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>`);
      out.push(`<path fill="url(#${id})" fill-rule="nonzero" d="${svgD(path)}"/>`);
    },
    text(str, x, y, size, color, align) {
      out.push(`<text x="${f2(x)}" y="${f2(y)}" font-family="Nunito, 'Avenir Next', system-ui, sans-serif" font-weight="900" font-size="${f2(size)}" fill="${color}" text-anchor="${align === 'left' ? 'start' : 'middle'}" dominant-baseline="central">${esc(str)}</text>`);
    },
    image(dataUrl, x, y, w, h) { out.push(`<image href="${dataUrl}" x="${f2(x)}" y="${f2(y)}" width="${f2(w)}" height="${f2(h)}" preserveAspectRatio="none"/>`); }
  };
}
/* PDF text uses the built-in Helvetica-Bold with WinAnsi encoding. Content
   streams are written as ASCII, so every other character goes in as an octal
   escape of its WinAnsi byte — "Café" stays "Café", not "CafÃ©". Characters
   WinAnsi cannot show (emoji, CJK) become "?" rather than garbage. */
const WINANSI_EXTRA = { 0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87,
  0x02C6: 0x88, 0x2030: 0x89, 0x0160: 0x8A, 0x2039: 0x8B, 0x0152: 0x8C, 0x017D: 0x8E, 0x2018: 0x91, 0x2019: 0x92,
  0x201C: 0x93, 0x201D: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02DC: 0x98, 0x2122: 0x99, 0x0161: 0x9A,
  0x203A: 0x9B, 0x0153: 0x9C, 0x017E: 0x9E, 0x0178: 0x9F };
function pdfText(str) {
  let out = '';
  for (const ch of String(str)) {
    const cp = ch.codePointAt(0);
    let b = (cp >= 0x20 && cp < 0x7F) || (cp >= 0xA0 && cp <= 0xFF) ? cp : WINANSI_EXTRA[cp];
    if (b === undefined) b = 0x3F;
    if (b === 0x28 || b === 0x29 || b === 0x5C) out += '\\' + String.fromCharCode(b);
    else if (b < 0x7F) out += String.fromCharCode(b);
    else out += '\\' + b.toString(8).padStart(3, '0');
  }
  return out;
}
/** PDF painter. Units are points; y is flipped against page height. */
function PdfPainter(ops, scale, ox, oy, pageH, res) {
  const X = (v) => ox + v * scale, Y = (v) => pageH - (oy + v * scale);
  const col = (hex) => {
    const c = hexToRgb(hex);
    return `${f2(c[0] / 255)} ${f2(c[1] / 255)} ${f2(c[2] / 255)}`;
  };
  const emit = (path) => {
    for (const s of path) {
      if (s.c === 'M') ops.push(`${f2(X(s.n[0]))} ${f2(Y(s.n[1]))} m`);
      else if (s.c === 'L') ops.push(`${f2(X(s.n[0]))} ${f2(Y(s.n[1]))} l`);
      else if (s.c === 'C') ops.push(`${f2(X(s.n[0]))} ${f2(Y(s.n[1]))} ${f2(X(s.n[2]))} ${f2(Y(s.n[3]))} ${f2(X(s.n[4]))} ${f2(Y(s.n[5]))} c`);
      else ops.push('h');
    }
  };
  return {
    kind: 'pdf',
    fillRect(x, y, w, h, r, color) { ops.push('q', `${col(color)} rg`); emit(roundPath(x, y, w, h, [r, r, r, r])); ops.push('f', 'Q'); },
    fillPath(path, color) { if (!path.length) return; ops.push('q', `${col(color)} rg`); emit(path); ops.push('f', 'Q'); },
    fillGradientPath(path, from, to, bounds, direction) { this.fillPath(path, from); },
    text(str, x, y, size, color, align) {
      const pts = size * scale;
      const width = pts * 0.55 * str.length;
      const tx = align === 'left' ? X(x) : X(x) - width / 2;
      ops.push('q', `${col(color)} rg`, 'BT', `/F1 ${f2(pts)} Tf`, `1 0 0 1 ${f2(tx)} ${f2(Y(y) - pts * 0.35)} Tm`,
        `(${pdfText(str)}) Tj`, 'ET', 'Q');
    },
    image(name, x, y, w, h) {
      res.push(name);
      ops.push('q', `${f2(w * scale)} 0 0 ${f2(h * scale)} ${f2(X(x))} ${f2(Y(y + h))} cm`, `/${name} Do`, 'Q');
    }
  };
}
