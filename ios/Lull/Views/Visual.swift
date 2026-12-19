// The living background: soft colour fields that drift and breathe with the sound.
import LullCore
import SwiftUI

struct Visual: View {
    let palette: [Color]
    /// 0…1 loudness from the engine, smoothed.
    var level: Double = 0
    /// 0…1 breathing phase when the mode has a breath guide.
    var breath: Double = 0
    var playing: Bool = true
    var intensity: Double = 1

    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 30, paused: !playing || reduceMotion)) { tl in
            let t = tl.date.timeIntervalSinceReferenceDate
            Canvas { ctx, size in
                draw(ctx, size, t)
            }
        }
        .background(palette.first ?? .black)
        .drawingGroup()
        .ignoresSafeArea()
        .accessibilityHidden(true)
    }

    private func draw(_ ctx: GraphicsContext, _ size: CGSize, _ t: Double) {
        let w = size.width, h = size.height
        let c0 = palette[safe: 0] ?? .black, c1 = palette[safe: 1] ?? .blue, c2 = palette[safe: 2] ?? .white
        ctx.fill(Path(CGRect(origin: .zero, size: size)), with: .color(c0))

        var blurred = ctx
        blurred.addFilter(.blur(radius: min(w, h) * 0.16))

        // Four slow fields. Phases are irrational ratios so the pattern never repeats.
        let fields: [(Color, Double, Double, Double, Double)] = [
            (c1, 0.30, 0.25, 0.071, 0.55),
            (c1, 0.72, 0.70, 0.053, 0.6),
            (c2, 0.62, 0.30, 0.089, 0.32),
            (c0, 0.25, 0.80, 0.061, 0.7),
        ]
        let energy = 0.85 + 0.3 * min(1, level * 4)
        for (i, f) in fields.enumerated() {
            let ph = Double(i) * 1.7
            let x = (f.1 + 0.16 * sin(t * f.3 + ph) + 0.06 * sin(t * f.3 * 2.3 + ph * 2)) * w
            let y = (f.2 + 0.12 * cos(t * f.3 * 0.8 + ph) + 0.05 * sin(t * f.3 * 1.9)) * h
            let r = min(w, h) * f.4 * energy
            let rect = CGRect(x: x - r, y: y - r, width: r * 2, height: r * 2)
            blurred.fill(Path(ellipseIn: rect), with: .color(f.0.opacity(i == 2 ? 0.55 : 0.8)))
        }

        // The breathing orb.
        let b = breath > 0 ? breath : 0.5 + 0.5 * sin(t * 0.35)
        let orbR = min(w, h) * (0.17 + 0.05 * b + 0.04 * min(1, level * 3))
        let center = CGPoint(x: w / 2, y: h * 0.42)
        let glow = Gradient(colors: [c2.opacity(0.85), c2.opacity(0.35), c2.opacity(0)])
        var orb = ctx
        orb.addFilter(.blur(radius: orbR * 0.18))
        orb.fill(Path(ellipseIn: CGRect(x: center.x - orbR * 1.6, y: center.y - orbR * 1.6, width: orbR * 3.2, height: orbR * 3.2)),
                 with: .radialGradient(glow, center: center, startRadius: 0, endRadius: orbR * 1.6))

        // Vignette so text stays readable.
        let vignette = Gradient(colors: [.clear, .black.opacity(0.55)])
        ctx.fill(Path(CGRect(origin: .zero, size: size)),
                 with: .radialGradient(vignette, center: CGPoint(x: w / 2, y: h * 0.45), startRadius: min(w, h) * 0.3, endRadius: max(w, h) * 0.75))
        let fade = Gradient(colors: [.clear, .black.opacity(0.45)])
        ctx.fill(Path(CGRect(x: 0, y: h * 0.6, width: w, height: h * 0.4)),
                 with: .linearGradient(fade, startPoint: CGPoint(x: 0, y: h * 0.6), endPoint: CGPoint(x: 0, y: h)))
    }
}

extension Array {
    subscript(safe i: Int) -> Element? { indices.contains(i) ? self[i] : nil }
}
