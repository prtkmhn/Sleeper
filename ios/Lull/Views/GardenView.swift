// Deep Garden: the home screen is the water. Depth is the mood: the surface is awake, the sea floor is asleep.
// Tap to play or pause, swipe down to go deeper and up to rise, swipe sideways for another sound at the same
// depth, circle for +5 minutes each, draw to play notes, hold for the floating words, tilt the phone to look
// around. The bubble dock, sonar gauge, timer ring and light cords give precise control.
// Mirrors web/src/ui/Garden.tsx.
import LullCore
import SwiftUI
import UIKit

struct GardenView: View {
    @EnvironmentObject var session: SessionModel
    @EnvironmentObject var store: Store
    @Environment(\.scenePhase) private var scenePhase
    @StateObject private var bridge = GardenBridge()
    @State private var lowPower = ProcessInfo.processInfo.isLowPowerModeEnabled
    @State private var sheet: GardenSheet?
    @State private var pane: Pane?
    @State private var words = false
    @State private var guide = false
    @State private var toast: String?
    @State private var pickWhy: String?
    @State private var path: [TouchPoint] = []
    @State private var trail: [Dot] = []
    @State private var holdTask: Task<Void, Never>?
    @State private var held = false
    @State private var ripples: [Ripple] = []
    /// The notes you drew, where you drew them: the composer plays them back and each lights up again.
    @State private var drawn: [Drawn] = []
    @State private var echoGlow: [Dot] = []
    @State private var lastEchoes = 0
    @State private var plucked = 0.0
    @State private var lastBeats = 0
    @State private var pulse = 0.0
    @State private var picked = false
    @State private var zone: Zone?
    @State private var tilt = TiltSource()
    // the ocean map, and two-finger gestures
    @State private var mapOn = false
    /// The world tapped on the map: its songs show, and a second tap dives in.
    @State private var peek = ""
    @State private var grownCount = 0
    @State private var pinchFrom: Double?
    @State private var pinchZ = 0.0
    @State private var pinchAt = CGPoint.zero
    @State private var twoFingersEnded = Date.distantPast
    @State private var turnLast = 0.0
    @State private var lastTap = Date.distantPast
    @State private var tapTask: Task<Void, Never>?

    enum GardenSheet: String, Identifiable { case library, describe, timer, mix, sensors, settings; var id: String { rawValue } }
    enum Pane { case timer, mix }
    struct Ripple: Identifiable { let id = UUID(); let at: CGPoint; let born: Date; var size = 1.0 }
    struct Drawn { let at: CGPoint; let nx: Double; let ny: Double; let born: Date }
    struct Dot { let at: CGPoint; let born: Date }
    struct Zone: Equatable { let name: String; let feel: String; var line: String = ""; let stamp: Date }

    private var mode: ModeSpec { session.onBreak ? Modes.byId("relax") : session.soundingMode }
    private var baseId: String { session.mode.id }
    /// In the Journey of Life the sea rises through the eras of life; otherwise each soundscape has its own place.
    private var era: Era? { session.currentEra }
    private var eraIndex: Int { era.flatMap { e in Garden.journey.firstIndex(of: e) } ?? 0 }
    private var band: Band { era.map { Garden.band(atDepth: $0.depth) } ?? Garden.band(of: baseId) }
    private var realm: String { era?.realm ?? Garden.realm(of: baseId) }
    private var glow: Color { mode.colors.count > 2 ? mode.colors[2] : .white }
    private var animals: [String] { (era?.species ?? Garden.animals(for: baseId, on: Date())).map { Garden.animalName($0) } }

    private var scene: GardenScene {
        let h = SessionModel.hourNow()
        let day = Context.daylight(hour: h, sunrise: session.sun?.sunrise ?? 6.5, sunset: session.sun?.sunset ?? 18.5)
        if era != nil, let p = session.sessionShape?.progress,
           let j = Garden.journeyScene(progress: p, date: Date(), daylight: day, weather: session.weather?.condition,
                                       tempoBpm: session.params.tempo, playing: session.playing) {
            return j
        }
        return Garden.scene(for: baseId, date: Date(), daylight: day, weather: session.weather?.condition,
                            tempoBpm: session.params.tempo, playing: session.playing)
    }

    private var ocean: OceanParams {
        let bands = Garden.bands
        let i = Double(bands.firstIndex(of: band) ?? 0)
        return OceanParams(amount: store.ocean, depth: i / Double(max(1, bands.count - 1)), animals: era?.voices ?? scene.species)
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
                    .opacity(mapOn ? 0 : 1)
                    .allowsHitTesting(!mapOn)
                    .animation(.easeInOut(duration: 0.6), value: mapOn)
                if mapOn, !peek.isEmpty {
                    WorldCard(name: Garden.realmName(peek),
                              songs: Garden.songs(inRealm: peek).map { WorldCard.Song(id: $0, name: Modes.byId($0).name, why: Garden.why($0)) },
                              current: baseId, grown: grownCount,
                              onPick: { id in goTo(peek, song: id) }, onGrow: { grow(peek) },
                              onDive: { goTo(peek, song: nil) }, onClose: { peek = "" })
                        .frame(maxHeight: .infinity, alignment: .bottom)
                        .transition(.move(edge: .bottom).combined(with: .opacity))
                }
                if let zone, !mapOn {
                    ZoneCard(name: zone.name, feel: zone.feel, line: zone.line)
                        .id(zone.stamp)
                        .frame(maxHeight: .infinity, alignment: .top)
                        .padding(.top, geo.size.height * 0.28)
                }
                paneView
                if guide {
                    GhostGuide(withTilt: TiltSource.available) { closeGuide() }
                        .transition(.opacity)
                }
                if words { wordsMenu.transition(.opacity) }
            }
        }
        .preferredColorScheme(.dark)
        .statusBarHidden(session.playing)
        .onAppear {
            firstPick()
            session.setOcean(ocean)
            session.setWorld(realm: realm)
            if !store.gardenHints { guide = true }
        }
        .onDisappear { tilt.stop() }
        // Off screen (locked, or another app in front) the water stops drawing and the UI stops listening to the
        // music 30 times a second; the sound plays on untouched.
        .onChange(of: scenePhase) { _, p in
            let shown = p == .active
            bridge.pause(!shown)
            session.setVisible(shown)
            if shown { startTilt(); bridge.fps(gardenFps) } else { tilt.stop() }
        }
        .onReceive(NotificationCenter.default.publisher(for: .NSProcessInfoPowerStateDidChange)) { _ in
            lowPower = ProcessInfo.processInfo.isLowPowerModeEnabled
        }
        .onChange(of: gardenFps) { _, n in bridge.fps(n) }
        .onChange(of: scene) { _, s in bridge.setScene(s) }
        .onChange(of: ocean) { _, o in session.setOcean(o) }
        .onChange(of: realm) { _, r in session.setWorld(realm: r) }
        .onChange(of: bridge.picked?.at) { _, _ in
            guard let p = bridge.picked else { return }
            mapOn = false
            guard p.realm != realm, let id = Garden.modes(inRealm: p.realm).first else { return }
            if era != nil { session.endSession() }
            session.select(Modes.byId(id), autoplay: session.playing)
            haptic(.soft)
        }
        .onChange(of: bridge.peeked?.at) { _, _ in
            guard let p = bridge.peeked, mapOn else { return }
            if p.realm.isEmpty {
                if peek.isEmpty { setMap(false) } else { withAnimation { peek = "" } }
            } else if p.realm == peek {
                goTo(p.realm, song: nil)
            } else {
                withAnimation(.easeOut(duration: 0.3)) { peek = p.realm }
                haptic(.light)
            }
        }
        .onChange(of: bridge.state) { _, s in
            if s == .ready { bridge.setScene(scene); bridge.fps(gardenFps); startTilt() }
        }
        .onChange(of: store.tilt) { _, on in
            if on { startTilt() } else { tilt.stop(); bridge.look(0, 0) }
        }
        .onChange(of: bridge.arrival?.at) { _, _ in
            guard let a = bridge.arrival else { return }
            if let e = era, e.realm == a.realm {
                zone = Zone(name: a.name, feel: e.when, line: e.line, stamp: a.at)
            } else {
                zone = Zone(name: a.name, feel: band.feel, stamp: a.at)
            }
            UIImpactFeedbackGenerator(style: .soft).impactOccurred(intensity: 0.6)
        }
        .onChange(of: session.telemetry) { _, t in
            if t.beats != lastBeats { lastBeats = t.beats; pulse = 1 }
            // your melody coming back: each note lights the spot where you drew it, and the water there
            if t.echoes != lastEchoes {
                lastEchoes = t.echoes
                if t.echoAt < drawn.count {
                    let d = drawn[t.echoAt]
                    echoGlow.removeAll { Date().timeIntervalSince($0.born) > 2.4 }
                    echoGlow.append(Dot(at: d.at, born: Date()))
                    bridge.touch(d.nx, d.ny, .move)
                }
            }
            pulse *= 0.86
            bridge.setLevel(mode.breathRate > 0 ? t.breath : 0.5 + 0.5 * t.level, beat: pulse)
        }
        .sheet(item: $sheet) { s in sheetView(s) }
    }

    /// Frames a second for still water: the scene moves slowly, so 30 looks the same as 60 and costs half the GPU.
    /// Once sleep has settled, or in Low Power Mode, it drops to 20. Touches, dives and the map always run at 60 for a few seconds.
    private var gardenFps: Int {
        if lowPower || (session.playing && session.params.settle > 0.5) { return 20 }
        return 30
    }

    private func startTilt() {
        guard store.tilt, bridge.state == .ready, !tilt.running else { return }
        tilt.start { yaw, pitch in bridge.look(yaw, pitch) }
    }

    private func closeGuide() {
        withAnimation(.easeOut(duration: 0.35)) { guide = false }
        store.gardenHints = true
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

    // MARK: Light over the water: the glow, the timer ring, the finger's trail, the loop filling, ripples

    private func aura(_ size: CGSize) -> some View {
        TimelineView(.animation(minimumInterval: 1 / 30, paused: !session.playing && ripples.isEmpty && trail.isEmpty && path.isEmpty && echoGlow.isEmpty)) { tl in
            Canvas { ctx, sz in
                let t = session.telemetry
                let breath = mode.breathRate > 0 ? t.breath : 0.5
                let c = CGPoint(x: sz.width / 2, y: sz.height * 0.5)
                let base = min(sz.width, sz.height) * 0.13 * (0.82 + 0.25 * breath + 0.04 * pulse) * (session.playing ? 1 : 0.75)
                let cols = mode.colors
                let rings: [(Double, Double)] = [(3.2, 0.07), (1.9, 0.11), (1.0, 0.22)]
                for (i, ring) in rings.enumerated() {
                    let col = cols[min(i == 0 ? 1 : 2, cols.count - 1)]
                    let r = base * ring.0
                    let k = (session.playing ? 1.4 : 0.5) * ring.1
                    ctx.fill(Path(ellipseIn: CGRect(x: c.x - r, y: c.y - r, width: r * 2, height: r * 2)),
                             with: .radialGradient(Gradient(colors: [col.opacity(k), col.opacity(k * 0.7), col.opacity(0)]),
                                                   center: c, startRadius: 0, endRadius: r))
                }
                // the timer ring empties as time runs out
                if session.playing, let left = session.remaining, case .minutes(let m) = session.timer, m > 0 {
                    let f = max(0, min(1, left / (Double(m) * 60)))
                    let R = base * 1.55
                    ctx.stroke(Path(ellipseIn: CGRect(x: c.x - R, y: c.y - R, width: R * 2, height: R * 2)),
                               with: .color(glow.opacity(0.18)), lineWidth: 2)
                    var arc = Path()
                    arc.addArc(center: c, radius: R, startAngle: .degrees(-90), endAngle: .degrees(-90 + 360 * f), clockwise: false)
                    ctx.stroke(arc, with: .color(glow.opacity(0.75)), style: StrokeStyle(lineWidth: 2, lineCap: .round))
                }
                let now = tl.date
                // the finger's trail: a glowing line that fades from the tail
                let live = trail.filter { now.timeIntervalSince($0.born) < 0.9 }
                if live.count > 1 {
                    for k in 1..<live.count {
                        let a = 1 - now.timeIntervalSince(live[k].born) / 0.9
                        var seg = Path()
                        seg.move(to: live[k - 1].at)
                        seg.addLine(to: live[k].at)
                        ctx.stroke(seg, with: .color(glow.opacity(0.35 * a)), style: StrokeStyle(lineWidth: 10 * a, lineCap: .round))
                        ctx.stroke(seg, with: .color(.white.opacity(0.8 * a)), style: StrokeStyle(lineWidth: 2.2, lineCap: .round))
                    }
                }
                // circling the glow: a ring fills to show the loop
                if path.count > 6 {
                    let turns = abs(Gestures.turns(path, cx: c.x, cy: c.y))
                    if turns > 0.25 {
                        let f = turns.truncatingRemainder(dividingBy: 1)
                        var arc = Path()
                        arc.addArc(center: c, radius: base * 2.1, startAngle: .degrees(-90),
                                   endAngle: .degrees(-90 + 360 * f), clockwise: false)
                        ctx.stroke(arc, with: .color(.white.opacity(0.7)), style: StrokeStyle(lineWidth: 2.5, lineCap: .round))
                        let loops = Int(turns)
                        ctx.draw(Text(loops > 0 ? "+\(loops * 5) min" : "keep circling…").font(.lull(14)).foregroundColor(.white),
                                 at: CGPoint(x: c.x, y: c.y + base * 2.1 + 22))
                    }
                }
                let echoes = echoGlow.filter { now.timeIntervalSince($0.born) < 2.4 }
                for (i, q) in echoes.enumerated() {
                    let a = 1 - now.timeIntervalSince(q.born) / 2.4
                    if i > 0 {
                        let pa = min(a, 1 - now.timeIntervalSince(echoes[i - 1].born) / 2.4)
                        var seg = Path(); seg.move(to: echoes[i - 1].at); seg.addLine(to: q.at)
                        ctx.stroke(seg, with: .color(glow.opacity(0.3 * pa)), style: StrokeStyle(lineWidth: 8 * pa, lineCap: .round))
                        ctx.stroke(seg, with: .color(.white.opacity(0.5 * pa)), style: StrokeStyle(lineWidth: 1.5, lineCap: .round))
                    }
                    let r = 10 + 26 * (1 - a * a)
                    ctx.fill(Path(ellipseIn: CGRect(x: q.at.x - r, y: q.at.y - r, width: r * 2, height: r * 2)),
                             with: .radialGradient(Gradient(stops: [.init(color: .white.opacity(0.9 * a), location: 0),
                                                                    .init(color: glow.opacity(0.55 * a), location: 0.35),
                                                                    .init(color: glow.opacity(0), location: 1)]),
                                                   center: q.at, startRadius: 0, endRadius: r))
                }
                for r in ripples {
                    let age = now.timeIntervalSince(r.born)
                    guard age < 1.6 else { continue }
                    let rad = (12 + age * 90) * r.size
                    ctx.stroke(Path(ellipseIn: CGRect(x: r.at.x - rad, y: r.at.y - rad, width: rad * 2, height: rad * 2)),
                               with: .color(.white.opacity(0.35 * (1 - age / 1.6))), lineWidth: 1)
                }
            }
        }
    }

    // MARK: Touch

    private func norm(_ p: CGPoint, _ size: CGSize) -> (Double, Double) {
        (Double(p.x / max(1, size.width)) * 2 - 1, 1 - Double(p.y / max(1, size.height)) * 2)
    }

    private func touchLayer(_ size: CGSize) -> some View {
        Color.clear
            .contentShape(Rectangle())
            .gesture(
                DragGesture(minimumDistance: 0, coordinateSpace: .local)
                    .onChanged { v in
                        let p = TouchPoint(x: v.location.x, y: v.location.y, t: v.time.timeIntervalSince1970 * 1000)
                        if path.isEmpty {
                            held = false
                            plucked = 0
                            trail = [Dot(at: v.location, born: Date())]
                            startTilt()
                            holdTask?.cancel()
                            holdTask = Task { @MainActor in
                                try? await Task.sleep(nanoseconds: 550_000_000)
                                guard !Task.isCancelled, let first = path.first, moved < 12 else { return }
                                held = true
                                let (nx, ny) = norm(CGPoint(x: first.x, y: first.y), size)
                                bridge.touch(nx, ny, .hold)
                                haptic(.medium)
                                withAnimation(.easeOut(duration: 0.35)) { words = true }
                            }
                            path.append(p)
                            return
                        }
                        guard let last = path.last else { return }
                        let d = hypot(p.x - last.x, p.y - last.y)
                        guard d > 3 else { return }
                        path.append(p)
                        let (nx, ny) = norm(v.location, size)
                        bridge.touch(nx, ny, .move)
                        bridge.stir(nx, ny, min(1, d / 30))
                        trail.append(Dot(at: v.location, born: Date()))
                        if trail.count > 80 { trail.removeFirst() }
                        // drawing on the water plays notes, one for every stretch of finger travel
                        plucked += d
                        if session.playing && plucked > 70 {
                            plucked = 0
                            session.pluck(x: nx, y: ny)
                            ripples.append(Ripple(at: v.location, born: Date(), size: 0.7))
                            // the same rule the composer keeps: a pause of 6 s starts a new melody, and it holds the last 8 notes
                            if let l = drawn.last, Date().timeIntervalSince(l.born) > 6 { drawn.removeAll() }
                            drawn.append(Drawn(at: v.location, nx: nx, ny: ny, born: Date()))
                            if drawn.count > 8 { drawn.removeFirst() }
                        }
                    }
                    .onEnded { v in
                        holdTask?.cancel()
                        var pts = path
                        path = []
                        // a finger lifting from a pinch or a turn is not a swipe
                        if pinchFrom != nil || Date().timeIntervalSince(twoFingersEnded) < 0.4 { bridge.touch(0, 0, .release); return }
                        // on the map, a tap picks a world or, over open water, goes back in
                        if mapOn {
                            let (nx, ny) = norm(v.location, size)
                            bridge.mapTap(nx, ny)
                            return
                        }
                        ripples.removeAll { Date().timeIntervalSince($0.born) > 1.6 }
                        if ripples.count > 24 { ripples.removeFirst(ripples.count - 24) }
                        guard !held, let first = pts.first else { bridge.touch(0, 0, .release); return }
                        pts.append(TouchPoint(x: v.location.x, y: v.location.y, t: v.time.timeIntervalSince1970 * 1000))
                        let r = min(size.width, size.height) * 0.13
                        let g = Gestures.read(pts, cx: size.width / 2, cy: size.height * 0.5, r: r)
                        let (nx, ny) = norm(CGPoint(x: first.x, y: first.y), size)
                        if g == .tap {
                            ripples.append(Ripple(at: CGPoint(x: first.x, y: first.y), born: Date(), size: 1.4))
                            bridge.touch(nx, ny, .tap)
                        }
                        bridge.touch(nx, ny, .release)
                        act(g)
                    }
            )
            .simultaneousGesture(
                MagnifyGesture(minimumScaleDelta: 0.04)
                    .onChanged { v in
                        if pinchFrom == nil {
                            pinchFrom = mapOn ? 1 : 0
                            holdTask?.cancel()
                            path = []
                            bridge.touch(0, 0, .release)
                        }
                        let from = pinchFrom ?? 0, mag = Double(v.magnification)
                        let z = from < 0.5 ? Swift.max(0, Swift.min(1, (1 - mag) / 0.45)) : Swift.max(0, Swift.min(1, 1 - (mag - 1) / 0.7))
                        pinchZ = z
                        pinchAt = v.startLocation
                        bridge.zoom(z, now: true)
                        if from >= 0.5 { let (nx, ny) = norm(v.startLocation, size); bridge.mapHover(nx, ny) }
                    }
                    .onEnded { _ in
                        let from = pinchFrom ?? 0
                        pinchFrom = nil
                        twoFingersEnded = Date()
                        if from < 0.5 { setMap(pinchZ > 0.3) }
                        else if pinchZ < 0.75 { let (nx, ny) = norm(pinchAt, size); mapOn = false; bridge.mapDive(nx, ny, fallback: realm) }
                        else { setMap(true) }
                    }
            )
            .simultaneousGesture(
                RotateGesture(minimumAngleDelta: .degrees(10))
                    .onChanged { v in
                        guard pinchFrom == nil else { return }
                        let a = v.rotation.radians, step = a - turnLast
                        guard abs(step) > 0.05 else { return }
                        turnLast = a
                        holdTask?.cancel()
                        path = []
                        session.setTexture(store.texture + step * 0.35)
                        bridge.stir(0, 0, Swift.min(1, abs(step) * 3))
                    }
                    .onEnded { _ in
                        turnLast = 0
                        twoFingersEnded = Date()
                        show(textureWord)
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

    private func act(_ g: WaterGesture) {
        switch g {
        case .tap:
            // a double tap calls an animal past you; a single tap starts the sound at once, or pauses it a moment later
            if Date().timeIntervalSince(lastTap) < 0.32 {
                tapTask?.cancel()
                lastTap = .distantPast
                bridge.inspect("hero")
                session.callAnimal()
                haptic(.soft)
                return
            }
            lastTap = Date()
            tapTask?.cancel()
            if !session.playing {
                haptic(.light)
                session.toggle()
                return
            }
            tapTask = Task { @MainActor in
                try? await Task.sleep(nanoseconds: 300_000_000)
                guard !Task.isCancelled else { return }
                haptic(.light)
                session.toggle()
            }
        case .hold, .stir:
            break
        case .circle(let loops):
            addMinutes(5 * max(1, loops))
        case .swipe(let d):
            switch d {
            case .left: side(1)
            case .right: side(-1)
            case .down: move(1)
            case .up: move(-1)
            }
        }
        if !store.gardenHints, g != .tap { store.gardenHints = true }
    }

    private func setMap(_ on: Bool) {
        bridge.zoom(on ? 1 : 0)
        withAnimation(.easeInOut(duration: 0.5)) { mapOn = on; peek = "" }
        if on { show("The ocean") }
    }

    /// Dive into a world from the map, to one of its songs or (with none) to its first soundscape if it's a new world.
    private func goTo(_ r: String, song: String?) {
        bridge.mapGo(r)
        withAnimation(.easeInOut(duration: 0.5)) { mapOn = false; peek = "" }
        guard let id = song ?? (r == realm ? nil : Garden.modes(inRealm: r).first), id != baseId else { return }
        if era != nil { session.endSession() }
        session.select(Modes.byId(id), autoplay: song != nil || session.playing)
        haptic(.soft)
    }

    private func grow(_ r: String) {
        guard let c = SoundComposer.grow(inRealm: r) else { return }
        grownCount += 1
        haptic(.soft)
        show("New: \(c.mode.name)")
    }

    private var textureWord: String {
        let t = store.texture
        return t < 0.2 ? "Very sparse" : t < 0.42 ? "Sparer" : t < 0.6 ? "Balanced" : t < 0.82 ? "Fuller" : "Very full"
    }

    private func addMinutes(_ add: Int) {
        let now = session.remaining.map { Int(($0 / 60).rounded()) } ?? 0
        var base = 0
        if case .minutes = session.timer { base = now }
        let m = min(240, base + add)
        session.setTimer(.minutes(m))
        haptic(.soft)
        show("\(m) minutes")
    }

    private func side(_ dir: Int) {
        let id = Garden.next(inBand: baseId, dir)
        session.select(Modes.byId(id), autoplay: session.playing)
        haptic(.light)
        show(Modes.byId(id).name)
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

    private func toBand(_ b: Band) {
        guard b != band, let id = Garden.modes(in: b).first else { return }
        session.select(Modes.byId(id), autoplay: session.playing)
        haptic(.medium)
    }

    private func show(_ text: String) {
        withAnimation(.easeOut(duration: 0.25)) { toast = text }
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 1_600_000_000)
            if toast == text { withAnimation(.easeIn(duration: 0.6)) { toast = nil } }
        }
    }

    private func haptic(_ s: UIImpactFeedbackGenerator.FeedbackStyle) { UIImpactFeedbackGenerator(style: s).impactOccurred() }

    // MARK: Words and controls on the water

    private var timerMinutes: Int {
        if case .minutes(let m) = session.timer { return m }
        return 0
    }

    private var timerFrac: Double {
        guard let left = session.remaining, timerMinutes > 0 else { return 0 }
        return max(0, min(1, left / (Double(timerMinutes) * 60)))
    }

    private var timerText: String {
        guard let left = session.remaining else { return "" }
        let m = Int((left / 60).rounded(.up))
        if m >= 60 { return m % 60 == 0 ? "\(m / 60)h" : "\(m / 60)h\(m % 60)" }
        return "\(m)m"
    }

    private var eyebrow: String {
        if let e = era { return "\(eraIndex + 1) of \(Garden.journey.count) · \(e.when)" }
        if let why = pickWhy { return "Picked for you · \(why)" }
        return "\(Garden.realmName(realm)) · \(band.feel)"
    }

    private var subline: String {
        if session.onBreak { return "Break · look away from the screen" }
        let with = animals.joined(separator: " and the ")
        if era != nil { return "\(session.title) · with the \(with)" }
        return "\(mode.tagline) · with the \(with) today"
    }

    private var overlay: some View {
        VStack(spacing: 0) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 6) {
                    Text(eyebrow)
                        .font(.lull(12, .medium)).textCase(.uppercase).tracking(1.4)
                        .foregroundStyle(.white.opacity(0.6))
                    Text(era != nil ? Garden.realmName(realm) : session.title)
                        .font(.lull(34, .light)).lineLimit(2).minimumScaleFactor(0.6)
                    Text(subline)
                        .font(.lull(14)).foregroundStyle(.white.opacity(0.72))
                }
                .allowsHitTesting(false)
                Spacer(minLength: 12)
                ShellButton { withAnimation { guide = true } }
            }
            .padding(.top, 14)
            Spacer()
            centre.allowsHitTesting(false)
            Spacer()
            VStack(spacing: 6) {
                if let left = session.remaining {
                    Text(Format.countdown(left)).font(.lull(22, .light)).monospacedDigit()
                }
                Text(session.playing ? session.leadingLine : " ").font(.lull(13)).foregroundStyle(.white.opacity(0.62))
                Dock(playing: session.playing, timerFrac: timerFrac, timerText: timerText, glow: glow,
                     onPrev: { side(-1) }, onToggle: { startTilt(); session.toggle() }, onNext: { side(1) },
                     onTimer: { withAnimation(.easeOut(duration: 0.3)) { pane = .timer } },
                     onMix: { withAnimation(.easeOut(duration: 0.3)) { pane = .mix } })
                    .padding(.top, 6)
            }
            .padding(.bottom, 14)
        }
        .padding(.horizontal, 20)
        .overlay(alignment: .trailing) {
            SonarGauge(band: band, realmName: Garden.realmName(realm), glow: glow, onPick: toBand)
                .padding(.trailing, 2)
        }
        .foregroundStyle(.white)
        .shadow(color: .black.opacity(0.35), radius: 10)
    }

    @ViewBuilder private var centre: some View {
        if let toast {
            Text(toast).font(.lull(17)).tracking(1).transition(.opacity)
        } else if bridge.state == .loading && bridge.progress < 1 {
            VStack(spacing: 10) {
                Text("Filling the water").font(.lull(14)).foregroundStyle(.white.opacity(0.6))
                Capsule().fill(.white.opacity(0.15)).frame(width: 120, height: 2)
                    .overlay(alignment: .leading) { Capsule().fill(.white.opacity(0.7)).frame(width: 120 * bridge.progress, height: 2) }
            }
        } else if !session.playing && !guide {
            Text("TAP THE WATER").font(.lull(12)).tracking(2.4).foregroundStyle(.white.opacity(0.6))
        }
    }

    @ViewBuilder private var paneView: some View {
        switch pane {
        case .timer:
            TimerDial(start: timerMinutes > 0 ? timerMinutes : 30,
                      running: session.timer != TimerChoice.none, glow: glow,
                      onSet: { m in
                          if !session.playing { session.play() }
                          session.setTimer(.minutes(m))
                          show("Timer \(m) min")
                      },
                      onOff: {
                          session.setTimer(.none)
                          show("Plays until you stop it")
                      },
                      onClose: { withAnimation(.easeIn(duration: 0.25)) { pane = nil } })
                .transition(.opacity)
        case .mix:
            MixCords(cords: cords, glow: glow,
                     onMore: { pane = nil; sheet = .mix },
                     onClose: { withAnimation(.easeIn(duration: 0.25)) { pane = nil } })
                .transition(.opacity)
        case nil:
            EmptyView()
        }
    }

    private var cords: [CordSpec] {
        let layers = mode.layers
        let top = LayerName.allCases.filter { layers[$0] > 0 }.sorted { layers[$0] > layers[$1] }.prefix(4)
        let trims = store.layerTrims
        var out = [CordSpec(id: "volume", label: "Volume", value: store.volume, max: 1) { session.setVolume($0) },
                   CordSpec(id: "ocean", label: "The sea", value: store.ocean, max: 1) { store.ocean = $0 }]
        for k in top {
            out.append(CordSpec(id: k.rawValue, label: k.label, value: trims[k] ?? 1, max: 2) { session.setTrim(k, $0) })
        }
        return out
    }

    private struct Word: Identifiable { let id: String; let text: String; let run: () -> Void }

    private var wordList: [Word] {
        let fav = store.favorites.contains("m:\(baseId)")
        var w: [Word] = []
        w.append(Word(id: "map", text: "The ocean map") { setMap(true) })
        if era == nil {
            w.append(Word(id: "journey", text: "Journey of life") { startTilt(); session.startSession("journey") })
        }
        w += [
            Word(id: "all", text: "All soundscapes") { sheet = .library },
            Word(id: "describe", text: "Describe a mood") { sheet = .describe },
            Word(id: "find", text: "Find the animal") { bridge.inspect("hero") },
            Word(id: "fav", text: fav ? "Unfavorite" : "Favorite") { store.toggleFavorite("m:\(baseId)") },
            Word(id: "sensors", text: "What shapes the sound") { sheet = .sensors },
        ]
        if TiltSource.available {
            w.append(Word(id: "tilt", text: store.tilt ? "Stop tilting the view" : "Tilt to look around") { store.tilt.toggle() })
        }
        w.append(Word(id: "guide", text: "Show the gestures") { withAnimation { guide = true } })
        w.append(Word(id: "you", text: "You") { sheet = .settings })
        if session.playing || session.sessionSpec != nil {
            w.append(Word(id: "end", text: "End session") { session.endSession() })
        }
        return w
    }

    private var wordsMenu: some View {
        ZStack {
            Color.black.opacity(0.45).ignoresSafeArea()
                .onTapGesture { withAnimation { words = false } }
            VStack(spacing: 18) {
                ForEach(Array(wordList.enumerated()), id: \.element.id) { i, w in
                    Button {
                        withAnimation { words = false }
                        w.run()
                    } label: {
                        Text(w.text).font(.lull(i == 0 ? 26 : 22, .light))
                            .padding(.horizontal, 12).padding(.vertical, 4)
                            .offset(x: CGFloat((i * 37) % 60 - 30))
                            .shadow(color: glow.opacity(0.5), radius: 12)
                    }
                    .buttonStyle(.plain)
                    .foregroundStyle(.white)
                }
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
