// Deep Garden: the home screen is the water. Depth is the mood: the surface is awake, the sea floor is asleep.
// No buttons or sliders. Tap to play or pause, swipe down to go deeper and up to rise, swipe sideways for
// another sound at the same depth, draw circles for +5 minutes each, and hold for the floating words.
// Mirrors web/src/ui/Garden.tsx.
import LullCore
import SwiftUI
import UIKit

struct GardenView: View {
    @EnvironmentObject var session: SessionModel
    @EnvironmentObject var store: Store
    @StateObject private var bridge = GardenBridge()
    @State private var sheet: GardenSheet?
    @State private var words = false
    @State private var toast: String?
    @State private var pickWhy: String?
    @State private var path: [TouchPoint] = []
    @State private var holdTask: Task<Void, Never>?
    @State private var held = false
    @State private var ripples: [Ripple] = []
    @State private var lastBeats = 0
    @State private var pulse = 0.0
    @State private var picked = false

    enum GardenSheet: String, Identifiable { case library, describe, timer, mix, sensors, settings; var id: String { rawValue } }
    struct Ripple: Identifiable { let id = UUID(); let at: CGPoint; let born: Date }

    private var mode: ModeSpec { session.onBreak ? Modes.byId("relax") : session.soundingMode }
    private var baseId: String { session.mode.id }
    private var band: Band { Garden.band(of: baseId) }
    private var animal: String { Garden.animalName(Garden.animal(for: baseId, on: Date())) }

    private var scene: GardenScene {
        let h = SessionModel.hourNow()
        let day = Context.daylight(hour: h, sunrise: session.sun?.sunrise ?? 6.5, sunset: session.sun?.sunset ?? 18.5)
        return Garden.scene(for: baseId, date: Date(), daylight: day, weather: session.weather?.condition,
                            tempoBpm: session.params.tempo, playing: session.playing)
    }

    var body: some View {
        GeometryReader { geo in
            ZStack {
                Color(hex: "#020A14").ignoresSafeArea()
                if bridge.state != .ready {
                    Visual(palette: mode.colors, level: session.telemetry.level,
                           breath: mode.breathRate > 0 ? session.telemetry.breath : 0,
                           playing: session.playing, intensity: session.params.intensity)
                        .transition(.opacity)
                }
                if bridge.state != .flat {
                    GardenWebView(bridge: bridge, initial: scene)
                        .ignoresSafeArea()
                        .opacity(bridge.state == .ready ? 1 : 0)
                        .animation(.easeInOut(duration: 1.6), value: bridge.state)
                }
                aura(geo.size)
                    .ignoresSafeArea()
                    .allowsHitTesting(false)
                touchLayer(geo.size)
                overlay
                    .allowsHitTesting(!words)
                if words { wordsMenu.transition(.opacity) }
            }
        }
        .preferredColorScheme(.dark)
        .statusBarHidden(session.playing)
        .onAppear(perform: firstPick)
        .onChange(of: scene) { _, s in bridge.setScene(s) }
        .onChange(of: bridge.state) { _, s in if s == .ready { bridge.setScene(scene) } }
        .onChange(of: session.telemetry) { _, t in
            if t.beats != lastBeats { lastBeats = t.beats; pulse = 1 }
            pulse *= 0.86
            bridge.setLevel(mode.breathRate > 0 ? t.breath : 0.5 + 0.5 * t.level, beat: pulse)
        }
        .sheet(item: $sheet) { s in sheetView(s) }
    }

    // MARK: Smart pick

    private func firstPick() {
        guard !picked, !session.playing else { return }
        picked = true
        Task {
            let p = await session.smartPick()
            pickWhy = p.why
            if p.mode != session.mode.id { session.select(Modes.byId(p.mode), autoplay: false) }
        }
    }

    // MARK: Light over the water: the mood's colours breathing with the music

    private func aura(_ size: CGSize) -> some View {
        TimelineView(.animation(minimumInterval: 1 / 30, paused: !session.playing && ripples.isEmpty)) { tl in
            Canvas { ctx, sz in
                let t = session.telemetry
                let breath = mode.breathRate > 0 ? t.breath : 0.5
                let c = CGPoint(x: sz.width / 2, y: sz.height * 0.48)
                let base = min(sz.width, sz.height) * (0.34 + 0.08 * breath + 0.06 * pulse)
                let cols = mode.colors
                for (i, col) in cols.prefix(3).enumerated() {
                    let r = base * (1.25 - Double(i) * 0.28)
                    let a = (session.playing ? 0.16 : 0.07) * (1 - Double(i) * 0.2) * (0.7 + 0.6 * t.level)
                    let rect = CGRect(x: c.x - r, y: c.y - r, width: r * 2, height: r * 2)
                    ctx.fill(Path(ellipseIn: rect),
                             with: .radialGradient(Gradient(colors: [col.opacity(a), col.opacity(0)]), center: c, startRadius: 0, endRadius: r))
                }
                if let left = session.remaining, case .minutes(let m) = session.timer, m > 0 {
                    let f = max(0, min(1, left / (Double(m) * 60)))
                    var ring = Path()
                    ring.addArc(center: c, radius: base * 0.62, startAngle: .degrees(-90), endAngle: .degrees(-90 + 360 * f), clockwise: false)
                    ctx.stroke(ring, with: .color(.white.opacity(0.28)), lineWidth: 1.5)
                }
                let now = tl.date
                for r in ripples {
                    let age = now.timeIntervalSince(r.born)
                    guard age < 1.6 else { continue }
                    let rad = 12 + age * 90
                    ctx.stroke(Path(ellipseIn: CGRect(x: r.at.x - rad, y: r.at.y - rad, width: rad * 2, height: rad * 2)),
                               with: .color(.white.opacity(0.35 * (1 - age / 1.6))), lineWidth: 1)
                }
            }
        }
    }

    // MARK: Touch

    private func touchLayer(_ size: CGSize) -> some View {
        Color.clear
            .contentShape(Rectangle())
            .gesture(
                DragGesture(minimumDistance: 0, coordinateSpace: .local)
                    .onChanged { v in
                        let p = TouchPoint(x: v.location.x, y: v.location.y, t: Date().timeIntervalSince1970 * 1000)
                        if path.isEmpty {
                            held = false
                            holdTask?.cancel()
                            holdTask = Task { @MainActor in
                                try? await Task.sleep(nanoseconds: 550_000_000)
                                guard !Task.isCancelled, path.count > 0, moved < 12 else { return }
                                held = true
                                haptic(.medium)
                                withAnimation(.easeOut(duration: 0.35)) { words = true }
                            }
                        }
                        if let last = path.last {
                            let d = hypot(p.x - last.x, p.y - last.y)
                            if d > 2 {
                                bridge.stir(p.x / size.width * 2 - 1, 1 - p.y / size.height * 2, min(1, d / 30))
                                if d > 8, ripples.count < 24 { ripples.append(Ripple(at: v.location, born: Date())) }
                            }
                        }
                        path.append(p)
                    }
                    .onEnded { v in
                        holdTask?.cancel()
                        let pts = path
                        path = []
                        ripples.removeAll { Date().timeIntervalSince($0.born) > 1.6 }
                        guard !held else { return }
                        let r = min(size.width, size.height) * 0.3
                        act(Gestures.read(pts, cx: size.width / 2, cy: size.height * 0.48, r: r), at: v.location)
                    }
            )
            .accessibilityElement()
            .accessibilityLabel("\(session.title), \(band.feel)")
            .accessibilityHint("Double tap to play or pause. Swipe down to go deeper, up to rise.")
            .accessibilityAction { session.toggle() }
            .accessibilityAdjustableAction { dir in move(dir == .decrement ? 1 : -1) }
    }

    private var moved: Double {
        guard let a = path.first else { return 0 }
        return path.reduce(0) { max($0, hypot($1.x - a.x, $1.y - a.y)) }
    }

    private func act(_ g: WaterGesture, at p: CGPoint) {
        switch g {
        case .tap:
            ripples.append(Ripple(at: p, born: Date()))
            haptic(.light)
            session.toggle()
        case .hold, .stir:
            break
        case .circle(let loops):
            let now = session.remaining.map { Int(($0 / 60).rounded()) } ?? 0
            let base = { if case .minutes = session.timer { return now } else { return 0 } }()
            let m = min(240, base + 5 * max(1, loops))
            session.setTimer(.minutes(m))
            haptic(.soft)
            show("\(m) minutes")
        case .swipe(let d):
            switch d {
            case .left, .right:
                let id = Garden.next(inBand: baseId, d == .left ? 1 : -1)
                session.select(Modes.byId(id), autoplay: session.playing)
                haptic(.light)
            case .down: move(1)
            case .up: move(-1)
            }
        }
        if !store.gardenHints, g != .tap { store.gardenHints = true }
    }

    private func move(_ dir: Int) {
        guard let id = Garden.step(baseId, dir) else {
            haptic(.rigid)
            show(dir > 0 ? "This is the sea floor" : "This is the surface")
            return
        }
        session.select(Modes.byId(id), autoplay: session.playing)
        haptic(.medium)
        show(Garden.band(of: id).feel)
    }

    private func show(_ text: String) {
        withAnimation(.easeOut(duration: 0.25)) { toast = text }
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 1_600_000_000)
            if toast == text { withAnimation(.easeIn(duration: 0.6)) { toast = nil } }
        }
    }

    private func haptic(_ s: UIImpactFeedbackGenerator.FeedbackStyle) { UIImpactFeedbackGenerator(style: s).impactOccurred() }

    // MARK: Words on the water

    private var overlay: some View {
        VStack(alignment: .leading, spacing: 0) {
            VStack(alignment: .leading, spacing: 6) {
                Text(pickWhy.map { "Picked for you · \($0)" } ?? band.feel)
                    .font(.lull(13, .medium)).textCase(.uppercase).tracking(1.2)
                    .foregroundStyle(.white.opacity(0.55))
                Text(session.title)
                    .font(.lull(38, .light)).lineLimit(2).minimumScaleFactor(0.6)
                Text("\(mode.tagline) · with the \(animal) today")
                    .font(.lull(15)).foregroundStyle(.white.opacity(0.72))
            }
            .padding(.top, 18)
            .allowsHitTesting(false)
            Spacer()
            HStack {
                Spacer()
                centre.allowsHitTesting(false)
                Spacer()
            }
            Spacer()
            VStack(alignment: .leading, spacing: 6) {
                if let left = session.remaining {
                    Text(Format.countdown(left)).font(.lull(22, .light)).monospacedDigit()
                }
                Text(session.leadingLine).font(.lull(14)).foregroundStyle(.white.opacity(0.6))
                if !store.gardenHints {
                    Text("Swipe down to go deeper, up to rise. Sideways for another sound. Circle for more time. Hold for more.")
                        .font(.lull(13)).foregroundStyle(.white.opacity(0.5))
                }
            }
            .padding(.bottom, 24)
            .allowsHitTesting(false)
        }
        .padding(.horizontal, 24)
        .overlay(alignment: .trailing) { depthMarks }
        .foregroundStyle(.white)
    }

    @ViewBuilder private var centre: some View {
        if let toast {
            Text(toast).font(.lull(24, .light)).transition(.opacity)
        } else if bridge.state == .loading && bridge.progress < 1 {
            VStack(spacing: 10) {
                Text("Filling the water").font(.lull(14)).foregroundStyle(.white.opacity(0.6))
                Capsule().fill(.white.opacity(0.15)).frame(width: 120, height: 2)
                    .overlay(alignment: .leading) { Capsule().fill(.white.opacity(0.7)).frame(width: 120 * bridge.progress, height: 2) }
            }
        } else if !session.playing {
            Text("Tap the water").font(.lull(17)).foregroundStyle(.white.opacity(0.7))
        }
    }

    private var depthMarks: some View {
        VStack(alignment: .trailing, spacing: 22) {
            ForEach(Garden.bands, id: \.self) { b in
                Button {
                    if b != band, let id = Garden.modes(in: b).first {
                        session.select(Modes.byId(id), autoplay: session.playing)
                        haptic(.medium)
                        show(b.feel)
                    }
                } label: {
                    HStack(spacing: 8) {
                        if b == band { Text(b.feel).font(.lull(12, .medium)) }
                        Capsule().frame(width: b == band ? 18 : 8, height: 2)
                    }
                    .foregroundStyle(.white.opacity(b == band ? 0.9 : 0.35))
                    .frame(minHeight: 30)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("\(b.feel) depth")
            }
        }
        .padding(.trailing, 14)
    }

    private struct Word: Identifiable { let id: String; let text: String; let run: () -> Void }

    private var wordList: [Word] {
        let fav = store.favorites.contains("m:\(baseId)")
        var w: [Word] = [
            Word(id: "all", text: "All soundscapes") { sheet = .library },
            Word(id: "describe", text: "Describe a mood") { sheet = .describe },
            Word(id: "timer", text: "Timer") { sheet = .timer },
            Word(id: "mix", text: "Mix") { sheet = .mix },
            Word(id: "fav", text: fav ? "Unfavorite" : "Favorite") { store.toggleFavorite("m:\(baseId)") },
            Word(id: "sensors", text: "What shapes the sound") { sheet = .sensors },
            Word(id: "you", text: "You") { sheet = .settings },
        ]
        if session.playing || session.sessionSpec != nil {
            w.append(Word(id: "end", text: "End session") { session.endSession() })
        }
        return w
    }

    private var wordsMenu: some View {
        ZStack {
            Color.black.opacity(0.35).ignoresSafeArea()
                .onTapGesture { withAnimation { words = false } }
            VStack(spacing: 18) {
                ForEach(Array(wordList.enumerated()), id: \.element.id) { i, w in
                    Button {
                        withAnimation { words = false }
                        w.run()
                    } label: {
                        Text(w.text).font(.lull(i == 0 ? 28 : 22, .light))
                            .padding(.horizontal, 12).padding(.vertical, 4)
                            .offset(x: CGFloat((i % 3) - 1) * 26)
                    }
                    .buttonStyle(.plain)
                    .foregroundStyle(.white)
                }
                Text("Abyssal Garden engine by Maksymilian Dendura (MIT)")
                    .font(.lull(11)).foregroundStyle(.white.opacity(0.4)).padding(.top, 10)
            }
        }
    }

    @ViewBuilder private func sheetView(_ s: GardenSheet) -> some View {
        switch s {
        case .library: HomeView(onPick: { sheet = nil }).presentationDetents([.large])
        case .describe:
            VStack(alignment: .leading, spacing: 16) {
                Text("Describe a mood").font(.lull(22, .light))
                PromptField { sheet = nil }
                Spacer()
            }
            .padding(24)
            .presentationDetents([.medium])
        case .timer: TimerSheet().presentationDetents([.medium, .large])
        case .mix: MixerSheet().presentationDetents([.medium, .large])
        case .sensors: SensorsSheet().presentationDetents([.medium, .large])
        case .settings: SettingsSheet().presentationDetents([.large])
        }
    }
}
