/* =============================================================================
   MAIN RENDER LOOP
   ========================================================================== */
let currentModel = null, currentOptsCache = null, currentPayload = '', verifyTimer = null;

function setVerdict(cls, text, sub) {
  $('verdict').className = 'verdict ' + cls;
  $('verdictText').textContent = text;
  $('verdictSub').textContent = sub || '';
}
function setExportsEnabled(on) {
  ['savePng', 'saveSvg', 'savePdf', 'copyPng', 'saveSheet'].forEach(id => { $(id).disabled = !on; });
}

function render() {
  const text = payload();
  const opts = currentOpts();
  currentOptsCache = opts;
  currentPayload = text;
  $('rawOut').value = text;
  $('stEc').textContent = opts.ec;
  $('logoSizeRow').hidden = !logoImg;

  if (!text) {
    currentModel = null;
    const c = $('stageCanvas'); const ctx = c.getContext('2d');
    c.width = 312; c.height = 312;
    ctx.fillStyle = '#f2f2f5'; ctx.fillRect(0, 0, 312, 312);
    setVerdict('busy', 'Nothing to encode'); setExportsEnabled(false); verifyStatus = 'none'; clearTimeout(verifyTimer); $('safeDesign').hidden = true;
    $('stVersion').textContent = $('stModules').textContent = $('stBytes').textContent = '—';
    say('empty'); return;
  }

  try { currentModel = buildModel(text, opts.ec); }
  catch (e) {
    currentModel = null; verifyStatus = 'bad'; clearTimeout(verifyTimer); setExportsEnabled(false); $('safeDesign').hidden = true;
    setVerdict('bad', 'Too much data', opts.ec === 'L' ? 'shorten it' : 'shorten it, or lower error correction'); say('huge'); return;
  }

  const bytes = new TextEncoder().encode(text).length;
  const n = currentModel.getModuleCount();
  $('stVersion').textContent = (n - 17) / 4;
  $('stModules').textContent = n + '×' + n;
  $('stBytes').textContent = bytes;

  renderToCanvas($('stageCanvas'), currentModel, opts, 640);
  document.querySelector('.plate').classList.toggle('alpha', !!opts.transparent && opts.frame === 'none');
  updateDpiHint(n + opts.margin * 2);

  // Exports keep their last state while the new design is checked, so the
  // buttons don't flicker on every keystroke. A click while a check is
  // pending runs that check first (see ensureVerified).
  setVerdict('busy', 'Checking it scans…');
  verifyStatus = 'pending';
  clearTimeout(verifyTimer);
  verifyTimer = setTimeout(runVerify, 90);
}

let verifyStatus = 'none';
function runVerify() {
  clearTimeout(verifyTimer);
  if (!currentModel) return verifyStatus;
  const opts = currentOptsCache, text = currentPayload;
  const ratio = moduleContrast(opts);
  const v = verifyModel(currentModel, opts, text);
  if (!v.pass || ratio < 1.5) {   // below 1.5:1 is too faint to trust anywhere, even if it decodes here
    verifyStatus = 'bad';
    setVerdict('bad', 'Will not scan', reasonFor(opts, ratio));
    setExportsEnabled(false); autoSay('bad');
  } else if (v.tight || ratio < 4) {
    verifyStatus = 'warn';
    if (ratio < 4) setVerdict('warn', 'Risky in print', 'scans on screen · contrast ' + ratio.toFixed(1) + ':1, aim for 4:1');
    else setVerdict('warn', 'Scans — but tight', 'fails when small');
    setExportsEnabled(true); autoSay('warn'); recordHistory('Created', { payload: text, style: `${opts.module}/${opts.eye}/${opts.gradient || 'none'} (tight)` });
  } else {
    verifyStatus = 'ok';
    setVerdict('ok', 'Scan verified', 'contrast ' + ratio.toFixed(1) + ':1');
    setExportsEnabled(true); autoSay('ok');
    recordHistory('Created', { payload: text, style: `${opts.module}/${opts.eye}/${opts.gradient || 'none'}` });
  }
  $('safeDesign').hidden = verifyStatus === 'ok';
  return verifyStatus;
}
/** Every export goes through here: nothing that failed the scan check leaves
 *  the app, whether it came from a button or a keyboard shortcut. */
function ensureVerified() {
  if (!currentModel) { say('empty'); return false; }
  const st = verifyStatus === 'pending' ? runVerify() : verifyStatus;
  if (st === 'ok' || st === 'warn') return true;
  say('bad', 'Fix the code before exporting — try “Fix it for me”.');
  return false;
}

function reasonFor(opts, ratio) {
  if (ratio < 2.5) return contrastRatio(opts.eyeColor || opts.fg, opts.transparent ? '#ffffff' : opts.bg) < 2.5 ? 'corner eyes blend into the background' : 'contrast far too low';
  if (logoImg && opts.logoSize > 22) return 'logo too big';
  if (opts.margin < 2) return 'quiet zone too small';
  if (opts.module === 'dots') return 'try square modules';
  return 'loosen the styling';
}

function updateDpiHint(totalModules) {
  // PNGs use whole pixels per module, so the real width can be a little under the slider value.
  const mm = CFG.printMm, px = Math.max(1, Math.floor(CFG.exportPx / totalModules)) * totalModules;
  const dpi = Math.round(px / (mm / 25.4));
  const moduleMm = mm / totalModules;
  const distance = (mm / 1000) * 10; // 10:1 rule of thumb, metres
  const recommendedModuleMm = 0.60;
  const minimumWidth = Math.ceil(totalModules * recommendedModuleMm);

  let level = 'poor', label = 'Poor', detail = 'Increase the printed width before committing this to a print run.';
  if (moduleMm >= 0.80 && dpi >= 300 && CFG.margin >= 4) {
    level = 'excellent'; label = 'Excellent'; detail = 'Comfortable module size, print resolution, and quiet zone.';
  } else if (moduleMm >= 0.60 && dpi >= 300 && CFG.margin >= 4) {
    level = 'good'; label = 'Good'; detail = 'A sensible physical size for normal print use.';
  } else if (moduleMm >= 0.50 && dpi >= 240 && CFG.margin >= 2) {
    level = 'caution'; label = 'Caution'; detail = 'Likely usable, but test the actual printed piece with more than one phone.';
  }

  const reliability = $('printReliability');
  if (reliability) {
    reliability.className = 'print-reliability ' + level;
    reliability.innerHTML = `<span class="print-grade">Estimated print reliability: <b>${label}</b></span>` +
      `<span class="print-detail">${moduleMm.toFixed(2)} mm/module · ${dpi} DPI · recommended width ≥ ${minimumWidth} mm. ${detail}</span>`;
  }

  const warnings = [];
  if (dpi < 300) warnings.push('under 300 DPI — bump the PNG size');
  if (moduleMm < 0.50) warnings.push('modules under 0.5 mm print badly');
  if (CFG.margin < 4) warnings.push('quiet zone under 4 modules');
  $('dpiHint').innerHTML = `At <b>${mm} mm</b> wide the PNG prints at <b>${dpi} DPI</b>, each module <b>${moduleMm.toFixed(2)} mm</b>. ` +
    `Reliable scan distance about <b>${distance.toFixed(1)} m</b>.${warnings.length ? ' <b>' + warnings.join(' · ') + '</b>' : ''}`;
}
