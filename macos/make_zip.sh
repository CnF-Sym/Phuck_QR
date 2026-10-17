#!/bin/bash
# Build and package the local macOS app without AppleDouble sidecars.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
VERSION="$(tr -d '[:space:]' < "$ROOT/VERSION")"
APP="$ROOT/dist/PhuckQR.app"
ZIP="$ROOT/dist/PhuckQR-$VERSION.zip"

"$ROOT/macos/build_macos_app.sh"
COPYFILE_DISABLE=1 ditto -c -k --norsrc --noextattr --noqtn --keepParent "$APP" "$ZIP"
unzip -t "$ZIP" >/dev/null
if unzip -Z1 "$ZIP" | grep -E '(^|/)\._'; then
  echo "ERROR: AppleDouble files are present in $ZIP" >&2
  exit 1
fi
shasum -a 256 "$ZIP" > "$ZIP.sha256"
echo "ZIP release: $ZIP"
