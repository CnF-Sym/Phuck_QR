#!/bin/bash
# Packages the already signed + notarized dist/PhuckQR.app into a DMG in
# Releases/, then signs, notarizes and staples the DMG itself.
# Run by "Release Phuck QR.command" after release.command has signed the app.
#
# Dec 6, 2026: this used to rebuild the app first, which replaced the signed,
# notarized app with a fresh ad-hoc one right before packaging it. It now
# packages the existing app and refuses one that isn't notarized.
set -euo pipefail
export COPYFILE_DISABLE=1
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APP="$ROOT/dist/PhuckQR.app"
VERSION="$(tr -d '[:space:]' < "$ROOT/VERSION")"
mkdir -p "$ROOT/Releases"
DMG="$ROOT/Releases/PhuckQR-$VERSION.dmg"

[ -d "$APP" ] || { echo "No $APP. Run Release Phuck QR.command." >&2; exit 1; }
xcrun stapler validate "$APP" >/dev/null 2>&1 \
  || { echo "REFUSING TO PACKAGE: $APP isn't notarized and stapled. Run Release Phuck QR.command." >&2; exit 1; }
IDENTITY="${CODESIGN_IDENTITY:-$(codesign -dvv "$APP" 2>&1 | sed -n 's/^Authority=\(Developer ID Application: .*\)$/\1/p' | head -n 1)}"
case "$IDENTITY" in
  "Developer ID Application: "*) ;;
  *) echo "A Developer ID Application signature is needed to sign the DMG." >&2; exit 1 ;;
esac
PROFILE="${NOTARY_PROFILE:-cnf-notary}"

STAGE="$(mktemp -d "${TMPDIR:-/tmp}/phuckqr-dmg.XXXXXX")"
trap 'rm -rf "$STAGE"' EXIT
mkdir "$STAGE/volume"
ditto "$APP" "$STAGE/volume/PhuckQR.app"
ln -s /Applications "$STAGE/volume/Applications"
IMAGE="$STAGE/$(basename "$DMG")"
hdiutil create -volname "PhuckQR" -srcfolder "$STAGE/volume" -ov -format UDZO "$IMAGE"
codesign --sign "$IDENTITY" --timestamp "$IMAGE"
xcrun notarytool submit "$IMAGE" --keychain-profile "$PROFILE" --wait
xcrun stapler staple "$IMAGE"
xcrun stapler validate "$IMAGE"
mv -f "$IMAGE" "$DMG"
(cd "$ROOT/Releases" && shasum -a 256 "$(basename "$DMG")" > "$(basename "$DMG").sha256")
echo "Release files: $DMG and $DMG.sha256"
