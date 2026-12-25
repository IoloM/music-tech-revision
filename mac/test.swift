// The real app driving itself, off screen and with its sound off. Only built by build.sh --test, which runs it twice:
// round 1 loads the packs, uses everything and quits; round 2 checks what was kept.
import AppKit
import PDFKit
import WebKit

final class Tester: App {
    let out = URL(fileURLWithPath: env["OUT"]!), round = env["ROUND"]!
    var begun = false, failed = false, asked: [String] = [], went: [String] = [], copied = ""
    var restore: URL { out.appendingPathComponent("backup.json") }

    override func configure(_ c: WKWebViewConfiguration) { // silent, both here and by muting the page below
        c.userContentController.addUserScript(WKUserScript(source: "(()=>{const c=AudioNode.prototype.connect;AudioNode.prototype.connect=function(t,...a){if(t instanceof AudioDestinationNode&&!(this.context instanceof OfflineAudioContext)){const g=this.context.createGain();g.gain.value=0;c.call(g,t);c.call(this,g,...a);return t}return c.call(this,t,...a)};const p=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){this.muted=true;return p.call(this)};window.__silent=1})()", injectionTime: .atDocumentStart, forMainFrameOnly: false))
    }
    override func show() {
        let s = NSSelectorFromString("_setPageMuted:"); guard page.responds(to: s) else { print("can't mute"); exit(2) }
        typealias F = @convention(c) (AnyObject, Selector, UInt) -> Void
        unsafeBitCast(page.method(for: s), to: F.self)(page, s, 1)
        // An off-screen window counts as hidden, which pauses drawing. The real one is on screen.
        let o = NSSelectorFromString("_setWindowOcclusionDetectionEnabled:"); typealias G = @convention(c) (AnyObject, Selector, Bool) -> Void
        if page.responds(to: o) { unsafeBitCast(page.method(for: o), to: G.self)(page, o, false) } else { say(false, "can't keep the test window drawing") }
        NSApp.setActivationPolicy(.accessory); window.setFrameOrigin(NSPoint(x: -4000, y: 0)); window.orderBack(nil)
        try? FileManager.default.createDirectory(at: out, withIntermediateDirectories: true)
        DispatchQueue.main.asyncAfter(deadline: .now() + 100) { self.say(false, "finished in time"); exit(1) }
    }
    override func ask(_ t: String, cancel: Bool, _ then: @escaping (Bool) -> Void) { asked.append(t); then(true) }
    override func outside(_ u: URL) { went.append(u.absoluteString) }
    override func copyOut(_ t: String) { copied = t }
    override func whereTo(_ n: String, _ then: @escaping (URL?) -> Void) { then(restore) }
    override func webView(_ v: WKWebView, runOpenPanelWith p: WKOpenPanelParameters, initiatedByFrame f: WKFrameInfo, completionHandler done: @escaping @MainActor ([URL]?) -> Void) { done([restore]) }
    override func printPage() {
        let i = printing(); i.jobDisposition = .save; i.dictionary()[NSPrintInfo.AttributeKey.jobSavingURL] = out.appendingPathComponent("notes.pdf")
        let op = page.printOperation(with: i); op.view?.frame = NSRect(origin: .zero, size: i.paperSize); op.showsPrintPanel = false; op.showsProgressPanel = false
        op.runModal(for: window, delegate: nil, didRun: nil, contextInfo: nil)
    }
    func say(_ ok: Bool, _ what: String) { print(ok ? "  ok  " : "  FAIL", what); fflush(stdout); if !ok { failed = true } }
    func pause(_ s: Double) async { try? await Task.sleep(nanoseconds: UInt64(s * 1e9)) }
    @discardableResult func js(_ s: String) async -> Any? {
        do { return try await page.callAsyncJavaScript(s, contentWorld: .page) } catch { say(false, "\(s.prefix(60)): \((error as NSError).userInfo["WKJavaScriptExceptionMessage"] ?? error)"); return nil }
    }
    func until(_ what: String, _ test: String, secs: Double = 8) async { for _ in 0..<Int(secs * 10) { if await js("return !!(\(test))") as? Bool == true { return say(true, what) }; await pause(0.1) }; say(false, what) }
    func snap(_ n: String) async { await pause(0.4); if let t = try? await page.takeSnapshot(configuration: nil).tiffRepresentation, let r = NSBitmapImageRep(data: t) { try? r.representation(using: .png, properties: [:])?.write(to: out.appendingPathComponent(n + ".png")) } }

    override func webView(_ v: WKWebView, didFinish n: WKNavigation!) {
        super.webView(v, didFinish: n); guard !begun else { return }; begun = true
        Task { @MainActor in
            await self.js("window.errs=[];addEventListener('error',e=>errs.push(e.message));addEventListener('unhandledrejection',e=>errs.push(String(e.reason)))")
            await self.until("sound is off", "window.__silent")
            if self.round == "1" { await self.first() } else { await self.second() }
            let e = await self.js("return errs.join(' | ')") as? String ?? "?"; self.say(e.isEmpty, "no errors \(e)")
            if self.failed { exit(1) }
            NSApp.perform(#selector(NSApplication.terminate(_:)), with: nil, afterDelay: 0)
        }
    }
    func first() async {
        await snap("home")
        let t = Date(); await until("all six packs load", "Object.keys(JSON.parse(localStorage.getItem('mt9.packs')||'{}')).length===6", secs: 80); print(String(format: "        in %.0f s", -t.timeIntervalSinceNow))
        say(await js("return Object.values(EXAMS).every(x=>has(x.k+'/Q')&&has(x.k+'/M'))") as? Bool == true, "every paper and mark scheme is there")
        say(await js("return Object.values(EXAMS).filter(x=>x.songs).every(x=>x.songs.every((s,i)=>has(x.k+'/T'+(i+1))))") as? Bool == true, "every song is there")
        await js("location.hash='#/sit/2025-3'"); await until("a real paper draws in the window", "[...document.querySelectorAll('canvas')].some(c=>c.width>100&&new Uint32Array(c.getContext('2d').getImageData(0,0,c.width,Math.min(400,c.height)).data.buffer).some(p=>p!==0xffffffff&&p!==0))", secs: 15); await snap("paper")
        if failed { print("        ", await js("const raf=await Promise.race([new Promise(r=>requestAnimationFrame(()=>r('runs'))),new Promise(r=>setTimeout(()=>r('paused'),1500))]);return JSON.stringify({hidden:document.hidden,raf,at:location.hash,canvases:[...document.querySelectorAll('canvas')].map(c=>c.width+'x'+c.height),docs:Object.keys(docs),lib:!!pdfLib,text:document.querySelector('#main').innerText.slice(0,160)})") ?? "") }
        let d = await js("const a=new Audio(await fileURL('2025-3/T1'));a.muted=true;return await new Promise(r=>{a.onloadedmetadata=()=>r(a.duration);a.onerror=()=>r(-1)})") as? Double ?? 0; say(d > 60, "a song opens (\(Int(d)) s)")
        await js("location.hash='#/ears/wave'"); await pause(0.5); say(await js("const e=EBY.wave,p=await renderPair(e,newTake(e),1);return p.b.length>1000") as? Bool == true, "ear training sounds are made")
        await js("record('fx','fx3',1,1);save();location.hash='#/session'"); await until("session page", "document.querySelector('[data-act=backup]')"); await snap("session")
        await js("await copyText('IOLO TEST')"); await pause(0.2); say(copied == "IOLO TEST", "copying works")
        await js("A.backup()"); await pause(1.5); say((try? String(contentsOf: restore, encoding: .utf8))?.contains("fx3") == true, "a backup file saves")
        say(await js("return confirm('test?')") as? Bool == true && asked == ["test?"], "yes or no questions appear")
        await js("location.hash='#/topic/fx'"); await pause(0.4); await js("A.print()"); await pause(3); let pages = PDFDocument(url: out.appendingPathComponent("notes.pdf"))?.pageCount ?? 0; say(pages > 0 && pages < 12, "notes print (\(pages) pages)")
        await js("location.hash='#/paper/2025-3'"); await pause(0.5); await js("document.querySelector('a[target=_blank][href^=http]').click()"); await pause(0.4); say(went.count == 1, "Pearson links go to the browser")
        await js("S.sess.fromTest=1;record('fx','fx4',1,1);save()")
    }
    func second() async {
        say(await js("return !!(S.q.fx3&&S.q.fx4)") as? Bool == true, "scores were kept, including one saved just before quitting")
        say(await js("await loadPaperFiles();return has('2025-3/Q')") as? Bool == true, "papers were kept")
        say(site.copyNames().count == 1 && site.sessions(site.copyNames()[0]) == 1, "a daily copy was made")
        await js("S=blank();save();location.hash='#/practice'"); await pause(0.3); await js("location.hash='#/'"); await pause(0.3); await js("await offerCopy()"); await until("it offers the copy if scores vanish", "document.querySelector('[data-act=usecopy]')"); await snap("offer")
        await js("document.querySelector('[data-act=usecopy]').click()"); await until("and restores it", "S.q.fx4")
        await js("S=blank();save();location.hash='#/session'"); await pause(0.4); await js("document.querySelector('[data-restore]').click()"); await until("restoring a backup file works", "S.q.fx3&&!S.q.fx4")
    }
}
