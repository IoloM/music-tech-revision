// Music Tech revision as a Mac app: a window showing the site from a copy inside the app, so it needs no server and
// no internet. Pages are served as musictech://app/, an address that never changes, so scores always stay put.
import AppKit
import WebKit

let env = ProcessInfo.processInfo.environment
let paint = NSColor(name: nil) { $0.bestMatch(from: [.aqua, .darkAqua]) == .darkAqua ? NSColor(srgbRed: 0x12 / 255, green: 0x18 / 255, blue: 0x1b / 255, alpha: 1) : NSColor(srgbRed: 0xe6 / 255, green: 0xe9 / 255, blue: 0xe7 / 255, alpha: 1) }

/// Answers what the page asks for: its own files, the past paper packs, and the daily copies of the scores
final class Site: NSObject, WKURLSchemeHandler {
    let root = Bundle.main.resourceURL!.appendingPathComponent("site").standardizedFileURL
    let data = URL(fileURLWithPath: env["MUSICTECH_DATA"] ?? NSHomeDirectory() + "/Library/Application Support/Music Tech")
    var packs: URL { data.appendingPathComponent("App packs") }
    var copies: URL { data.appendingPathComponent("Score backups") }
    var live = Set<ObjectIdentifier>() // main thread only
    let work = DispatchQueue(label: "site", attributes: .concurrent)
    static let types = ["html": "text/html; charset=utf-8", "js": "text/javascript; charset=utf-8", "mjs": "text/javascript; charset=utf-8", "css": "text/css; charset=utf-8", "png": "image/png", "zip": "application/zip", "json": "application/json", "webmanifest": "application/manifest+json"]

    func webView(_ v: WKWebView, start task: WKURLSchemeTask) {
        let id = ObjectIdentifier(task), r = task.request, url = r.url!
        live.insert(id)
        work.async {
            let (status, type, body) = self.answer(url.path, r)
            DispatchQueue.main.async {
                guard self.live.remove(id) != nil else { return } // the page stopped waiting
                task.didReceive(HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: ["Content-Type": type, "Content-Length": "\(body.count)", "Cache-Control": "no-store"])!)
                task.didReceive(body)
                task.didFinish()
            }
        }
    }
    func webView(_ v: WKWebView, stop task: WKURLSchemeTask) { live.remove(ObjectIdentifier(task)) }

    func answer(_ path: String, _ r: URLRequest) -> (Int, String, Data) {
        let json = { (v: Any) -> (Int, String, Data) in (200, "application/json", (try? JSONSerialization.data(withJSONObject: v)) ?? Data()) }
        let gone = (404, "text/plain", Data("Not found".utf8)), name = (path as NSString).lastPathComponent
        if path == "/packs/index.json" { return json(packList()) }
        if path.hasPrefix("/packs/") {
            guard packList().contains(where: { $0["name"] as? String == name }), let d = try? Data(contentsOf: packs.appendingPathComponent(name), options: .mappedIfSafe) else { return gone }
            return (200, "application/zip", d)
        }
        if path == "/scores" { return json(copyNames().map { ["name": $0, "sessions": sessions($0)] }) }
        if path.hasPrefix("/scores/") {
            guard Site.isCopy(name) else { return gone }
            if r.httpMethod == "POST" { return r.httpBody.map { keep($0, name) } == true ? json(["ok": true]) : gone }
            return (try? Data(contentsOf: copies.appendingPathComponent(name))).map { (200, "application/json", $0) } ?? gone
        }
        let file = root.appendingPathComponent(path.hasSuffix("/") || path.isEmpty ? path + "index.html" : path).standardizedFileURL
        guard file.path.hasPrefix(root.path + "/"), let d = try? Data(contentsOf: file) else { return gone }
        return (200, Site.types[file.pathExtension] ?? "application/octet-stream", d)
    }

    func packList() -> [[String: Any]] {
        let all = (try? FileManager.default.contentsOfDirectory(at: packs, includingPropertiesForKeys: [.fileSizeKey, .contentModificationDateKey])) ?? []
        return all.filter { $0.pathExtension.lowercased() == "zip" }.sorted { $0.lastPathComponent > $1.lastPathComponent }.compactMap {
            guard let v = try? $0.resourceValues(forKeys: [.fileSizeKey, .contentModificationDateKey]), let size = v.fileSize else { return nil }
            return ["name": $0.lastPathComponent, "size": size, "v": "\(size)-\(Int(v.contentModificationDate?.timeIntervalSince1970 ?? 0))"]
        }
    }

    // One copy of the scores a day, newest 21 kept
    static func isCopy(_ n: String) -> Bool { n.range(of: #"^App \d{4}-\d\d-\d\d\.json$"#, options: .regularExpression) != nil }
    func copyNames() -> [String] { ((try? FileManager.default.contentsOfDirectory(atPath: copies.path)) ?? []).filter(Site.isCopy).sorted(by: >) }
    func sessions(_ n: String) -> Int {
        guard let d = try? Data(contentsOf: copies.appendingPathComponent(n)), let o = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any] else { return 0 }
        return (o["hist"] as? [Any] ?? []).count + (o["sess"] is [String: Any] ? 1 : 0)
    }
    func keep(_ d: Data, _ name: String) -> Bool {
        guard let o = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any], o["v"] as? Int == 1, o["hist"] is [Any] else { return false }
        do {
            try FileManager.default.createDirectory(at: copies, withIntermediateDirectories: true)
            try d.write(to: copies.appendingPathComponent(name), options: .atomic)
        } catch { return false }
        for old in copyNames().dropFirst(21) { try? FileManager.default.removeItem(at: copies.appendingPathComponent(old)) }
        return true
    }
}

class App: NSObject, NSApplicationDelegate, NSWindowDelegate, NSMenuItemValidation, WKUIDelegate, WKNavigationDelegate, WKDownloadDelegate, WKScriptMessageHandler {
    let home = URL(string: "musictech://app/")!
    let site = Site()
    var window: NSWindow!
    var page: WKWebView!
    var leaving = false

    func applicationDidFinishLaunching(_ note: Notification) {
        NSWindow.allowsAutomaticWindowTabbing = false
        // Autocorrect would change technical words in typed answers
        UserDefaults.standard.register(defaults: ["WebAutomaticSpellingCorrectionEnabled": false, "WebAutomaticQuoteSubstitutionEnabled": false, "WebAutomaticDashSubstitutionEnabled": false, "WebAutomaticTextReplacementEnabled": false])
        buildMenu()
        buildWindow()
        page.load(URLRequest(url: home))
        show()
    }
    func show() { window.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true) }
    func applicationShouldHandleReopen(_ app: NSApplication, hasVisibleWindows: Bool) -> Bool { window.makeKeyAndOrderFront(nil); return true }

    // MARK: the window

    func configure(_ c: WKWebViewConfiguration) {}
    func buildWindow() {
        let c = WKWebViewConfiguration()
        c.setURLSchemeHandler(site, forURLScheme: "musictech")
        c.mediaTypesRequiringUserActionForPlayback = []
        c.userContentController.add(self, name: "mac")
        // Printing and copying go through the Mac
        c.userContentController.addUserScript(WKUserScript(source: """
        window.print = () => webkit.messageHandlers.mac.postMessage({ do: "print" });
        Object.defineProperty(navigator, "clipboard", { value: { writeText: async t => { webkit.messageHandlers.mac.postMessage({ do: "copy", text: String(t) }); } } });
        """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        configure(c)
        page = WKWebView(frame: NSRect(x: 0, y: 0, width: 1120, height: 820), configuration: c)
        page.uiDelegate = self
        page.navigationDelegate = self
        page.allowsBackForwardNavigationGestures = true
        page.underPageBackgroundColor = paint
        page.pageZoom = UserDefaults.standard.object(forKey: "zoom") as? Double ?? 1
        page.alphaValue = 0 // until there's something to show, so it never flashes white
        window = NSWindow(contentRect: page.frame, styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        window.title = "Music Tech"
        window.isReleasedWhenClosed = false
        window.backgroundColor = paint
        window.titlebarAppearsTransparent = true
        window.collectionBehavior = [.fullScreenPrimary]
        window.minSize = NSSize(width: 380, height: 480)
        window.delegate = self
        window.contentView = page
        window.center()
        window.setFrameAutosaveName("main")
    }

    func webView(_ v: WKWebView, didFinish n: WKNavigation!) { page.alphaValue = 1; window.makeFirstResponder(page) }
    func webViewWebContentProcessDidTerminate(_ v: WKWebView) { page.load(URLRequest(url: home)) }

    // Only the app's own pages open in here. Links to Pearson go to the browser.
    func webView(_ v: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler: @escaping @MainActor (WKNavigationActionPolicy) -> Void) {
        guard let u = a.request.url else { return decisionHandler(.cancel) }
        if a.shouldPerformDownload { return decisionHandler(.download) }
        if u.scheme == home.scheme { return decisionHandler(.allow) }
        outside(u)
        decisionHandler(.cancel)
    }
    func webView(_ v: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let u = a.request.url { u.scheme == "blob" ? v.startDownload(using: a.request) { $0.delegate = self } : outside(u) }
        return nil
    }
    func outside(_ u: URL) { if ["http", "https", "mailto"].contains(u.scheme ?? "") { NSWorkspace.shared.open(u) } }

    // MARK: questions the page asks

    func ask(_ text: String, cancel: Bool, _ then: @escaping (Bool) -> Void) {
        let a = NSAlert()
        a.messageText = text
        a.addButton(withTitle: "OK")
        if cancel { a.addButton(withTitle: "Cancel") }
        a.beginSheetModal(for: window) { then($0 == .alertFirstButtonReturn) }
    }
    func webView(_ v: WKWebView, runJavaScriptConfirmPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler done: @escaping @MainActor (Bool) -> Void) { ask(m, cancel: true) { done($0) } }
    func webView(_ v: WKWebView, runJavaScriptAlertPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler done: @escaping @MainActor () -> Void) { ask(m, cancel: false) { _ in done() } }
    func webView(_ v: WKWebView, runOpenPanelWith p: WKOpenPanelParameters, initiatedByFrame f: WKFrameInfo, completionHandler done: @escaping @MainActor ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = p.allowsMultipleSelection
        panel.canChooseDirectories = p.allowsDirectories
        panel.beginSheetModal(for: window) { done($0 == .OK ? panel.urls : nil) }
    }

    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard m.frameInfo.isMainFrame, m.frameInfo.securityOrigin.protocol == home.scheme, let d = m.body as? [String: Any] else { return }
        switch d["do"] as? String {
        case "print": printPage()
        case "copy": copyOut(d["text"] as? String ?? "")
        default: break
        }
    }
    func copyOut(_ t: String) { NSPasteboard.general.clearContents(); NSPasteboard.general.setString(t, forType: .string) }

    // MARK: saving and printing. Tests answer these for themselves.

    func webView(_ v: WKWebView, navigationAction a: WKNavigationAction, didBecome d: WKDownload) { d.delegate = self }
    func webView(_ v: WKWebView, navigationResponse r: WKNavigationResponse, didBecome d: WKDownload) { d.delegate = self }
    func whereTo(_ name: String, _ then: @escaping (URL?) -> Void) {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = name
        panel.canCreateDirectories = true
        panel.beginSheetModal(for: window) { then($0 == .OK ? panel.url : nil) }
    }
    func download(_ d: WKDownload, decideDestinationUsing r: URLResponse, suggestedFilename name: String, completionHandler done: @escaping @MainActor (URL?) -> Void) {
        whereTo(name) { to in
            if let to, FileManager.default.fileExists(atPath: to.path) { try? FileManager.default.removeItem(at: to) } // the panel has already asked about replacing
            done(to)
        }
    }
    func download(_ d: WKDownload, didFailWithError e: Error, resumeData: Data?) { ask("That file couldn't be saved. \(e.localizedDescription)", cancel: false) { _ in } }

    func printing() -> NSPrintInfo {
        let i = NSPrintInfo.shared.copy() as! NSPrintInfo
        (i.topMargin, i.bottomMargin, i.leftMargin, i.rightMargin) = (40, 40, 40, 40)
        i.isVerticallyCentered = false
        return i
    }
    func printPage() {
        let op = page.printOperation(with: printing())
        op.view?.frame = NSRect(origin: .zero, size: op.printInfo.paperSize)
        op.jobTitle = "Music Tech notes"
        op.runModal(for: window, delegate: nil, didRun: nil, contextInfo: nil)
    }

    // MARK: leaving. Today's copy of the scores is made first.

    func windowShouldClose(_ w: NSWindow) -> Bool { NSApp.terminate(nil); return false }
    func applicationShouldTerminate(_ app: NSApplication) -> NSApplication.TerminateReply {
        guard page.url != nil, !leaving else { return .terminateNow }
        leaving = true
        var answered = false
        let leave = { if !answered { answered = true; app.reply(toApplicationShouldTerminate: true) } }
        page.callAsyncJavaScript("await macCopy()", in: nil, in: .page) { _ in DispatchQueue.main.asyncAfter(deadline: .now() + 0.4, execute: leave) } // time for the last answer to reach the disk
        DispatchQueue.main.asyncAfter(deadline: .now() + 3, execute: leave)
        return .terminateLater
    }

    // MARK: menus

    @objc func go(_ i: NSMenuItem) { page.evaluateJavaScript("location.hash = '#/\(i.representedObject as? String ?? "")'") }
    @objc func saveBackup() { page.evaluateJavaScript("A.backup()") }
    @objc func printNotes() { page.evaluateJavaScript("A.print()") }
    @objc func back() { page.goBack() }
    @objc func forward() { page.goForward() }
    @objc func reload() { page.reload() }
    @objc func zoomIn() { zoom(min(page.pageZoom * 1.1, 2.5)) }
    @objc func zoomOut() { zoom(max(page.pageZoom / 1.1, 0.5)) }
    @objc func zoomReset() { zoom(1) }
    func zoom(_ z: Double) { page.pageZoom = z; UserDefaults.standard.set(z, forKey: "zoom") }

    func validateMenuItem(_ i: NSMenuItem) -> Bool {
        switch i.action {
        case #selector(back)?: return page.canGoBack
        case #selector(forward)?: return page.canGoForward
        case #selector(printNotes)?: return (page.url?.fragment ?? "").hasPrefix("/topic/")
        default: return true
        }
    }

    func buildMenu() {
        let bar = NSMenu()
        @discardableResult func menu(_ title: String, _ items: [NSMenuItem]) -> NSMenu {
            let m = NSMenu(title: title), top = NSMenuItem()
            items.forEach(m.addItem)
            top.submenu = m
            bar.addItem(top)
            return m
        }
        func item(_ title: String, _ action: Selector, _ key: String = "", _ mods: NSEvent.ModifierFlags = .command) -> NSMenuItem {
            let i = NSMenuItem(title: title, action: action, keyEquivalent: key)
            i.keyEquivalentModifierMask = mods
            return i
        }
        func place(_ title: String, _ hash: String, _ key: String = "") -> NSMenuItem { let i = item(title, #selector(go(_:)), key); i.representedObject = hash; return i }
        let line = { NSMenuItem.separator() }
        let plus = item("Zoom In", #selector(zoomIn), "=") // the same key without Shift
        plus.isHidden = true
        plus.allowsKeyEquivalentWhenHidden = true
        menu("Music Tech", [
            item("About Music Tech", #selector(NSApplication.orderFrontStandardAboutPanel(_:))), line(),
            item("Hide Music Tech", #selector(NSApplication.hide(_:)), "h"), item("Hide Others", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]), item("Show All", #selector(NSApplication.unhideAllApplications(_:))), line(),
            item("Quit Music Tech", #selector(NSApplication.terminate(_:)), "q")])
        menu("File", [item("Save a Backup of My Scores…", #selector(saveBackup), "s"), item("Print These Notes…", #selector(printNotes), "p"), line(), item("Close", #selector(NSWindow.performClose(_:)), "w")])
        menu("Edit", [
            item("Undo", Selector(("undo:")), "z"), item("Redo", Selector(("redo:")), "z", [.command, .shift]), line(),
            item("Cut", #selector(NSText.cut(_:)), "x"), item("Copy", #selector(NSText.copy(_:)), "c"), item("Paste", #selector(NSText.paste(_:)), "v"), item("Select All", #selector(NSText.selectAll(_:)), "a")])
        menu("View", [
            item("Actual Size", #selector(zoomReset), "0"), item("Zoom In", #selector(zoomIn), "+"), plus, item("Zoom Out", #selector(zoomOut), "-"), line(),
            item("Reload", #selector(reload), "r"), item("Enter Full Screen", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control])])
        menu("Go", [
            item("Back", #selector(back), "["), item("Forward", #selector(forward), "]"), line(),
            place("Topics", "", "1"), place("Practice", "practice", "2"), place("Listening", "listen", "3"), place("Papers", "papers", "4"), place("Session", "session", "5"), line(),
            place("Ear Training", "ears"), place("Essays", "essays"), place("Graphs and Sums", "drills"), place("Logic Jobs", "logic"), place("Key Terms", "terms"), place("Mistakes", "mistakes")])
        NSApp.windowsMenu = menu("Window", [item("Minimise", #selector(NSWindow.performMiniaturize(_:)), "m"), item("Zoom", #selector(NSWindow.performZoom(_:)))])
        NSApp.mainMenu = bar
    }
}

let app = NSApplication.shared
#if TEST
let delegate: App = Tester()
#else
let delegate = App()
#endif
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
