#!/bin/zsh
# Double-clickable GitHub push for PHUCK QR.
# Commits any local changes and pushes to https://github.com/CnF-Sym/Phuck_QR
set -e
cd "$(dirname "$0")"

REPO_URL="https://github.com/CnF-Sym/Phuck_QR.git"

echo "=== PHUCK QR → GitHub ==="

if ! command -v git >/dev/null 2>&1; then
    echo "git is not installed. Install Xcode Command Line Tools first:"
    echo "    xcode-select --install"
    read -r "?Press Return to close..."
    exit 1
fi

# Rebuild before publishing so the committed PhuckQR.html always matches src/.
if command -v node >/dev/null 2>&1; then
    echo "Rebuilding PhuckQR.html from src/ ..."
    node build.js
else
    echo "NOTE: node not found — publishing the existing PhuckQR.html as-is."
fi

# The launcher must stay executable or the download is broken on arrival.
chmod +x "Run Phuck QR.command" "Build PhuckQR App.command" "Make PhuckQR DMG.command" 2>/dev/null || true
git update-index --chmod=+x "Run Phuck QR.command" 2>/dev/null || true

# First run on a fresh copy: set the repo up automatically.
if [ ! -d .git ]; then
    git init -b main
    git remote add origin "$REPO_URL"
fi

git remote set-url origin "$REPO_URL" 2>/dev/null || git remote add origin "$REPO_URL"

git add -A
if ! git diff --cached --quiet; then
    MSG="Update $(date '+%Y-%m-%d %H:%M')"
    echo
    echo "Changes to publish:"
    git diff --cached --stat | tail -15
    echo
    read -r "CUSTOM?Commit message (Return for \"$MSG\"): "
    [ -n "$CUSTOM" ] && MSG="$CUSTOM"
    git commit -m "$MSG"
else
    echo "No new changes — pushing existing commits."
fi

echo
echo "Pushing to $REPO_URL ..."
if git push -u origin main; then
    echo
    echo "=== Done! View it at https://github.com/CnF-Sym/Phuck_QR ==="
else
    echo
    echo "=== Push FAILED. Common fixes: ==="
    echo "• Sign in: GitHub no longer accepts account passwords over HTTPS."
    echo "  Use a Personal Access Token (github.com → Settings → Developer"
    echo "  settings → Personal access tokens) as the password, or install"
    echo "  GitHub CLI and run:  gh auth login"
    echo "• If the remote already has different commits, run:"
    echo "    git pull --rebase origin main   then double-click this again."
    read -r "?Press Return to close..."
    exit 1
fi

read -r "?Press Return to close..."
