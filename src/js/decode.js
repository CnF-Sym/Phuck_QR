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
/** A readable summary for the formats people actually scan. */
function friendly(d) {
  const rows = [];
  const wifi = /^WIFI:/i.test(d) ? d.slice(5) : null;
  if (wifi !== null) {
    const field = (k) => { const m = new RegExp('(?:^|;)' + k + ':((?:\\\\.|[^;])*)', 'i').exec(wifi); return m ? m[1].replace(/\\(.)/g, '$1') : ''; };
    rows.push(['Network', field('S')], ['Password', field('P') || '(none)'], ['Security', field('T') || 'WPA']);
  } else if (/^BEGIN:VCARD/i.test(d)) {
    const get = (k) => { const m = new RegExp('^' + k + '(?:;[^:]*)?:(.*)$', 'im').exec(d); return m ? m[1].replace(/\\([,;\\])/g, '$1').replace(/\\n/gi, ' ') : ''; };
    rows.push(['Name', get('FN')], ['Company', get('ORG')], ['Phone', get('TEL')], ['Email', get('EMAIL')]);
  } else if (/^BEGIN:VEVENT/i.test(d)) {
    const get = (k) => { const m = new RegExp('^' + k + '(?:;[^:]*)?:(.*)$', 'im').exec(d); return m ? m[1] : ''; };
    rows.push(['Event', get('SUMMARY')], ['Starts', get('DTSTART')], ['Where', get('LOCATION')]);
  }
  const shown = rows.filter(r => r[1]);
  return shown.length ? `<dl class="facts">${shown.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : '';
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
      ${friendly(data)}
      <div class="payload">${esc(data)}</div>
      ${safetyHtml}
      <div class="btn-row" style="margin-top:13px">
        <button class="btn ghost" id="decCopy">Copy payload</button>
        <button class="btn ghost" id="decStudio">Open in Studio</button>
        ${isUrl ? `<button class="btn ghost" id="decOpen">Open ${esc(safety.host)}</button>` : ''}
      </div>
      <div class="hint">Nothing was uploaded to check this. It was decoded on this machine.</div>
    </div>`;
  $('decCopy').onclick = () => copyText(data, 'Payload copied.');
  $('decStudio').onclick = () => {
    setType('text');
    values.text = { text: data };
    buildForm(); rawOverride = null; showTab('studio'); render();
  };
  const open = $('decOpen');
  if (open) open.onclick = () => { if (confirm(`Open this link in your browser?\n\nDomain: ${safety.host}${safety.flags.length ? '\nWarnings: ' + safety.flags.join(', ') : ''}`)) window.open(parsedUrl.href, '_blank', 'noopener,noreferrer'); };
  announce(`${describe(data)} decoded locally.`);
}
