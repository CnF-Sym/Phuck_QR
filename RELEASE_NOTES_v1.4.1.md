# Phuck QR 1.4.1

- Removed AppleDouble (`._*`) files from app packages before signing and from ZIP releases.
- Made created and decoded QR history explicitly opt in. The interface now says that projects stay locally on this Mac.
- Split the native app into a stylesheet, vendored QR libraries, and focused JavaScript modules. The portable `PhuckQR.html` is still one self-contained file, built from the same source.
- Added estimated print reliability with module size, effective DPI, recommended minimum width, and Excellent, Good, Caution, or Poor guidance.

The print rating is a guide. Test a physical proof with the intended printer, material, lighting, and scanning devices before a print run.
