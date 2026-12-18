// Reading a finger's path on the water: tap, hold, swipe, loops round the glow, or a slow stir.
// Mirrors web/src/ui/gestures.ts.
import Foundation

public struct TouchPoint: Sendable { public var x: Double; public var y: Double; public var t: Double
    public init(x: Double, y: Double, t: Double) { self.x = x; self.y = y; self.t = t } }

public enum WaterGesture: Equatable, Sendable {
    public enum Dir: Sendable { case up, down, left, right }
    case tap, hold, stir
    case swipe(Dir)
    case circle(loops: Int)
}

public enum Gestures {
    /// Signed angle swept by a path around a centre, in turns.
    public static func turns(_ pts: [TouchPoint], cx: Double, cy: Double) -> Double {
        var sum = 0.0
        for i in pts.indices.dropFirst() {
            var d = atan2(pts[i].y - cy, pts[i].x - cx) - atan2(pts[i - 1].y - cy, pts[i - 1].x - cx)
            if d > .pi { d -= 2 * .pi } else if d < -.pi { d += 2 * .pi }
            sum += d
        }
        return sum / (2 * .pi)
    }

    /// t in milliseconds. r is the radius of the glow in the middle.
    public static func read(_ pts: [TouchPoint], cx: Double, cy: Double, r: Double) -> WaterGesture {
        guard let a = pts.first, let b = pts.last else { return .tap }
        let dx = b.x - a.x, dy = b.y - a.y, dist = hypot(dx, dy), dt = b.t - a.t
        var len = 0.0
        for i in pts.indices.dropFirst() { len += hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y) }
        if len < 12 && dt < 450 { return .tap }
        if len < 12 { return .hold }
        let tr = turns(pts, cx: cx, cy: cy)
        let near = pts.allSatisfy { hypot($0.x - cx, $0.y - cy) < r * 3.2 }
        if near && abs(tr) >= 0.8 { return .circle(loops: max(1, Int(abs(tr).rounded()))) }
        // a quick flick, or a long, straight, unhurried stroke
        if dist > 60 && len < dist * 1.6 && (dt < 700 || (dist > 120 && dt < 1500)) {
            if abs(dy) > abs(dx) * 1.2 { return .swipe(dy > 0 ? .down : .up) }
            if abs(dx) > abs(dy) * 1.2 { return .swipe(dx > 0 ? .right : .left) }
        }
        return .stir
    }
}
