import Cocoa

// Explicit app startup avoids Swift's @main/AppKit delegate ambiguity when the
// wrapper is compiled directly with swiftc rather than through an Xcode target.
let app = NSApplication.shared
let delegate = PhuckQRApp()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
