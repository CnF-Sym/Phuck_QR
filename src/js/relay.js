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
     The printed QR code never changes. Made with Phuck QR · CnF Works.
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
<script>location.replace(${JSON.stringify(target).replace(/</g, '\\u003c')});<\/script>
</body>
</html>
`;
}
