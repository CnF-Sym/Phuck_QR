#!/bin/bash
# Build Phuck QR.command — builds, signs and notarizes Phuck QR.
# Builds the app, signs + notarizes it with the shared release.command, then
# puts a versioned copy in Releases/PhuckQR-<version>.dmg.
# It never publishes. "Release Phuck QR.command" does that.
# (Dec 6, 2026: replaces the old separate Build / Make DMG / Push to GitHub commands, now in _to_delete/.)
CNF_SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"   # for the sign + notarize step at the end
cd "$(dirname "$0")"
./macos/build_macos_app.sh; CNF_BUILD_STATUS=$?
# ── Sign + notarize (CnF: every build ends signed) ──────────────────────────────────────────────────────
# Runs the shared release.command (found in this folder or any folder above it) on the app this build just
# made: Developer ID signature, Apple notarization, staple, and a zip beside the app (the zip to carry to the
# Mac mini). Needs internet; Apple usually answers in 1–5 minutes.
# CNF_SKIP_RELEASE=1 skips it for a quick test build (the app is then only ad-hoc signed).
CNF_BUILT_APP="$CNF_SCRIPT_DIR/dist/PhuckQR.app"
CNF_RELEASE_OK=0
if [ "${CNF_BUILD_STATUS:-0}" != 0 ]; then
  echo; echo "The build failed, so nothing was signed."
elif [ -n "${CNF_SKIP_RELEASE:-}" ]; then
  echo; echo "Signing skipped (CNF_SKIP_RELEASE is set). Run release.command on the app before it leaves this Mac."
else
  CNF_RELEASE=""; CNF_D="$CNF_SCRIPT_DIR"
  while [ -n "$CNF_D" ] && [ "$CNF_D" != "/" ]; do
    if [ -f "$CNF_D/release.command" ]; then CNF_RELEASE="$CNF_D/release.command"; break; fi
    CNF_D="$(dirname "$CNF_D")"
  done
  if [ -z "$CNF_RELEASE" ]; then
    echo; echo "NOT SIGNED: release.command wasn't found in this folder or any folder above it."
  elif [ ! -d "$CNF_BUILT_APP" ]; then
    echo; echo "NOT SIGNED: the build didn't leave an app at $CNF_BUILT_APP"
  else
    echo; echo "=== Signing + notarizing with $CNF_RELEASE ==="
    if CNF_NO_PAUSE=1 /bin/bash "$CNF_RELEASE" "$CNF_BUILT_APP"; then
      CNF_RELEASE_OK=1
    else
      echo; echo "NOT SIGNED: release.command failed (its reason is above). The app is built but only ad-hoc signed."
    fi
  fi
fi


if [ "${CNF_RELEASE_OK:-0}" = 1 ]; then
  echo; echo "=== Making the DMG ==="
  if ./macos/make_dmg.sh; then
    echo; echo "Done: $CNF_SCRIPT_DIR/Releases/PhuckQR-$(tr -d '[:space:]' < "$CNF_SCRIPT_DIR/VERSION").dmg"
  else
    CNF_RELEASE_OK=0
    echo; echo "DMG FAILED (reason above). The signed app is in dist/, nothing new in Releases/."
  fi
fi
echo ""
# Pause only when a person double-clicked it (GYST runs it with no keyboard).
if [ -t 0 ]; then read -n 1 -s -r -p "Press any key to close."; fi
if [ "${CNF_RELEASE_OK:-0}" = 1 ] || [ -n "${CNF_SKIP_RELEASE:-}" ]; then exit 0; else exit 1; fi
