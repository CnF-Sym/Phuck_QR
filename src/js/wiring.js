/* =============================================================================
   WIRING
   ========================================================================== */
function setType(id) {
  typeId = id; rawOverride = null;
  $('typeGrid').querySelectorAll('.type').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.t === id)));
  buildForm();
}
function showTab(name) {
  document.querySelectorAll('.tab').forEach(t => { const active = t.dataset.tab === name; t.setAttribute('aria-selected', String(active)); t.tabIndex = active ? 0 : -1; });
  document.querySelectorAll('.panel').forEach(p => { p.hidden = p.id !== 'panel-' + name; });
}
function segment(elId, cfgKey, after) {
  const el = $(elId);
  el.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === String(CFG[cfgKey]))));
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    CFG[cfgKey] = b.dataset.v;
    el.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    saveCfg(); if (after) after(); render();
  });
}
/** The eyes follow the code colour until the user deliberately changes them —
 *  otherwise it is far too easy to recolour the modules and leave the finder
 *  patterns invisible against the background, which kills the code silently. */
let eyeColorPinned = false;
function syncEyes() {
  if (eyeColorPinned) return;
  CFG.eyeColor = CFG.fg;
  $('eyeColor').value = CFG.fg; $('eyeHex').value = CFG.fg.toUpperCase();
}
function colorPair(colorId, hexId, cfgKey) {
  const c = $(colorId), h = $(hexId);
  c.value = CFG[cfgKey]; h.value = CFG[cfgKey].toUpperCase();
  c.addEventListener('input', () => {
    CFG[cfgKey] = c.value; h.value = c.value.toUpperCase();
    if (cfgKey === 'eyeColor') eyeColorPinned = true;
    if (cfgKey === 'fg') syncEyes();
    saveCfg(); render();
  });
  h.addEventListener('change', () => {
    let v = h.value.trim(); if (!v.startsWith('#')) v = '#' + v;
    if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) {
      CFG[cfgKey] = v.length === 4 ? '#' + v.slice(1).split('').map(x => x + x).join('') : v;
      c.value = CFG[cfgKey];
      if (cfgKey === 'eyeColor') eyeColorPinned = true;
      if (cfgKey === 'fg') syncEyes();
      saveCfg(); render();
    }
    h.value = CFG[cfgKey].toUpperCase();
  });
}
function rangeBind(id, valId, cfgKey, fmt) {
  const r = $(id), v = $(valId);
  r.value = CFG[cfgKey];
  const upd = () => { v.textContent = fmt(r.value); };
  upd();
  r.addEventListener('input', () => { CFG[cfgKey] = +r.value; upd(); saveCfg(); render(); });
}

function init() {
  buildTypeGrid(); buildForm();

  $('typeGrid').addEventListener('click', e => {
    const b = e.target.closest('.type'); if (!b) return;
    setType(b.dataset.t); render();
  });
  $('typeForm').addEventListener('input', e => {
    const f = e.target.dataset.f; if (!f) return;
    const v = values[typeId] = values[typeId] || {};
    v[f] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    rawOverride = null;
    if (e.target.type === 'checkbox' || e.target.tagName === 'SELECT') buildForm();
    render();
  });
  $('typeForm').addEventListener('change', e => {
    if (e.target.tagName === 'SELECT') { buildForm(); render(); }
  });

  document.querySelector('.tabs').addEventListener('click', e => {
    const t = e.target.closest('.tab'); if (!t) return; showTab(t.dataset.tab);
  });
  document.querySelector('.tabs').addEventListener('keydown', e => {
    const tabs = [...document.querySelectorAll('.tab')], index = tabs.indexOf(document.activeElement);
    if (index < 0) return;
    let next = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (index + 1) % tabs.length;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (index - 1 + tabs.length) % tabs.length;
    if (e.key === 'Home') next = 0;
    if (e.key === 'End') next = tabs.length - 1;
    if (next === null) return;
    e.preventDefault(); showTab(tabs[next].dataset.tab); tabs[next].focus();
  });

  // projects
  $('projectSave').addEventListener('click', saveCurrentProject);
  $('projectExport').addEventListener('click', exportProject);
  $('projectList').addEventListener('click', e => {
    const open = e.target.closest('[data-project-open]'), del = e.target.closest('[data-project-delete]');
    if (open) {
      const p = readProjects().find(x => x.id === open.dataset.projectOpen);
      try { loadProject(p); $('projectName').value = p.name || ''; } catch (err) { say('bad', err.message); }
    }
    if (del) {
      const p = readProjects().find(x => x.id === del.dataset.projectDelete);
      if (p && confirm(`Delete “${p.name}”? This only removes the local saved copy.`)) { writeProjects(readProjects().filter(x => x.id !== p.id)); renderProjects(); }
    }
  });
  wireDrop($('projectDrop'), $('projectFile'), importProject);
  renderProjects();
  $('historyEnabled').checked = CFG.historyEnabled;
  $('historyEnabled').addEventListener('change', e => { CFG.historyEnabled = e.target.checked; saveCfg(); renderHistory(); });
  $('historyClear').addEventListener('click', () => { if (confirm('Clear all locally remembered created and decoded codes?')) { try { localStorage.removeItem(HISTORY_KEY); } catch (e) {} lastHistorySignature = ''; renderHistory(); } });
  $('historyList').addEventListener('click', e => { const b = e.target.closest('[data-history-open]'); if (b) openHistory(b.dataset.historyOpen); });
  renderHistory();
  $('privateSession').checked = privateSessionActive();
  $('privateSession').addEventListener('change', e => {
    CFG.privateSession = e.target.checked;
    if (CFG.privateSession) { try { localStorage.removeItem(PROJECTS_KEY); localStorage.removeItem(HISTORY_KEY); } catch (err) {} }
    saveCfg(); renderProjects(); renderHistory(); announce(CFG.privateSession ? 'Private session enabled. Nothing will be saved locally.' : 'Private session disabled.');
  });
  $('clearLocalData').addEventListener('click', () => { if (confirm('Clear all locally saved projects and activity?')) clearLocalData(); });

  segment('segModule', 'module'); segment('segEye', 'eye');
  segment('segEc', 'ec');
  eyeColorPinned = CFG.eyeColor.toLowerCase() !== CFG.fg.toLowerCase();
  colorPair('fg', 'fgHex', 'fg'); colorPair('bg', 'bgHex', 'bg'); colorPair('eyeColor', 'eyeHex', 'eyeColor'); colorPair('gradientTo', 'gradientToHex', 'gradientTo');
  rangeBind('margin', 'marginVal', 'margin', v => v + ' mod');
  rangeBind('exportPx', 'exportPxVal', 'exportPx', v => v + ' px');
  rangeBind('printMm', 'printMmVal', 'printMm', v => v + ' mm');
  rangeBind('logoSize', 'logoSizeVal', 'logoSize', v => v + '%');

  $('transparent').checked = CFG.transparent;
  $('transparent').addEventListener('change', e => { CFG.transparent = e.target.checked; saveCfg(); render(); });
  $('frame').value = CFG.frame;
  $('frame').addEventListener('change', e => { CFG.frame = e.target.value; saveCfg(); render(); });
  $('gradient').value = CFG.gradient;
  $('gradient').addEventListener('change', e => { CFG.gradient = e.target.value; saveCfg(); render(); });
  $('caption').addEventListener('input', render);
  $('safeDesign').addEventListener('click', makeScanReliable);

  // Office/Home changes personality and surface only; live QR settings remain intact.
  applyPresentationMode();
  $('officeMode').addEventListener('click', () => { CFG.presentationMode = 'office'; CFG.trashTalk = false; applyPresentationMode(); saveCfg(); say('ok'); });
  $('homeMode').addEventListener('click', () => { CFG.presentationMode = 'home'; CFG.trashTalk = true; applyPresentationMode(); saveCfg(); say('ok'); });

  // logo
  $('logoPick').addEventListener('click', () => $('logoFile').click());
  $('logoFile').addEventListener('change', e => {
    const f = e.target.files[0]; if (!f) return;
    if (!isSafeImageFile(f)) { $('logoFile').value = ''; say('bad', 'Choose a PNG, JPEG, WebP, or GIF under 8 MB. SVG is not accepted for safety.'); return; }
    const rd = new FileReader();
    rd.onload = () => {
      const img = new Image();
      img.onload = () => {
        if (!img.naturalWidth || !img.naturalHeight || img.naturalWidth * img.naturalHeight > MAX_IMAGE_PIXELS) { $('logoFile').value = ''; say('bad', 'That image is too large to use as a logo.'); return; }
        logoImg = img; logoDataUrl = rd.result; $('logoClear').disabled = false; render(); announce('Logo added to this QR design.');
      };
      img.onerror = () => say('bad', "Couldn't read that image.");
      img.src = rd.result;
    };
    rd.readAsDataURL(f);
  });
  $('logoClear').addEventListener('click', () => {
    logoImg = null; logoDataUrl = null; $('logoFile').value = ''; $('logoClear').disabled = true; render();
  });

  // raw
  $('copyRaw').addEventListener('click', () => { navigator.clipboard.writeText($('rawOut').value); say('saved', 'Payload copied.'); });
  $('editRaw').addEventListener('click', () => {
    const ta = $('rawOut');
    if (ta.readOnly) { ta.readOnly = false; ta.focus(); $('editRaw').textContent = 'Back to the form'; }
    else { ta.readOnly = true; rawOverride = null; $('editRaw').textContent = 'Edit by hand'; render(); }
  });
  $('rawOut').addEventListener('input', e => { if (!e.target.readOnly) { rawOverride = e.target.value; render(); } });

  // exports
  $('savePng').addEventListener('click', savePng);
  $('saveSvg').addEventListener('click', saveSvg);
  $('savePdf').addEventListener('click', savePdf);
  $('copyPng').addEventListener('click', copyPng);
  $('saveSheet').addEventListener('click', saveSheet);

  // batch
  $('batchRun').addEventListener('click', runBatch);
  $('batchClear').addEventListener('click', () => { $('batchIn').value = ''; $('batchBar').style.width = '0'; $('batchLog').textContent = 'Cleared.'; });
  wireDrop($('batchDrop'), $('batchFile'), file => {
    if (!file || file.size > MAX_BATCH_BYTES) { $('batchLog').textContent = 'That list is too large (2 MB maximum).'; return; }
    const rd = new FileReader();
    rd.onload = () => { $('batchIn').value = rd.result; $('batchLog').innerHTML = `<span class="in">Loaded ${esc(file.name)} — ${parseBatch(rd.result).length} rows.</span>`; };
    rd.readAsText(file);
  });

  // decode
  wireDrop($('decDrop'), $('decFile'), decodeImage);
  window.addEventListener('paste', e => {
    const it = [...(e.clipboardData?.items || [])].find(i => i.type.startsWith('image/'));
    if (it) { showTab('decode'); decodeImage(it.getAsFile()); }
  });

  // relay
  $('relayMake').addEventListener('click', () => {
    const target = validWebUrl($('relayTarget').value);
    if (!target) { say('bad', 'Enter a complete http:// or https:// destination first.'); return; }
    download(new Blob([relayHtml(target.href)], { type: 'text/html' }), 'index.html');
    announce('Redirect page downloaded.');
  });
  $('relayToStudio').addEventListener('click', () => {
    const printed = validWebUrl($('relayUrl').value); if (!printed) { say('bad', 'Enter a complete http:// or https:// printed address first.'); return; }
    setType('url'); values.url = { url: printed.href }; buildForm(); showTab('studio'); render();
  });

  // keyboard
  window.addEventListener('keydown', e => {
    if (!(e.metaKey || e.ctrlKey)) return;
    const k = e.key.toLowerCase();
    if (k === 's') { e.preventDefault(); e.shiftKey ? saveSvg() : savePng(); }
    else if (k === 'p') { e.preventDefault(); savePdf(); }
    else if (k === 'o' && e.shiftKey) { e.preventDefault(); showTab('projects'); $('projectFile').click(); }
  });

  // seed the demo payload
  values.url = { url: 'https://crackodileandfriends.com' };
  buildForm();
  $('foldStyle').open = window.innerWidth > 1200;
  render();
}

function wireDrop(drop, input, handle) {
  drop.addEventListener('click', () => input.click());
  input.addEventListener('change', e => { if (e.target.files[0]) handle(e.target.files[0]); });
  ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => { const f = e.dataTransfer.files[0]; if (f) handle(f); });
}

document.addEventListener('DOMContentLoaded', init);
