#!/bin/bash
# PHUCK QR — CnF Works © 2026
# Opens the studio in your default browser, rebuilding when source has changed.
cd "$(dirname "$0")" || exit 1
if [ ! -f "PhuckQR.html" ] || find src vendor fonts assets VERSION build.js -type f -newer "PhuckQR.html" -print -quit | grep -q .; then
  command -v node >/dev/null || {
    echo "Node.js is needed to rebuild PhuckQR.html from the changed source."
    read -n 1 -s -r -p "Press any key to close."
    exit 1
  }
  node build.js || {
    echo "Phuck QR could not be rebuilt."
    read -n 1 -s -r -p "Press any key to close."
    exit 1
  }
fi
echo "Opening PHUCK QR..."
open "PhuckQR.html" 2>/dev/null || xdg-open "PhuckQR.html" 2>/dev/null || {
  echo "Couldn't open a browser automatically. Open PhuckQR.html by hand."
  read -n 1 -s -r -p "Press any key to close."
}
