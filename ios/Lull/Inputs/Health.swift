// Heart rate (from Apple Watch, via HealthKit) to steer tempo. Read only, stays on device.
import Foundation
import HealthKit

final class HeartSource {
    private let store = HKHealthStore()
    private var query: HKAnchoredObjectQuery?
    private let bpm = HKUnit.count().unitDivided(by: .minute())

    static var available: Bool { HKHealthStore.isHealthDataAvailable() }
    var running: Bool { query != nil }

    func requestAccess() async -> Bool {
        guard Self.available else { return false }
        let read: Set<HKObjectType> = [
            HKQuantityType(.heartRate),
            HKQuantityType(.restingHeartRate),
            HKQuantityType(.stepCount),
            HKCategoryType(.sleepAnalysis),
            HKQuantityType(.heartRateVariabilitySDNN),
            HKQuantityType(.respiratoryRate),
        ]
        let share: Set<HKSampleType> = [HKCategoryType(.mindfulSession)]
        do {
            try await store.requestAuthorization(toShare: share, read: read)
            return true
        } catch {
            return false
        }
    }

    /// Streams new heart-rate samples from the last 10 minutes on. Main-queue callback.
    func start(_ onRate: @escaping (Double) -> Void) {
        guard Self.available, query == nil else { return }
        let since = HKQuery.predicateForSamples(withStart: Date().addingTimeInterval(-600), end: nil)
        let handler: (HKAnchoredObjectQuery, [HKSample]?, [HKDeletedObject]?, HKQueryAnchor?, Error?) -> Void = { [bpm] _, samples, _, _, _ in
            let latest = (samples as? [HKQuantitySample])?.max { $0.endDate < $1.endDate }
            guard let v = latest?.quantity.doubleValue(for: bpm) else { return }
            DispatchQueue.main.async { onRate(v) }
        }
        let q = HKAnchoredObjectQuery(type: HKQuantityType(.heartRate), predicate: since, anchor: nil,
                                      limit: HKObjectQueryNoLimit, resultsHandler: handler)
        q.updateHandler = handler
        store.execute(q)
        query = q
    }

    func stop() {
        if let q = query { store.stop(q) }
        query = nil
    }

    /// Steps so far today, for the smart pick.
    func stepsToday() async -> Double? {
        guard Self.available else { return nil }
        let start = Calendar.current.startOfDay(for: Date())
        return await withCheckedContinuation { c in
            let q = HKStatisticsQuery(quantityType: HKQuantityType(.stepCount),
                                      quantitySamplePredicate: HKQuery.predicateForSamples(withStart: start, end: Date()),
                                      options: .cumulativeSum) { _, stats, _ in
                c.resume(returning: stats?.sumQuantity()?.doubleValue(for: .count()))
            }
            store.execute(q)
        }
    }

    /// Minutes asleep since 6 PM yesterday, for the smart pick (nil when nothing was recorded).
    func sleptLastNight() async -> Double? {
        guard Self.available else { return nil }
        let start = Calendar.current.date(byAdding: .hour, value: -6, to: Calendar.current.startOfDay(for: Date())) ?? Date()
        return await withCheckedContinuation { c in
            let q = HKSampleQuery(sampleType: HKCategoryType(.sleepAnalysis), predicate: HKQuery.predicateForSamples(withStart: start, end: Date()),
                                  limit: HKObjectQueryNoLimit, sortDescriptors: nil) { _, samples, _ in
                let asleep: Set<Int> = [HKCategoryValueSleepAnalysis.asleepCore.rawValue, HKCategoryValueSleepAnalysis.asleepDeep.rawValue,
                                        HKCategoryValueSleepAnalysis.asleepREM.rawValue, HKCategoryValueSleepAnalysis.asleepUnspecified.rawValue]
                let mins = (samples as? [HKCategorySample] ?? []).filter { asleep.contains($0.value) }
                    .reduce(0.0) { $0 + $1.endDate.timeIntervalSince($1.startDate) / 60 }
                c.resume(returning: mins > 0 ? mins : nil)
            }
            store.execute(q)
        }
    }

    func restingHeartRate() async -> Double? {
        guard Self.available else { return nil }
        return await withCheckedContinuation { c in
            let sort = NSSortDescriptor(key: HKSampleSortIdentifierEndDate, ascending: false)
            let q = HKSampleQuery(sampleType: HKQuantityType(.restingHeartRate), predicate: nil, limit: 1,
                                  sortDescriptors: [sort]) { [bpm] _, samples, _ in
                c.resume(returning: (samples?.first as? HKQuantitySample)?.quantity.doubleValue(for: bpm))
            }
            store.execute(q)
        }
    }

    /// Last night as the Watch or iPhone recorded it: time to fall asleep, sleep stages, HRV and breathing.
    /// Looks from 6 PM yesterday to now; nil when nothing was recorded.
    func lastNight() async -> NightSummary? {
        guard Self.available else { return nil }
        let start = Calendar.current.date(byAdding: .hour, value: -6, to: Calendar.current.startOfDay(for: Date())) ?? Date()
        let window = HKQuery.predicateForSamples(withStart: start, end: Date())
        let samples: [HKCategorySample] = await withCheckedContinuation { c in
            let q = HKSampleQuery(sampleType: HKCategoryType(.sleepAnalysis), predicate: window, limit: HKObjectQueryNoLimit,
                                  sortDescriptors: [NSSortDescriptor(key: HKSampleSortIdentifierStartDate, ascending: true)]) { _, s, _ in
                c.resume(returning: s as? [HKCategorySample] ?? [])
            }
            store.execute(q)
        }
        guard var n = NightSummary(samples) else { return nil }
        let span = HKQuery.predicateForSamples(withStart: n.start, end: n.end)
        n.hrv = await average(.heartRateVariabilitySDNN, span, .secondUnit(with: .milli))
        n.breathing = await average(.respiratoryRate, span, bpm)
        n.lowestHeart = await stat(.heartRate, span, bpm, .discreteMin)
        return n
    }

    private func average(_ id: HKQuantityTypeIdentifier, _ p: NSPredicate, _ unit: HKUnit) async -> Double? {
        await stat(id, p, unit, .discreteAverage)
    }

    private func stat(_ id: HKQuantityTypeIdentifier, _ p: NSPredicate, _ unit: HKUnit, _ opt: HKStatisticsOptions) async -> Double? {
        await withCheckedContinuation { c in
            let q = HKStatisticsQuery(quantityType: HKQuantityType(id), quantitySamplePredicate: p, options: opt) { _, st, _ in
                let v = opt.contains(.discreteMin) ? st?.minimumQuantity() : st?.averageQuantity()
                c.resume(returning: v?.doubleValue(for: unit))
            }
            store.execute(q)
        }
    }

    /// Saves a finished focus or relax session as Mindful Minutes, if allowed.
    func saveMindful(start: Date, end: Date) {
        guard Self.available, end.timeIntervalSince(start) >= 60 else { return }
        let type = HKCategoryType(.mindfulSession)
        guard store.authorizationStatus(for: type) == .sharingAuthorized else { return }
        let s = HKCategorySample(type: type, value: HKCategoryValue.notApplicable.rawValue, start: start, end: end)
        store.save(s) { _, _ in }
    }
}

/// One night, built from HealthKit sleep samples. Minutes throughout.
struct NightSummary: Codable, Equatable {
    var start: Date            // first in-bed or asleep sample
    var end: Date              // last sample
    var fellAsleep: Date       // first asleep sample
    var asleep: Double         // total minutes asleep
    var deep: Double
    var rem: Double
    var awake: Double          // minutes awake after first falling asleep
    var hrv: Double?           // ms, SDNN average over the night
    var breathing: Double?     // breaths per minute
    var lowestHeart: Double?

    /// Minutes from getting into bed to falling asleep.
    var latency: Double { max(0, fellAsleep.timeIntervalSince(start) / 60) }

    init?(_ samples: [HKCategorySample]) {
        typealias V = HKCategoryValueSleepAnalysis
        let asleepKinds: Set<Int> = [V.asleepCore.rawValue, V.asleepDeep.rawValue, V.asleepREM.rawValue, V.asleepUnspecified.rawValue]
        let mins: (HKCategorySample) -> Double = { $0.endDate.timeIntervalSince($0.startDate) / 60 }
        let sleeping = samples.filter { asleepKinds.contains($0.value) }
        guard let first = samples.first, let firstAsleep = sleeping.first else { return nil }
        start = first.startDate
        end = samples.map(\.endDate).max() ?? first.endDate
        fellAsleep = firstAsleep.startDate
        asleep = sleeping.reduce(0) { $0 + mins($1) }
        deep = samples.filter { $0.value == V.asleepDeep.rawValue }.reduce(0) { $0 + mins($1) }
        rem = samples.filter { $0.value == V.asleepREM.rawValue }.reduce(0) { $0 + mins($1) }
        awake = samples.filter { $0.value == V.awake.rawValue && $0.startDate >= firstAsleep.startDate }.reduce(0) { $0 + mins($1) }
    }
}
