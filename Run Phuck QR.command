#!/bin/bash
# PHUCK QR — CnF Works © 2026
# Opens the studio in your default browser. Nothing is installed, nothing phones home.
cd "$(dirname "$0")" || exit 1
if [ ! -f "PhuckQR.html" ]; then
  echo "PhuckQR.html is missing. Run 'node build.js' from this folder to rebuild it."
  read -n 1 -s -r -p "Press any key to close."
  exit 1
fi
echo "Opening PHUCK QR..."
open "PhuckQR.html" 2>/dev/null || xdg-open "PhuckQR.html" 2>/dev/null || {
  echo "Couldn't open a browser automatically. Open PhuckQR.html by hand."
  read -n 1 -s -r -p "Press any key to close."
}
