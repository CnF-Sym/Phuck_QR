/* =============================================================================
   MODEL + OPTIONS
   ========================================================================== */
const EC_ORDER = ['L', 'M', 'Q', 'H'];
let logoImg = null, logoDataUrl = null;

function currentOpts() {
  const cap = $('caption').value.trim();
  let ec = CFG.ec;
  if (logoImg && EC_ORDER.indexOf(ec) < 3) ec = 'H';
  return {
    fg: CFG.fg, bg: CFG.bg, eyeColor: CFG.eyeColor, module: CFG.module, eye: CFG.eye,
    ec, margin: CFG.margin, caption: cap, frame: CFG.frame, logoSize: CFG.logoSize,
    transparent: CFG.transparent, gradient: CFG.gradient, gradientTo: CFG.gradientTo,
    logoAspect: logoImg && logoImg.naturalHeight ? logoImg.naturalWidth / logoImg.naturalHeight : 1
  };
}

function buildModel(text, ec) {
  const qr = qrcode(0, ec);
  qr.addData(text, 'Byte');
  qr.make();
  return qr;
}

/* ---------- render to a canvas at a target pixel size --------------------- */
function renderToCanvas(canvas, model, opts, px) {
  const geo = buildGeometry(model, opts);
  const lay = layout(geo, opts);
  const scale = Math.max(1, Math.floor(px / lay.w));   // whole pixels per module
  const W = Math.round(lay.w * scale), H = Math.round(lay.h * scale);
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, W, H);
  compose(CanvasPainter(ctx, scale, 0, 0), geo, lay, opts, logoImg);
  return { geo, lay, scale, W, H };
}

function renderToSvg(model, opts) {
  const geo = buildGeometry(model, opts);
  const lay = layout(geo, opts);
  const out = [];
  compose(SvgPainter(out), geo, lay, opts, logoDataUrl);
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${f2(lay.w)} ${f2(lay.h)}" width="${f2(lay.w * 8)}" height="${f2(lay.h * 8)}" shape-rendering="geometricPrecision">\n` +
    out.join('\n') + '\n</svg>';
}
