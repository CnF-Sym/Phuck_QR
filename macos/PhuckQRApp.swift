import Cocoa
import WebKit

final class PhuckQRApp: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate, WKScriptMessageHandler {
    private var window: NSWindow!
    private var webView: WKWebView!
    private var appFolder: URL!
    private var web: CnFWebKit!
    private var titleWatch: NSKeyValueObservation?
    // .phuckqr files opened from Finder before the page has finished loading wait here.
    private var pageReady = false
    private var pendingProjects: [URL] = []
    private static let clipboardHandler = "cnfClipboard"

    func applicationDidFinishLaunching(_ notification: Notification) {
        // CnF rule: nothing in ~/Library/WebKit. Settings, projects and history (the page's localStorage) are
        // kept in CnF-Libraries-Installs/Phuck QR/Settings/web-storage.json; the first launch of this build
        // copies them over from the old WebKit store.
        web = CnFWebKit(storageFile: CnFLibraries.folder("Phuck QR", "Settings")
            .appendingPathComponent("web-storage.json"))
        let config = web.configuration()
        config.defaultWebpagePreferences.allowsContentJavaScript = true
        // Copy buttons hand their image or text to the Mac pasteboard directly; the
        // web Clipboard API is unreliable for pages loaded from the app bundle.
        config.userContentController.add(self, name: Self.clipboardHandler)

        webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = false
        webView.allowsMagnification = false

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
        // The title bar follows the page, so Office mode reads "Phriendly QR" up top too.
        titleWatch = webView.observe(\.title, options: [.new]) { [weak self] view, _ in
            guard let title = view.title, !title.isEmpty else { return }
            self?.window.title = title
        }
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)

        guard let resourceURL = Bundle.main.resourceURL else { fatalError("PhuckQR resources are missing.") }
        appFolder = resourceURL.appendingPathComponent("PhuckQR", isDirectory: true).standardizedFileURL
        let htmlURL = appFolder.appendingPathComponent("PhuckQR.html")
        guard FileManager.default.fileExists(atPath: htmlURL.path) else { fatalError("PhuckQR.html is missing from the app bundle.") }
        webView.loadFileURL(htmlURL, allowingReadAccessTo: appFolder)
    }

    // Closing the window quits the app. Nothing keeps running in the background.
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    // Double-clicking a .phuckqr file in Finder opens it as a project.
    func application(_ application: NSApplication, open urls: [URL]) {
        pendingProjects += urls.filter { $0.pathExtension.lowercased() == "phuckqr" }
        flushProjects()
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        pageReady = true
        flushProjects()
    }

    private func flushProjects() {
        guard pageReady, let webView else { return }
        let urls = pendingProjects
        pendingProjects.removeAll()
        for url in urls {
            // Same 2 MB ceiling as the in-app importer; the page validates the contents.
            guard let size = (try? url.resourceValues(forKeys: [.fileSizeKey]))?.fileSize, size <= 2 * 1024 * 1024,
                  let data = try? Data(contentsOf: url), let text = String(data: data, encoding: .utf8) else { continue }
            webView.callAsyncJavaScript("window.phuckqrOpenProject(text, name);",
                                        arguments: ["text": text, "name": url.lastPathComponent],
                                        in: nil, in: .page, completionHandler: nil)
        }
        if !urls.isEmpty { window.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true) }
    }

    // Copy image / Copy payload from the page.
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == Self.clipboardHandler, message.frameInfo.isMainFrame,
              let body = message.body as? [String: Any],
              let kind = body["kind"] as? String, let payload = body["data"] as? String,
              payload.utf8.count < 64 * 1024 * 1024 else { return }
        let board = NSPasteboard.general
        switch kind {
        case "text":
            board.clearContents()
            board.setString(payload, forType: .string)
        case "png":
            let prefix = "data:image/png;base64,"
            guard payload.hasPrefix(prefix), let png = Data(base64Encoded: String(payload.dropFirst(prefix.count))) else { return }
            board.clearContents()
            board.setData(png, forType: .png)
        default:
            return
        }
    }

    // <input type="file"> (logo, decode, batch list, project file) needs a native
    // Open panel; WKWebView shows nothing without this.
    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.canChooseFiles = true
        panel.canChooseDirectories = false
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.beginSheetModal(for: window) { result in completionHandler(result == .OK ? panel.urls : nil) }
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let alert = NSAlert()
        alert.messageText = window.title
        alert.informativeText = message
        alert.addButton(withTitle: "OK")
        alert.runModal()
        completionHandler()
    }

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
        panel.beginSheetModal(for: window) { result in
            guard result == .OK, let url = panel.url else { completionHandler(nil); return }
            // The user already agreed to replace an existing file in the Save panel;
            // WebKit refuses to write over it unless it is moved out of the way first.
            if FileManager.default.fileExists(atPath: url.path) { try? FileManager.default.trashItem(at: url, resultingItemURL: nil) }
            completionHandler(url)
        }
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        let alert = NSAlert()
        alert.messageText = "That file couldn't be saved."
        alert.informativeText = error.localizedDescription
        alert.alertStyle = .warning
        alert.beginSheetModal(for: window, completionHandler: nil)
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = navigationAction.request.url, ["http", "https"].contains(url.scheme?.lowercased() ?? "") { NSWorkspace.shared.open(url) }
        return nil
    }

    // The web interface asks before opening decoded links or clearing local
    // history. Present those confirmations as proper macOS dialogs.
    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = NSAlert()
        alert.messageText = window.title
        alert.informativeText = message
        alert.addButton(withTitle: "Continue")
        alert.addButton(withTitle: "Cancel")
        alert.alertStyle = .warning
        completionHandler(alert.runModal() == .alertFirstButtonReturn)
    }
}
