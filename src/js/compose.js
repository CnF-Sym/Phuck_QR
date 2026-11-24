/* =============================================================================
   COMPOSE — draws a full code (frame, modules, eyes, logo, caption)
   ========================================================================== */
function compose(painter, geo, lay, opts, logoRef) {
  const fg = opts.fg, bg = opts.bg, eyeCol = opts.eyeColor || opts.fg;

  if (!opts.transparent || painter.kind === 'pdf') {
    if (opts.frame === 'plate' || opts.frame === 'banner' || opts.frame === 'pill')
      painter.fillRect(0, 0, lay.w, lay.h, 1.6, bg);
    else
      painter.fillRect(0, 0, lay.w, lay.h, 0, bg);
  } else if (opts.frame !== 'none') {
    painter.fillRect(0, 0, lay.w, lay.h, 1.6, bg);
  }

  if (opts.gradient && opts.gradient !== 'none') painter.fillGradientPath(geo.data, fg, opts.gradientTo, [lay.qrX, lay.qrY, lay.q, lay.q], opts.gradient);
  else painter.fillPath(geo.data, fg);
  painter.fillPath(geo.eyes, eyeCol);

  if (logoRef) {
    // Fit the logo inside a square of the chosen size without stretching it.
    const s = lay.q * (opts.logoSize / 100);
    const aspect = opts.logoAspect > 0 ? opts.logoAspect : 1;
    const lw = aspect >= 1 ? s : s * aspect, lh = aspect >= 1 ? s / aspect : s;
    const cx = lay.qrX + lay.q / 2, cy = lay.qrY + lay.q / 2;
    const pad = Math.max(0.6, s * 0.09);
    painter.fillRect(cx - lw / 2 - pad, cy - lh / 2 - pad, lw + pad * 2, lh + pad * 2, Math.min(1.6, Math.min(lw, lh) * 0.16), opts.transparent && painter.kind !== 'pdf' ? '#ffffff' : bg);
    painter.image(logoRef, cx - lw / 2, cy - lh / 2, lw, lh);
  }

  if (lay.hasCap) {
    const capY = lay.qrY + lay.q + (opts.frame === 'pill' ? lay.capPad : 0);
    const cap = opts.caption;
    if (opts.frame === 'banner') {
      const size = fitCaption(cap, lay.capH * 0.56, lay.w - 2);
      painter.fillRect(0, capY + lay.padY * 0.2, lay.w, lay.capH + lay.padY, 0, fg);
      painter.text(cap, lay.w / 2, capY + lay.padY * 0.2 + (lay.capH + lay.padY) / 2, size, bg, 'center', lay.w - 2);
    } else if (opts.frame === 'pill') {
      const maxW = lay.w - lay.padX * 2;
      const size = fitCaption(cap, lay.capH * 0.5, maxW - lay.capH * 0.8);
      const pw = Math.min(maxW, Math.max(lay.q * 0.5, captionWidth(cap, size) + lay.capH * 0.9));
      painter.fillRect((lay.w - pw) / 2, capY, pw, lay.capH, lay.capH / 2, fg);
      painter.text(cap, lay.w / 2, capY + lay.capH / 2, size, bg, 'center', pw - lay.capH * 0.6);
    } else {
      const size = fitCaption(cap, lay.capH * 0.62, lay.w - 2);
      painter.text(cap, lay.w / 2, capY + lay.capH * 0.52, size, fg, 'center', lay.w - 2);
    }
  }
}

/* Captions shrink to fit instead of running off the edge. Heavy display
   type averages a little over half an em per character; 0.66 keeps wide
   capitals (W, M) inside the frame too. */
function captionWidth(str, size) { return String(str).length * size * 0.66; }
function fitCaption(str, size, maxW) {
  const w = captionWidth(str, size);
  return w > maxW && w > 0 ? size * (maxW / w) : size;
}
