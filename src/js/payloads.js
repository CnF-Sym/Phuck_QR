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
// datetime-local gives 2026-09-01T19:00 or 2026-09-01T19:00:30 — iCal wants 20260901T190000.
const icalDate = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/.exec(String(s || ''));
  return m ? `${m[1]}${m[2]}${m[3]}T${m[4]}${m[5]}${m[6] || '00'}` : '';
};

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
      F.text('email', 'Email', 'name@example.com', { type: 'email' }),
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
      // FN is required by vCard 3.0; a company-only card still needs a display name.
      L.push('FN:' + vc([v.first, v.last].filter(Boolean).join(' ') || v.org));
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
    fields: [F.text('to', 'To', 'name@example.com', { type: 'email' }), F.text('subject', 'Subject', 'Hello'), F.area('body', 'Message', '')],
    build: (v) => {
      if (!v.to) return '';
      const q = [];
      if (v.subject) q.push('subject=' + encodeURIComponent(v.subject));
      if (v.body) q.push('body=' + encodeURIComponent(v.body));
      return 'mailto:' + v.to.trim().replace(/\s+/g, '') + (q.length ? '?' + q.join('&') : '');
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
      if (!v.title || !icalDate(v.start)) return '';
      const L = ['BEGIN:VEVENT', 'SUMMARY:' + ical(v.title), 'DTSTART:' + icalDate(v.start)];
      if (icalDate(v.end) && v.end > v.start) L.push('DTEND:' + icalDate(v.end));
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
  return (s || 'qr-code').slice(0, 46);
}
