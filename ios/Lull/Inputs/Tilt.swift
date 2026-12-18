// Tilt the phone to look around the water. The way you hold the phone slowly becomes "straight ahead", so only
// a turn of the wrist moves the view. Mirrors web/src/ui/tilt.ts. Device motion needs no permission prompt.
import CoreMotion
import Foundation

final class TiltSource {
    private let motion = CMMotionManager()
    private var base: (roll: Double, pitch: Double)?
    private var last = Date()

    static var available: Bool { CMMotionManager().isDeviceMotionAvailable }
    var running: Bool { motion.isDeviceMotionActive }

    /// Calls back on the main queue with yaw -0.9...0.9 and pitch -0.6...0.6.
    func start(_ look: @escaping (Double, Double) -> Void) {
        guard motion.isDeviceMotionAvailable, !motion.isDeviceMotionActive else { return }
        base = nil
        last = Date()
        motion.deviceMotionUpdateInterval = 1.0 / 30
        motion.startDeviceMotionUpdates(to: .main) { [weak self] m, _ in
            guard let self, let a = m?.attitude else { return }
            let now = Date(), dt = min(0.2, now.timeIntervalSince(self.last))
            self.last = now
            var b = self.base ?? (a.roll, a.pitch)
            // the resting pose drifts toward however the phone is held now
            let k = min(1, 0.12 * dt)
            b.roll += (a.roll - b.roll) * k
            b.pitch += (a.pitch - b.pitch) * k
            self.base = b
            let yaw = max(-0.9, min(0.9, (a.roll - b.roll) * 1.3))
            let pitch = max(-0.6, min(0.6, -(a.pitch - b.pitch) * 1.1))
            look(yaw, pitch)
        }
    }

    func stop() {
        guard motion.isDeviceMotionActive else { return }
        motion.stopDeviceMotionUpdates()
        base = nil
    }
}
