#!/bin/zsh
# Release Phuck QR.command — puts the built release up on GitHub for download.
# Run "Build Phuck QR.command" first. When GYST runs this there's no keyboard:
# every question gets its default answer (no), and nothing waits for a key.
if [[ ! -t 0 ]]; then read() { builtin read "$@" 2>/dev/null; return 0; }; fi
# Double-clickable GitHub release for PHUCK QR.
# Uploads the DMG and the standalone HTML so the website's permanent
# "latest/download" links resolve to this release.
set -e
cd "$(dirname "$0")"

REPO="CnF-Sym/Phuck_QR"
VERSION="$(tr -d '[:space:]' < VERSION)"
TAG="v$VERSION"

echo "=== PHUCK QR $TAG → GitHub Releases ==="

if ! command -v gh >/dev/null 2>&1; then
    echo "GitHub CLI is not installed. Install it with:"
    echo "    brew install gh   &&   gh auth login"
    echo
    echo "Or upload by hand at https://github.com/$REPO/releases/new"
    read -r "?Press Return to close..."
    exit 1
fi

if ! gh auth status >/dev/null 2>&1; then
    echo "Not signed in. Run:  gh auth login"
    read -r "?Press Return to close..."
    exit 1
fi

DMG="Releases/PhuckQR-$VERSION.dmg"
if [ ! -f "$DMG" ]; then
    echo "No DMG found at $DMG"
    echo "Double-click 'Build Phuck QR.command' first, then run this again."
    read -r "?Press Return to close..."
    exit 1
fi

# IMPORTANT: the asset filename must NOT change between releases. The website
# links to .../releases/latest/download/PhuckQR.dmg, which matches on name --
# a versioned filename would break every link on the site.
STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT
cp "$DMG" "$STAGE/PhuckQR.dmg"
cp PhuckQR.html "$STAGE/PhuckQR.html"
( cd "$STAGE" && shasum -a 256 PhuckQR.dmg PhuckQR.html > SHA256SUMS.txt )

NOTES="RELEASE_NOTES_v$VERSION.md"
[ -f "$NOTES" ] || NOTES=""

echo "Publishing $TAG ..."
if gh release view "$TAG" --repo "$REPO" >/dev/null 2>&1; then
    echo "Release $TAG exists — replacing its files."
    gh release upload "$TAG" "$STAGE"/* --repo "$REPO" --clobber
else
    if [ -n "$NOTES" ]; then
        gh release create "$TAG" "$STAGE"/* --repo "$REPO" \
            --title "Phuck QR $VERSION" --notes-file "$NOTES"
    else
        gh release create "$TAG" "$STAGE"/* --repo "$REPO" \
            --title "Phuck QR $VERSION" --generate-notes
    fi
fi

echo
echo "=== Done. These links are now live and never need updating: ==="
echo "  https://github.com/$REPO/releases/latest/download/PhuckQR.dmg"
echo "  https://github.com/$REPO/releases/latest/download/PhuckQR.html"
read -r "?Press Return to close..."
