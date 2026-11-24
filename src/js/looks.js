/* =============================================================================
   LOOKS — one-click styles, and "Fix it for me"
   Every preset is checked by the test suite: it has to scan clean, not just
   look good.
   ========================================================================== */
const LOOKS = [
  { id: 'classic',   name: 'Classic',   fg: '#000000', bg: '#ffffff', eyeColor: '#000000', gradient: 'none',       gradientTo: '#000000', module: 'square',  eye: 'square' },
  { id: 'arcade',    name: 'Arcade',    fg: '#5b17d6', bg: '#ffffff', eyeColor: '#5b17d6', gradient: 'diagonal',   gradientTo: '#c4006a', module: 'rounded', eye: 'rounded' },
  { id: 'bubblegum', name: 'Bubblegum', fg: '#b0005c', bg: '#fff0f7', eyeColor: '#6b0038', gradient: 'none',       gradientTo: '#b0005c', module: 'rounded', eye: 'circle' },
  { id: 'slime',     name: 'Slime',     fg: '#1d6b00', bg: '#f3ffe6', eyeColor: '#0c3d00', gradient: 'vertical',   gradientTo: '#00634a', module: 'rounded', eye: 'rounded' },
  { id: 'cyber',     name: 'Cyber',     fg: '#0038c7', bg: '#f0fcff', eyeColor: '#001a5e', gradient: 'horizontal', gradientTo: '#006b85', module: 'square',  eye: 'rounded' },
  { id: 'sunset',    name: 'Sunset',    fg: '#b3261e', bg: '#fff8e7', eyeColor: '#4a148c', gradient: 'diagonal',   gradientTo: '#6a1b9a', module: 'rounded', eye: 'circle' },
  { id: 'comic',     name: 'Comic',     fg: '#141414', bg: '#fff5dc', eyeColor: '#c2185b', gradient: 'none',       gradientTo: '#141414', module: 'square',  eye: 'rounded' },
  { id: 'grape',     name: 'Grape',     fg: '#3d0a73', bg: '#f7f0ff', eyeColor: '#3d0a73', gradient: 'none',       gradientTo: '#3d0a73', module: 'dots',    eye: 'circle' }
];

function buildLooks() {
  const el = $('looks'); if (!el) return;
  el.innerHTML = LOOKS.map(l => {
    const swatch = l.gradient === 'none' ? l.fg : `linear-gradient(135deg, ${l.fg}, ${l.gradientTo})`;
    return `<button type="button" class="look" data-look="${l.id}" aria-pressed="false" title="${esc(l.name)}">` +
      `<span class="look-sw" style="background:${l.bg}"><i style="background:${swatch}"></i><b style="background:${l.eyeColor}"></b></span>` +
      `<span class="look-nm">${esc(l.name)}</span></button>`;
  }).join('');
  markLook();
}
/** Light up the preset that matches the current colours, if any. */
function markLook() {
  const el = $('looks'); if (!el) return;
  const keys = ['fg', 'bg', 'eyeColor', 'gradient', 'module', 'eye'];
  el.querySelectorAll('.look').forEach(b => {
    const l = LOOKS.find(x => x.id === b.dataset.look);
    const on = keys.every(k => String(CFG[k]).toLowerCase() === String(l[k]).toLowerCase()) && (l.gradient === 'none' || CFG.gradientTo.toLowerCase() === l.gradientTo);
    b.setAttribute('aria-pressed', String(on));
  });
}
function applyLook(id) {
  const l = LOOKS.find(x => x.id === id); if (!l) return;
  for (const k of ['fg', 'bg', 'eyeColor', 'gradient', 'gradientTo', 'module', 'eye']) CFG[k] = l[k];
  CFG.transparent = false;
  eyeColorPinned = CFG.eyeColor !== CFG.fg;
  syncControls(); saveCfg(); render();
  announce(l.name + ' look applied.');
}

/** Push every CFG value back into the controls that show it. */
function syncControls() {
  [['fg','fgHex'],['bg','bgHex'],['eyeColor','eyeHex'],['gradientTo','gradientToHex']].forEach(([k,hid]) => { $(k).value = CFG[k]; $(hid).value = CFG[k].toUpperCase(); });
  [['margin','marginVal',v => v + ' mod'],['exportPx','exportPxVal',v => v + ' px'],['printMm','printMmVal',v => v + ' mm'],['logoSize','logoSizeVal',v => v + '%']].forEach(([id,vid,fmt]) => { $(id).value = CFG[id]; $(vid).textContent = fmt(CFG[id]); });
  $('transparent').checked = !!CFG.transparent; $('frame').value = CFG.frame; $('gradient').value = CFG.gradient;
  [['segModule','module'],['segEye','eye'],['segEc','ec']].forEach(([id,k]) => $(id).querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === String(CFG[k])))));
  $('gradientToRow').classList.toggle('muted-row', CFG.gradient === 'none');
  markLook();
}

/* ---------- Fix it for me ----------------------------------------------------
   Changes as little as possible. Each step is tried in order and the code is
   re-checked after every one; it stops at the first clean scan and says
   exactly what it changed. Black-on-white is the last resort, not the first. */
function mixHex(hex, toward, t) {
  const a = hexToRgb(hex), b = hexToRgb(toward);
  return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
/** Darken (or, for light-on-dark codes, lighten) a colour just enough to reach 4.5:1. */
function reachContrast(hex, bg) {
  const target = luminance(bg) >= luminance(hex) ? '#000000' : '#ffffff';
  for (let t = 0; t <= 1.0001; t += 0.05) { const c = mixHex(hex, target, Math.min(1, t)); if (contrastRatio(c, bg) >= 4.5) return c; }
  return target;
}
function checkDesign() {
  const opts = currentOpts(), text = payload();
  if (!text) return { clean: false, ok: false };
  let model; try { model = buildModel(text, opts.ec); } catch (e) { return { clean: false, ok: false }; }
  const v = verifyModel(model, opts, text), ratio = moduleContrast(opts);
  return { ok: v.pass && ratio >= 1.5, clean: v.pass && !v.tight && ratio >= 4 };
}
function makeScanReliable() {
  if (!payload()) { say('empty'); return; }
  const before = JSON.stringify(CFG);
  const changes = [];
  const bg = () => CFG.transparent ? '#ffffff' : CFG.bg;
  const steps = [
    () => { if (CFG.margin < 4) { CFG.margin = 4; return 'widened the quiet zone to 4'; } },
    () => { if (contrastRatio(CFG.fg, bg()) < 4.5) { CFG.fg = reachContrast(CFG.fg, bg()); return 'deepened the code colour'; } },
    () => { if (contrastRatio(CFG.eyeColor, bg()) < 4.5) { CFG.eyeColor = contrastRatio(CFG.fg, bg()) >= 4.5 ? CFG.fg : reachContrast(CFG.eyeColor, bg()); eyeColorPinned = CFG.eyeColor !== CFG.fg; return 'made the corner eyes stand out'; } },
    () => { if (CFG.gradient !== 'none' && contrastRatio(CFG.gradientTo, bg()) < 4.5) { CFG.gradientTo = reachContrast(CFG.gradientTo, bg()); return 'deepened the gradient end'; } },
    () => { if (logoImg && CFG.logoSize > 20) { CFG.logoSize = 20; return 'shrank the logo to 20%'; } },
    () => { if (CFG.module === 'dots') { CFG.module = 'rounded'; return 'swapped dots for rounded modules'; } },
    () => { const i = EC_ORDER.indexOf(CFG.ec); if (i < 3) { CFG.ec = EC_ORDER[Math.min(3, i + 1)]; return 'raised error correction to ' + CFG.ec; } },
    () => { if (logoImg && CFG.logoSize > 14) { CFG.logoSize = 14; return 'shrank the logo to 14%'; } },
    () => { if (CFG.gradient !== 'none') { CFG.gradient = 'none'; return 'dropped the gradient'; } },
    () => { if (CFG.module !== 'square' || CFG.eye !== 'square') { CFG.module = 'square'; CFG.eye = 'square'; return 'went back to square modules'; } },
    () => { CFG.fg = '#000000'; CFG.bg = '#ffffff'; CFG.eyeColor = '#000000'; CFG.transparent = false; eyeColorPinned = false; return 'went back to black on white'; }
  ];
  let result = checkDesign();
  for (const step of steps) {
    if (result.clean) break;
    const what = step();
    if (!what) continue;
    changes.push(what);
    result = checkDesign();
  }
  if (JSON.stringify(CFG) === before) { render(); say('ok', 'Nothing needed fixing.'); return; }
  syncControls(); saveCfg(); render();
  const list = changes.join(', ');
  say(result.clean ? 'ok' : 'warn', 'Fixed: ' + list.charAt(0).toUpperCase() + list.slice(1) + '.');
}
