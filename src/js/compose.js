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
    const s = lay.q * (opts.logoSize / 100);
    const cx = lay.qrX + lay.q / 2, cy = lay.qrY + lay.q / 2;
    const pad = Math.max(0.6, s * 0.09);
    painter.fillRect(cx - s / 2 - pad, cy - s / 2 - pad, s + pad * 2, s + pad * 2, Math.min(1.6, s * 0.16), opts.transparent && painter.kind !== 'pdf' ? '#ffffff' : bg);
    painter.image(logoRef, cx - s / 2, cy - s / 2, s, s);
  }

  if (lay.hasCap) {
    const capY = lay.qrY + lay.q + (opts.frame === 'pill' ? lay.capPad : 0);
    if (opts.frame === 'banner') {
      painter.fillRect(0, capY + lay.padY * 0.2, lay.w, lay.capH + lay.padY, 0, fg);
      painter.text(opts.caption, lay.w / 2, capY + lay.padY * 0.2 + (lay.capH + lay.padY) / 2, lay.capH * 0.56, bg);
    } else if (opts.frame === 'pill') {
      const pw = Math.min(lay.w - lay.padX, Math.max(lay.q * 0.5, opts.caption.length * lay.capH * 0.36));
      painter.fillRect((lay.w - pw) / 2, capY, pw, lay.capH, lay.capH / 2, fg);
      painter.text(opts.caption, lay.w / 2, capY + lay.capH / 2, lay.capH * 0.5, bg);
    } else {
      painter.text(opts.caption, lay.w / 2, capY + lay.capH * 0.52, lay.capH * 0.62, fg);
    }
  }
}
