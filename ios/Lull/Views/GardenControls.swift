// The precise controls that float in the water: a dock of glass bubbles, a sonar depth gauge, a timer ring you
// drag round, light cords you pull for the mix, a ghost finger that shows each gesture, and the name card that
// rises when you arrive in a new part of the sea. Mirrors web/src/ui/GardenControls.tsx.
import LullCore
import SwiftUI
import UIKit

// MARK: Glass

struct BubblePress: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.88 : 1)
            .animation(.spring(response: 0.25, dampingFraction: 0.5), value: configuration.isPressed)
    }
}

struct GlassButton: ButtonStyle {
    var primary = false
    var glow: Color = .white
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.lull(15))
            .lineLimit(1)
            .fixedSize()
            .foregroundStyle(.white)
            .padding(.horizontal, 20).padding(.vertical, 12)
            .background(Capsule().fill(.white.opacity(primary ? 0.16 : 0.07)))
            .overlay(Capsule().strokeBorder(.white.opacity(primary ? 0.5 : 0.22), lineWidth: 1))
            .shadow(color: primary ? glow.opacity(0.55) : .clear, radius: 12)
            .scaleEffect(configuration.isPressed ? 0.96 : 1)
    }
}

/// One glass bubble that bobs gently in the water.
struct Bubble<Content: View>: View {
    var size: CGFloat = 50
    var glow: Color?
    let label: String
    let action: () -> Void
    @ViewBuilder let content: () -> Content
    @State private var bob = false

    var body: some View {
        Button(action: action) {
            ZStack {
                Circle().fill(.ultraThinMaterial).opacity(0.55)
                Circle().fill(RadialGradient(colors: [.white.opacity(0.28), .white.opacity(0.04), Color(red: 0.63, green: 0.9, blue: 1).opacity(0.12)],
                                             center: UnitPoint(x: 0.35, y: 0.3), startRadius: 0, endRadius: size * 0.7))
                Circle().strokeBorder(.white.opacity(glow == nil ? 0.28 : 0.42), lineWidth: 1)
                Ellipse().fill(.white.opacity(0.5))
                    .frame(width: size * 0.3, height: size * 0.17)
                    .rotationEffect(.degrees(-28))
                    .offset(x: -size * 0.13, y: -size * 0.25)
                    .blur(radius: 1.2)
                content()
            }
            .frame(width: size, height: size)
            .shadow(color: (glow ?? .black).opacity(glow == nil ? 0.3 : 0.6), radius: glow == nil ? 10 : 16)
            .offset(y: bob ? -3 : 1)
        }
        .buttonStyle(BubblePress())
        .accessibilityLabel(label)
        .onAppear {
            withAnimation(.easeInOut(duration: 2.75).repeatForever(autoreverses: true).delay(Double.random(in: 0...2))) { bob = true }
        }
    }
}

// MARK: The bubble dock

struct Dock: View {
    let playing: Bool
    let timerFrac: Double
    let timerText: String
    let glow: Color
    let onPrev: () -> Void
    let onToggle: () -> Void
    let onNext: () -> Void
    let onTimer: () -> Void
    let onMix: () -> Void

    var body: some View {
        HStack(spacing: 14) {
            Bubble(label: "Previous sound at this depth", action: onPrev) {
                Image(systemName: "chevron.left").font(.system(size: 18, weight: .light))
            }
            Bubble(label: timerText.isEmpty ? "Set a timer" : "Timer, \(timerText) left", action: onTimer) {
                ZStack {
                    Circle().stroke(.white.opacity(0.18), lineWidth: 2)
                    Circle().trim(from: 0, to: timerFrac)
                        .stroke(glow, style: StrokeStyle(lineWidth: 2, lineCap: .round))
                        .rotationEffect(.degrees(-90))
                        .shadow(color: glow, radius: 3)
                    Text(timerText.isEmpty ? "∞" : timerText).font(.lull(10)).monospacedDigit()
                }
                .frame(width: 36, height: 36)
            }
            Bubble(size: 70, glow: glow, label: playing ? "Pause" : "Play", action: onToggle) {
                Image(systemName: playing ? "pause.fill" : "play.fill").font(.system(size: 24))
            }
            Bubble(label: "Mix", action: onMix) {
                Image(systemName: "slider.vertical.3").font(.system(size: 18, weight: .light))
            }
            Bubble(label: "Next sound at this depth", action: onNext) {
                Image(systemName: "chevron.right").font(.system(size: 18, weight: .light))
            }
        }
        .foregroundStyle(.white)
    }
}

// MARK: The sonar depth gauge

struct SonarGauge: View {
    let band: Band
    let realmName: String
    let glow: Color
    let onPick: (Band) -> Void
    @State private var ping = false
    private let metres = [8, 22, 45, 80]

    var body: some View {
        let bands = Garden.bands
        let i = bands.firstIndex(of: band) ?? 0
        VStack(alignment: .trailing, spacing: 8) {
            GeometryReader { g in
                let h = g.size.height
                let step = h / CGFloat(max(1, bands.count - 1))
                ZStack(alignment: .topTrailing) {
                    LinearGradient(colors: [.white.opacity(0.5), .white.opacity(0.06)], startPoint: .top, endPoint: .bottom)
                        .frame(width: 1)
                        .padding(.trailing, 10)
                    ForEach(Array(bands.enumerated()), id: \.element) { k, b in
                        Button { onPick(b) } label: {
                            HStack(spacing: 8) {
                                if k == i { Text(b.feel.uppercased()).font(.lull(10.5, .medium)).tracking(1.2) }
                                Circle().frame(width: k == i ? 9 : 5, height: k == i ? 9 : 5).frame(width: 21, height: 21)
                            }
                            .foregroundStyle(.white.opacity(k == i ? 0.95 : 0.42))
                            .frame(height: 36)
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                        .offset(y: step * CGFloat(k) - 18)
                        .accessibilityLabel("\(b.feel) depth")
                        .accessibilityAddTraits(k == i ? .isSelected : [])
                    }
                    ZStack {
                        Circle().stroke(glow, lineWidth: 1).frame(width: 8, height: 8)
                            .scaleEffect(ping ? 6 : 1).opacity(ping ? 0 : 0.9)
                        Circle().fill(.white).frame(width: 8, height: 8).shadow(color: glow, radius: 7)
                    }
                    .frame(width: 21, height: 21)
                    .offset(y: step * CGFloat(i) - 10.5)
                    .animation(.easeInOut(duration: 1.6), value: i)
                    .allowsHitTesting(false)
                }
                .frame(width: g.size.width, height: h, alignment: .topTrailing)
            }
            .frame(width: 130, height: 210)
            Text(realmName.uppercased())
                .font(.lull(11, .medium)).tracking(1.5)
                .multilineTextAlignment(.trailing)
                .foregroundStyle(.white.opacity(0.78))
                .frame(maxWidth: 120, alignment: .trailing)
            Text("\(metres[min(i, metres.count - 1)]) m").font(.lull(18, .light)).monospacedDigit()
        }
        .foregroundStyle(.white)
        .shadow(color: .black.opacity(0.5), radius: 8)
        .onAppear { withAnimation(.easeOut(duration: 2.8).repeatForever(autoreverses: false)) { ping = true } }
    }
}

// MARK: Panes

struct PaneBackground: View {
    let onClose: () -> Void
    var body: some View {
        ZStack {
            Rectangle().fill(.ultraThinMaterial).opacity(0.6)
            RadialGradient(colors: [Color(hex: "#02101A").opacity(0.5), Color(hex: "#020A12").opacity(0.86)],
                           center: .center, startRadius: 0, endRadius: 520)
        }
        .ignoresSafeArea()
        .onTapGesture(perform: onClose)
    }
}

/// Drag round the ring to set the minutes, in 5 minute steps, up to two hours.
struct TimerDial: View {
    let start: Int
    let running: Bool
    let glow: Color
    let onSet: (Int) -> Void
    let onOff: () -> Void
    let onClose: () -> Void
    @State private var m = 30
    @State private var last = 30
    private let maxM = 120
    private let quick = [15, 30, 60, 90]

    var body: some View {
        ZStack {
            PaneBackground(onClose: onClose)
            VStack(spacing: 18) {
                dial.frame(width: 280, height: 280)
                Text("Drag round the ring · 5 minute steps").font(.lull(12.5)).foregroundStyle(.white.opacity(0.62))
                HStack(spacing: 10) {
                    ForEach(quick, id: \.self) { q in
                        Button { set(q) } label: {
                            Text("\(q)").font(.lull(14)).frame(width: 46, height: 46)
                                .background(Circle().fill(.white.opacity(q == m ? 0.18 : 0.06)))
                                .overlay(Circle().strokeBorder(.white.opacity(q == m ? 0.55 : 0.2), lineWidth: 1))
                                .shadow(color: q == m ? glow.opacity(0.5) : .clear, radius: 8)
                        }
                        .buttonStyle(BubblePress())
                        .accessibilityLabel("\(q) minutes")
                    }
                }
                HStack(spacing: 12) {
                    Button(running ? "No timer" : "Play on") { onOff(); onClose() }.buttonStyle(GlassButton())
                    Button("Start \(m) min") { onSet(m); onClose() }.buttonStyle(GlassButton(primary: true, glow: glow))
                }
            }
            .foregroundStyle(.white)
        }
        .onAppear { let v = max(5, min(maxM, start > 0 ? start : 30)); m = v; last = v }
    }

    private func set(_ v: Int) { m = v; last = v; UISelectionFeedbackGenerator().selectionChanged() }

    private var dial: some View {
        GeometryReader { g in
            let s = min(g.size.width, g.size.height)
            let r = s * 0.4
            let c = CGPoint(x: g.size.width / 2, y: g.size.height / 2)
            let f = Double(m) / Double(maxM)
            ZStack {
                ForEach(0..<24, id: \.self) { k in
                    Capsule().fill(.white.opacity(0.35))
                        .frame(width: 1.5, height: k % 6 == 0 ? 8 : 4)
                        .frame(width: s, height: s, alignment: .top)
                        .padding(.top, 2)
                        .rotationEffect(.degrees(Double(k) * 15))
                }
                Circle().stroke(.white.opacity(0.12), lineWidth: 10).frame(width: r * 2, height: r * 2)
                Circle().trim(from: 0, to: f)
                    .stroke(glow, style: StrokeStyle(lineWidth: 10, lineCap: .round))
                    .rotationEffect(.degrees(-90))
                    .frame(width: r * 2, height: r * 2)
                    .shadow(color: glow, radius: 8)
                Circle().fill(.white).frame(width: 26, height: 26).shadow(color: glow, radius: 10)
                    .offset(x: r * sin(f * 2 * .pi), y: -r * cos(f * 2 * .pi))
                VStack(spacing: 2) {
                    Text("\(m)").font(.lull(52, .ultraLight)).monospacedDigit()
                    Text("MINUTES").font(.lull(12)).tracking(2.4).foregroundStyle(.white.opacity(0.6))
                }
            }
            .frame(width: g.size.width, height: g.size.height)
            .contentShape(Circle())
            .gesture(DragGesture(minimumDistance: 0).onChanged { v in
                let a = atan2(v.location.y - c.y, v.location.x - c.x) + .pi / 2
                let fr = ((a / (2 * .pi)).truncatingRemainder(dividingBy: 1) + 1).truncatingRemainder(dividingBy: 1)
                var val = max(5, Int((fr * Double(maxM) / 5).rounded()) * 5)
                // don't jump across the top: hold at the ends
                if last >= 100 && val <= 20 { val = maxM }
                if last <= 20 && val >= 100 { val = 5 }
                if val != last { UISelectionFeedbackGenerator().selectionChanged() }
                last = val
                m = val
            })
            .accessibilityElement()
            .accessibilityLabel("Timer length")
            .accessibilityValue("\(m) minutes")
            .accessibilityAdjustableAction { d in set(d == .increment ? min(maxM, m + 5) : max(5, m - 5)) }
        }
    }
}

struct CordSpec: Identifiable {
    let id: String
    let label: String
    let value: Double
    let max: Double
    let set: (Double) -> Void
}

/// The mix as hanging lights: pull one down to bring that layer up.
struct MixCords: View {
    let cords: [CordSpec]
    let glow: Color
    let onMore: () -> Void
    let onClose: () -> Void

    var body: some View {
        ZStack {
            PaneBackground(onClose: onClose)
            VStack(spacing: 40) {
                HStack(spacing: 12) { ForEach(cords) { LightCord(cord: $0, glow: glow) } }
                    .frame(height: 360)
                VStack(spacing: 14) {
                    Text("Pull a light down to bring it up").font(.lull(12.5)).foregroundStyle(.white.opacity(0.62))
                    HStack(spacing: 12) {
                        Button("Every layer", action: onMore).buttonStyle(GlassButton())
                        Button("Done", action: onClose).buttonStyle(GlassButton(primary: true, glow: glow))
                    }
                }
            }
            .foregroundStyle(.white)
        }
    }
}

struct LightCord: View {
    let cord: CordSpec
    let glow: Color

    var body: some View {
        GeometryReader { g in
            let f = max(0, min(1, cord.value / cord.max))
            let y = 18 + (g.size.height - 36) * f
            ZStack(alignment: .top) {
                LinearGradient(colors: [.white.opacity(0.15), .white.opacity(0.65)], startPoint: .top, endPoint: .bottom)
                    .frame(width: 1.5, height: y)
                Circle()
                    .fill(RadialGradient(colors: [.white, glow, glow.opacity(0)], center: UnitPoint(x: 0.4, y: 0.35), startRadius: 0, endRadius: 16))
                    .frame(width: 30, height: 30)
                    .shadow(color: glow, radius: 6 + 18 * f)
                    .opacity(0.35 + 0.65 * f)
                    .offset(y: y - 15)
            }
            .frame(width: g.size.width, height: g.size.height, alignment: .top)
            .contentShape(Rectangle())
            .gesture(DragGesture(minimumDistance: 0).onChanged { v in
                let nv = max(0, min(1, (v.location.y - 18) / max(1, g.size.height - 36)))
                cord.set((nv * cord.max * 100).rounded() / 100)
            })
        }
        .frame(width: 52)
        .overlay(alignment: .bottom) {
            Text(cord.label).font(.lull(11.5)).foregroundStyle(.white.opacity(0.75)).fixedSize().offset(y: 26)
        }
        .accessibilityElement()
        .accessibilityLabel(cord.label)
        .accessibilityValue("\(Int((cord.value / cord.max * 100).rounded())) percent")
        .accessibilityAdjustableAction { d in
            let step = cord.max / 20
            cord.set(d == .increment ? min(cord.max, cord.value + step) : max(0, cord.value - step))
        }
    }
}

// MARK: The ghost finger

struct GhostGuide: View {
    let withTilt: Bool
    let onDone: () -> Void
    @State private var i = 0

    private static let all: [(kind: String, text: String)] = [
        ("tap", "Tap the water to play or pause"),
        ("down", "Swipe down to sink deeper, toward sleep"),
        ("up", "Swipe up to rise toward focus"),
        ("side", "Swipe sideways for another sound at this depth"),
        ("circle", "Circle the glow: each loop adds 5 minutes"),
        ("draw", "Draw on the water to play notes"),
        ("hold", "Hold still for everything else"),
        ("tilt", "Tilt your phone to look around"),
    ]
    private var steps: [(kind: String, text: String)] { withTilt ? Self.all : Array(Self.all.dropLast()) }

    var body: some View {
        let s = steps[min(i, steps.count - 1)]
        ZStack {
            Color(hex: "#020A12").opacity(0.45).ignoresSafeArea().onTapGesture(perform: advance)
            VStack(spacing: 18) {
                TimelineView(.animation) { tl in
                    GhostStage(kind: s.kind, phase: tl.date.timeIntervalSinceReferenceDate)
                }
                .frame(width: 200, height: 200)
                .allowsHitTesting(false)
                Text(s.text)
                    .font(.lull(17, .light)).multilineTextAlignment(.center)
                    .frame(maxWidth: 300)
                    .id(i)
                    .transition(.opacity.combined(with: .offset(y: 6)))
                HStack(spacing: 8) {
                    ForEach(0..<steps.count, id: \.self) { k in
                        Circle().fill(.white.opacity(k == i ? 1 : 0.28)).frame(width: 6, height: 6)
                    }
                }
                Button("Got it", action: onDone).buttonStyle(GlassButton())
            }
            .foregroundStyle(.white)
        }
        .task(id: i) {
            try? await Task.sleep(nanoseconds: 3_200_000_000)
            if !Task.isCancelled { advance() }
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel("How to use the water")
    }

    private func advance() {
        if i + 1 < steps.count { withAnimation(.easeOut(duration: 0.4)) { i += 1 } } else { onDone() }
    }
}

/// The finger (or phone) acting out one gesture, drawn every frame.
struct GhostStage: View {
    let kind: String
    let phase: Double

    var body: some View {
        Canvas { ctx, size in
            let c = CGPoint(x: size.width / 2, y: size.height / 2)
            let blue = Color(red: 0.63, green: 0.88, blue: 1)
            ctx.fill(Path(ellipseIn: CGRect(x: c.x - 60, y: c.y - 60, width: 120, height: 120)),
                     with: .radialGradient(Gradient(colors: [blue.opacity(0.22), .clear]), center: c, startRadius: 0, endRadius: 60))
            let loop = { (d: Double) in phase.truncatingRemainder(dividingBy: d) / d }
            var p = c, alpha = 1.0, scale = 1.0
            var ring: Double?
            switch kind {
            case "tap":
                let u = loop(1.6)
                scale = u < 0.4 ? 1 - 0.55 * u : 0.78 + 0.22 * (u - 0.4) / 0.6
                if u > 0.35 { ring = (u - 0.35) / 0.65 }
            case "down", "up", "side":
                let u = loop(1.6), d = -60 + 120 * u
                alpha = min(1, min(u, 1 - u) * 6.5)
                p = kind == "side" ? CGPoint(x: c.x + d, y: c.y) : CGPoint(x: c.x, y: c.y + (kind == "down" ? d : -d))
            case "circle":
                ctx.stroke(Path(ellipseIn: CGRect(x: c.x - 62, y: c.y - 62, width: 124, height: 124)),
                           with: .color(.white.opacity(0.35)), style: StrokeStyle(lineWidth: 2, dash: [6, 8]))
                let a = loop(2.2) * 2 * .pi
                p = CGPoint(x: c.x + 62 * cos(a), y: c.y + 62 * sin(a))
            case "draw":
                let curve = Self.drawPath(size)
                ctx.stroke(curve, with: .color(.white.opacity(0.35)), style: StrokeStyle(lineWidth: 2, dash: [6, 8]))
                let u = loop(2.6)
                alpha = min(1, min(u, 1 - u) * 8)
                p = curve.trimmedPath(from: 0, to: max(0.001, u)).currentPoint ?? c
            case "hold":
                ring = loop(2.2)
            default: // tilt: a phone turning in the hand
                let t = sin(loop(3.2) * 2 * .pi)
                let w = 56 * (1 - 0.35 * abs(t)), h = 104.0
                let rect = CGRect(x: c.x - w / 2 + 8 * t, y: c.y - h / 2, width: w, height: h)
                ctx.stroke(Path(roundedRect: rect, cornerRadius: 12), with: .color(.white.opacity(0.85)), lineWidth: 2)
                ctx.fill(Path(roundedRect: rect.insetBy(dx: 5, dy: 9), cornerRadius: 8),
                         with: .linearGradient(Gradient(colors: [blue.opacity(0.35), blue.opacity(0.05)]),
                                               startPoint: CGPoint(x: rect.minX + rect.width * (0.5 + 0.5 * t), y: rect.minY),
                                               endPoint: CGPoint(x: rect.maxX, y: rect.maxY)))
                return
            }
            if let ring {
                let rr = 17 * (1 + 2.2 * ring)
                ctx.stroke(Path(ellipseIn: CGRect(x: p.x - rr, y: p.y - rr, width: rr * 2, height: rr * 2)),
                           with: .color(.white.opacity(0.8 * (1 - ring))), lineWidth: 1.5)
            }
            let r = 17 * scale
            ctx.fill(Path(ellipseIn: CGRect(x: p.x - r - 10, y: p.y - r - 10, width: (r + 10) * 2, height: (r + 10) * 2)),
                     with: .radialGradient(Gradient(colors: [blue.opacity(0.5 * alpha), .clear]), center: p, startRadius: r, endRadius: r + 10))
            ctx.fill(Path(ellipseIn: CGRect(x: p.x - r, y: p.y - r, width: r * 2, height: r * 2)), with: .color(.white.opacity(0.85 * alpha)))
        }
    }

    static func drawPath(_ size: CGSize) -> Path {
        let sx = size.width / 200, sy = size.height / 200
        var p = Path()
        p.move(to: CGPoint(x: 30 * sx, y: 120 * sy))
        p.addCurve(to: CGPoint(x: 120 * sx, y: 90 * sy), control1: CGPoint(x: 60 * sx, y: 60 * sy), control2: CGPoint(x: 90 * sx, y: 160 * sy))
        p.addCurve(to: CGPoint(x: 180 * sx, y: 110 * sy), control1: CGPoint(x: 150 * sx, y: 20 * sy), control2: CGPoint(x: 170 * sx, y: 70 * sy))
        return p
    }
}

// MARK: The shell and the name card

struct ShellShape: Shape {
    func path(in rect: CGRect) -> Path {
        let s = min(rect.width, rect.height) / 24
        func pt(_ x: Double, _ y: Double) -> CGPoint { CGPoint(x: rect.minX + x * s, y: rect.minY + y * s) }
        var p = Path()
        p.move(to: pt(12, 3.5))
        p.addCurve(to: pt(3.8, 12.1), control1: pt(7.4, 3.5), control2: pt(3.8, 7.6))
        p.addCurve(to: pt(6.7, 18), control1: pt(3.8, 14.7), control2: pt(5, 16.7))
        p.addLine(to: pt(8.2, 20.5))
        p.addLine(to: pt(15.8, 20.5))
        p.addLine(to: pt(17.3, 18))
        p.addCurve(to: pt(20.2, 12.1), control1: pt(19, 16.7), control2: pt(20.2, 14.7))
        p.addCurve(to: pt(12, 3.5), control1: pt(20.2, 7.6), control2: pt(16.6, 3.5))
        for (a, b) in [((12.0, 3.5), (12.0, 20.4)), ((8.1, 5.0), (9.7, 20.3)), ((15.9, 5.0), (14.3, 20.3)),
                       ((5.1, 8.4), (8.5, 19.9)), ((18.9, 8.4), (15.5, 19.9))] {
            p.move(to: pt(a.0, a.1))
            p.addLine(to: pt(b.0, b.1))
        }
        return p
    }
}

struct ShellButton: View {
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            ShellShape().stroke(.white.opacity(0.85), style: StrokeStyle(lineWidth: 1.3, lineJoin: .round))
                .frame(width: 22, height: 22)
                .frame(width: 42, height: 42)
                .background(Circle().fill(RadialGradient(colors: [.white.opacity(0.2), .white.opacity(0.03)],
                                                         center: UnitPoint(x: 0.35, y: 0.3), startRadius: 0, endRadius: 30)))
                .overlay(Circle().strokeBorder(.white.opacity(0.22), lineWidth: 1))
        }
        .buttonStyle(BubblePress())
        .accessibilityLabel("Show the gestures again")
    }
}

/// The name of the place rises and fades as you arrive.
struct ZoneCard: View {
    let name: String
    let feel: String
    /// A line about the era, in the Journey of Life; the card then stays up longer so it can be read.
    var line: String = ""
    @State private var shown = false

    var body: some View {
        VStack(spacing: 8) {
            LinearGradient(colors: [.clear, .white, .clear], startPoint: .leading, endPoint: .trailing)
                .frame(width: shown ? 220 : 0, height: 1)
            Text(name.uppercased()).font(.lull(line.isEmpty ? 36 : 30, .ultraLight)).tracking(shown ? 3 : 10)
                .lineLimit(2).minimumScaleFactor(0.7)
            Text(feel.uppercased()).font(.lull(13)).tracking(4).foregroundStyle(.white.opacity(0.75))
            if !line.isEmpty {
                Text(line).font(.lull(16, .light)).italic().foregroundStyle(.white.opacity(0.92))
                    .frame(maxWidth: 330).padding(.top, 6).fixedSize(horizontal: false, vertical: true)
            }
        }
        .padding(.horizontal, 24)
        .foregroundStyle(.white)
        .multilineTextAlignment(.center)
        .opacity(shown ? 1 : 0)
        .blur(radius: shown ? 0 : 8)
        .offset(y: shown ? 0 : 22)
        .shadow(color: .black.opacity(0.6), radius: 18)
        .allowsHitTesting(false)
        .accessibilityElement(children: .combine)
        .task {
            withAnimation(.easeOut(duration: 1.0)) { shown = true }
            try? await Task.sleep(nanoseconds: line.isEmpty ? 4_000_000_000 : 7_500_000_000)
            withAnimation(.easeIn(duration: 1.1)) { shown = false }
        }
    }
}

/// A world picked on the ocean map: every song that lives there and why, and a way to grow another from them.
struct WorldCard: View {
    struct Song: Identifiable { let id: String; let name: String; let why: String }
    let name: String
    let songs: [Song]
    let current: String
    /// Bumped when a song is grown, so the list redraws.
    let grown: Int
    let onPick: (String) -> Void
    let onGrow: () -> Void
    let onDive: () -> Void
    let onClose: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .firstTextBaseline) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(name).font(.lull(22, .regular))
                    Text("\(songs.count) soundscapes live here").font(.lull(13)).foregroundStyle(.white.opacity(0.7))
                }
                Spacer()
                Button(action: onClose) { Image(systemName: "xmark").font(.system(size: 15, weight: .medium)).frame(width: 44, height: 44) }
                    .accessibilityLabel("Close")
            }
            .padding(.leading, 18).padding(.trailing, 6).padding(.top, 10)
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 2) {
                    ForEach(songs) { s in
                        Button { onPick(s.id) } label: {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(s.name).font(.lull(15, .medium))
                                Text(s.why).font(.lull(13)).foregroundStyle(.white.opacity(0.72)).multilineTextAlignment(.leading)
                            }
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding(.horizontal, 10).padding(.vertical, 8)
                            .background(s.id == current ? Color.white.opacity(0.14) : .clear, in: RoundedRectangle(cornerRadius: 12))
                        }
                        .accessibilityHint(s.why)
                    }
                }
                .padding(.horizontal, 8)
                .id(grown)
            }
            HStack(spacing: 8) {
                Button(action: onGrow) {
                    Text("Grow another from these").font(.lull(14)).frame(maxWidth: .infinity, minHeight: 44)
                        .overlay(RoundedRectangle(cornerRadius: 14).stroke(.white.opacity(0.2)))
                }
                Button(action: onDive) {
                    Text("Dive in").font(.lull(14)).frame(maxWidth: .infinity, minHeight: 44)
                        .background(.white.opacity(0.16), in: RoundedRectangle(cornerRadius: 14))
                }
            }
            .padding(12)
        }
        .foregroundStyle(.white)
        .buttonStyle(.plain)
        .frame(maxWidth: 420, maxHeight: 460)
        .background(.ultraThinMaterial.opacity(0.9), in: RoundedRectangle(cornerRadius: 22))
        .overlay(RoundedRectangle(cornerRadius: 22).stroke(.white.opacity(0.14)))
        .padding(.horizontal, 14).padding(.bottom, 18)
        .environment(\.colorScheme, .dark)
    }
}
