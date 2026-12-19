// Step pace from the pedometer, for Move mode.
import CoreMotion
import Foundation

final class StepPace {
    private let pedometer = CMPedometer()
    private(set) var running = false

    static var available: Bool { CMPedometer.isCadenceAvailable() }

    /// Calls back on the main queue with steps per minute.
    func start(_ onCadence: @escaping (Double) -> Void) {
        guard Self.available, !running else { return }
        running = true
        pedometer.startUpdates(from: Date()) { data, _ in
            guard let perSecond = data?.currentCadence?.doubleValue else { return }
            DispatchQueue.main.async { onCadence(perSecond * 60) }
        }
    }

    func stop() {
        guard running else { return }
        pedometer.stopUpdates()
        running = false
    }
}
