# Packaging PhuckQR for macOS

PhuckQR remains a portable browser app, but this folder turns the same built HTML file into a native macOS application. The wrapper uses only Cocoa and WebKit—no Electron, no node modules at runtime, and no network service.

## Local app build

On a Mac running macOS 13 or newer:

1. Install Xcode Command Line Tools: `xcode-select --install`.
2. Make sure Node is installed.
3. Double-click **Build PhuckQR App.command**.
4. Open `dist/PhuckQR.app`.

The native wrapper loads only the bundled local app files. Downloads receive normal Mac Save dialogs. Links the user deliberately opens leave the app and use the normal browser.

## Public release build

Set `CODESIGN_IDENTITY` to the exact name of your Developer ID Application certificate, then double-click **Make PhuckQR DMG.command**. For notarization, also set `NOTARY_PROFILE` to an existing `notarytool` keychain profile. The script creates:

- `dist/PhuckQR.app`
- `dist/PhuckQR-1.1.0.dmg`
- `dist/PhuckQR-1.1.0.dmg.sha256`

Test the DMG on a clean Mac account before distributing it. Notarization is what prevents the scary unidentified-developer/Gatekeeper warning for public downloads.

## Optional icon

Place a finished `AppIcon.icns` at `macos/AppIcon.icns` before building. The build script detects and bundles it automatically. The app will still build without it, using the standard macOS app icon.
