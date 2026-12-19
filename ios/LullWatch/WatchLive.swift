// Live heart rate on the watch (a Mind & Body workout keeps the sensor sampling every few seconds,
// and HealthKit shares those samples with the iPhone app), plus breathing paced by gentle taps.
import Foundation
import HealthKit
import WatchKit

@MainActor
final class WorkoutHeart: NSObject, HKWorkoutSessionDelegate, HKLiveWorkoutBuilderDelegate {
    private let store = HKHealthStore()
    private var session: HKWorkoutSession?
    private var builder: HKLiveWorkoutBuilder?
    private var onRate: ((Double) -> Void)?
    private(set) var resting: Double?

    var running: Bool { session != nil }

    func start(_ onRate: @escaping (Double) -> Void) async {
        guard HKHealthStore.isHealthDataAvailable(), session == nil else { return }
        let hr = HKQuantityType(.heartRate)
        do {
            try await store.requestAuthorization(toShare: [HKQuantityType.workoutType(), HKCategoryType(.mindfulSession)],
                                                 read: [hr, HKQuantityType(.restingHeartRate)])
        } catch { return }
        resting = await latestResting()
        let config = HKWorkoutConfiguration()
        config.activityType = .mindAndBody
        config.locationType = .indoor
        guard let s = try? HKWorkoutSession(healthStore: store, configuration: config) else { return }
        let b = s.associatedWorkoutBuilder()
        b.dataSource = HKLiveWorkoutDataSource(healthStore: store, workoutConfiguration: config)
        s.delegate = self
        b.delegate = self
        self.onRate = onRate
        session = s
        builder = b
        let now = Date()
        s.startActivity(with: now)
        try? await b.beginCollection(at: now)
    }

    /// Ends the workout. Sessions under a minute are thrown away instead of filling the Health app.
    func stop() {
        guard let s = session, let b = builder else { return }
        session = nil; builder = nil; onRate = nil
        let keep = Date().timeIntervalSince(s.startDate ?? Date()) >= 60
        s.end()
        Task {
            try? await b.endCollection(at: Date())
            if keep { _ = try? await b.finishWorkout() } else { b.discardWorkout() }
        }
    }

    private func latestResting() async -> Double? {
        await withCheckedContinuation { c in
            let q = HKSampleQuery(sampleType: HKQuantityType(.restingHeartRate), predicate: nil, limit: 1,
                                  sortDescriptors: [NSSortDescriptor(key: HKSampleSortIdentifierEndDate, ascending: false)]) { _, s, _ in
                c.resume(returning: (s?.first as? HKQuantitySample)?.quantity.doubleValue(for: .count().unitDivided(by: .minute())))
            }
            store.execute(q)
        }
    }

    nonisolated func workoutBuilder(_ workoutBuilder: HKLiveWorkoutBuilder, didCollectDataOf collectedTypes: Set<HKSampleType>) {
        let hr = HKQuantityType(.heartRate)
        guard collectedTypes.contains(hr),
              let v = workoutBuilder.statistics(for: hr)?.mostRecentQuantity()?.doubleValue(for: .count().unitDivided(by: .minute()))
        else { return }
        Task { @MainActor in self.onRate?(v) }
    }

    nonisolated func workoutBuilderDidCollectEvent(_ workoutBuilder: HKLiveWorkoutBuilder) {}
    nonisolated func workoutSession(_ workoutSession: HKWorkoutSession, didChangeTo toState: HKWorkoutSessionState,
                                    from fromState: HKWorkoutSessionState, date: Date) {}
    nonisolated func workoutSession(_ workoutSession: HKWorkoutSession, didFailWithError error: Error) {}
}

/// Taps the wrist at the start of each in-breath and out-breath. Starts near the heart's own pace
/// (about a quarter of the heart rate) and eases down to six breaths a minute over five minutes.
@MainActor
final class BreathPacer {
    private var task: Task<Void, Never>?
    private(set) var inhaling = false
    var onPhase: ((Bool) -> Void)?

    func start(heart: @escaping () -> Double?) {
        stop()
        let began = Date()
        task = Task { @MainActor in
            while !Task.isCancelled {
                let mins = Date().timeIntervalSince(began) / 60
                let natural = min(12, max(6, (heart() ?? 64) / 4.5))
                let k = min(1, mins / 5)
                let perMinute = natural + (6 - natural) * k
                let cycle = 60 / perMinute
                inhaling = true; onPhase?(true)
                WKInterfaceDevice.current().play(.directionUp)
                try? await Task.sleep(nanoseconds: UInt64(cycle * 0.4 * 1e9))
                if Task.isCancelled { break }
                inhaling = false; onPhase?(false)
                WKInterfaceDevice.current().play(.directionDown)
                try? await Task.sleep(nanoseconds: UInt64(cycle * 0.6 * 1e9))
            }
        }
    }

    func stop() { task?.cancel(); task = nil }
    var running: Bool { task != nil }
}
