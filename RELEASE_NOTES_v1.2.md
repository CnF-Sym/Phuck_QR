# PhuckQR v1.2 — Native Mac Packaging Pass

## Added

- Native macOS Cocoa/WebKit application wrapper (`macos/PhuckQRApp.swift`).
- A double-clickable **Build PhuckQR App.command** that creates `dist/PhuckQR.app` on macOS 13+.
- A double-clickable **Make PhuckQR DMG.command** that creates a drag-to-Applications DMG and SHA-256 checksum.
- Normal macOS Save dialogs for app downloads instead of browser download behavior.
- Local application resources only: the wrapper loads the bundled HTML and fonts, then sends intentional web links to the normal browser.
- Optional Developer ID signing and Apple notarization controlled by `CODESIGN_IDENTITY` and `NOTARY_PROFILE` environment variables.
- Packaging instructions in `macos/README.md`.

## Important

The included macOS build tools must run on a Mac. This release ZIP was assembled on a non-macOS workspace, so it contains the complete source and packaging workflow, not a signed `.app` or notarized DMG.

## v1.2.1 hotfix

- Compiles the Swift wrapper with `-parse-as-library`, which fixes the Swift 6 `@main attribute cannot be used in a module that contains top-level code` build error.

## v1.2.2 hotfix

- Replaces the wrapper's automatic `@main` startup with an explicit `main.swift` application entry point.
- Explicitly activates the app after its main window is created. This fixes the launched-but-windowless app state.
