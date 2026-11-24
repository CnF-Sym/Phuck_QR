/* =============================================================================
   Phuck QR — CnF Works © 2026
   Offline QR studio. One geometry model, three renderers (canvas / SVG / PDF),
   every export decoded back before it saves.
   ========================================================================== */
'use strict';

try { qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8']; } catch (e) {}

// Substituted by build.js from the VERSION file — never hand-edit.
const APP_VERSION = '{{VERSION}}';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const clamp = (v,a,b) => Math.max(a, Math.min(b, v));
const KAPPA = 0.5522847498307936;
const MAX_PROJECT_BYTES = 2 * 1024 * 1024;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_IMAGE_PIXELS = 20 * 1024 * 1024;
const MAX_BATCH_BYTES = 2 * 1024 * 1024;
const SAFE_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
function announce(message) { const el = $('appNotice'); if (el) el.textContent = message; }
function isSafeImageFile(file) { return !!file && SAFE_IMAGE_TYPES.has(String(file.type || '').toLowerCase()) && file.size > 0 && file.size <= MAX_IMAGE_BYTES; }
function validWebUrl(raw) {
  try { const u = new URL(String(raw || '').trim()); return ['http:', 'https:'].includes(u.protocol) ? u : null; }
  catch (e) { return null; }
}

/* ---------- config (best effort; the app works fine without storage) ------ */
const CFG_KEY = 'phuckqr.config.v1';
const PROJECTS_KEY = 'phuckqr.projects.v1';
const PROJECT_SCHEMA = 'cnfworks.phuckqr';
const HISTORY_KEY = 'phuckqr.history.v1';
let CFG = {
  presentationMode: 'home', trashTalk: true, fg: '#000000', bg: '#ffffff', eyeColor: '#000000',
  module: 'square', eye: 'square', ec: 'M', margin: 4, exportPx: 1500,
  printMm: 40, frame: 'none', logoSize: 18, transparent: false,
  gradient: 'none', gradientTo: '#19e5ff', historyEnabled: false, privateSession: false
};
const CFG_DEFAULTS = Object.freeze(Object.assign({}, CFG));
// Settings that belong to this person and this machine. A project file
// someone sends you must never switch history on, end a private session or
// flip the presentation mode.
const PERSONAL_KEYS = ['presentationMode', 'trashTalk', 'historyEnabled', 'privateSession'];
const HEX_RE = /^#[0-9a-f]{6}$/i;
const ENUMS = {
  presentationMode: ['home', 'office'], module: ['square', 'rounded', 'dots'], eye: ['square', 'rounded', 'circle'],
  ec: ['L', 'M', 'Q', 'H'], frame: ['none', 'plate', 'banner', 'pill'], gradient: ['none', 'horizontal', 'vertical', 'diagonal']
};
const RANGES = { margin: [0, 10], exportPx: [300, 4000], printMm: [10, 200], logoSize: [8, 30] };
function normHex(v) {
  let s = String(v || '').trim(); if (!s.startsWith('#')) s = '#' + s;
  if (/^#[0-9a-f]{3}$/i.test(s)) s = '#' + s.slice(1).split('').map(x => x + x).join('');
  return HEX_RE.test(s) ? s.toLowerCase() : null;
}
/** Anything read from storage or a project file is untrusted: wrong types,
 *  out-of-range numbers and unknown values fall back to the defaults. */
function sanitizeConfig() {
  for (const k of ['fg', 'bg', 'eyeColor', 'gradientTo']) CFG[k] = normHex(CFG[k]) || CFG_DEFAULTS[k];
  for (const [k, list] of Object.entries(ENUMS)) if (!list.includes(CFG[k])) CFG[k] = CFG_DEFAULTS[k];
  for (const [k, [lo, hi]] of Object.entries(RANGES)) { const n = Math.round(Number(CFG[k])); CFG[k] = Number.isFinite(n) ? clamp(n, lo, hi) : CFG_DEFAULTS[k]; }
  for (const k of ['trashTalk', 'transparent', 'historyEnabled', 'privateSession']) CFG[k] = CFG[k] === true;
}
function mergeKnownConfig(raw, skip) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return;
  for (const key of Object.keys(CFG)) {
    if (skip && skip.includes(key)) continue;
    if (Object.prototype.hasOwnProperty.call(raw, key)) CFG[key] = raw[key];
  }
  sanitizeConfig();
}
try { const s = localStorage.getItem(CFG_KEY); if (s) { const raw = JSON.parse(s); mergeKnownConfig(raw); if (raw && !raw.presentationMode) CFG.presentationMode = raw.trashTalk === false ? 'office' : 'home'; } } catch (e) {}
// A private session lasts until the app closes. It is never restored.
CFG.privateSession = false;
CFG.trashTalk = CFG.presentationMode === 'home';
let saveTimer = null;
function saveCfg() {
  clearTimeout(saveTimer);
  if (privateSessionActive()) return;   // private means private: settings are not written either
  saveTimer = setTimeout(() => { try { localStorage.setItem(CFG_KEY, JSON.stringify(Object.assign({}, CFG, { privateSession: false }))); } catch (e) {} }, 400);
}
function privateSessionActive() { return !!CFG.privateSession; }
function clearLocalData() {
  try { localStorage.removeItem(CFG_KEY); localStorage.removeItem(PROJECTS_KEY); localStorage.removeItem(HISTORY_KEY); localStorage.removeItem('phuckqr.folds.v1'); } catch (e) {}
  lastHistorySignature = ''; renderProjects(); renderHistory(); announce('All locally saved projects and history were cleared.');
  say('saved', 'Saved projects and activity cleared from this Mac.');
}

/* ---------- local activity ------------------------------------------------
   History is deliberately opt-in and easy to erase because QR payloads may
   contain Wi-Fi passwords, phone numbers, and private links. */
let lastHistorySignature = '';
function readHistory() { try { const h = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); return Array.isArray(h) ? h : []; } catch (e) { return []; } }
function writeHistory(history) { if (privateSessionActive()) return; try { localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, 40))); } catch (e) {} }
function historyWhen(iso) { try { return new Date(iso).toLocaleString(); } catch (e) { return ''; } }
function historySnippet(s) { const x = String(s || '').replace(/\s+/g, ' ').trim(); return x.length > 70 ? x.slice(0, 69) + '…' : x; }
function recordHistory(kind, data) {
  if (!CFG.historyEnabled || privateSessionActive() || !data || !data.payload) return;
  const sig = kind + '|' + data.payload + '|' + (data.style || '');
  if (sig === lastHistorySignature) return;
  lastHistorySignature = sig;
  const item = Object.assign({ id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random(), kind, savedAt: new Date().toISOString() }, data);
  writeHistory([item].concat(readHistory().filter(x => x.payload !== item.payload || x.kind !== item.kind)));
  renderHistory();
}
function renderHistory() {
  const list = $('historyList'); if (!list) return;
  const history = readHistory();
  list.innerHTML = history.map(h => `<div class="history-item ${esc(String(h.kind || '').toLowerCase())}"><div><div class="history-kind">${esc(h.kind || 'Activity')}</div><div class="history-payload" title="${esc(h.payload || '')}">${esc(historySnippet(h.payload))}</div><div class="history-date">${esc(historyWhen(h.savedAt))}</div></div><button class="btn ghost" data-history-open="${esc(h.id)}">Open</button></div>`).join('');
  $('historyStatus').textContent = CFG.historyEnabled ? (history.length ? `${history.length} local item${history.length === 1 ? '' : 's'}. Clear them whenever you want.` : 'Nothing remembered yet. Local only.') : 'Activity history is off. Nothing new will be stored.';
}
function openHistory(id) {
  const h = readHistory().find(x => x.id === id); if (!h) return;
  setType('text'); values.text = { text: h.payload || '' }; rawOverride = h.payload || ''; buildForm(); showTab('studio'); render();
}

/* ---------- projects -----------------------------------------------------
   Named projects live locally. A .phuckqr export is deliberately plain JSON:
   durable, inspectable, and not hostage to this application. */
function readProjects() {
  try { const p = JSON.parse(localStorage.getItem(PROJECTS_KEY) || '[]'); return Array.isArray(p) ? p.filter(x => x && typeof x === 'object' && x.id) : []; }
  catch (e) { return []; }
}
function writeProjects(projects) { if (privateSessionActive()) return false; try { localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects)); return true; } catch (e) { return false; } }
function safeProjectName(s) { return String(s || '').trim().replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').slice(0, 80); }
function projectPayload(name) {
  return {
    schema: PROJECT_SCHEMA, version: 1, name: safeProjectName(name) || 'Untitled QR',
    savedAt: new Date().toISOString(), typeId, values, rawOverride,
    caption: $('caption').value, cfg: shareableCfg(), logoDataUrl
  };
}
function shareableCfg() { const c = Object.assign({}, CFG); PERSONAL_KEYS.forEach(k => delete c[k]); return c; }
function projectFileName(name) { return (safeProjectName(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'phuck-qr-project') + '.phuckqr'; }
function validateProject(p) {
  if (!p || typeof p !== 'object' || Array.isArray(p) || p.schema !== PROJECT_SCHEMA || p.version !== 1 || !TYPES.some(t => t.id === p.typeId)) throw new Error('That is not a compatible Phuck QR project.');
  if (p.values && (typeof p.values !== 'object' || Array.isArray(p.values) || JSON.stringify(p.values).length > 500000)) throw new Error('That project contains too much form data.');
  if (p.cfg && (typeof p.cfg !== 'object' || Array.isArray(p.cfg) || Object.keys(p.cfg).some(k => !Object.prototype.hasOwnProperty.call(CFG, k)))) throw new Error('That project has invalid settings.');
  if (p.logoDataUrl && (typeof p.logoDataUrl !== 'string' || p.logoDataUrl.length > MAX_PROJECT_BYTES * 1.37 || !/^data:image\/(png|jpeg|webp|gif);base64,/i.test(p.logoDataUrl))) throw new Error('That project has an unsupported logo image.');
  return p;
}
function renderProjects() {
  const list = $('projectList'); if (!list) return;
  const projects = readProjects().sort((a,b) => String(b.savedAt || '').localeCompare(String(a.savedAt || '')));
  list.innerHTML = projects.map(p => {
    const id = esc(p.id), date = p.savedAt ? new Date(p.savedAt).toLocaleString() : 'Unknown date';
    return `<div class="project-item"><div><div class="project-name">${esc(p.name || 'Untitled QR')}</div><div class="project-meta">${esc(p.typeId || 'text')} · ${esc(date)}</div></div><div class="project-actions"><button class="btn ghost" data-project-open="${id}">Open</button><button class="btn ghost" data-project-delete="${id}" title="Delete project">×</button></div></div>`;
  }).join('');
  $('projectStatus').textContent = privateSessionActive() ? `Private session: nothing new is saved.${projects.length ? ' Your ' + projects.length + ' saved project' + (projects.length === 1 ? ' is' : 's are') + ' still here to open.' : ''}` : (projects.length ? `${projects.length} saved project${projects.length === 1 ? '' : 's'} on this Mac.` : 'Nothing saved yet. Make something worth keeping.');
}
/** Form values from a file: only known types, only plain text or on/off. */
function cleanValues(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const t of TYPES) {
    const v = raw[t.id]; if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
    const bag = {};
    for (const f of t.fields) {
      const x = v[f.id];
      if (f.kind === 'check') { if (typeof x === 'boolean') bag[f.id] = x; }
      else if (f.kind === 'select') { if (f.opts.some(o => o[0] === x)) bag[f.id] = x; }
      else if (typeof x === 'string') bag[f.id] = x.slice(0, 4000);
    }
    out[t.id] = bag;
  }
  return out;
}
function loadProject(p) {
  validateProject(p);
  // Apply only the known configuration keys. Project files are portable input,
  // not a license to alter object prototypes or introduce hidden state.
  mergeKnownConfig(p.cfg, PERSONAL_KEYS);
  typeId = p.typeId; values = cleanValues(p.values); rawOverride = typeof p.rawOverride === 'string' ? p.rawOverride : null;
  $('caption').value = typeof p.caption === 'string' ? p.caption.slice(0, 48) : '';
  const apply = () => {
    buildTypeGrid(); buildForm(); resetRawEditor(); syncControls();
    $('logoClear').disabled = !logoImg; eyeColorPinned = CFG.eyeColor.toLowerCase() !== CFG.fg.toLowerCase(); saveCfg(); showTab('studio'); render();
  };
  logoImg = null; logoDataUrl = p.logoDataUrl || null;
  if (!logoDataUrl) return apply();
  const img = new Image(); img.onload = () => { logoImg = img; apply(); }; img.onerror = () => { logoDataUrl = null; apply(); say('info', 'The saved logo could not be read, so it was left out.'); }; img.src = logoDataUrl;
}
function saveCurrentProject() {
  const name = safeProjectName($('projectName').value) || 'Untitled QR';
  const projects = readProjects(); const prior = projects.find(p => String(p.name).toLowerCase() === name.toLowerCase());
  const p = projectPayload(name); p.id = prior ? prior.id : (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random());
  const next = projects.filter(x => x.id !== p.id).concat(p);
  if (privateSessionActive()) { say('info', 'Private session is on, so nothing is saved. Download a project file instead.'); return; }
  if (!writeProjects(next)) { say('oops', 'Could not save locally. Download a project file instead.'); return; }
  $('projectName').value = name; renderProjects(); say('saved', 'Project saved on this Mac.');
}
function exportProject() { const name = safeProjectName($('projectName').value) || fileStub(); download(new Blob([JSON.stringify(projectPayload(name), null, 2)], {type:'application/json'}), projectFileName(name)); say('saved', 'Portable project file downloaded.'); }
function importProject(file) {
  if (!file || file.size > MAX_PROJECT_BYTES) { say('oops', 'That project file is too large (2 MB maximum).'); return; }
  const rd = new FileReader(); rd.onload = () => { try { const p = validateProject(JSON.parse(rd.result)); loadProject(p); $('projectName').value = p.name || ''; say('saved', 'Project opened.'); announce('Project opened.'); } catch (e) { say('oops', e.message || 'Could not read that project.'); } }; rd.readAsText(file);
}

/* ---------- trash talk ---------------------------------------------------- */
const TALK = {
  ok: ["Phucking A, champ. Looks like we got a winner.",
       "That's the phucking ticket. Print it before you get ideas.",
       "Clean scan. Even I can't complain.",
       "Beautiful. First try. The camera can read it, the printer can read it, everybody's happy.",
       "You did it. Don't touch another damn setting."],
  warn: ["What the phuck? It reads, but barely. Don't push your luck.",
         "Yeah, it'll go. But one more cute little design choice and we're both walking.",
         "It scans, but it's sweatin' harder than a cab in July.",
         "Look pal, it's tight. Print this too small and you own the consequences.",
         "It's alive, technically. Leave it alone before it changes its mind."],
  bad: ["Duh phuck is that? That wouldn't scan with a thousand suns on it.",
        "What the Phuck? That ain't right. Fix the code.",
        "Forget it, champ. That's not a QR code; that's a cry for help.",
        "Dead. No scan. You wanna print a coaster, go nuts.",
        "Hey genius, the camera can't read vibes. Give it some contrast."],
  empty: ["Whaddaya want from me? Give me something to encode.",
          "You gave me bupkis. Type something, pal.",
          "Empty. I ain't making a QR code outta fresh air.",
          "C'mon, champ. Even a cab needs an address."],
  huge: ["Jesus, it's a QR code, not War and Peace. Shorten it.",
         "What the hell you put in there, the phone book? Cut it down.",
         "Forget it. That payload's got more baggage than LaGuardia."],
  busy: ["Hold your horses, I'm drawing the little squares.",
         "Lemme work, pal.",
         "Hang on. This thing's gotta count every damn box.",
         "One second. I got it."],
  saved: ["There ya go. Saved. No account, no bullshit.",
          "That's the phucking ticket. It's yours now.",
          "Done. Get it to the printer.",
          "Saved locally. Nobody saw a damn thing.",
          "Bada bing. Exported clean."]
};
const PLAIN = {
  ok: "Scan verified — the exported image decodes correctly.",
  warn: "Scan verified, but the settings are close to the limit.",
  bad: "This code did not decode. Adjust the settings before printing.",
  empty: "Enter content to generate a code.",
  huge: "Too much data for a QR code — shorten the content.",
  busy: "Generating…",
  saved: "Saved. Nothing was uploaded."
};
const OFFICE = {
  ok: ["Scan verified. An unusually efficient use of company time.", "Approved. The little squares have met expectations.", "Verified and ready. Please enjoy this modest operational victory."],
  warn: ["It works, though the margins are approaching a performance review.", "Verified, but keep the print size sensible. We all have limits."],
  bad: ["This code did not decode. Even the copier has concerns.", "No scan. Let’s make a less ambitious square pattern."],
  empty: ["Enter content to generate a code. The form is ready when you are."],
  huge: ["That is more data than this code can comfortably carry. Please shorten it."],
  busy: ["Generating. The squares are aligning with departmental procedure."],
  saved: ["Saved locally. No account, no upload, no meeting required."]
};
const pick = (a) => a[Math.floor(Math.random() * a.length)];
// A specific message ("Fixed: …", "PNG saved") stays up for a few seconds
// instead of being replaced by the routine verdict quip that follows it.
let talkHoldUntil = 0;
function autoSay(kind) { if (Date.now() >= talkHoldUntil) say(kind); }
function say(kind, extra) {
  const el = $('talk');
  if (extra) talkHoldUntil = Date.now() + 4000;
  const voice = CFG.presentationMode === 'home' ? TALK : OFFICE;
  // 'info' and 'oops' are plain messages with no wisecrack in front.
  const quip = kind === 'info' || kind === 'oops' ? '' : pick(voice[kind] || voice.busy || [PLAIN[kind] || '']);
  el.textContent = [quip, extra || ''].filter(Boolean).join(' ');
  el.className = 'talk' + (kind === 'bad' || kind === 'oops' ? ' bad' : '');
  if (extra) announce(extra);
}

// Office mode is a different product name, not just a different palette: every
// place the name is visible has to move together, or the switch leaks.
const NAMES = {
  home:   { full: 'PHUCK QR',     foot: 'Phuck QR',     mark: 'Phuck <span class="qr">QR</span>',
            pdf: 'Phuck PDF',     heic: 'Phuck HEIC' },
  office: { full: 'PHRIENDLY QR', foot: 'Phriendly QR', mark: 'Phriendly <span class="qr">QR</span>',
            pdf: 'Phriendly PDF', heic: 'Phriendly Convert' },
};

function brandName() { return (CFG.presentationMode === 'home' ? NAMES.home : NAMES.office).foot; }

function applyPresentationMode() {
  const home = CFG.presentationMode === 'home';
  const n = home ? NAMES.home : NAMES.office;
  document.body.dataset.mode = home ? 'home' : 'office';
  $('homeMode').setAttribute('aria-pressed', String(home));
  $('officeMode').setAttribute('aria-pressed', String(!home));
  $('wordmark').innerHTML = n.mark;
  $('wordmark').hidden = home;
  $('tagline').innerHTML = home
    ? 'codes that don\'t expire.<br><b>data that never leaves the machine.</b>'
    : 'reliable codes, locally made.<br><b>no account. no upload. no nonsense.</b>';

  // The browser tab is the part a colleague reads over your shoulder.
  document.title = n.full.replace('PHRIENDLY QR', 'Phriendly QR') + ' \u2014 CnF Works';
  const ver = $('verLine');
  if (ver) ver.textContent = n.foot + ' v' + APP_VERSION;
  document.querySelectorAll('.pname').forEach((el) => { el.textContent = n.full; });
  document.querySelectorAll('.sib-pdf').forEach((el) => { el.textContent = n.pdf; });
  document.querySelectorAll('.sib-heic').forEach((el) => { el.textContent = n.heic; });
}
