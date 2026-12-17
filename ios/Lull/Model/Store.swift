// Settings and listening history, kept in UserDefaults on the device.
import Foundation
import LullCore

struct SessionLog: Codable, Identifiable, Equatable {
    var id = UUID()
    var modeId: String
    var start: Date
    var minutes: Double
}

final class Store: ObservableObject {
    static let shared = Store()
    private let d = UserDefaults.standard

    @Published var onboarded: Bool { didSet { d.set(onboarded, forKey: "onboarded") } }
    @Published var volume: Double { didSet { d.set(volume, forKey: "volume") } }
    @Published var useLocation: Bool { didSet { d.set(useLocation, forKey: "useLocation") } }
    @Published var useHeart: Bool { didSet { d.set(useHeart, forKey: "useHeart") } }
    @Published var useSteps: Bool { didSet { d.set(useSteps, forKey: "useSteps") } }
    @Published var breathGuide: Bool { didSet { d.set(breathGuide, forKey: "breathGuide") } }
    @Published var saveMindful: Bool { didSet { d.set(saveMindful, forKey: "saveMindful") } }
    @Published var focusWork: Int { didSet { d.set(focusWork, forKey: "focusWork") } }
    @Published var focusBreak: Int { didSet { d.set(focusBreak, forKey: "focusBreak") } }
    @Published var restingHeartRate: Double { didSet { d.set(restingHeartRate, forKey: "restingHeartRate") } }
    @Published var lastMode: String { didSet { d.set(lastMode, forKey: "lastMode") } }
    @Published var noise: NoiseColor { didSet { d.set(noise.rawValue, forKey: "noise") } }
    @Published var trims: [String: Double] { didSet { d.set(trims, forKey: "trims") } }
    @Published private(set) var sessions: [SessionLog]

    private init() {
        d.register(defaults: [
            "volume": 0.8, "breathGuide": true, "focusWork": 25, "focusBreak": 5,
            "restingHeartRate": 62.0, "lastMode": "focus", "noise": "pink",
        ])
        onboarded = d.bool(forKey: "onboarded")
        volume = d.double(forKey: "volume")
        useLocation = d.bool(forKey: "useLocation")
        useHeart = d.bool(forKey: "useHeart")
        useSteps = d.bool(forKey: "useSteps")
        breathGuide = d.bool(forKey: "breathGuide")
        saveMindful = d.bool(forKey: "saveMindful")
        focusWork = d.integer(forKey: "focusWork")
        focusBreak = d.integer(forKey: "focusBreak")
        restingHeartRate = d.double(forKey: "restingHeartRate")
        lastMode = d.string(forKey: "lastMode") ?? "focus"
        noise = NoiseColor(rawValue: d.string(forKey: "noise") ?? "pink") ?? .pink
        trims = (d.dictionary(forKey: "trims") as? [String: Double]) ?? [:]
        if let data = d.data(forKey: "sessions"), let s = try? JSONDecoder().decode([SessionLog].self, from: data) {
            sessions = s
        } else {
            sessions = []
        }
    }

    var layerTrims: LayerTrims {
        var t: LayerTrims = [:]
        for (k, v) in trims { if let n = LayerName(rawValue: k) { t[n] = v } }
        return t
    }

    func log(_ s: SessionLog) {
        guard s.minutes >= 1 else { return }
        sessions.append(s)
        if sessions.count > 2000 { sessions.removeFirst(sessions.count - 2000) }
        if let data = try? JSONEncoder().encode(sessions) { d.set(data, forKey: "sessions") }
    }

    // MARK: Stats

    var totalMinutes: Int { Int(sessions.reduce(0) { $0 + $1.minutes }) }

    /// Days in a row, ending today or yesterday, with at least one session.
    var streak: Int {
        let cal = Calendar.current
        let days = Set(sessions.map { cal.startOfDay(for: $0.start) })
        var day = cal.startOfDay(for: Date())
        if !days.contains(day) { day = cal.date(byAdding: .day, value: -1, to: day)! }
        var n = 0
        while days.contains(day) {
            n += 1
            day = cal.date(byAdding: .day, value: -1, to: day)!
        }
        return n
    }

    struct DayMinutes: Identifiable { let day: Date; let minutes: Double; var id: Date { day } }

    /// Minutes for each of the last 7 days, oldest first.
    var lastWeek: [DayMinutes] {
        let cal = Calendar.current
        let today = cal.startOfDay(for: Date())
        return (0..<7).reversed().map { back in
            let day = cal.date(byAdding: .day, value: -back, to: today)!
            let m = sessions.filter { cal.isDate($0.start, inSameDayAs: day) }.reduce(0) { $0 + $1.minutes }
            return DayMinutes(day: day, minutes: m)
        }
    }

    var favoriteMode: String? {
        var by: [String: Double] = [:]
        for s in sessions { by[s.modeId, default: 0] += s.minutes }
        return by.max { $0.value < $1.value }?.key
    }
}
