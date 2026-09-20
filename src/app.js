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
function mergeKnownConfig(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return;
  for (const key of Object.keys(CFG)) if (Object.prototype.hasOwnProperty.call(raw, key)) CFG[key] = raw[key];
}
try { const s = localStorage.getItem(CFG_KEY); if (s) mergeKnownConfig(JSON.parse(s)); } catch (e) {}
// Keep existing installations' cab-driver choice when upgrading to Office/Home.
if (!['office', 'home'].includes(CFG.presentationMode)) CFG.presentationMode = CFG.trashTalk === false ? 'office' : 'home';
CFG.trashTalk = CFG.presentationMode === 'home';
let saveTimer = null;
function saveCfg() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { try { localStorage.setItem(CFG_KEY, JSON.stringify(CFG)); } catch (e) {} }, 400);
}
function privateSessionActive() { return !!CFG.privateSession; }
function clearLocalData() {
  try { localStorage.removeItem(CFG_KEY); localStorage.removeItem(PROJECTS_KEY); localStorage.removeItem(HISTORY_KEY); } catch (e) {}
  lastHistorySignature = ''; renderProjects(); renderHistory(); announce('All locally saved projects and history were cleared.');
}

/* ---------- local activity ------------------------------------------------
   History is deliberately opt-out and easy to erase because QR payloads may
   contain Wi-Fi passwords, phone numbers, and private links. */
let lastHistorySignature = '';
function readHistory() { if (privateSessionActive()) return []; try { const h = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); return Array.isArray(h) ? h : []; } catch (e) { return []; } }
function writeHistory(history) { if (privateSessionActive()) return; try { localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, 40))); } catch (e) {} }
function historyWhen(iso) { try { return new Date(iso).toLocaleString(); } catch (e) { return ''; } }
function historySnippet(s) { const x = String(s || '').replace(/\s+/g, ' ').trim(); return x.length > 70 ? x.slice(0, 69) + '…' : x; }
function recordHistory(kind, data) {
  if (!CFG.historyEnabled || !data || !data.payload) return;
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
  if (privateSessionActive()) return [];
  try { const p = JSON.parse(localStorage.getItem(PROJECTS_KEY) || '[]'); return Array.isArray(p) ? p : []; }
  catch (e) { return []; }
}
function writeProjects(projects) { if (privateSessionActive()) return false; try { localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects)); return true; } catch (e) { return false; } }
function safeProjectName(s) { return String(s || '').trim().replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').slice(0, 80); }
function projectPayload(name) {
  return {
    schema: PROJECT_SCHEMA, version: 1, name: safeProjectName(name) || 'Untitled QR',
    savedAt: new Date().toISOString(), typeId, values, rawOverride,
    caption: $('caption').value, cfg: Object.assign({}, CFG), logoDataUrl
  };
}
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
  $('projectStatus').textContent = privateSessionActive() ? 'Private session: projects are not saved.' : (projects.length ? `${projects.length} saved project${projects.length === 1 ? '' : 's'} on this Mac.` : 'Nothing saved yet. Make something worth keeping.');
}
function loadProject(p) {
  validateProject(p);
  // Apply only the known configuration keys. Project files are portable input,
  // not a license to alter object prototypes or introduce hidden state.
  mergeKnownConfig(p.cfg);
  typeId = p.typeId; values = p.values || {}; rawOverride = typeof p.rawOverride === 'string' ? p.rawOverride : null;
  $('caption').value = p.caption || '';
  const apply = () => {
    buildTypeGrid(); buildForm();
    [['fg','fgHex'],['bg','bgHex'],['eyeColor','eyeHex'],['gradientTo','gradientToHex']].forEach(([k,hid]) => { const c = $(k), h = $(hid); c.value = CFG[k]; h.value = CFG[k].toUpperCase(); });
    [['margin','marginVal',v => v + ' mod'],['exportPx','exportPxVal',v => v + ' px'],['printMm','printMmVal',v => v + ' mm'],['logoSize','logoSizeVal',v => v + '%']].forEach(([id,vid,fmt]) => { $(id).value = CFG[id]; $(vid).textContent = fmt(CFG[id]); });
    $('transparent').checked = !!CFG.transparent; $('frame').value = CFG.frame || 'none'; $('gradient').value = CFG.gradient || 'none';
    [['segModule','module'],['segEye','eye'],['segEc','ec']].forEach(([id,k]) => $(id).querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === String(CFG[k])))));
    $('logoClear').disabled = !logoImg; eyeColorPinned = CFG.eyeColor.toLowerCase() !== CFG.fg.toLowerCase(); saveCfg(); showTab('studio'); render();
  };
  logoImg = null; logoDataUrl = p.logoDataUrl || null;
  if (!logoDataUrl) return apply();
  const img = new Image(); img.onload = () => { logoImg = img; apply(); }; img.onerror = () => { logoDataUrl = null; apply(); say('warn', 'The saved logo could not be read, so it was left out.'); }; img.src = logoDataUrl;
}
function saveCurrentProject() {
  const name = safeProjectName($('projectName').value) || 'Untitled QR';
  const projects = readProjects(); const prior = projects.find(p => String(p.name).toLowerCase() === name.toLowerCase());
  const p = projectPayload(name); p.id = prior ? prior.id : (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random());
  const next = projects.filter(x => x.id !== p.id).concat(p);
  if (!writeProjects(next)) { say('bad', 'Could not save locally. Download a project file instead.'); return; }
  $('projectName').value = name; renderProjects(); say('saved', 'Project saved on this Mac.');
}
function exportProject() { const name = safeProjectName($('projectName').value) || fileStub(); download(new Blob([JSON.stringify(projectPayload(name), null, 2)], {type:'application/json'}), projectFileName(name)); say('saved', 'Portable project file downloaded.'); }
function importProject(file) {
  if (!file || file.size > MAX_PROJECT_BYTES) { say('bad', 'That project file is too large (2 MB maximum).'); return; }
  const rd = new FileReader(); rd.onload = () => { try { const p = validateProject(JSON.parse(rd.result)); loadProject(p); $('projectName').value = p.name || ''; say('saved', 'Project opened.'); announce('Project opened.'); } catch (e) { say('bad', e.message || 'Could not read that project.'); } }; rd.readAsText(file);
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
function say(kind, extra) {
  const el = $('talk');
  const voice = CFG.presentationMode === 'home' ? TALK : OFFICE;
  el.textContent = pick(voice[kind] || voice.busy || [PLAIN[kind] || '']) + (extra ? ' ' + extra : '');
  el.className = 'talk' + (kind === 'bad' ? ' bad' : '');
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

function applyPresentationMode() {
  const home = CFG.presentationMode === 'home';
  const n = home ? NAMES.home : NAMES.office;
  document.body.dataset.mode = home ? 'home' : 'office';
  $('homeMode').setAttribute('aria-pressed', String(home));
  $('officeMode').setAttribute('aria-pressed', String(!home));
  $('wordmark').innerHTML = n.mark;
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

/* =============================================================================
   PAYLOAD TYPES
   ========================================================================== */
const F = {
  text:  (id, label, ph, attrs) => ({ id, label, ph, kind: 'text', attrs }),
  area:  (id, label, ph) => ({ id, label, ph, kind: 'area' }),
  sel:   (id, label, opts) => ({ id, label, kind: 'select', opts }),
  check: (id, label) => ({ id, label, kind: 'check' }),
  dt:    (id, label) => ({ id, label, kind: 'datetime' }),
  half:  (f) => (f.half = true, f)
};
const escField = (s) => String(s || '').replace(/([\\;,:"])/g, '\\$1');
const vc = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([;,])/g, '\\$1');
const ical = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([;,])/g, '\\$1');
const icalDate = (s) => s ? s.replace(/[-:]/g, '').replace(/\.\d+/, '') + '00' : '';

/* Line icons, drawn in currentColor so they pick up the chip's active state. */
const SVG = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICON = {
  link:  SVG('<path d="M9.5 14.5l5-5"/><path d="M11 6.5l1.2-1.2a3.9 3.9 0 015.5 5.5L16.5 12"/><path d="M13 17.5l-1.2 1.2a3.9 3.9 0 01-5.5-5.5L7.5 12"/>'),
  text:  SVG('<path d="M5 6.5h14"/><path d="M5 12h14"/><path d="M5 17.5h9"/>'),
  wifi:  SVG('<path d="M2.6 8.6a14 14 0 0118.8 0"/><path d="M5.8 12.1a9.4 9.4 0 0112.4 0"/><path d="M9 15.6a4.6 4.6 0 016 0"/><circle cx="12" cy="19" r="1.1" fill="currentColor" stroke="none"/>'),
  user:  SVG('<circle cx="12" cy="8" r="3.6"/><path d="M4.8 20a7.2 7.2 0 0114.4 0"/>'),
  mail:  SVG('<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M3.6 7l8.4 6 8.4-6"/>'),
  sms:   SVG('<path d="M4 5.5h16a1 1 0 011 1v8a1 1 0 01-1 1H9l-5 4z"/>'),
  call:  SVG('<path d="M6.2 3.5h3.3l1.7 4.2-2.2 1.4a11.5 11.5 0 005.9 5.9l1.4-2.2 4.2 1.7v3.3a1.7 1.7 0 01-1.8 1.7A16.6 16.6 0 013.5 5.3a1.7 1.7 0 011.7-1.8z"/>'),
  chat:  SVG('<path d="M12 3.6a8.4 8.4 0 00-7.2 12.8L3.6 20.4l4.1-1.2A8.4 8.4 0 1012 3.6z"/><path d="M9.4 9.2l1 2-1 .8a4.4 4.4 0 002.6 2.6l.8-1 2 1v1a1 1 0 01-1.1 1 7.3 7.3 0 01-6.3-6.3 1 1 0 011-1.1z" stroke-width="1.2"/>'),
  pin:   SVG('<path d="M12 21s6.6-6 6.6-10.6a6.6 6.6 0 10-13.2 0C5.4 15 12 21 12 21z"/><circle cx="12" cy="10.2" r="2.4"/>'),
  cal:   SVG('<rect x="3.5" y="5.5" width="17" height="15" rx="2"/><path d="M3.5 10h17"/><path d="M8 3.5v4"/><path d="M16 3.5v4"/>')
};

const TYPES = [
  {
    id: 'url', name: 'Link', icon: ICON.link,
    fields: [
      F.text('url', 'Web address', 'https://crackodileandfriends.com'),
      F.check('utm', 'Add campaign tracking (UTM)'),
      F.half(F.text('utm_source', 'Source', 'flyer')),
      F.half(F.text('utm_medium', 'Medium', 'print')),
      F.text('utm_campaign', 'Campaign', 'summer-2026')
    ],
    show: (v, f) => (f.id.startsWith('utm_') ? !!v.utm : true),
    build(v) {
      let u = (v.url || '').trim();
      if (!u) return '';
      if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = 'https://' + u;
      if (v.utm) {
        const p = [];
        if (v.utm_source) p.push('utm_source=' + encodeURIComponent(v.utm_source));
        if (v.utm_medium) p.push('utm_medium=' + encodeURIComponent(v.utm_medium));
        if (v.utm_campaign) p.push('utm_campaign=' + encodeURIComponent(v.utm_campaign));
        if (p.length) u += (u.includes('?') ? '&' : '?') + p.join('&');
      }
      return u;
    },
    stub: (v) => (v.url || '').replace(/^https?:\/\//, '').replace(/\/.*$/, '')
  },
  {
    id: 'text', name: 'Text', icon: ICON.text,
    fields: [F.area('text', 'Plain text', 'Anything at all. It gets encoded exactly as typed.')],
    build: (v) => v.text || '', stub: (v) => (v.text || '').slice(0, 30)
  },
  {
    id: 'wifi', name: 'Wi-Fi', icon: ICON.wifi,
    fields: [
      F.text('ssid', 'Network name (SSID)', 'Kitchen'),
      F.text('pass', 'Password', ''),
      F.half(F.sel('auth', 'Security', [['WPA', 'WPA / WPA2 / WPA3'], ['WEP', 'WEP'], ['nopass', 'Open — no password']])),
      F.check('hidden', 'Hidden network')
    ],
    show: (v, f) => (f.id === 'pass' ? v.auth !== 'nopass' : true),
    build(v) {
      if (!v.ssid) return '';
      const t = v.auth || 'WPA';
      let s = 'WIFI:T:' + (t === 'nopass' ? 'nopass' : t) + ';S:' + escField(v.ssid) + ';';
      if (t !== 'nopass') s += 'P:' + escField(v.pass) + ';';
      if (v.hidden) s += 'H:true;';
      return s + ';';
    },
    stub: (v) => 'wifi-' + (v.ssid || '')
  },
  {
    id: 'vcard', name: 'Contact', icon: ICON.user,
    fields: [
      F.half(F.text('first', 'First name', 'Ada')), F.half(F.text('last', 'Last name', 'Lovelace')),
      F.half(F.text('org', 'Company', 'CnF Works')), F.half(F.text('title', 'Job title', 'Founder')),
      F.half(F.text('phone', 'Mobile', '+1 555 010 0000', { type: 'tel' })),
      F.half(F.text('work', 'Work phone', '', { type: 'tel' })),
      F.text('email', 'Email', 'hello@cnfworks.com', { type: 'email' }),
      F.text('url', 'Website', 'https://cnfworks.com'),
      F.text('addr', 'Street address', '1 Neon Street'),
      F.half(F.text('city', 'City', 'Brooklyn')), F.half(F.text('zip', 'Postcode', '11201')),
      F.half(F.text('region', 'State / region', 'NY')), F.half(F.text('country', 'Country', 'USA')),
      F.area('note', 'Note', '')
    ],
    build(v) {
      if (!v.first && !v.last && !v.org) return '';
      const L = ['BEGIN:VCARD', 'VERSION:3.0'];
      L.push('N:' + vc(v.last) + ';' + vc(v.first) + ';;;');
      L.push('FN:' + vc([v.first, v.last].filter(Boolean).join(' ')));
      if (v.org) L.push('ORG:' + vc(v.org));
      if (v.title) L.push('TITLE:' + vc(v.title));
      if (v.phone) L.push('TEL;TYPE=CELL:' + vc(v.phone));
      if (v.work) L.push('TEL;TYPE=WORK,VOICE:' + vc(v.work));
      if (v.email) L.push('EMAIL;TYPE=INTERNET:' + vc(v.email));
      if (v.url) L.push('URL:' + vc(v.url));
      if (v.addr || v.city || v.zip || v.region || v.country)
        L.push('ADR;TYPE=WORK:;;' + vc(v.addr) + ';' + vc(v.city) + ';' + vc(v.region) + ';' + vc(v.zip) + ';' + vc(v.country));
      if (v.note) L.push('NOTE:' + vc(v.note));
      L.push('END:VCARD');
      return L.join('\r\n');
    },
    stub: (v) => 'vcard-' + [v.first, v.last].filter(Boolean).join('-')
  },
  {
    id: 'email', name: 'Email', icon: ICON.mail,
    fields: [F.text('to', 'To', 'hello@cnfworks.com', { type: 'email' }), F.text('subject', 'Subject', 'Hello'), F.area('body', 'Message', '')],
    build: (v) => {
      if (!v.to) return '';
      const q = [];
      if (v.subject) q.push('subject=' + encodeURIComponent(v.subject));
      if (v.body) q.push('body=' + encodeURIComponent(v.body));
      return 'mailto:' + v.to + (q.length ? '?' + q.join('&') : '');
    },
    stub: (v) => 'email-' + (v.to || '').split('@')[0]
  },
  {
    id: 'sms', name: 'SMS', icon: ICON.sms,
    fields: [F.text('num', 'Phone number', '+15550100000', { type: 'tel' }), F.area('msg', 'Pre-filled message', '')],
    build: (v) => v.num ? 'SMSTO:' + v.num.replace(/\s/g, '') + (v.msg ? ':' + v.msg : '') : '',
    stub: (v) => 'sms-' + (v.num || '').replace(/\D/g, '')
  },
  {
    id: 'phone', name: 'Call', icon: ICON.call,
    fields: [F.text('num', 'Phone number', '+15550100000', { type: 'tel' })],
    build: (v) => v.num ? 'tel:' + v.num.replace(/\s/g, '') : '',
    stub: (v) => 'call-' + (v.num || '').replace(/\D/g, '')
  },
  {
    id: 'whatsapp', name: 'WhatsApp', icon: ICON.chat,
    fields: [F.text('num', 'Number, country code first', '15550100000', { type: 'tel' }), F.area('msg', 'Pre-filled message', '')],
    build: (v) => v.num ? 'https://wa.me/' + v.num.replace(/\D/g, '') + (v.msg ? '?text=' + encodeURIComponent(v.msg) : '') : '',
    stub: (v) => 'whatsapp-' + (v.num || '').replace(/\D/g, '')
  },
  {
    id: 'geo', name: 'Place', icon: ICON.pin,
    fields: [
      F.half(F.text('lat', 'Latitude', '40.7061', { type: 'text' })),
      F.half(F.text('lng', 'Longitude', '-73.9969', { type: 'text' })),
      F.sel('mode', 'Open with', [['geo', 'Device default map (geo:)'], ['gmaps', 'Google Maps link']]),
      F.text('label', 'Place name', 'The shop')
    ],
    build(v) {
      if (!v.lat || !v.lng) return '';
      const la = parseFloat(v.lat), ln = parseFloat(v.lng);
      if (isNaN(la) || isNaN(ln)) return '';
      if (v.mode === 'gmaps') return 'https://maps.google.com/?q=' + la + ',' + ln + (v.label ? '(' + encodeURIComponent(v.label) + ')' : '');
      return 'geo:' + la + ',' + ln + (v.label ? '?q=' + la + ',' + ln + '(' + encodeURIComponent(v.label) + ')' : '');
    },
    stub: (v) => 'place-' + (v.label || v.lat || '')
  },
  {
    id: 'event', name: 'Event', icon: ICON.cal,
    fields: [
      F.text('title', 'Event name', 'Launch party'),
      F.half(F.dt('start', 'Starts')), F.half(F.dt('end', 'Ends')),
      F.text('loc', 'Location', '1 Neon Street, Brooklyn'), F.area('desc', 'Description', '')
    ],
    build(v) {
      if (!v.title || !v.start) return '';
      const L = ['BEGIN:VEVENT', 'SUMMARY:' + ical(v.title), 'DTSTART:' + icalDate(v.start)];
      if (v.end) L.push('DTEND:' + icalDate(v.end));
      if (v.loc) L.push('LOCATION:' + ical(v.loc));
      if (v.desc) L.push('DESCRIPTION:' + ical(v.desc));
      L.push('END:VEVENT');
      return L.join('\r\n');
    },
    stub: (v) => 'event-' + (v.title || '')
  }
];

let typeId = 'url';
let values = {};
let rawOverride = null;
const typeDef = () => TYPES.find(t => t.id === typeId);

/* ---------- type UI ------------------------------------------------------- */
function buildTypeGrid() {
  $('typeGrid').innerHTML = TYPES.map(t =>
    `<button class="type" data-t="${t.id}" aria-pressed="${t.id === typeId}">
       <span class="ico">${t.icon}</span><span class="nm">${esc(t.name)}</span></button>`).join('');
}

function buildForm() {
  const t = typeDef();
  values = values[t.id] ? values : values;
  const v = (values[t.id] = values[t.id] || {});
  const rows = [];
  let pending = [];
  const flush = () => {
    if (!pending.length) return;
    rows.push(pending.length === 2 ? `<div class="grid2">${pending.join('')}</div>` : pending.join(''));
    pending = [];
  };
  for (const f of t.fields) {
    if (t.show && !t.show(v, f)) continue;
    let html = '';
    const val = v[f.id] !== undefined ? v[f.id] : '';
    if (f.kind === 'check') {
      flush();
      rows.push(`<label class="check"><input type="checkbox" data-f="${f.id}" ${val ? 'checked' : ''}> ${esc(f.label)}</label>`);
      continue;
    }
    if (f.kind === 'area') {
      flush();
      rows.push(`<div><label for="f_${f.id}">${esc(f.label)}</label><textarea id="f_${f.id}" data-f="${f.id}" placeholder="${esc(f.ph || '')}">${esc(val)}</textarea></div>`);
      continue;
    }
    if (f.kind === 'select') {
      html = `<div><label for="f_${f.id}">${esc(f.label)}</label><select id="f_${f.id}" data-f="${f.id}">` +
        f.opts.map(o => `<option value="${esc(o[0])}" ${val === o[0] ? 'selected' : ''}>${esc(o[1])}</option>`).join('') + `</select></div>`;
    } else if (f.kind === 'datetime') {
      html = `<div><label for="f_${f.id}">${esc(f.label)}</label><input type="datetime-local" id="f_${f.id}" data-f="${f.id}" value="${esc(val)}"></div>`;
    } else {
      const type = (f.attrs && f.attrs.type) || 'text';
      html = `<div><label for="f_${f.id}">${esc(f.label)}</label><input type="${type}" id="f_${f.id}" data-f="${f.id}" value="${esc(val)}" placeholder="${esc(f.ph || '')}" spellcheck="false"></div>`;
    }
    if (f.half) { pending.push(html); if (pending.length === 2) flush(); }
    else { flush(); rows.push(html); }
  }
  flush();
  $('typeForm').innerHTML = rows.join('');
  // seed select defaults into the value bag
  $('typeForm').querySelectorAll('select[data-f]').forEach(s => { if (v[s.dataset.f] === undefined) v[s.dataset.f] = s.value; });
}

function payload() {
  if (rawOverride !== null) return rawOverride;
  const t = typeDef();
  return t.build(values[t.id] || {});
}
function fileStub() {
  const t = typeDef();
  let s = (t.stub ? t.stub(values[t.id] || {}) : '') || payload();
  s = String(s).replace(/^https?:\/\//, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase();
  return (s || 'phuck-qr').slice(0, 46);
}

/* =============================================================================
   GEOMETRY — one model, three renderers
   Path commands are in MODULE units. {c:'M'|'L'|'C'|'Z'}
   ========================================================================== */
function P(c, ...n) { return { c, n }; }
function rectPath(x, y, w, h, reverse) {
  return reverse
    ? [P('M', x, y), P('L', x, y + h), P('L', x + w, y + h), P('L', x + w, y), P('Z')]
    : [P('M', x, y), P('L', x + w, y), P('L', x + w, y + h), P('L', x, y + h), P('Z')];
}
function circlePath(cx, cy, r, reverse) {
  const k = r * KAPPA, s = reverse ? -1 : 1;
  return [
    P('M', cx, cy - r),
    P('C', cx + k * s, cy - r, cx + r * s, cy - k, cx + r * s, cy),
    P('C', cx + r * s, cy + k, cx + k * s, cy + r, cx, cy + r),
    P('C', cx - k * s, cy + r, cx - r * s, cy + k, cx - r * s, cy),
    P('C', cx - r * s, cy - k, cx - k * s, cy - r, cx, cy - r),
    P('Z')
  ];
}
// rounded rect with per-corner radii [tl,tr,br,bl]
function roundPath(x, y, w, h, rr, reverse) {
  const [a, b, c, d] = rr.map(r => Math.min(r, w / 2, h / 2));
  const K = KAPPA;
  const seq = [
    P('M', x + a, y),
    P('L', x + w - b, y), b ? P('C', x + w - b + b * K, y, x + w, y + b - b * K, x + w, y + b) : null,
    P('L', x + w, y + h - c), c ? P('C', x + w, y + h - c + c * K, x + w - c + c * K, y + h, x + w - c, y + h) : null,
    P('L', x + d, y + h), d ? P('C', x + d - d * K, y + h, x, y + h - d + d * K, x, y + h - d) : null,
    P('L', x, y + a), a ? P('C', x, y + a - a * K, x + a - a * K, y, x + a, y) : null,
    P('Z')
  ].filter(Boolean);
  return reverse ? reversePath(seq) : seq;
}
function reversePath(seq) {
  // reverse winding so it punches a hole under the non-zero fill rule
  const pts = [];
  let cur = null;
  for (const s of seq) {
    if (s.c === 'M') { cur = [s.n[0], s.n[1]]; pts.push({ p: cur.slice(), cin: null }); }
    else if (s.c === 'L') { cur = [s.n[0], s.n[1]]; pts.push({ p: cur.slice(), cin: null }); }
    else if (s.c === 'C') { cur = [s.n[4], s.n[5]]; pts.push({ p: cur.slice(), cin: [s.n[0], s.n[1], s.n[2], s.n[3]] }); }
  }
  const out = [P('M', pts[pts.length - 1].p[0], pts[pts.length - 1].p[1])];
  for (let i = pts.length - 1; i > 0; i--) {
    const seg = pts[i];
    const prev = pts[i - 1];
    if (seg.cin) out.push(P('C', seg.cin[2], seg.cin[3], seg.cin[0], seg.cin[1], prev.p[0], prev.p[1]));
    else out.push(P('L', prev.p[0], prev.p[1]));
  }
  out.push(P('Z'));
  return out;
}

const isFinder = (r, c, n) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);

/** Build the module + eye paths for a QR model. Coordinates are module units,
 *  offset by the quiet-zone margin. */
function buildGeometry(model, opts) {
  const n = model.getModuleCount();
  const m = opts.margin;
  const dark = (r, c) => (r >= 0 && c >= 0 && r < n && c < n) ? model.isDark(r, c) : false;
  const data = [];
  const eyes = [];

  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!dark(r, c) || isFinder(r, c, n)) continue;
      const x = c + m, y = r + m;
      if (opts.module === 'dots') {
        data.push(...circlePath(x + 0.5, y + 0.5, 0.5));
      } else if (opts.module === 'rounded') {
        const up = dark(r - 1, c), dn = dark(r + 1, c), lf = dark(r, c - 1), rt = dark(r, c + 1);
        const R = 0.5;
        data.push(...roundPath(x, y, 1, 1, [
          (!up && !lf) ? R : 0, (!up && !rt) ? R : 0, (!dn && !rt) ? R : 0, (!dn && !lf) ? R : 0
        ]));
      } else {
        data.push(...rectPath(x, y, 1, 1));
      }
    }
  }

  for (const [oy, ox] of [[0, 0], [0, n - 7], [n - 7, 0]]) {
    const x = ox + m, y = oy + m;
    if (opts.eye === 'circle') {
      eyes.push(...circlePath(x + 3.5, y + 3.5, 3.5));
      eyes.push(...circlePath(x + 3.5, y + 3.5, 2.5, true));
      eyes.push(...circlePath(x + 3.5, y + 3.5, 1.5));
    } else if (opts.eye === 'rounded') {
      eyes.push(...roundPath(x, y, 7, 7, [2, 2, 2, 2]));
      eyes.push(...roundPath(x + 1, y + 1, 5, 5, [1.4, 1.4, 1.4, 1.4], true));
      eyes.push(...roundPath(x + 2, y + 2, 3, 3, [1, 1, 1, 1]));
    } else {
      eyes.push(...rectPath(x, y, 7, 7));
      eyes.push(...rectPath(x + 1, y + 1, 5, 5, true));
      eyes.push(...rectPath(x + 2, y + 2, 3, 3));
    }
  }
  return { data, eyes, n, total: n + m * 2 };
}

/* ---------- layout: where the code, caption and frame sit ------------------ */
function layout(geo, opts) {
  const q = geo.total;                 // code block, module units
  const hasCap = !!opts.caption;
  let padX = 0, padY = 0, capH = 0, capPad = 0;
  if (opts.frame === 'plate') { padX = padY = 1.6; }
  if (opts.frame === 'banner' && hasCap) { padX = padY = 1.2; capH = 3.4; }
  if (opts.frame === 'pill' && hasCap) { padX = padY = 1.4; capH = 3.6; capPad = 1.0; }
  if (opts.frame === 'none' && hasCap) { capH = 3.0; }
  const w = q + padX * 2;
  const h = q + padY * 2 + (capH ? capH + (opts.frame === 'pill' ? capPad : 0) : 0);
  return { w, h, qrX: padX, qrY: padY, q, capH, capPad, padX, padY, hasCap };
}

/* =============================================================================
   PAINTERS
   ========================================================================== */
function CanvasPainter(ctx, scale, ox, oy) {
  const X = (v) => ox + v * scale, Y = (v) => oy + v * scale;
  return {
    kind: 'canvas',
    fillRect(x, y, w, h, r, color) {
      ctx.fillStyle = color;
      ctx.beginPath();
      const p = roundPath(x, y, w, h, [r, r, r, r]);
      trace(p, ctx, X, Y, scale);
      ctx.fill();
    },
    fillPath(path, color) {
      if (!path.length) return;
      ctx.fillStyle = color;
      ctx.beginPath();
      trace(path, ctx, X, Y, scale);
      ctx.fill('nonzero');
    },
    fillGradientPath(path, from, to, bounds, direction) {
      if (!path.length) return;
      const [x, y, w, h] = bounds;
      let x1 = x, y1 = y, x2 = x + w, y2 = y;
      if (direction === 'vertical') { x2 = x; y2 = y + h; }
      if (direction === 'diagonal') { x2 = x + w; y2 = y + h; }
      const g = ctx.createLinearGradient(X(x1), Y(y1), X(x2), Y(y2));
      g.addColorStop(0, from); g.addColorStop(1, to);
      ctx.fillStyle = g; ctx.beginPath(); trace(path, ctx, X, Y, scale); ctx.fill('nonzero');
    },
    text(str, x, y, size, color, align) {
      ctx.fillStyle = color;
      ctx.font = `900 ${size * scale}px Nunito, "Avenir Next", system-ui, sans-serif`;
      ctx.textAlign = align || 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(str, X(x), Y(y));
    },
    image(img, x, y, w, h) { ctx.drawImage(img, X(x), Y(y), w * scale, h * scale); }
  };
}
function trace(path, ctx, X, Y, scale) {
  for (const s of path) {
    if (s.c === 'M') ctx.moveTo(X(s.n[0]), Y(s.n[1]));
    else if (s.c === 'L') ctx.lineTo(X(s.n[0]), Y(s.n[1]));
    else if (s.c === 'C') ctx.bezierCurveTo(X(s.n[0]), Y(s.n[1]), X(s.n[2]), Y(s.n[3]), X(s.n[4]), Y(s.n[5]));
    else if (s.c === 'Z') ctx.closePath();
  }
}
const f2 = (v) => (Math.round(v * 1000) / 1000);
function svgD(path) {
  let d = '';
  for (const s of path) {
    if (s.c === 'M') d += `M${f2(s.n[0])} ${f2(s.n[1])}`;
    else if (s.c === 'L') d += `L${f2(s.n[0])} ${f2(s.n[1])}`;
    else if (s.c === 'C') d += `C${f2(s.n[0])} ${f2(s.n[1])} ${f2(s.n[2])} ${f2(s.n[3])} ${f2(s.n[4])} ${f2(s.n[5])}`;
    else d += 'Z';
  }
  return d;
}
function SvgPainter(out) {
  return {
    kind: 'svg',
    fillRect(x, y, w, h, r, color) { out.push(`<path fill="${color}" d="${svgD(roundPath(x, y, w, h, [r, r, r, r]))}"/>`); },
    fillPath(path, color) { if (path.length) out.push(`<path fill="${color}" fill-rule="nonzero" d="${svgD(path)}"/>`); },
    fillGradientPath(path, from, to, bounds, direction) {
      if (!path.length) return;
      const [x, y, w, h] = bounds;
      const id = 'phuckqr-gradient';
      const end = direction === 'vertical' ? [x, y + h] : direction === 'diagonal' ? [x + w, y + h] : [x + w, y];
      out.push(`<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${f2(x)}" y1="${f2(y)}" x2="${f2(end[0])}" y2="${f2(end[1])}"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>`);
      out.push(`<path fill="url(#${id})" fill-rule="nonzero" d="${svgD(path)}"/>`);
    },
    text(str, x, y, size, color, align) {
      out.push(`<text x="${f2(x)}" y="${f2(y)}" font-family="Nunito, 'Avenir Next', system-ui, sans-serif" font-weight="900" font-size="${f2(size)}" fill="${color}" text-anchor="${align === 'left' ? 'start' : 'middle'}" dominant-baseline="central">${esc(str)}</text>`);
    },
    image(dataUrl, x, y, w, h) { out.push(`<image href="${dataUrl}" x="${f2(x)}" y="${f2(y)}" width="${f2(w)}" height="${f2(h)}" preserveAspectRatio="none"/>`); }
  };
}
/** PDF painter. Units are points; y is flipped against page height. */
function PdfPainter(ops, scale, ox, oy, pageH, res) {
  const X = (v) => ox + v * scale, Y = (v) => pageH - (oy + v * scale);
  const col = (hex) => {
    const c = hexToRgb(hex);
    return `${f2(c[0] / 255)} ${f2(c[1] / 255)} ${f2(c[2] / 255)}`;
  };
  const emit = (path) => {
    for (const s of path) {
      if (s.c === 'M') ops.push(`${f2(X(s.n[0]))} ${f2(Y(s.n[1]))} m`);
      else if (s.c === 'L') ops.push(`${f2(X(s.n[0]))} ${f2(Y(s.n[1]))} l`);
      else if (s.c === 'C') ops.push(`${f2(X(s.n[0]))} ${f2(Y(s.n[1]))} ${f2(X(s.n[2]))} ${f2(Y(s.n[3]))} ${f2(X(s.n[4]))} ${f2(Y(s.n[5]))} c`);
      else ops.push('h');
    }
  };
  return {
    kind: 'pdf',
    fillRect(x, y, w, h, r, color) { ops.push('q', `${col(color)} rg`); emit(roundPath(x, y, w, h, [r, r, r, r])); ops.push('f', 'Q'); },
    fillPath(path, color) { if (!path.length) return; ops.push('q', `${col(color)} rg`); emit(path); ops.push('f', 'Q'); },
    fillGradientPath(path, from, to, bounds, direction) { this.fillPath(path, from); },
    text(str, x, y, size, color, align) {
      const pts = size * scale;
      const width = pts * 0.55 * str.length;
      const tx = align === 'left' ? X(x) : X(x) - width / 2;
      ops.push('q', `${col(color)} rg`, 'BT', `/F1 ${f2(pts)} Tf`, `1 0 0 1 ${f2(tx)} ${f2(Y(y) - pts * 0.35)} Tm`,
        `(${String(str).replace(/([\\()])/g, '\\$1')}) Tj`, 'ET', 'Q');
    },
    image(name, x, y, w, h) {
      res.push(name);
      ops.push('q', `${f2(w * scale)} 0 0 ${f2(h * scale)} ${f2(X(x))} ${f2(Y(y + h))} cm`, `/${name} Do`, 'Q');
    }
  };
}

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
    transparent: CFG.transparent, gradient: CFG.gradient, gradientTo: CFG.gradientTo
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
  const s = h.replace('#', '');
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
  const first = contrastRatio(opts.fg, bg);
  return opts.gradient && opts.gradient !== 'none' ? Math.min(first, contrastRatio(opts.gradientTo, bg)) : first;
}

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
  const warn = dpi < 300 ? ' — under 300 DPI, bump the PNG size' : (moduleMm < 0.5 ? ' — modules under 0.5 mm print badly' : '');
  $('dpiHint').innerHTML = `At <b>${mm} mm</b> wide the PNG prints at <b>${dpi} DPI</b>, each module <b>${moduleMm.toFixed(2)} mm</b>. ` +
    `Reliable scan distance about <b>${distance.toFixed(1)} m</b>.${warn ? '<b>' + warn + '</b>' : ''}`;
}

/* =============================================================================
   FILE OUT
   ========================================================================== */
function download(blobOrUrl, name) {
  const url = typeof blobOrUrl === 'string' ? blobOrUrl : URL.createObjectURL(blobOrUrl);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  if (typeof blobOrUrl !== 'string') setTimeout(() => URL.revokeObjectURL(url), 4000);
}
function canvasBlob(canvas) { return new Promise(res => canvas.toBlob(res, 'image/png')); }

async function savePng() {
  if (!currentModel) return;
  if (!verifyModel(currentModel, currentOptsCache, currentPayload).pass) {
    setVerdict('bad', 'Export failed verification'); say('bad'); return;
  }
  const c = document.createElement('canvas');
  renderToCanvas(c, currentModel, currentOptsCache, CFG.exportPx);
  download(await canvasBlob(c), fileStub() + '.png');
  say('saved', 'Scan-verified PNG downloaded.');
}
function saveSvg() {
  if (!currentModel) return;
  const svg = renderToSvg(currentModel, currentOptsCache);
  download(new Blob([svg], { type: 'image/svg+xml' }), fileStub() + '.svg');
  say('saved');
}
async function copyPng() {
  if (!currentModel) return;
  const c = document.createElement('canvas');
  renderToCanvas(c, currentModel, currentOptsCache, 1200);
  try {
    const blob = await canvasBlob(c);
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    say('saved', 'On the clipboard.');
  } catch (e) { say('bad', 'Clipboard refused — use PNG instead.'); }
}

/* ---------- minimal PDF writer (no dependencies) -------------------------- */
function pdfEscape(s) { return s; }
function buildPdf(pages) {
  // pages: [{w,h,ops:[],images:{name:{jpeg:Uint8Array,w,h}}}]
  const objs = [];
  const add = (s) => (objs.push(s), objs.length); // returns 1-based obj number
  const enc = new TextEncoder();
  const chunks = [];
  let pos = 0;
  const out = (s) => { const b = typeof s === 'string' ? enc.encode(s) : s; chunks.push(b); pos += b.length; };

  const nPages = pages.length;
  const catalogN = 1, pagesN = 2, fontN = 3;
  let next = 4;
  const pageMeta = pages.map(p => {
    const meta = { pageN: next++, contentN: next++, imgs: [], forms: [] };
    for (const name in (p.images || {})) meta.imgs.push({ name, n: next++ });
    for (const name in (p.forms || {})) meta.forms.push({ name, n: next++ });
    return meta;
  });

  const body = {};
  body[catalogN] = `<< /Type /Catalog /Pages ${pagesN} 0 R >>`;
  body[pagesN] = `<< /Type /Pages /Kids [${pageMeta.map(m => m.pageN + ' 0 R').join(' ')}] /Count ${nPages} >>`;
  body[fontN] = `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>`;

  pages.forEach((p, i) => {
    const m = pageMeta[i];
    const xobj = m.imgs.concat(m.forms).map(x => `/${x.name} ${x.n} 0 R`).join(' ');
    const resources = `<< /Font << /F1 ${fontN} 0 R >> ${xobj ? '/XObject << ' + xobj + ' >>' : ''} >>`;
    body[m.pageN] = `<< /Type /Page /Parent ${pagesN} 0 R /MediaBox [0 0 ${f2(p.w)} ${f2(p.h)}] ` +
      `/Resources ${resources} /Contents ${m.contentN} 0 R >>`;
    const stream = p.ops.join('\n');
    body[m.contentN] = { dict: `<< /Length ${enc.encode(stream).length} >>`, stream: enc.encode(stream) };
    m.imgs.forEach(x => {
      const im = p.images[x.name];
      body[x.n] = {
        dict: `<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB ` +
          `/BitsPerComponent 8 /Filter /DCTDecode /Length ${im.jpeg.length} >>`,
        stream: im.jpeg
      };
    });
    // A form is the code drawn once and then stamped wherever it is needed —
    // a hundred stickers cost one copy of the geometry, not a hundred.
    m.forms.forEach(x => {
      const fm = p.forms[x.name];
      const s = enc.encode(fm.ops.join('\n'));
      body[x.n] = {
        dict: `<< /Type /XObject /Subtype /Form /FormType 1 /BBox [0 0 ${f2(fm.w)} ${f2(fm.h)}] ` +
          `/Resources ${resources.replace(new RegExp('/' + x.name + ' \\d+ 0 R'), '')} /Length ${s.length} >>`,
        stream: s
      };
    });
  });

  const maxObj = next - 1;
  out('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  const offsets = new Array(maxObj + 1).fill(0);
  for (let i = 1; i <= maxObj; i++) {
    offsets[i] = pos;
    const o = body[i];
    if (typeof o === 'string') out(`${i} 0 obj\n${o}\nendobj\n`);
    else { out(`${i} 0 obj\n${o.dict}\nstream\n`); out(o.stream); out('\nendstream\nendobj\n'); }
  }
  const xref = pos;
  let x = `xref\n0 ${maxObj + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= maxObj; i++) x += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  out(x);
  out(`trailer\n<< /Size ${maxObj + 1} /Root ${catalogN} 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  let total = 0; chunks.forEach(c => total += c.length);
  const buf = new Uint8Array(total); let off = 0;
  chunks.forEach(c => { buf.set(c, off); off += c.length; });
  return new Blob([buf], { type: 'application/pdf' });
}

function logoJpeg(bgHex) {
  if (!logoImg) return null;
  const S = 512;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgHex; ctx.fillRect(0, 0, S, S);
  ctx.drawImage(logoImg, 0, 0, S, S);
  const url = c.toDataURL('image/jpeg', 0.92);
  const bin = atob(url.split(',')[1]);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return { jpeg: arr, w: S, h: S };
}

const PAGE = { letter: [612, 792], a4: [595.28, 841.89] };

function pdfPageForCode(model, opts, paper, widthMm, opts2) {
  const [pw, ph] = PAGE[paper] || PAGE.letter;
  const geo = buildGeometry(model, opts);
  const lay = layout(geo, opts);
  const wpt = (widthMm / 25.4) * 72;
  const scale = wpt / lay.w;
  const ox = (pw - lay.w * scale) / 2;
  const oy = (ph - lay.h * scale) / 2;
  const ops = [], res = [];
  const images = {};
  const lj = logoJpeg(opts.transparent ? '#ffffff' : opts.bg);
  if (lj) images.Im1 = lj;
  const painter = PdfPainter(ops, scale, ox, oy, ph, res);
  compose(painter, geo, lay, { ...opts, transparent: false }, lj ? 'Im1' : null);
  if (opts2 && opts2.marks) cropMarks(ops, ox, oy, lay.w * scale, lay.h * scale, ph);
  ops.push('q', '0.55 0.55 0.6 rg', 'BT', '/F1 7 Tf', `1 0 0 1 ${f2(ox)} ${f2(28)} Tm`,
    `(Made with PHUCK QR - CnF Works - offline, no expiry) Tj`, 'ET', 'Q');
  return { w: pw, h: ph, ops, images };
}
function cropMarks(ops, x, y, w, h, pageH) {
  const Y = (v) => pageH - v, L = 12, G = 5;
  ops.push('q', '0 0 0 RG', '0.5 w');
  const corners = [[x, y, -1, -1], [x + w, y, 1, -1], [x, y + h, -1, 1], [x + w, y + h, 1, 1]];
  for (const [cx, cy, sx, sy] of corners) {
    ops.push(`${f2(cx + sx * G)} ${f2(Y(cy))} m ${f2(cx + sx * (G + L))} ${f2(Y(cy))} l S`);
    ops.push(`${f2(cx)} ${f2(Y(cy + sy * G))} m ${f2(cx)} ${f2(Y(cy + sy * (G + L)))} l S`);
  }
  ops.push('Q');
}

function savePdf() {
  if (!currentModel) return;
  const page = pdfPageForCode(currentModel, currentOptsCache, 'letter', CFG.printMm, { marks: true });
  download(buildPdf([page]), fileStub() + '.pdf');
  say('saved', 'Crop marks included.');
}

function saveSheet() {
  if (!currentModel) return;
  const opts = { ...currentOptsCache, transparent: false };
  const [pw, ph] = PAGE.letter;
  const geo = buildGeometry(currentModel, opts);
  const lay = layout(geo, opts);
  const cellW = (CFG.printMm / 25.4) * 72;
  const gap = 14, marginPt = 36;
  const cols = Math.max(1, Math.floor((pw - marginPt * 2 + gap) / (cellW + gap)));
  const cellH = cellW * (lay.h / lay.w);
  const rows = Math.max(1, Math.floor((ph - marginPt * 2 + gap) / (cellH + gap)));
  const ops = [], images = {}, forms = {};
  const lj = logoJpeg(opts.bg);
  if (lj) images.Im1 = lj;

  // draw the code once into a form, in its own local coordinate space…
  const cellScale = cellW / lay.w;
  const formOps = [];
  compose(PdfPainter(formOps, cellScale, 0, 0, cellH, []), geo, lay, opts, lj ? 'Im1' : null);
  forms.Fm1 = { w: cellW, h: cellH, ops: formOps };

  // …then stamp it into every cell.
  const totalW = cols * cellW + (cols - 1) * gap, totalH = rows * cellH + (rows - 1) * gap;
  const startX = (pw - totalW) / 2, startY = (ph - totalH) / 2;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const ox = startX + c * (cellW + gap);
      const oy = ph - (startY + r * (cellH + gap)) - cellH;
      ops.push('q', `1 0 0 1 ${f2(ox)} ${f2(oy)} cm`, '/Fm1 Do', 'Q');
    }
  }
  ops.push('q', '0.55 0.55 0.6 rg', 'BT', '/F1 7 Tf', `1 0 0 1 ${f2(marginPt)} 22 Tm`,
    `(${cols * rows} codes at ${CFG.printMm}mm - PHUCK QR - CnF Works) Tj`, 'ET', 'Q');
  download(buildPdf([{ w: pw, h: ph, ops, images, forms }]), fileStub() + '-sheet.pdf');
  say('saved', `${cols * rows} to a page.`);
}

/* ---------- store-only ZIP writer ----------------------------------------- */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function zip(files) { // [{name, data:Uint8Array}]
  const enc = new TextEncoder();
  const locals = [], central = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    const crc = crc32(f.data), len = f.data.length;
    const lh = new Uint8Array(30 + name.length);
    const dv = new DataView(lh.buffer);
    dv.setUint32(0, 0x04034b50, true); dv.setUint16(4, 20, true); dv.setUint16(6, 0x0800, true);
    dv.setUint16(8, 0, true); dv.setUint16(10, 0, true); dv.setUint16(12, 0x21, true);
    dv.setUint32(14, crc, true); dv.setUint32(18, len, true); dv.setUint32(22, len, true);
    dv.setUint16(26, name.length, true); dv.setUint16(28, 0, true);
    lh.set(name, 30);
    locals.push(lh, f.data);
    const ch = new Uint8Array(46 + name.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true); cv.setUint16(10, 0, true); cv.setUint16(12, 0, true); cv.setUint16(14, 0x21, true);
    cv.setUint32(16, crc, true); cv.setUint32(20, len, true); cv.setUint32(24, len, true);
    cv.setUint16(28, name.length, true); cv.setUint32(42, offset, true);
    ch.set(name, 46);
    central.push(ch);
    offset += lh.length + len;
  }
  let cdSize = 0; central.forEach(c => cdSize += c.length);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true);
  ev.setUint32(12, cdSize, true); ev.setUint32(16, offset, true);
  return new Blob([...locals, ...central, end], { type: 'application/zip' });
}

/* =============================================================================
   BATCH
   ========================================================================== */
function parseBatch(raw) {
  const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (!lines.length) return [];
  const head = lines[0].toLowerCase();
  const isCsv = head.includes(',') && /name|label|payload|data|url|value|content/.test(head);
  const rows = [];
  const splitCsv = (line) => {
    const out = []; let cur = '', q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"') q = true;
      else if (ch === ',') { out.push(cur); cur = ''; }
      else cur += ch;
    }
    out.push(cur); return out.map(s => s.trim());
  };
  if (isCsv) {
    const cols = splitCsv(lines[0]).map(c => c.toLowerCase());
    const pi = cols.findIndex(c => /payload|data|url|value|content|link/.test(c));
    const ni = cols.findIndex(c => /name|label|title|caption/.test(c));
    for (let i = 1; i < lines.length; i++) {
      const cells = splitCsv(lines[i]);
      const p = cells[pi >= 0 ? pi : (cols.length > 1 ? 1 : 0)] || '';
      if (!p) continue;
      rows.push({ name: (ni >= 0 ? cells[ni] : '') || '', payload: p });
    }
  } else {
    for (const l of lines) rows.push({ name: '', payload: l });
  }
  return rows;
}

let batchBusy = false;
async function runBatch() {
  if (batchBusy) return;
  const rows = parseBatch($('batchIn').value);
  const log = $('batchLog');
  if (!rows.length) { log.innerHTML = '<span class="er">Nothing to do. Paste some lines or drop a CSV.</span>'; return; }
  batchBusy = true; $('batchRun').disabled = true;
  log.innerHTML = `<span class="in">${rows.length} codes queued. Generating and verifying every one…</span>`;
  const withCap = $('batchCaption').checked, withSvg = $('batchSvg').checked, withSheet = $('batchSheet').checked;
  const base = currentOpts();
  const files = [];
  const sheetItems = [];
  const failed = [];
  const used = new Set();
  const c = document.createElement('canvas');

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const opts = { ...base, caption: withCap ? (row.name || '') : '', frame: withCap && row.name ? (base.frame === 'none' ? 'none' : base.frame) : (base.frame === 'banner' || base.frame === 'pill' ? 'plate' : base.frame) };
    let model = null;
    try { model = buildModel(row.payload, opts.ec); } catch (e) { }
    if (!model) { failed.push([row.payload, 'too much data']); continue; }
    if (!verifyModel(model, opts, row.payload).pass) { failed.push([row.payload, 'failed verification']); continue; }
    renderToCanvas(c, model, opts, 1200);
    let stub = (row.name || row.payload).replace(/^https?:\/\//, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase().slice(0, 46) || 'code';
    let name = stub, k = 2;
    while (used.has(name)) name = stub + '-' + (k++);
    used.add(name);
    const blob = await canvasBlob(c);
    files.push({ name: 'png/' + name + '.png', data: new Uint8Array(await blob.arrayBuffer()) });
    if (withSvg) files.push({ name: 'svg/' + name + '.svg', data: new TextEncoder().encode(renderToSvg(model, opts)) });
    if (withSheet) sheetItems.push({ model, opts });
    if (i % 5 === 0 || i === rows.length - 1) {
      $('batchBar').style.width = Math.round(((i + 1) / rows.length) * 100) + '%';
      log.innerHTML = `<span class="in">${i + 1} / ${rows.length}</span> · <span class="ok">${files.length ? used.size : 0} verified</span>` +
        (failed.length ? ` · <span class="er">${failed.length} failed</span>` : '');
      await new Promise(r => setTimeout(r, 0));
    }
  }

  if (withSheet && sheetItems.length) {
    const pdf = await contactSheet(sheetItems);
    files.push({ name: 'contact-sheet.pdf', data: new Uint8Array(await pdf.arrayBuffer()) });
  }
  const manifest = ['name,payload,status'];
  rows.forEach(r => manifest.push(`"${(r.name || '').replace(/"/g, '""')}","${r.payload.replace(/"/g, '""')}",` +
    (failed.find(f => f[0] === r.payload) ? 'FAILED' : 'verified')));
  files.push({ name: 'manifest.csv', data: new TextEncoder().encode(manifest.join('\n')) });

  if (!files.length) { log.innerHTML = '<span class="er">Everything failed. Loosen the styling and try again.</span>'; }
  else {
    download(zip(files), 'phuck-qr-batch.zip');
    log.innerHTML = `<span class="ok">${used.size} codes generated and verified.</span>` +
      (failed.length ? `<br><span class="er">${failed.length} refused to scan and were left out:</span><br>` +
        failed.slice(0, 20).map(f => `<span class="er">· ${esc(f[0].slice(0, 60))} — ${f[1]}</span>`).join('<br>') : '') +
      `<br><span class="in">ZIP downloaded. manifest.csv lists every row and its result.</span>`;
  }
  $('batchBar').style.width = '100%';
  batchBusy = false; $('batchRun').disabled = false;
}

async function contactSheet(items) {
  const [pw, ph] = PAGE.letter;
  const cellW = (CFG.printMm / 25.4) * 72, gap = 16, marginPt = 40;
  const cols = Math.max(1, Math.floor((pw - marginPt * 2 + gap) / (cellW + gap)));
  const pages = [];
  let ops = [], images = {}, idx = 0, rowH = 0, startY = marginPt + 26;
  const lj = logoJpeg(currentOpts().bg);
  let col = 0, y = startY;
  const flushPage = () => { if (ops.length) pages.push({ w: pw, h: ph, ops, images: lj ? { Im1: lj } : {} }); ops = []; };
  for (const it of items) {
    const geo = buildGeometry(it.model, it.opts);
    const lay = layout(geo, it.opts);
    const cellH = cellW * (lay.h / lay.w);
    if (y + cellH > ph - marginPt) { flushPage(); y = startY; col = 0; }
    const ox = marginPt + col * (cellW + gap);
    const painter = PdfPainter(ops, cellW / lay.w, ox, y, ph, []);
    compose(painter, geo, lay, { ...it.opts, transparent: false }, lj ? 'Im1' : null);
    col++;
    if (col >= cols) { col = 0; y += cellH + gap; }
    rowH = cellH;
    idx++;
  }
  flushPage();
  pages.forEach((p, i) => p.ops.push('q', '0.55 0.55 0.6 rg', 'BT', '/F1 8 Tf',
    `1 0 0 1 ${f2(40)} ${f2(ph - 34)} Tm`, `(PHUCK QR contact sheet - page ${i + 1} of ${pages.length}) Tj`, 'ET', 'Q'));
  return buildPdf(pages);
}

/* =============================================================================
   DECODE
   ========================================================================== */
function decodeImage(file) {
  if (!isSafeImageFile(file)) { showDecode(null, 'Use a PNG, JPEG, WebP, or GIF under 8 MB.'); return; }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    if (!img.naturalWidth || !img.naturalHeight || img.naturalWidth * img.naturalHeight > MAX_IMAGE_PIXELS) { showDecode(null, 'That image is too large to inspect safely.'); URL.revokeObjectURL(url); return; }
    const max = 1400;
    const s = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.width * s)); c.height = Math.max(1, Math.round(img.height * s));
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const res = decodeCanvas(c);
    showDecode(res ? res.data : null);
    URL.revokeObjectURL(url);
  };
  img.onerror = () => { showDecode(null); URL.revokeObjectURL(url); };
  img.src = url;
}
function describe(d) {
  if (/^WIFI:/i.test(d)) return 'Wi-Fi network';
  if (/^BEGIN:VCARD/i.test(d)) return 'Contact card';
  if (/^BEGIN:VEVENT/i.test(d)) return 'Calendar event';
  if (/^mailto:/i.test(d)) return 'Email';
  if (/^SMSTO:|^sms:/i.test(d)) return 'SMS';
  if (/^tel:/i.test(d)) return 'Phone';
  if (/^geo:/i.test(d)) return 'Location';
  if (/^https?:\/\//i.test(d)) return 'Web link';
  return 'Plain text';
}
function urlSafety(raw) {
  try {
    const u = new URL(raw), flags = [];
    const host = u.hostname;
    if (u.protocol !== 'https:') flags.push('not HTTPS');
    if (u.username || u.password) flags.push('contains hidden login text');
    if (/^xn--|\.xn--/i.test(host)) flags.push('uses a punycode/internationalized domain');
    if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.includes(':')) flags.push('points to an IP address');
    if (u.port && !['80', '443'].includes(u.port)) flags.push('uses unusual port ' + u.port);
    return { host, flags, safe: flags.length === 0 };
  } catch (e) { return { host: 'Invalid URL', flags: ['cannot parse this address'], safe: false }; }
}
function showDecode(data, message) {
  const el = $('decResult');
  if (!data) {
    el.innerHTML = `<div class="result"><span class="kind" style="background:var(--pink);color:#fff">No code found</span>
      <div class="payload">${esc(message || 'Nothing readable in that image. Try a sharper crop, or a straighter photo.')}</div></div>`;
    announce(message || 'No QR code found in the image.');
    return;
  }
  const parsedUrl = validWebUrl(data);
  const isUrl = !!parsedUrl;
  const safety = isUrl ? urlSafety(parsedUrl.href) : null;
  if (data) recordHistory('Decoded', { payload: data, style: describe(data) });
  const safetyHtml = safety ? `<div class="safety ${safety.safe ? 'safe' : 'risk'}"><div class="safety-label">${safety.safe ? 'Link preview' : 'Check this link'}</div><div><b>${esc(safety.host)}</b>${safety.flags.length ? ' · ' + esc(safety.flags.join(' · ')) : ' · no basic offline warnings'}</div><div class="hint">This checks the address itself on your Mac. It does not claim the website is safe or inspect its contents.</div></div>` : '';
  el.innerHTML = `<div class="result">
      <span class="kind">${esc(describe(data))}</span>
      <div class="payload">${esc(data)}</div>
      ${safetyHtml}
      <div class="btn-row" style="margin-top:13px">
        <button class="btn ghost" id="decCopy">Copy payload</button>
        <button class="btn ghost" id="decStudio">Open in Studio</button>
        ${isUrl ? `<button class="btn ghost" id="decOpen">Open ${esc(safety.host)}</button>` : ''}
      </div>
      <div class="hint">Nothing was uploaded to check this. It was decoded on this machine.</div>
    </div>`;
  $('decCopy').onclick = () => navigator.clipboard.writeText(data);
  $('decStudio').onclick = () => {
    setType('text');
    values.text = { text: data };
    buildForm(); rawOverride = null; showTab('studio'); render();
  };
  const open = $('decOpen');
  if (open) open.onclick = () => { if (confirm(`Open this link in your browser?\n\nDomain: ${safety.host}${safety.flags.length ? '\nWarnings: ' + safety.flags.join(', ') : ''}`)) window.open(parsedUrl.href, '_blank', 'noopener,noreferrer'); };
  announce(`${describe(data)} decoded locally.`);
}

/* =============================================================================
   RELAY (bring-your-own redirect)
   ========================================================================== */
function relayHtml(target) {
  const t = esc(target);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Redirecting…</title>
<!-- ===================================================================
     Change the ONE line below to send this code somewhere else.
     The printed QR code never changes. Made with PHUCK QR · CnF Works.
     =================================================================== -->
<meta http-equiv="refresh" content="0; url=${t}">
<link rel="canonical" href="${t}">
<style>body{background:#07070c;color:#fff5dc;font-family:system-ui,sans-serif;display:grid;place-items:center;
height:100vh;margin:0;text-align:center}a{color:#19e5ff}</style>
</head>
<body>
<div>
  <p>Taking you there…</p>
  <p><a href="${t}">${t}</a></p>
</div>
<script>location.replace(${JSON.stringify(target)});<\/script>
</body>
</html>
`;
}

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
