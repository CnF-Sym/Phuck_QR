/* =============================================================================
   WIRING
   ========================================================================== */
function setType(id) {
  typeId = id; rawOverride = null; resetRawEditor();
  $('typeGrid').querySelectorAll('.type').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.t === id)));
  buildForm();
}
/** Leave hand-edit mode: the form is in charge again. */
function resetRawEditor() {
  const ta = $('rawOut'); if (!ta) return;
  ta.readOnly = true; $('editRaw').textContent = 'Edit by hand';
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
    saveCfg(); if (after) after(); markLook(); render();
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
    saveCfg(); markLook(); render();
  });
  h.addEventListener('change', () => {
    const v = normHex(h.value);
    if (v) {
      CFG[cfgKey] = v;
      c.value = CFG[cfgKey];
      if (cfgKey === 'eyeColor') eyeColorPinned = true;
      if (cfgKey === 'fg') syncEyes();
      saveCfg(); markLook(); render();
    } else if (h.value.trim()) say('info', 'Colours look like #FF2F9B — six digits after the #.');
    h.value = CFG[cfgKey].toUpperCase();
  });
}
function rangeBind(id, valId, cfgKey, fmt) {
  const r = $(id), v = $(valId);
  r.value = CFG[cfgKey];
  const upd = () => { v.textContent = fmt(r.value); };
  r.setAttribute('aria-valuetext', fmt(r.value));
  upd();
  r.addEventListener('input', () => { CFG[cfgKey] = +r.value; upd(); r.setAttribute('aria-valuetext', fmt(r.value)); saveCfg(); render(); });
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
    if (rawOverride !== null) { rawOverride = null; resetRawEditor(); }
    if (e.target.type === 'checkbox' || e.target.tagName === 'SELECT') buildForm();
    render();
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
      try { loadProject(p); $('projectName').value = p.name || ''; } catch (err) { say('oops', err.message); }
    }
    if (del) {
      const p = readProjects().find(x => x.id === del.dataset.projectDelete);
      if (p && confirm(`Delete “${p.name}”? This only removes the local saved copy.`)) {
        if (privateSessionActive()) { say('info', 'Private session is on — turn it off to change saved projects.'); return; }
        writeProjects(readProjects().filter(x => x.id !== p.id)); renderProjects(); say('saved', 'Project deleted.');
      }
    }
  });
  wireDrop($('projectDrop'), $('projectFile'), importProject);
  renderProjects();
  $('historyEnabled').checked = CFG.historyEnabled;
  $('historyEnabled').addEventListener('change', e => { CFG.historyEnabled = e.target.checked; lastHistorySignature = ''; saveCfg(); renderHistory(); if (CFG.historyEnabled && currentPayload && verifyStatus !== 'bad') recordHistory('Created', { payload: currentPayload, style: `${CFG.module}/${CFG.eye}/${CFG.gradient}` }); });
  $('historyClear').addEventListener('click', () => { if (confirm('Clear all locally remembered created and decoded codes?')) { try { localStorage.removeItem(HISTORY_KEY); } catch (e) {} lastHistorySignature = ''; renderHistory(); } });
  $('historyList').addEventListener('click', e => { const b = e.target.closest('[data-history-open]'); if (b) openHistory(b.dataset.historyOpen); });
  renderHistory();
  $('privateSession').checked = false;
  $('privateSession').addEventListener('change', e => {
    // Nothing is deleted — private just means nothing new gets written until
    // it is switched off or the app closes.
    if (!e.target.checked) CFG.privateSession = false;
    saveCfg();
    CFG.privateSession = e.target.checked;
    document.body.classList.toggle('private', CFG.privateSession);
    $('netStatus').textContent = CFG.privateSession ? 'private session · nothing saved' : 'no network calls made';
    renderProjects(); renderHistory();
    say('info', CFG.privateSession ? 'Private session on. Nothing new is saved until you turn it off or quit.' : 'Private session off. Projects and settings save again.');
  });
  $('clearLocalData').addEventListener('click', () => { if (confirm('Delete every saved project and all activity from this Mac? This can’t be undone.')) clearLocalData(); });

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
  $('frame').addEventListener('change', e => {
    CFG.frame = e.target.value; saveCfg(); render();
    if ((CFG.frame === 'banner' || CFG.frame === 'pill') && !$('caption').value.trim()) say('info', 'Banner and pill frames show your caption — type one below.');
  });
  $('gradient').value = CFG.gradient;
  $('gradient').addEventListener('change', e => { CFG.gradient = e.target.value; $('gradientToRow').classList.toggle('muted-row', CFG.gradient === 'none'); saveCfg(); markLook(); render(); });
  $('gradientToRow').classList.toggle('muted-row', CFG.gradient === 'none');
  buildLooks();
  $('looks').addEventListener('click', e => { const b = e.target.closest('[data-look]'); if (b) applyLook(b.dataset.look); });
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
    if (!isSafeImageFile(f)) { $('logoFile').value = ''; say('oops', 'Choose a PNG, JPEG, WebP, or GIF under 8 MB.'); return; }
    const rd = new FileReader();
    rd.onload = () => {
      const img = new Image();
      img.onload = () => {
        if (!img.naturalWidth || !img.naturalHeight || img.naturalWidth * img.naturalHeight > MAX_IMAGE_PIXELS) { $('logoFile').value = ''; say('oops', 'That image is too large to use as a logo.'); return; }
        logoImg = img; logoDataUrl = rd.result; $('logoClear').disabled = false; $('logoFile').value = ''; render();
        say('info', EC_ORDER.indexOf(CFG.ec) < 3 ? 'Logo in. Error correction is on H while it’s there.' : 'Logo in.');
      };
      img.onerror = () => say('oops', "Couldn't read that image.");
      img.src = rd.result;
    };
    rd.readAsDataURL(f);
  });
  $('logoClear').addEventListener('click', () => {
    logoImg = null; logoDataUrl = null; $('logoFile').value = ''; $('logoClear').disabled = true; render();
  });

  // raw
  $('copyRaw').addEventListener('click', () => copyText($('rawOut').value, 'Payload copied.'));
  $('editRaw').addEventListener('click', () => {
    const ta = $('rawOut');
    if (ta.readOnly) { ta.readOnly = false; ta.focus(); $('editRaw').textContent = 'Back to the form'; }
    else { rawOverride = null; resetRawEditor(); render(); }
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
  $('batchStop').addEventListener('click', () => { batchCancel = true; $('batchStop').hidden = true; });
  $('batchClear').addEventListener('click', () => { if (batchBusy) return; $('batchIn').value = ''; $('batchBar').style.width = '0'; $('batchLog').textContent = 'Cleared.'; });
  $('batchIn').addEventListener('input', () => { if (batchBusy) return; const n = parseBatch($('batchIn').value).length; $('batchLog').innerHTML = n ? `<span class="in">${n} code${n === 1 ? '' : 's'} ready.</span> The style settings from Studio apply to every one.` : 'Nothing running. The style settings from the Studio tab apply to every code.'; });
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
    if (it) { e.preventDefault(); showTab('decode'); decodeImage(it.getAsFile()); }
  });

  // relay
  $('relayMake').addEventListener('click', () => {
    const target = validWebUrl($('relayTarget').value);
    if (!target) { say('oops', 'Enter a complete http:// or https:// destination first.'); return; }
    download(new Blob([relayHtml(target.href)], { type: 'text/html' }), 'index.html');
    say('saved', 'Redirect page downloaded. Upload it to the printed address.');
  });
  $('relayToStudio').addEventListener('click', () => {
    const printed = validWebUrl($('relayUrl').value); if (!printed) { say('oops', 'Enter a complete http:// or https:// printed address first.'); return; }
    setType('url'); values.url = { url: printed.href }; buildForm(); buildTypeGrid(); showTab('studio'); render();
  });

  // keyboard
  window.addEventListener('keydown', e => {
    if (!(e.metaKey || e.ctrlKey)) return;
    const k = e.key.toLowerCase();
    if (k === 's') { e.preventDefault(); e.shiftKey ? saveSvg() : savePng(); }
    else if (k === 'p') { e.preventDefault(); savePdf(); }
    else if (k === 'o' && !e.shiftKey) { e.preventDefault(); showTab('decode'); $('decFile').click(); }
    else if (k === 'o' && e.shiftKey) { e.preventDefault(); showTab('projects'); $('projectFile').click(); }
  });

  // seed the demo payload
  values.url = { url: 'https://crackodileandfriends.com' };
  buildForm();
  // Sections remember whether you left them open or closed.
  const FOLDS_KEY = 'phuckqr.folds.v1', FOLD_IDS = ['foldStyle', 'foldCustom', 'foldTech', 'foldRaw'];
  let folds = {}; try { folds = JSON.parse(localStorage.getItem(FOLDS_KEY) || '{}') || {}; } catch (e) {}
  FOLD_IDS.forEach(id => {
    const el = $(id); if (!el) return;
    el.open = typeof folds[id] === 'boolean' ? folds[id] : id === 'foldStyle';
    el.addEventListener('toggle', () => {
      folds[id] = el.open;
      if (!privateSessionActive()) { try { localStorage.setItem(FOLDS_KEY, JSON.stringify(folds)); } catch (e) {} }
    });
  });
  $('safeDesign').hidden = true;
  render();
}

function wireDrop(drop, input, handle) {
  drop.setAttribute('role', 'button'); drop.tabIndex = 0;
  drop.addEventListener('click', () => input.click());
  drop.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
  // Reset after reading so choosing the same file again still works.
  input.addEventListener('change', e => { const f = e.target.files[0]; if (f) handle(f); input.value = ''; });
  ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => { const f = e.dataTransfer.files[0]; if (f) handle(f); });
}

// A file dropped anywhere outside a drop zone must not replace the app with
// that file. Drop zones handle their own drops.
['dragover', 'drop'].forEach(ev => window.addEventListener(ev, e => { if (!e.target.closest || !e.target.closest('.drop')) e.preventDefault(); }));

/* The Mac app calls this when a .phuckqr file is opened from Finder. */
window.phuckqrOpenProject = function (text, name) {
  try { const p = validateProject(JSON.parse(text)); loadProject(p); $('projectName').value = p.name || ''; say('saved', 'Opened ' + (name || 'project') + '.'); }
  catch (e) { say('oops', e.message || 'Could not read that project.'); }
};

document.addEventListener('DOMContentLoaded', init);
