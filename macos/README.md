# Packaging PhuckQR for macOS

PhuckQR remains a portable browser app, but this folder packages the same source as a native macOS application. The portable `PhuckQR.html` is self-contained; the native app uses separate local CSS, JavaScript, and vendor files. The wrapper uses Cocoa and WebKit, with no Electron, Node runtime, or network service.

## Local app build

On an Apple Silicon Mac running macOS 13 or newer:

1. Install Xcode Command Line Tools: `xcode-select --install`.
2. Make sure Node is installed.
3. Double-click **Release Phuck QR.command** (set `CNF_SKIP_RELEASE=1` for an unsigned local build).
4. Open `dist/PhuckQR.app`.

The native wrapper loads only the bundled local app files. Downloads receive normal Mac Save dialogs. Links the user deliberately opens leave the app and use the normal browser.

## Public release build

Double-click **Release Phuck QR.command**. It builds the app, signs and notarizes it with the shared `release.command`, then runs `macos/make_dmg.sh`, which packages that signed app (it never rebuilds it) and signs, notarizes and staples the DMG. For notarization, also set `NOTARY_PROFILE` to an existing `notarytool` keychain profile. The script creates:

- `dist/PhuckQR.app`
- `Releases/PhuckQR-<version>.dmg`
- `Releases/PhuckQR-<version>.dmg.sha256`

Test the DMG on a clean Mac account before distributing it. Notarization is what prevents the scary unidentified-developer/Gatekeeper warning for public downloads.

## Optional icon

Place a finished `AppIcon.icns` at `macos/AppIcon.icns` before building. The build script detects and bundles it automatically. The app will still build without it, using the standard macOS app icon.
