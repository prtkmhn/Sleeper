// Lull on iPhone is the same page as the website, carried inside the app: same sea, same music, works offline.
// This file gives that page what Safari would (its files, your place, motion) and what only the phone has:
// taps you can feel, heart rate from Apple Watch, the system alarm, Siri, and buttons on the Lock Screen.
// The page's half of the bridge is web/src/state/phone.ts.
import ActivityKit
import AVFoundation
import LullCore
import SwiftUI
import WebKit

struct LullWebView: UIViewRepresentable {
    // Written out in full: LullCore has a `Context` of its own.
    func makeUIView(context: UIViewRepresentableContext<LullWebView>) -> WKWebView { LullWeb.shared.view }
    func updateUIView(_ view: WKWebView, context: UIViewRepresentableContext<LullWebView>) {}
}

@MainActor
final class LullWeb: NSObject {
    static let shared = LullWeb()
    /// The first time, the app opens on the ride, or in the one ocean where that is chosen (web/src/ui/ride/enter.ts).
    /// After that the page remembers the look you chose.
    private static var home: URL {
        URL(string: "\(LullFiles.scheme)://localhost/" + (UserDefaults.standard.bool(forKey: "rideShown") ? "" : "?app"))!
    }

    private(set) lazy var view = makeView()
    private var ready = false
    private var playing = false
    /// A sound was asked for and has not begun yet.
    private var starting = false
    /// What plays, since when, and when its timer ends: enough to go on after iOS has dropped the page.
    private var now: (id: String, since: Date, stops: Date?)?
    /// What Siri or a link asked for before the page was up.
    private var waiting: [String] = []

    private let place = LocationProvider()
    private let heart = HeartSource()
    private let night = LullNight()
    private let touch = UIImpactFeedbackGenerator(style: .soft)
    private var silence: AVAudioPlayer?
    private var activity: Activity<LullActivityAttributes>?
    /// A file the page is saving, on its way to the share sheet.
    private var saved: URL?

    private override init() {
        super.init()
        // A card left behind by a run that was closed has nothing to control any more.
        for old in Activity<LullActivityAttributes>.activities {
            Task { await old.end(nil, dismissalPolicy: .immediate) }
        }
        // A call or an alarm stops every sound. When it is over, go on.
        let phone = NotificationCenter.default
        phone.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: .main) { note in
            guard note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt == AVAudioSession.InterruptionType.ended.rawValue else { return }
            Task { @MainActor in LullWeb.shared.carryOn() }
        }
        // Headphones pulled out or switched off: pause, never play on out loud.
        phone.addObserver(forName: AVAudioSession.routeChangeNotification, object: nil, queue: .main) { note in
            guard note.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt == AVAudioSession.RouteChangeReason.oldDeviceUnavailable.rawValue else { return }
            Task { @MainActor in LullWeb.shared.unplugged() }
        }
        // The phone's sound system restarted, and every player made before that is dead.
        phone.addObserver(forName: AVAudioSession.mediaServicesWereResetNotification, object: nil, queue: .main) { _ in
            Task { @MainActor in
                LullWeb.shared.silence = nil
                LullWeb.shared.carryOn()
            }
        }
    }

    private func carryOn() {
        guard playing else { return }
        listenAgain()
        stayAwake(true)
        ask("carryOn")
    }

    /// Something took the microphone away while it listened for snoring. If it does not come back, the page tries later.
    func listenAgain() {
        guard !night.reopen() else { return }
        stayAwake(playing || starting)
        ask("deaf")
    }

    private func unplugged() {
        if playing { ask("pause") }
    }

    private func makeView() -> WKWebView {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(LullFiles(), forURLScheme: LullFiles.scheme)
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        // The timer and the fade at the end live in the page: let them run behind a locked screen too.
        config.preferences.inactiveSchedulingPolicy = .none
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "lull")
        config.userContentController.addUserScript(
            WKUserScript(source: LullNight.can + Self.fillIns, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        config.userContentController.addUserScript(
            WKUserScript(source: Self.noZoom, injectionTime: .atDocumentEnd, forMainFrameOnly: true))

        let web = WKWebView(frame: UIScreen.main.bounds, configuration: config)
        let sea = UIColor(named: "LaunchBackground") ?? .black
        web.isOpaque = false
        web.backgroundColor = sea
        web.scrollView.backgroundColor = sea
        web.scrollView.isScrollEnabled = false
        web.scrollView.bounces = false
        web.scrollView.bouncesZoom = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.allowsLinkPreview = false
        web.navigationDelegate = self
        web.uiDelegate = self
        #if DEBUG
        web.isInspectable = true
        #endif
        web.load(URLRequest(url: Self.home))
        return web
    }

    /// Two things the page asks the browser for that a web view leaves out or would ask about twice.
    private static let fillIns = """
    for (const e of ['error', 'unhandledrejection']) addEventListener(e, x =>
      webkit.messageHandlers.lull.postMessage({ type: 'trouble', what: String(x.message || x.reason || e) }));
    navigator.vibrate = ms => { webkit.messageHandlers.lull.postMessage({ type: 'buzz', ms: +ms || 10 }); return true; };
    Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition(ok, no) {
      webkit.messageHandlers.lull.postMessage({ type: 'place' })
        .then(p => ok({ coords: { latitude: p.lat, longitude: p.lon } }), e => no && no(e));
    } } });
    """

    /// An app stays the size it is: no pinch, no double tap, no jump when you type. In Safari zooming stays possible.
    private static let noZoom = """
    { const m = document.querySelector('meta[name=viewport]'); if (m) m.content += ', maximum-scale=1, user-scalable=no'; }
    """

    // MARK: Asking the page

    /// Runs one of the page's `lullApp` calls, now or as soon as the page is up.
    func ask(_ call: String, _ arguments: Any...) { send(call, arguments) }

    /// The same for a call that starts a sound. Siri and the Lock Screen can wake the app with the screen off; iOS
    /// puts it back to sleep unless it makes sound of its own, so it does until the page's music has begun.
    func start(_ call: String, _ arguments: Any...) async {
        starting = true
        stayAwake(true)
        send(call, arguments)
        for _ in 0..<40 where !playing { try? await Task.sleep(for: .milliseconds(250)) }
        starting = false
        stayAwake(playing)
    }

    private func send(_ call: String, _ arguments: [Any]) {
        let data = try? JSONSerialization.data(withJSONObject: arguments)
        let list = data.flatMap { String(data: $0, encoding: .utf8) } ?? "[]"
        let js = "lullApp.\(call)(...\(list))"
        if ready { view.evaluateJavaScript(js, completionHandler: nil) } else { waiting.append(js); _ = view }
    }

    /// Lock Screen, Control Center and Siri buttons.
    func remote(_ action: String) async {
        switch action {
        case "sleep": await start(action)
        case "toggle" where !playing, "next" where !playing: await start(action)
        case "toggle", "next", "stop": ask(action)
        default: break
        }
    }

    func open(_ url: URL) {
        guard url.scheme == LullLink.scheme else { return }
        switch url.host {
        case "play": if let id = url.pathComponents.dropFirst().first { ask("play", id) }
        case "toggle": ask("toggle")
        default: break
        }
    }

    /// Writes what the page is doing to the log, for checking a build without hands: `simctl launch … -play focus`.
    func report() {
        let js = "JSON.stringify({ secure: isSecureContext, worklet: 'audioWorklet' in AudioContext.prototype, "
            + "size: [innerWidth, innerHeight], canvas: [...document.querySelectorAll('canvas')].map(c => [c.width, c.height]), "
            + "text: document.body.innerText.slice(0, 160) })"
        Task {
            for _ in 0..<4 {
                try? await Task.sleep(for: .seconds(12))
                let said = try? await view.evaluateJavaScript(js)
                NSLog("Lull: report %@", said as? String ?? "no answer")
            }
        }
    }

    // MARK: Hearing from the page

    private func hear(_ body: [String: Any]) async -> (Any?, String?) {
        switch body["type"] as? String {
        case "trouble":
            NSLog("Lull: trouble %@", body["what"] as? String ?? "")
        case "ready":
            ready = true
            UserDefaults.standard.set(true, forKey: "rideShown")
            let queue = waiting
            waiting = []
            for js in queue { view.evaluateJavaScript(js, completionHandler: nil) }
        case "buzz":
            touch.impactOccurred(intensity: (body["ms"] as? Double ?? 10) > 15 ? 1 : 0.6)
        case "place":
            guard let p = await place.requestPlace() else { return (nil, "No place") }
            return (["lat": p.lat, "lon": p.lon], nil)
        case "heart":
            heart.stop()
            guard body["on"] as? Bool == true else { break }
            guard await heart.requestAccess() else { return (false, nil) }
            heart.start { bpm in Task { @MainActor in LullWeb.shared.ask("heart", bpm.rounded()) } }
            return (true, nil)
        case "snore":
            let said = await night.listen(body["on"] as? Bool == true)
            stayAwake(playing || starting)
            return (said, nil)
        case "head":
            return (night.follow(body["on"] as? Bool == true), nil)
        case "night":
            return (await night.lastNight(ask: body["ask"] as? Bool == true), nil)
        case "awake":
            night.holdScreen(body["on"] as? Bool == true)
        case "alarm":
            guard body["on"] as? Bool == true, let h = body["hour"] as? Int, let m = body["minute"] as? Int else {
                WakeAlarm.cancel()
                break
            }
            if body["fresh"] as? Bool == true { await WakeAlarm.schedule(hour: h, minute: m) }
            else { await WakeAlarm.ensure(hour: h, minute: m) }
        case "state":
            NSLog("Lull: %@ %@", body["id"] as? String ?? "", body["playing"] as? Bool == true ? "playing" : "quiet")
            playing = body["playing"] as? Bool == true
            let stops = (body["stopsAt"] as? Double).flatMap { $0 > 0 ? Date(timeIntervalSince1970: $0 / 1000) : nil }
            now = playing ? (body["id"] as? String ?? "", now?.since ?? .now, stops) : nil
            stayAwake(playing || starting)
            showCard(body)
        default: break
        }
        return (nil, nil)
    }

    /// iOS lets an app keep going behind a locked screen only while the app itself is making sound, and the music
    /// is made by the page. So while it plays, the app plays silence beside it.
    private func stayAwake(_ on: Bool) {
        guard on else { silence?.stop(); return }
        if night.listening {
            LullNight.makeRoom()
        } else {
            try? AVAudioSession.sharedInstance().setCategory(.playback, options: .mixWithOthers)
            try? AVAudioSession.sharedInstance().setActive(true)
        }
        if silence == nil {
            silence = try? AVAudioPlayer(data: Self.quietSecond)
            silence?.numberOfLoops = -1
        }
        silence?.play()
    }

    /// One second of nothing, as a WAV file: 8000 samples of 16 bits.
    private static let quietSecond: Data = {
        func bytes(_ v: UInt32) -> Data { withUnsafeBytes(of: v.littleEndian) { Data($0) } }
        func two(_ v: UInt16) -> Data { withUnsafeBytes(of: v.littleEndian) { Data($0) } }
        var d = Data("RIFF".utf8) + bytes(36 + 16000) + Data("WAVEfmt ".utf8) + bytes(16)
        d += two(1) + two(1) + bytes(8000) + bytes(16000) + two(2) + two(16)
        d += Data("data".utf8) + bytes(16000) + Data(count: 16000)
        return d
    }()

    /// The card on the Lock Screen and in the Dynamic Island: what plays, the time left, pause and next. One card stays
    /// for as long as something plays, whatever the song: iOS lets an app change a card behind the lock, not make one.
    private func showCard(_ s: [String: Any]) {
        let id = s["id"] as? String ?? ""
        let playing = s["playing"] as? Bool == true
        let ends = (s["endsAt"] as? Double).flatMap { $0 > 0 ? Date(timeIntervalSince1970: $0 / 1000) : nil }
        let content = ActivityContent(state: LullActivityAttributes.ContentState(
            playing: playing, endsAt: playing ? ends : nil, phaseLabel: s["phase"] as? String,
            leadingLine: s["line"] as? String ?? "", name: s["name"] as? String, palette: s["palette"] as? [String]), staleDate: nil)
        if let card = activity {
            if card.activityState == .active {
                Task { await card.update(content) }
                return
            }
            activity = nil
        }
        guard playing, ActivityAuthorizationInfo().areActivitiesEnabled else { return }
        activity = try? Activity.request(attributes: LullActivityAttributes(
            modeId: id, modeName: s["name"] as? String ?? "Lull", palette: s["palette"] as? [String] ?? []), content: content)
    }
}

extension LullWeb: WKScriptMessageHandlerWithReply {
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) async -> (Any?, String?) {
        await hear(message.body as? [String: Any] ?? [:])
    }
}

extension LullWeb: WKNavigationDelegate, WKUIDelegate {
    /// The page stays in the app; any other link opens in Safari.
    func webView(_ web: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping @MainActor @Sendable (WKNavigationActionPolicy) -> Void) {
        if action.shouldPerformDownload { return decisionHandler(.download) }
        guard let url = action.request.url, url.scheme == "https" || url.scheme == "http" else { return decisionHandler(.allow) }
        UIApplication.shared.open(url)
        decisionHandler(.cancel)
    }

    func webView(_ web: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    /// iOS may drop a page that has been away for long; bring it back, and its music with it. A page that falls over
    /// within a minute of starting stays quiet, or it could go round and round all night.
    func webViewWebContentProcessDidTerminate(_ web: WKWebView) {
        let was = now
        night.rest()
        ready = false
        playing = false
        now = nil
        web.load(URLRequest(url: Self.home))
        let left = was?.stops?.timeIntervalSinceNow
        guard let was, was.since.timeIntervalSinceNow < -60, left ?? 1 > 0 else { return stayAwake(false) }
        Task { await start("play", was.id, left.map { Int(($0 / 60).rounded(.up)) } ?? 0) }
    }

    /// The system still asks once for Motion; the page's own second question adds nothing.
    func webView(_ web: WKWebView, requestDeviceOrientationAndMotionPermissionFor origin: WKSecurityOrigin,
                 initiatedByFrame frame: WKFrameInfo, decisionHandler: @escaping @MainActor @Sendable (WKPermissionDecision) -> Void) {
        decisionHandler(.grant)
    }
}

/// A file the page saves, such as your likes and dislikes, goes to the share sheet: Files, Mail, AirDrop.
extension LullWeb: WKDownloadDelegate {
    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String) async -> URL? {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        saved = folder.appendingPathComponent(suggestedFilename)
        return saved
    }

    func downloadDidFinish(_ download: WKDownload) {
        guard let file = saved, let root = view.window?.rootViewController else { return }
        saved = nil
        let sheet = UIActivityViewController(activityItems: [file], applicationActivities: nil)
        sheet.popoverPresentationController?.sourceView = view
        sheet.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.maxY - 40, width: 1, height: 1)
        root.present(sheet, animated: true)
    }
}

/// Hands the page its files out of the app: the built web app, and the recorded instruments next to it.
final class LullFiles: NSObject, WKURLSchemeHandler {
    static let scheme = "lullweb"
    private static let types = ["html": "text/html", "js": "text/javascript", "css": "text/css", "json": "application/json",
                                "webmanifest": "application/manifest+json", "png": "image/png", "svg": "image/svg+xml",
                                "m4a": "audio/mp4", "woff2": "font/woff2"]

    func webView(_ web: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return }
        let path = url.path.isEmpty || url.path == "/" ? "/index.html" : url.path
        let file = Bundle.main.bundleURL.appendingPathComponent(path.hasPrefix("/samples/") ? path : "GardenWeb/app" + path)
        let data = path.contains("..") ? nil : try? Data(contentsOf: file, options: .mappedIfSafe)
        let type = Self.types[file.pathExtension] ?? "application/octet-stream"
        var body = data ?? Data(), status = data == nil ? 404 : 200
        var headers = ["Content-Type": type, "Accept-Ranges": "bytes"]
        // The page to hear every piece plays files as they are, and such a player asks for them in parts.
        if let part = FileRange.parse(task.request.value(forHTTPHeaderField: "Range"), size: body.count) {
            headers["Content-Range"] = "bytes \(part.lowerBound)-\(part.upperBound - 1)/\(body.count)"
            body = body[part]
            status = 206
        }
        headers["Content-Length"] = "\(body.count)"
        task.didReceive(HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: headers)!)
        task.didReceive(body)
        task.didFinish()
    }

    func webView(_ web: WKWebView, stop task: WKURLSchemeTask) {}
}
