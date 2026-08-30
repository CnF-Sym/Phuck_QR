#!/bin/bash
# Builds an unsigned local PhuckQR.app. Run on macOS 13+ with Xcode Command Line Tools.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APP="$ROOT/dist/PhuckQR.app"
CONTENTS="$APP/Contents"

command -v xcrun >/dev/null || { echo "Install Xcode Command Line Tools first: xcode-select --install"; exit 1; }
command -v node >/dev/null || { echo "Install Node.js first; it is needed to rebuild PhuckQR.html."; exit 1; }

cd "$ROOT"
node build.js
mkdir -p "$CONTENTS/MacOS" "$CONTENTS/Resources"
VERSION="$(tr -d '[:space:]' < "$ROOT/VERSION")"
cp macos/Info.plist "$CONTENTS/Info.plist"
/usr/libexec/PlistBuddy -c "Set :CFBundleShortVersionString $VERSION" "$CONTENTS/Info.plist"
/usr/libexec/PlistBuddy -c "Set :CFBundleVersion $(echo "$VERSION" | tr -d '.')" "$CONTENTS/Info.plist"
mkdir -p "$CONTENTS/Resources/PhuckQR"
cp "$ROOT/PhuckQR.html" "$CONTENTS/Resources/PhuckQR/PhuckQR.html"
cp -R "$ROOT/fonts" "$CONTENTS/Resources/PhuckQR/fonts"

# Explicit main.swift owns NSApplication startup, so the window is created and
# activated reliably whether this is built from Terminal or double-clicked.
xcrun swiftc -O -framework Cocoa -framework WebKit macos/PhuckQRApp.swift macos/main.swift -o "$CONTENTS/MacOS/PhuckQR"

if [ -f "$ROOT/macos/AppIcon.icns" ]; then cp "$ROOT/macos/AppIcon.icns" "$CONTENTS/Resources/AppIcon.icns"; /usr/libexec/PlistBuddy -c 'Add :CFBundleIconFile string AppIcon.icns' "$CONTENTS/Info.plist" 2>/dev/null || true; fi

if [ -n "${CODESIGN_IDENTITY:-}" ]; then
  codesign --force --options runtime --timestamp --sign "$CODESIGN_IDENTITY" "$APP"
  codesign --verify --deep --strict --verbose=2 "$APP"
else
  echo "Built unsigned: $APP"
  echo "For a public release, rerun with CODESIGN_IDENTITY set to your Developer ID Application certificate."
fi
