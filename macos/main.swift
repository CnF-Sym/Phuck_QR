import Cocoa

// Explicit app startup avoids Swift's @main/AppKit delegate ambiguity when the
// wrapper is compiled directly with swiftc rather than through an Xcode target.
let app = NSApplication.shared
let delegate = PhuckQRApp()
app.delegate = delegate
app.setActivationPolicy(.regular)

// A directly compiled AppKit app gets no menus from a storyboard. Build the
// standard ones: without an Edit menu, Copy/Paste/Select All do nothing in
// text fields and ⌘V can't paste an image to decode.
func item(_ title: String, _ action: Selector?, _ key: String = "", _ mods: NSEvent.ModifierFlags = .command) -> NSMenuItem {
    let it = NSMenuItem(title: title, action: action, keyEquivalent: key)
    it.keyEquivalentModifierMask = mods
    return it
}
func menu(_ title: String, _ items: [NSMenuItem]) -> NSMenuItem {
    let top = NSMenuItem(title: title, action: nil, keyEquivalent: "")
    let m = NSMenu(title: title)
    items.forEach { m.addItem($0) }
    top.submenu = m
    return top
}

let mainMenu = NSMenu()
mainMenu.addItem(menu("Phuck QR", [
    item("About Phuck QR", #selector(NSApplication.orderFrontStandardAboutPanel(_:))),
    .separator(),
    item("Hide Phuck QR", #selector(NSApplication.hide(_:)), "h"),
    item("Hide Others", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]),
    item("Show All", #selector(NSApplication.unhideAllApplications(_:))),
    .separator(),
    item("Quit Phuck QR", #selector(NSApplication.terminate(_:)), "q")
]))
mainMenu.addItem(menu("Edit", [
    item("Undo", Selector(("undo:")), "z"),
    item("Redo", Selector(("redo:")), "z", [.command, .shift]),
    .separator(),
    item("Cut", #selector(NSText.cut(_:)), "x"),
    item("Copy", #selector(NSText.copy(_:)), "c"),
    item("Paste", #selector(NSText.paste(_:)), "v"),
    item("Select All", #selector(NSText.selectAll(_:)), "a")
]))
let windowMenu = menu("Window", [
    item("Minimize", #selector(NSWindow.performMiniaturize(_:)), "m"),
    item("Close", #selector(NSWindow.performClose(_:)), "w")
])
mainMenu.addItem(windowMenu)
app.mainMenu = mainMenu
app.windowsMenu = windowMenu.submenu

app.run()
