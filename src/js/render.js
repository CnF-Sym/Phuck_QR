/* =============================================================================
   MAIN RENDER LOOP
   ========================================================================== */
let currentModel = null, currentOptsCache = null, currentPayload = '', verifyTimer = null;

function setVerdict(cls, text, sub) {
  $('verdict').className = 'verdict ' + cls;
  $('verdictText').textContent = text;
  $('verdictSub').textContent = sub || '';
}
function makeScanReliable() {
  CFG.margin = Math.max(4, CFG.margin);
  CFG.ec = 'H';
  CFG.gradient = 'none';
  CFG.transparent = false;
  CFG.fg = '#000000'; CFG.bg = '#ffffff'; CFG.eyeColor = '#000000'; eyeColorPinned = true;
  if (CFG.logoSize > 12) CFG.logoSize = 12;
  [['fg','fgHex'],['bg','bgHex'],['eyeColor','eyeHex']].forEach(([a,b]) => { $(a).value = CFG[a]; $(b).value = CFG[a].toUpperCase(); });
  $('gradient').value = CFG.gradient; $('transparent').checked = false; $('logoSize').value = CFG.logoSize; $('logoSizeVal').textContent = CFG.logoSize + '%';
  $('margin').value = CFG.margin; $('marginVal').textContent = CFG.margin + ' mod';
  $('segEc').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === CFG.ec)));
  saveCfg(); render(); say('saved', 'Safe scan settings applied. Review the verification badge before exporting.');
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

  if (!text) {
    currentModel = null;
    const c = $('stageCanvas'); const ctx = c.getContext('2d');
    c.width = 312; c.height = 312;
    ctx.fillStyle = '#f2f2f5'; ctx.fillRect(0, 0, 312, 312);
    setVerdict('busy', 'Nothing to encode'); setExportsEnabled(false);
    $('stVersion').textContent = $('stModules').textContent = $('stBytes').textContent = '—';
    say('empty'); return;
  }

  try { currentModel = buildModel(text, opts.ec); }
  catch (e) {
    currentModel = null; setVerdict('bad', 'Too much data'); setExportsEnabled(false); say('huge'); return;
  }

  const bytes = new TextEncoder().encode(text).length;
  const n = currentModel.getModuleCount();
  $('stVersion').textContent = (n - 17) / 4;
  $('stModules').textContent = n + '×' + n;
  $('stBytes').textContent = bytes;

  renderToCanvas($('stageCanvas'), currentModel, opts, 640);
  document.querySelector('.plate').classList.toggle('alpha', !!opts.transparent && opts.frame === 'none');
  updateDpiHint(n + opts.margin * 2);

  setVerdict('busy', 'Checking it scans…');
  setExportsEnabled(false);
  clearTimeout(verifyTimer);
  verifyTimer = setTimeout(() => {
    const ratio = moduleContrast(opts);
    const v = verifyModel(currentModel, opts, text);
    if (!v.pass) {
      setVerdict('bad', 'Will not scan', reasonFor(opts, ratio));
      setExportsEnabled(false); say('bad');
    } else if (v.tight || ratio < 4) {
      setVerdict('warn', 'Scans — but tight', ratio < 4 ? 'contrast ' + ratio.toFixed(1) + ':1' : 'fails when small');
      setExportsEnabled(true); say('warn'); recordHistory('Created', { payload: text, style: `${opts.module}/${opts.eye}/${opts.gradient || 'none'} (tight)` });
    } else {
      setVerdict('ok', 'Scan verified', 'contrast ' + ratio.toFixed(1) + ':1');
      setExportsEnabled(true); say('ok');
      recordHistory('Created', { payload: text, style: `${opts.module}/${opts.eye}/${opts.gradient || 'none'}` });
    }
  }, 90);
}

function reasonFor(opts, ratio) {
  if (ratio < 2.5) return 'contrast far too low';
  if (logoImg && opts.logoSize > 22) return 'logo too big';
  if (opts.margin < 2) return 'quiet zone too small';
  if (opts.module === 'dots') return 'try square modules';
  return 'loosen the styling';
}

function updateDpiHint(totalModules) {
  const mm = CFG.printMm, px = CFG.exportPx;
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
