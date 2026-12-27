// Head-tracked sound with AirPods (and Beats with motion): turn your head and the music stays where it was,
// like sitting inside it. CMHeadphoneMotionManager gives the head's yaw; the stereo field is rotated by it
// on the audio thread. The centre slowly follows you (about 8 s), so lying on your side becomes the new front.
import CoreMotion
import Foundation

/// The angle the audio thread reads. A single Float word: written on main, read in the render callback.
final class StereoTurn: @unchecked Sendable {
    var target: Float = 0
    private var current: Float = 0

    /// Rotates a constant-power stereo image by the smoothed angle, in place.
    @inline(__always) func apply(_ l: UnsafeMutablePointer<Float>, _ r: UnsafeMutablePointer<Float>, _ n: Int) {
        let t = target
        if abs(t) < 0.002 && abs(current) < 0.002 { current = 0; return }
        let start = current
        current += (t - current) * 0.25
        let step = (current - start) / Float(max(1, n))
        var a = start
        for i in 0..<n {
            a += step
            let c = cosf(a), s = sinf(a)
            let x = l[i], y = r[i]
            l[i] = c * x - s * y
            r[i] = s * x + c * y
        }
    }
}

@MainActor
final class HeadTracker {
    private let manager = CMHeadphoneMotionManager()
    private var centre: Double?
    private var last = Date()
    let turn: StereoTurn
    /// Told every new angle: the page turns its own sound (LullNight).
    var onTurn: ((Float) -> Void)?

    init(turn: StereoTurn) { self.turn = turn }

    static var available: Bool { CMHeadphoneMotionManager().isDeviceMotionAvailable }

    func start() {
        guard manager.isDeviceMotionAvailable, !manager.isDeviceMotionActive else { return }
        centre = nil
        manager.startDeviceMotionUpdates(to: .main) { [weak self] m, _ in
            guard let self, let m else { return }
            self.update(yaw: m.attitude.yaw)
        }
    }

    func stop() {
        manager.stopDeviceMotionUpdates()
        turn.target = 0
        centre = nil
    }

    private func update(yaw: Double) {
        let now = Date()
        let dt = min(1, now.timeIntervalSince(last))
        last = now
        guard var c = centre else { centre = yaw; return }
        var d = yaw - c
        if d > .pi { d -= 2 * .pi } else if d < -.pi { d += 2 * .pi }
        c += d * min(1, dt / 8)       // the front drifts toward where you face
        centre = c
        // Turning left (yaw up) moves the music to the right. Half the head angle, at most ~20°:
        // enough to feel anchored, never enough to flip a voice to the wrong ear.
        turn.target = Float(max(-0.35, min(0.35, d * 0.5)))
        onTurn?(turn.target)
    }
}
