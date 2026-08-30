# PhuckQR v1.3 — Trust and Workflow Pass

## Added

- **Recent activity:** a local, clearable timeline of generated and decoded QR payloads; it is capped at 40 entries and can be disabled.
- **Link preview:** decoded web links display their target host before opening and flag basic offline address risks: HTTP, unusual ports, IP-address links, embedded credentials, and punycode domains.
- **Scan-checked gradients:** horizontal, vertical, and diagonal module gradients for PNG and SVG output. Scan Check evaluates the weaker gradient end; the PDF exporter intentionally uses the first colour for dependable print output.
- **Native confirmation dialogs:** the macOS wrapper presents QR link-opening and history-clearing confirmations as standard Mac dialogs.
- Includes the v1.2.2 explicit macOS window-startup fix.

## Privacy

Recent activity is stored only in the application’s local browser storage. It can include sensitive QR payloads (for example, Wi-Fi credentials), which is why the app makes the setting visible and provides one-click clearing.
