#!/bin/bash
# Builds an unsigned local Phuck QR.app. Run on macOS 13+ with Xcode Command Line Tools.
set -euo pipefail
export COPYFILE_DISABLE=1
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APP="$ROOT/dist/PhuckQR.app"
CONTENTS="$APP/Contents"

command -v xcrun >/dev/null || { echo "Install Xcode Command Line Tools first: xcode-select --install"; exit 1; }
command -v node >/dev/null || { echo "Install Node.js first; it is needed to rebuild PhuckQR.html."; exit 1; }

cd "$ROOT"
node build.js
rm -rf "$APP"
mkdir -p "$CONTENTS/MacOS" "$CONTENTS/Resources"
VERSION="$(tr -d '[:space:]' < "$ROOT/VERSION")"
cp macos/Info.plist "$CONTENTS/Info.plist"
/usr/libexec/PlistBuddy -c 'Set :CFBundleName Phuck QR' "$CONTENTS/Info.plist"
/usr/libexec/PlistBuddy -c 'Set :CFBundleDisplayName Phuck QR' "$CONTENTS/Info.plist"
/usr/libexec/PlistBuddy -c "Set :CFBundleShortVersionString $VERSION" "$CONTENTS/Info.plist"
/usr/libexec/PlistBuddy -c "Set :CFBundleVersion $(echo "$VERSION" | tr -d '.')" "$CONTENTS/Info.plist"
mkdir -p "$CONTENTS/Resources/PhuckQR"
cp -R "$ROOT/.build/PhuckQR/." "$CONTENTS/Resources/PhuckQR/"

# Explicit main.swift owns NSApplication startup, so the window is created and
# activated reliably whether this is built from Terminal or double-clicked.
# Keep compiler caches inside the project so a restricted or fresh build
# machine does not fail while trying to write to a user-global cache path.
mkdir -p "$ROOT/.build/module-cache"
xcrun swiftc -O -whole-module-optimization -target arm64-apple-macosx13.0 -module-cache-path "$ROOT/.build/module-cache" -framework Cocoa -framework WebKit macos/PhuckQRApp.swift macos/main.swift macos/CnFLibraries.swift macos/CnFWebKit.swift -o "$CONTENTS/MacOS/PhuckQR"

# Never accidentally ship a universal or Intel binary from this arm64-only project.
ARCHS="$(file "$CONTENTS/MacOS/PhuckQR")"
echo "$ARCHS" | grep -q 'arm64' || { echo "ERROR: native binary is not arm64"; exit 1; }
echo "$ARCHS" | grep -q 'x86_64' && { echo "ERROR: Intel x86_64 code found in arm64-only build"; exit 1; } || true

if [ -f "$ROOT/macos/AppIcon.icns" ]; then cp "$ROOT/macos/AppIcon.icns" "$CONTENTS/Resources/AppIcon.icns"; /usr/libexec/PlistBuddy -c 'Add :CFBundleIconFile string AppIcon.icns' "$CONTENTS/Info.plist" 2>/dev/null || true; fi

# Finder/copy metadata must not become files inside a release package.
find "$APP" -type f -name '._*' -delete
xattr -cr "$APP"

if [ -n "${CODESIGN_IDENTITY:-}" ]; then
  codesign --force --options runtime --timestamp --sign "$CODESIGN_IDENTITY" "$APP"
  codesign --verify --deep --strict --verbose=2 "$APP"
else
  codesign --force --deep --sign - "$APP"
  codesign --verify --deep --strict "$APP"
  echo "Built with a local ad-hoc signature: $APP"
  echo "For a public release, rerun with CODESIGN_IDENTITY set to your Developer ID Application certificate."
fi
