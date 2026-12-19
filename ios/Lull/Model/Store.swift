// Settings and listening history, kept in UserDefaults on the device.
import Foundation
import LullCore

struct SessionLog: Codable, Identifiable, Equatable {
    var id = UUID()
    var modeId: String
    var start: Date
    var minutes: Double
    var sessionId: String? = nil
}

struct WeekInsights {
    var minutes = 0, lastWeekMinutes = 0, sessions = 0
    var topMode: String?, topSession: String?
    var usualHour: Double?
    var longest = 0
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
    @Published var headTracking: Bool { didSet { d.set(headTracking, forKey: "headTracking") } }
    @Published var listenNight: Bool { didSet { d.set(listenNight, forKey: "listenNight") } }
    /// What Lull has learned about you (nil until the first sleep).
    @Published var taste: Taste? { didSet { d.set(try? JSONEncoder().encode(taste), forKey: "taste") } }
    /// The last sleep listen, until the morning card scores it.
    @Published var lastSleep: LastSleep? { didSet { d.set(try? JSONEncoder().encode(lastSleep), forKey: "lastSleep") } }
    /// Tonight's soundscape, composed for you (a registered composed mode id).
    @Published var tonightId: String? { didSet { d.set(tonightId, forKey: "tonightId") } }
    @Published var saveMindful: Bool { didSet { d.set(saveMindful, forKey: "saveMindful") } }
    @Published var focusWork: Int { didSet { d.set(focusWork, forKey: "focusWork") } }
    @Published var focusBreak: Int { didSet { d.set(focusBreak, forKey: "focusBreak") } }
    @Published var restingHeartRate: Double { didSet { d.set(restingHeartRate, forKey: "restingHeartRate") } }
    @Published var lastMode: String { didSet { d.set(lastMode, forKey: "lastMode") } }
    @Published var noise: NoiseColor { didSet { d.set(noise.rawValue, forKey: "noise") } }
    @Published var trims: [String: Double] { didSet { d.set(trims, forKey: "trims") } }
    @Published var tune: Double { didSet { d.set(tune, forKey: "tune") } }
    @Published var nature: [String: Double] { didSet { d.set(nature, forKey: "nature") } }
    @Published var alarmOn: Bool { didSet { d.set(alarmOn, forKey: "alarmOn") } }
    @Published var alarmHour: Int { didSet { d.set(alarmHour, forKey: "alarmHour") } }
    @Published var alarmMinute: Int { didSet { d.set(alarmMinute, forKey: "alarmMinute") } }
    @Published var favorites: [String] { didSet { d.set(favorites, forKey: "favorites") } }
    @Published var recents: [String] { didSet { d.set(recents, forKey: "recents") } }
    /// True once the water gestures have been shown, so the hint stays away.
    @Published var gardenHints: Bool { didSet { d.set(gardenHints, forKey: "gardenHints") } }
    /// Tilt the phone to look around the water.
    @Published var tilt: Bool { didSet { d.set(tilt, forKey: "tilt") } }
    /// How full the world's voice plays, 0 sparse ... 1 full.
    @Published var texture: Double { didSet { d.set(texture, forKey: "texture") } }
    /// How loud the sea itself is (whale song, clicks, bubbles), 0...1.
    @Published var ocean: Double { didSet { d.set(ocean, forKey: "ocean") } }
    @Published private(set) var sessions: [SessionLog]

    private init() {
        d.register(defaults: [
            "volume": 0.8, "breathGuide": true, "headTracking": true, "focusWork": 25, "focusBreak": 5,
            "restingHeartRate": 62.0, "lastMode": "focus", "noise": "pink",
            "tune": 0.3, "alarmHour": 7, "alarmMinute": 0, "tilt": true, "ocean": 0.7, "texture": 0.5,
        ])
        gardenHints = d.bool(forKey: "gardenHints")
        tilt = d.bool(forKey: "tilt")
        texture = d.double(forKey: "texture")
        ocean = d.double(forKey: "ocean")
        onboarded = d.bool(forKey: "onboarded")
        volume = d.double(forKey: "volume")
        useLocation = d.bool(forKey: "useLocation")
        useHeart = d.bool(forKey: "useHeart")
        useSteps = d.bool(forKey: "useSteps")
        breathGuide = d.bool(forKey: "breathGuide")
        headTracking = d.bool(forKey: "headTracking")
        listenNight = d.bool(forKey: "listenNight")
        taste = d.data(forKey: "taste").flatMap { try? JSONDecoder().decode(Taste.self, from: $0) }
        lastSleep = d.data(forKey: "lastSleep").flatMap { try? JSONDecoder().decode(LastSleep.self, from: $0) }
        tonightId = d.string(forKey: "tonightId")
        saveMindful = d.bool(forKey: "saveMindful")
        focusWork = d.integer(forKey: "focusWork")
        focusBreak = d.integer(forKey: "focusBreak")
        restingHeartRate = d.double(forKey: "restingHeartRate")
        lastMode = d.string(forKey: "lastMode") ?? "focus"
        noise = NoiseColor(rawValue: d.string(forKey: "noise") ?? "pink") ?? .pink
        trims = (d.dictionary(forKey: "trims") as? [String: Double]) ?? [:]
        tune = d.double(forKey: "tune")
        nature = (d.dictionary(forKey: "nature") as? [String: Double]) ?? [:]
        alarmOn = d.bool(forKey: "alarmOn")
        alarmHour = d.integer(forKey: "alarmHour")
        alarmMinute = d.integer(forKey: "alarmMinute")
        favorites = d.stringArray(forKey: "favorites") ?? []
        recents = d.stringArray(forKey: "recents") ?? []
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

    // MARK: Favorites and recents ("m:focus" for a mode, "s:deepwork" for a session)

    func toggleFavorite(_ key: String) {
        if let i = favorites.firstIndex(of: key) { favorites.remove(at: i) } else { favorites.insert(key, at: 0) }
    }

    func addRecent(_ key: String) {
        var r = recents.filter { $0 != key }
        r.insert(key, at: 0)
        recents = Array(r.prefix(8))
    }

    // MARK: Stats

    var weekInsights: WeekInsights {
        let now = Date()
        let week = sessions.filter { now.timeIntervalSince($0.start) < 7 * 86400 }
        let prior = sessions.filter { let a = now.timeIntervalSince($0.start); return a >= 7 * 86400 && a < 14 * 86400 }
        var w = WeekInsights()
        w.minutes = Int(week.reduce(0) { $0 + $1.minutes })
        w.lastWeekMinutes = Int(prior.reduce(0) { $0 + $1.minutes })
        w.sessions = week.count
        var byMode: [String: Double] = [:], bySession: [String: Double] = [:]
        for s in week {
            byMode[s.modeId, default: 0] += s.minutes
            if let id = s.sessionId { bySession[id, default: 0] += s.minutes }
        }
        w.topMode = byMode.max { $0.value < $1.value }?.key
        w.topSession = bySession.max { $0.value < $1.value }?.key
        if !week.isEmpty {
            // Average start time on a circle, so 11 PM and 1 AM average to midnight.
            var x = 0.0, y = 0.0
            for s in week {
                let a = SessionModel.hourNow(s.start) / 24 * 2 * Double.pi
                x += cos(a); y += sin(a)
            }
            var h = atan2(y, x) / (2 * Double.pi) * 24
            if h < 0 { h += 24 }
            w.usualHour = h
        }
        w.longest = Int(week.map(\.minutes).max() ?? 0)
        return w
    }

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

struct LastSleep: Codable, Equatable {
    var start: Date
    var end: Date
    var minutes: Double { end.timeIntervalSince(start) / 60 }
}
