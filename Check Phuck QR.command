#!/bin/bash
# Check Phuck QR.command — runs every test Phuck QR has. Typechecks the Mac wrapper,
# then runs the browser tests if Playwright is installed.
# Nothing is built, signed, changed or sent anywhere.
cd "$(dirname "$0")" || exit 1

finish() {
  echo ""
  if [ "$1" = 0 ]; then echo "✅ All checks passed."; else echo "❌ Something failed. Scroll up for the details."; fi
  # Pause only when a person double-clicked it (GYST runs it with no keyboard).
  if [ -t 0 ]; then read -r -n 1 -s -p "Press any key to close."; echo; fi
  exit "$1"
}

SCRATCH="${TMPDIR:-/tmp}/phuckqr-check"; mkdir -p "$SCRATCH"
echo "== Mac wrapper typecheck"
xcrun swiftc -typecheck -target arm64-apple-macosx13.0 -module-cache-path "$SCRATCH" \
  macos/PhuckQRApp.swift macos/main.swift macos/CnFLibraries.swift macos/CnFWebKit.swift || finish 1
if command -v node >/dev/null 2>&1 && node -e "require('playwright')" 2>/dev/null; then
  for t in tests/*.js; do echo ""; echo "== $t"; node "$t" || finish 1; done
else
  echo ""; echo "Playwright isn't installed (npm install playwright), so the browser tests were skipped."
fi
finish 0
