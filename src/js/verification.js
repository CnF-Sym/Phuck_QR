/* =============================================================================
   VERIFICATION — decode the finished image back out
   ========================================================================== */
/** Separable box blur over a greyscale plane — stands in for the softness every
 *  real camera adds, which is what closes the pinch points between round modules. */
function boxBlur(src, W, H, r) {
  if (r < 1) return src;
  const tmp = new Float32Array(W * H), out = new Uint8ClampedArray(W * H);
  const d = r * 2 + 1;
  for (let y = 0; y < H; y++) {
    let acc = 0;
    for (let x = -r; x <= r; x++) acc += src[y * W + clamp(x, 0, W - 1)];
    for (let x = 0; x < W; x++) {
      tmp[y * W + x] = acc / d;
      acc += src[y * W + clamp(x + r + 1, 0, W - 1)] - src[y * W + clamp(x - r, 0, W - 1)];
    }
  }
  for (let x = 0; x < W; x++) {
    let acc = 0;
    for (let y = -r; y <= r; y++) acc += tmp[clamp(y, 0, H - 1) * W + x];
    for (let y = 0; y < H; y++) {
      out[y * W + x] = acc / d;
      acc += tmp[clamp(y + r + 1, 0, H - 1) * W + x] - tmp[clamp(y - r, 0, H - 1) * W + x];
    }
  }
  return out;
}

/** Decoders are fussy about scale. Normalise the way a phone camera effectively
 *  does — flatten transparency onto white, resample to a sane size, greyscale,
 *  and flip light-on-dark codes the right way up — then decode. `modulePx` lets
 *  callers say how big one module is so the softening pass is sized correctly. */
function decodeCanvas(canvas, cfg) {
  cfg = cfg || {};
  const targetMax = cfg.targetMax;
  const T = targetMax || 560;
  const big = Math.max(canvas.width, canvas.height);
  let src = canvas;
  if (big > T) {
    const s = T / big;
    const tmp = document.createElement('canvas');
    tmp.width = Math.max(21, Math.round(canvas.width * s));
    tmp.height = Math.max(21, Math.round(canvas.height * s));
    const tctx = tmp.getContext('2d', { willReadFrequently: true });
    tctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in tctx) tctx.imageSmoothingQuality = 'high';
    tctx.fillStyle = '#ffffff';
    tctx.fillRect(0, 0, tmp.width, tmp.height);
    tctx.drawImage(canvas, 0, 0, tmp.width, tmp.height);
    src = tmp;
  }
  const ctx = src.getContext('2d', { willReadFrequently: true });
  let d;
  try { d = ctx.getImageData(0, 0, src.width, src.height); } catch (e) { return null; }
  const px = d.data, W = d.width, H = d.height;

  // flatten alpha onto white, then greyscale
  const grey = new Uint8ClampedArray(W * H);
  for (let i = 0, p = 0; i < px.length; i += 4, p++) {
    const a = px[i + 3] / 255;
    const r = px[i] * a + 255 * (1 - a), g = px[i + 1] * a + 255 * (1 - a), b = px[i + 2] * a + 255 * (1 - a);
    grey[p] = 0.299 * r + 0.587 * g + 0.114 * b;
  }
  // if the border is dark the code is light-on-dark — turn it the right way up
  let sum = 0, n = 0;
  const band = Math.max(1, Math.round(Math.min(W, H) * 0.03));
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (x < band || y < band || x >= W - band || y >= H - band) { sum += grey[y * W + x]; n++; }
    }
  }
  const inverted = n && (sum / n) < 110;
  if (inverted) for (let p = 0; p < grey.length; p++) grey[p] = 255 - grey[p];

  const write = (plane) => {
    for (let p = 0; p < plane.length; p++) {
      const i = p * 4;
      px[i] = px[i + 1] = px[i + 2] = plane[p]; px[i + 3] = 255;
    }
  };
  const attempt = (plane) => {
    write(plane);
    try { return jsQR(px, W, H, { inversionAttempts: 'attemptBoth' }); } catch (e) { return null; }
  };

  let hit = attempt(grey);
  if (hit) return hit;

  // Round modules touch only at their corners. A real camera blurs those joins
  // shut; a raw pixel decoder does not. Soften and re-threshold before giving up.
  const scaleDown = src === canvas ? 1 : (src.width / canvas.width);
  const mod = cfg.modulePx ? cfg.modulePx * scaleDown : 0;
  const radii = mod ? [Math.max(1, Math.round(mod * 0.28)), Math.max(1, Math.round(mod * 0.45))] : [1, 2, 3];
  for (const r of radii) {
    const soft = boxBlur(grey, W, H, r);
    const hard = new Uint8ClampedArray(soft.length);
    for (let p = 0; p < soft.length; p++) hard[p] = soft[p] < 128 ? 0 : 255;
    hit = attempt(hard);
    if (hit) return hit;
  }

  // Phone cameras judge each spot against its neighbourhood, not one fixed
  // cut-off for the whole image. Without this, light colours and gradients
  // (yellow, pastel ends) flip to white and a code a phone reads gets refused.
  // Truly faint codes are still stopped by the contrast floor in render.js.
  const win = mod ? Math.max(4, Math.round(mod * 2)) : 8;
  const softR = mod ? Math.max(1, Math.round(mod * 0.45)) : 2;
  for (const plane of [grey, boxBlur(grey, W, H, softR)]) {
    const local = boxBlur(plane, W, H, win);
    const hard = new Uint8ClampedArray(plane.length);
    for (let p = 0; p < plane.length; p++) {
      hard[p] = plane[p] < local[p] - Math.max(8, local[p] * 0.06) ? 0 : 255;
    }
    hit = attempt(hard);
    if (hit) return hit;
  }
  return null;
}

/** Verify at a realistic camera resolution, not at print resolution. */
function verifyModel(model, opts, expected) {
  const c = $('workCanvas');
  const r = renderToCanvas(c, model, opts, 640);
  const res = decodeCanvas(c, { modulePx: r.scale });
  if (!res) return { pass: false, tight: false };
  const ok = res.data === expected;
  // tightness probe: does it still read once it is small and soft — a code
  // photographed from across the room, not scanned off the screen?
  const small = document.createElement('canvas');
  const sc = 240 / r.W;
  small.width = Math.max(60, Math.round(r.W * sc)); small.height = Math.max(60, Math.round(r.H * sc));
  const sctx = small.getContext('2d', { willReadFrequently: true });
  sctx.imageSmoothingEnabled = true;
  sctx.fillStyle = '#fff'; sctx.fillRect(0, 0, small.width, small.height);
  sctx.drawImage(c, 0, 0, small.width, small.height);
  const soft = decodeCanvas(small, { modulePx: r.scale * sc, targetMax: 400 });
  return { pass: ok, tight: !(soft && soft.data === expected) };
}

function hexToRgb(h) {
  const s = String(h || '#000000').replace('#', '');
  const v = s.length === 3 ? s.split('').map(x => x + x).join('') : s;
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
}
function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrastRatio(a, b) {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
function moduleContrast(opts) {
  const bg = opts.transparent ? '#ffffff' : opts.bg;
  let worst = Math.min(contrastRatio(opts.fg, bg), contrastRatio(opts.eyeColor || opts.fg, bg));
  if (opts.gradient && opts.gradient !== 'none') worst = Math.min(worst, contrastRatio(opts.gradientTo, bg));
  return worst;
}
