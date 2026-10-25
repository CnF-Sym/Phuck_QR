import Cocoa
import WebKit

final class PhuckQRApp: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    private var window: NSWindow!
    private var webView: WKWebView!
    private var appFolder: URL!
    private var web: CnFWebKit!

    func applicationDidFinishLaunching(_ notification: Notification) {
        // CnF rule: nothing in ~/Library/WebKit. Settings, projects and history (the page's localStorage) are
        // kept in CnF-Libraries-Installs/Phuck QR/Settings/web-storage.json; the first launch of this build
        // copies them over from the old WebKit store.
        web = CnFWebKit(storageFile: CnFLibraries.folder("Phuck QR", "Settings")
            .appendingPathComponent("web-storage.json"))
        let config = web.configuration()
        config.defaultWebpagePreferences.allowsContentJavaScript = true

        webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = false

        window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 1260, height: 900),
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        window.title = "Phuck QR"
        window.contentView = webView
        window.center()
        window.minSize = NSSize(width: 760, height: 620)
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)

        guard let resourceURL = Bundle.main.resourceURL else { fatalError("PhuckQR resources are missing.") }
        appFolder = resourceURL.appendingPathComponent("PhuckQR", isDirectory: true).standardizedFileURL
        let htmlURL = appFolder.appendingPathComponent("PhuckQR.html")
        guard FileManager.default.fileExists(atPath: htmlURL.path) else { fatalError("PhuckQR.html is missing from the app bundle.") }
        webView.loadFileURL(htmlURL, allowingReadAccessTo: appFolder)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    // CnF rule: remove what macOS itself drops in ~/Library under this bundle ID (incl. the old WebKit store).
    func applicationWillTerminate(_ notification: Notification) {
        CnFLibraries.removeSystemLeftovers()
    }

    // Keep the web view confined to its bundled HTML. Deliberately opened web
    // links leave the app for the user's normal browser; all other schemes and
    // file locations are rejected instead of becoming an accidental file viewer.
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if navigationAction.shouldPerformDownload {
            decisionHandler(.download)
            return
        }
        guard let url = navigationAction.request.url else { decisionHandler(.cancel); return }
        switch url.scheme?.lowercased() {
        case "http", "https":
            NSWorkspace.shared.open(url)
            decisionHandler(.cancel)
        case "file":
            let local = url.standardizedFileURL
            decisionHandler(local.path.hasPrefix(appFolder.path + "/") ? .allow : .cancel)
        default:
            decisionHandler(.cancel)
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationResponse: WKNavigationResponse, decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        decisionHandler(navigationResponse.canShowMIMEType ? .allow : .download)
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
        download.delegate = self
    }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = (suggestedFilename as NSString).lastPathComponent
        panel.canCreateDirectories = true
        panel.isExtensionHidden = false
        panel.begin { result in completionHandler(result == .OK ? panel.url : nil) }
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = navigationAction.request.url, ["http", "https"].contains(url.scheme?.lowercased() ?? "") { NSWorkspace.shared.open(url) }
        return nil
    }

    // The web interface asks before opening decoded links or clearing local
    // history. Present those confirmations as proper macOS dialogs.
    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = NSAlert()
        alert.messageText = "Phuck QR"
        alert.informativeText = message
        alert.addButton(withTitle: "Continue")
        alert.addButton(withTitle: "Cancel")
        alert.alertStyle = .warning
        completionHandler(alert.runModal() == .alertFirstButtonReturn)
    }
}
