import Cocoa

// Explicit app startup avoids Swift's @main/AppKit delegate ambiguity when the
// wrapper is compiled directly with swiftc rather than through an Xcode target.
let app = NSApplication.shared
let delegate = PhuckQRApp()
app.delegate = delegate
app.setActivationPolicy(.regular)

// A directly compiled AppKit app does not get an application menu from an
// Xcode storyboard. Install one so the menu bar opens and Command-Q works.
let mainMenu = NSMenu()
let applicationItem = NSMenuItem(title: "Phuck QR", action: nil, keyEquivalent: "")
let applicationMenu = NSMenu(title: "Phuck QR")
let quitItem = NSMenuItem(
    title: "Quit Phuck QR",
    action: #selector(NSApplication.terminate(_:)),
    keyEquivalent: "q"
)
quitItem.target = app
applicationMenu.addItem(quitItem)
applicationItem.submenu = applicationMenu
mainMenu.addItem(applicationItem)
app.mainMenu = mainMenu

app.run()
