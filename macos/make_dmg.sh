#!/bin/bash
# Makes a drag-to-Applications DMG. Optional notarization uses your existing keychain profile.
set -euo pipefail
export COPYFILE_DISABLE=1
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APP="$ROOT/dist/PhuckQR.app"
VERSION="$(tr -d '[:space:]' < "$ROOT/VERSION")"
DMG="$ROOT/dist/PhuckQR-$VERSION.dmg"

if [ -n "${RELEASE_BUILD:-}" ] && [ -z "${CODESIGN_IDENTITY:-}" ]; then
  echo "ERROR: RELEASE_BUILD=1 requires CODESIGN_IDENTITY." >&2
  exit 1
fi

"$ROOT/macos/build_macos_app.sh"
STAGE="$(mktemp -d "${TMPDIR:-/tmp}/phuckqr-dmg.XXXXXX")"
trap 'rm -rf "$STAGE"' EXIT
cp -R "$APP" "$STAGE/PhuckQR.app"
ln -s /Applications "$STAGE/Applications"
hdiutil create -volname "PhuckQR" -srcfolder "$STAGE" -ov -format UDZO "$DMG"

if [ -n "${NOTARY_PROFILE:-}" ]; then
  xcrun notarytool submit "$DMG" --keychain-profile "$NOTARY_PROFILE" --wait
  xcrun stapler staple "$DMG"
  xcrun stapler validate "$DMG"
fi
shasum -a 256 "$DMG" > "$DMG.sha256"
echo "Release files: $DMG and $DMG.sha256"
