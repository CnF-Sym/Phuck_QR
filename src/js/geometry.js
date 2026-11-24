/* =============================================================================
   GEOMETRY — one model, three renderers
   Path commands are in MODULE units. {c:'M'|'L'|'C'|'Z'}
   ========================================================================== */
function P(c, ...n) { return { c, n }; }
function rectPath(x, y, w, h, reverse) {
  return reverse
    ? [P('M', x, y), P('L', x, y + h), P('L', x + w, y + h), P('L', x + w, y), P('Z')]
    : [P('M', x, y), P('L', x + w, y), P('L', x + w, y + h), P('L', x, y + h), P('Z')];
}
function circlePath(cx, cy, r, reverse) {
  const k = r * KAPPA, s = reverse ? -1 : 1;
  return [
    P('M', cx, cy - r),
    P('C', cx + k * s, cy - r, cx + r * s, cy - k, cx + r * s, cy),
    P('C', cx + r * s, cy + k, cx + k * s, cy + r, cx, cy + r),
    P('C', cx - k * s, cy + r, cx - r * s, cy + k, cx - r * s, cy),
    P('C', cx - r * s, cy - k, cx - k * s, cy - r, cx, cy - r),
    P('Z')
  ];
}
// rounded rect with per-corner radii [tl,tr,br,bl]
function roundPath(x, y, w, h, rr, reverse) {
  const [a, b, c, d] = rr.map(r => Math.min(r, w / 2, h / 2));
  const K = KAPPA;
  const seq = [
    P('M', x + a, y),
    P('L', x + w - b, y), b ? P('C', x + w - b + b * K, y, x + w, y + b - b * K, x + w, y + b) : null,
    P('L', x + w, y + h - c), c ? P('C', x + w, y + h - c + c * K, x + w - c + c * K, y + h, x + w - c, y + h) : null,
    P('L', x + d, y + h), d ? P('C', x + d - d * K, y + h, x, y + h - d + d * K, x, y + h - d) : null,
    P('L', x, y + a), a ? P('C', x, y + a - a * K, x + a - a * K, y, x + a, y) : null,
    P('Z')
  ].filter(Boolean);
  return reverse ? reversePath(seq) : seq;
}
function reversePath(seq) {
  // reverse winding so it punches a hole under the non-zero fill rule
  const pts = [];
  let cur = null;
  for (const s of seq) {
    if (s.c === 'M') { cur = [s.n[0], s.n[1]]; pts.push({ p: cur.slice(), cin: null }); }
    else if (s.c === 'L') { cur = [s.n[0], s.n[1]]; pts.push({ p: cur.slice(), cin: null }); }
    else if (s.c === 'C') { cur = [s.n[4], s.n[5]]; pts.push({ p: cur.slice(), cin: [s.n[0], s.n[1], s.n[2], s.n[3]] }); }
  }
  const out = [P('M', pts[pts.length - 1].p[0], pts[pts.length - 1].p[1])];
  for (let i = pts.length - 1; i > 0; i--) {
    const seg = pts[i];
    const prev = pts[i - 1];
    if (seg.cin) out.push(P('C', seg.cin[2], seg.cin[3], seg.cin[0], seg.cin[1], prev.p[0], prev.p[1]));
    else out.push(P('L', prev.p[0], prev.p[1]));
  }
  out.push(P('Z'));
  return out;
}

const isFinder = (r, c, n) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);

/** Build the module + eye paths for a QR model. Coordinates are module units,
 *  offset by the quiet-zone margin. */
function buildGeometry(model, opts) {
  const n = model.getModuleCount();
  const m = opts.margin;
  const dark = (r, c) => (r >= 0 && c >= 0 && r < n && c < n) ? model.isDark(r, c) : false;
  const data = [];
  const eyes = [];

  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!dark(r, c) || isFinder(r, c, n)) continue;
      const x = c + m, y = r + m;
      if (opts.module === 'dots') {
        data.push(...circlePath(x + 0.5, y + 0.5, 0.5));
      } else if (opts.module === 'rounded') {
        const up = dark(r - 1, c), dn = dark(r + 1, c), lf = dark(r, c - 1), rt = dark(r, c + 1);
        const R = 0.5;
        data.push(...roundPath(x, y, 1, 1, [
          (!up && !lf) ? R : 0, (!up && !rt) ? R : 0, (!dn && !rt) ? R : 0, (!dn && !lf) ? R : 0
        ]));
      } else {
        data.push(...rectPath(x, y, 1, 1));
      }
    }
  }

  for (const [oy, ox] of [[0, 0], [0, n - 7], [n - 7, 0]]) {
    const x = ox + m, y = oy + m;
    if (opts.eye === 'circle') {
      eyes.push(...circlePath(x + 3.5, y + 3.5, 3.5));
      eyes.push(...circlePath(x + 3.5, y + 3.5, 2.5, true));
      eyes.push(...circlePath(x + 3.5, y + 3.5, 1.5));
    } else if (opts.eye === 'rounded') {
      eyes.push(...roundPath(x, y, 7, 7, [2, 2, 2, 2]));
      eyes.push(...roundPath(x + 1, y + 1, 5, 5, [1.4, 1.4, 1.4, 1.4], true));
      eyes.push(...roundPath(x + 2, y + 2, 3, 3, [1, 1, 1, 1]));
    } else {
      eyes.push(...rectPath(x, y, 7, 7));
      eyes.push(...rectPath(x + 1, y + 1, 5, 5, true));
      eyes.push(...rectPath(x + 2, y + 2, 3, 3));
    }
  }
  return { data, eyes, n, total: n + m * 2 };
}

/* ---------- layout: where the code, caption and frame sit ------------------ */
function layout(geo, opts) {
  const q = geo.total;                 // code block, module units
  const hasCap = !!opts.caption;
  let padX = 0, padY = 0, capH = 0, capPad = 0;
  if (opts.frame === 'plate') { padX = padY = 1.6; if (hasCap) capH = 3.0; }
  if (opts.frame === 'banner' && hasCap) { padX = padY = 1.2; capH = 3.4; }
  if (opts.frame === 'pill' && hasCap) { padX = padY = 1.4; capH = 3.6; capPad = 1.0; }
  if (opts.frame === 'none' && hasCap) { capH = 3.0; }
  const w = q + padX * 2;
  const h = q + padY * 2 + (capH ? capH + (opts.frame === 'pill' ? capPad : 0) : 0);
  return { w, h, qrX: padX, qrY: padY, q, capH, capPad, padX, padY, hasCap };
}
