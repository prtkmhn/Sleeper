// The 3D underwater world, drawn by Lull's own WebGL2 engine (web/src/world) inside a transparent web view.
// Touch, tilt and sound are handled natively; this bridge passes them to the page and hears back when it's
// ready and when you arrive somewhere new.
import LullCore
import SwiftUI
import WebKit

@MainActor
final class GardenBridge: NSObject, ObservableObject {
    enum State: Equatable { case loading, ready, flat }
    @Published private(set) var state: State = .loading
    @Published private(set) var progress = 0.0
    /// Set each time the camera arrives in a new part of the sea, for the name card.
    @Published private(set) var arrival: (realm: String, name: String, at: Date)?
    /// A world picked on the ocean map, and when.
    @Published private(set) var picked: (realm: String, at: Date)?
    /// A world tapped on the ocean map ("" for open water), and when.
    @Published private(set) var peeked: (realm: String, at: Date)?
    weak var webView: WKWebView?
    private var lastScene: GardenScene?

    func receive(_ body: Any) {
        guard let body = body as? [String: Any], let type = body["type"] as? String else { return }
        switch type {
        case "progress": progress = (body["f"] as? Double) ?? progress
        case "ready":
            state = .ready
            if lastFps > 0 { let n = lastFps; lastFps = 0; fps(n) }
        case "flat", "lost": state = .flat
        case "pick":
            if let realm = body["realm"] as? String { picked = (realm, Date()) }
        case "peek": peeked = ((body["realm"] as? String) ?? "", Date())
        case "arrive":
            if let realm = body["realm"] as? String, let name = body["name"] as? String { arrival = (realm, name, Date()) }
        default: break
        }
    }

    static func json(_ scene: GardenScene) -> String {
        (try? String(data: JSONEncoder().encode(scene), encoding: .utf8)) ?? "{}"
    }

    func setScene(_ scene: GardenScene) {
        guard scene != lastScene else { return }
        lastScene = scene
        run("window.lullGarden && lullGarden.setScene(\(Self.json(scene)))")
    }

    func setLevel(_ breath: Double, beat: Double) {
        guard state == .ready else { return }
        run(String(format: "window.lullGarden && lullGarden.setLevel(%.3f,%.3f)", breath, beat))
    }

    func stir(_ nx: Double, _ ny: Double, _ s: Double) {
        guard state == .ready else { return }
        run(String(format: "window.lullGarden && lullGarden.stir(%.3f,%.3f,%.3f)", nx, ny, s))
    }

    enum TouchPhase: String { case tap, move, hold, release }

    func touch(_ nx: Double, _ ny: Double, _ phase: TouchPhase) {
        guard state == .ready else { return }
        run(String(format: "window.lullGarden && lullGarden.touch(%.3f,%.3f,", nx, ny) + "'\(phase.rawValue)')")
    }

    private var lastLook = (0.0, 0.0)
    func look(_ yaw: Double, _ pitch: Double) {
        guard state == .ready, abs(yaw - lastLook.0) > 0.004 || abs(pitch - lastLook.1) > 0.004 else { return }
        lastLook = (yaw, pitch)
        run(String(format: "window.lullGarden && lullGarden.look(%.3f,%.3f)", yaw, pitch))
    }

    /// Glide the camera over to one of today's animals.
    func inspect(_ kind: String) { run("window.lullGarden && lullGarden.inspect('\(kind)')") }

    /// The ocean map: 0 in the water ... 1 the whole ocean.
    func zoom(_ z: Double, now: Bool = false) {
        guard state == .ready else { return }
        run(String(format: "window.lullGarden && lullGarden.zoom(%.3f,", z) + (now ? "true)" : "false)"))
    }
    func mapHover(_ nx: Double, _ ny: Double) { run(String(format: "window.lullGarden && lullGarden.mapHover(%.3f,%.3f)", nx, ny)) }
    func mapTap(_ nx: Double, _ ny: Double) { run(String(format: "window.lullGarden && lullGarden.mapTap(%.3f,%.3f)", nx, ny)) }
    /// Dive into a world picked from its songs.
    func mapGo(_ realm: String) { run("window.lullGarden && lullGarden.mapGo('\(realm)')") }
    func mapDive(_ nx: Double, _ ny: Double, fallback: String) {
        run(String(format: "window.lullGarden && lullGarden.mapDive(%.3f,%.3f,", nx, ny) + "'\(fallback)')")
    }

    /// The frame cap while the water is still; a touch, dive or the map always gets full speed.
    private var lastFps = 0
    func fps(_ n: Int) {
        guard n != lastFps else { return }
        lastFps = n
        run("window.lullGarden && lullGarden.fps && lullGarden.fps(\(n))")
    }

    func pause(_ on: Bool) { run(on ? "window.lullGarden && lullGarden.stop()" : "window.lullGarden && lullGarden.start()") }

    private func run(_ js: String) { webView?.evaluateJavaScript(js, completionHandler: nil) }
}

/// Holds the handler weakly so the web view does not keep the bridge alive.
private final class WeakHandler: NSObject, WKScriptMessageHandler {
    weak var target: GardenBridge?
    init(_ t: GardenBridge) { target = t }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        let body = m.body
        Task { @MainActor [weak target] in target?.receive(body) }
    }
}

struct GardenWebView: UIViewRepresentable {
    let bridge: GardenBridge
    let initial: GardenScene

    func makeUIView(context: UIViewRepresentableContext<GardenWebView>) -> WKWebView {
        let config = WKWebViewConfiguration()
        let ucc = WKUserContentController()
        ucc.add(WeakHandler(bridge), name: "garden")
        ucc.addUserScript(WKUserScript(source: "window.lullScene = \(GardenBridge.json(initial));",
                                       injectionTime: .atDocumentStart, forMainFrameOnly: true))
        config.userContentController = ucc
        config.allowsInlineMediaPlayback = true
        let web = WKWebView(frame: .zero, configuration: config)
        web.isOpaque = false
        web.backgroundColor = .clear
        web.scrollView.backgroundColor = .clear
        web.scrollView.isScrollEnabled = false
        web.isUserInteractionEnabled = false
        bridge.webView = web
        if let url = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "GardenWeb") {
            web.loadFileURL(url, allowingReadAccessTo: url.deletingLastPathComponent())
        } else {
            Task { @MainActor in bridge.receive(["type": "flat"]) }
        }
        return web
    }

    func updateUIView(_ web: WKWebView, context: UIViewRepresentableContext<GardenWebView>) {}

    static func dismantleUIView(_ web: WKWebView, coordinator: ()) {
        web.configuration.userContentController.removeScriptMessageHandler(forName: "garden")
        web.evaluateJavaScript("window.lullGarden && lullGarden.stop()", completionHandler: nil)
    }
}
