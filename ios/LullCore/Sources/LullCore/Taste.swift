// Your taste: what Lull learns about you, night by night. Every listener gets their own seed, so the music
// grows from a different place for each person, and five leanings (tempo, brightness, warmth, density,
// nature) that drift toward what helps you. Each night tries one small experiment around your leanings;
// the morning's result pulls the leanings toward the experiments that worked.
// Mirrors web/src/core/taste.ts; shared/fixtures/taste.json keeps the two identical.
import Foundation

public struct Taste: Codable, Equatable, Sendable {
    /// Yours alone: the music's family.
    public var seed: UInt32
    /// Nights learned from.
    public var nights: Int
    /// -1...1 for tempo, brightness, warmth, density, nature.
    public var lean: [Double]
    /// What an average night scores for you, 0...1.
    public var baseline: Double
    /// Tonight's experiment, until the morning scores it.
    public var trial: [Double]?

    public static let sigma = 0.3
    static let rate = 0.5
    static let nature: [LayerName] = [.birds, .stream, .thunder, .wind, .rain, .fire, .waves, .crickets]
    static let words: [(String, String)] = [
        ("slower", "a little quicker"), ("darker", "brighter"), ("cleaner", "warmer"), ("sparser", "fuller"), ("less nature", "more nature"),
    ]

    public init(seed: UInt32) {
        self.seed = seed == 0 ? 1 : seed
        nights = 0
        lean = [0, 0, 0, 0, 0]
        baseline = 0.5
        trial = nil
    }

    /// The engine seed for tonight: your family, a new piece each night.
    public var nightSeed: UInt32 {
        let v = seed ^ (UInt32(truncatingIfNeeded: nights + 1) &* 0x9E37_79B9)
        return v == 0 ? 1 : v
    }

    /// Picks tonight's experiment (kept until it is learned from).
    public func planned() -> Taste {
        if trial != nil { return self }
        var rng = Rng(seed: nightSeed)
        var t = self
        t.trial = (0..<5).map { _ in rng.range(-Self.sigma, Self.sigma) }
        return t
    }

    /// Leanings plus tonight's experiment.
    public var now: [Double] {
        lean.indices.map { clamp(lean[$0] + (trial?[$0] ?? 0), -1, 1) }
    }

    /// Shapes the soundscape toward you. A new listener hears the soundscape as designed.
    public func apply(_ p: SoundParams) -> SoundParams {
        let v = now
        if v.allSatisfy({ $0 == 0 }) { return p }
        var o = p
        for k in Self.nature where o.layers[k] > 0 { o.layers[k] = clamp01(o.layers[k] * (1 + 0.5 * v[4])) }
        o.tempo = p.tempo * (1 + 0.1 * v[0])
        o.brightness = clamp01(p.brightness + 0.12 * v[1])
        o.warmth = clamp01(p.warmth + 0.12 * v[2])
        o.density = clamp01(p.density + 0.12 * v[3])
        return o
    }

    /// The morning: leanings move toward experiments that beat your average night.
    public func learned(_ reward: Double) -> Taste {
        let r = clamp01(reward)
        let adv = r - baseline
        var t = self
        if let tr = trial { t.lean = lean.indices.map { clamp(lean[$0] + Self.rate * adv * tr[$0] / Self.sigma, -1, 1) } }
        t.nights = nights + 1
        t.baseline = baseline * 0.7 + r * 0.3
        t.trial = nil
        return t
    }

    /// Up to three words for what Lull has learned you like, strongest first.
    public var words: [String] {
        let idx = lean.indices.filter { abs(lean[$0]) > 0.15 }
            .sorted { abs(lean[$0]) != abs(lean[$1]) ? abs(lean[$0]) > abs(lean[$1]) : $0 < $1 }
        return idx.prefix(3).map { lean[$0] > 0 ? Self.words[$0].1 : Self.words[$0].0 }
    }

    /// One number for the night, 0...1, or nil when nothing is known.
    public static func reward(_ r: NightResult) -> Double? {
        var sum = 0.0, w = 0.0
        if let x = r.rating { sum += 0.5 * ((clamp(x, -1, 1) + 1) / 2); w += 0.5 }
        if let x = r.latencyMin { sum += 0.3 * clamp01(1 - (x - 5) / 40); w += 0.3 }
        if let x = r.asleepMin { sum += 0.2 * clamp01((x - 300) / 180); w += 0.2 }
        if w == 0, let x = r.listenedMin { sum += 0.2 * clamp01(x / 30); w += 0.2 }
        return w == 0 ? nil : sum / w
    }
}

public struct NightResult: Codable, Equatable, Sendable {
    /// Minutes from lights out to asleep.
    public var latencyMin: Double?
    /// Minutes asleep.
    public var asleepMin: Double?
    /// Morning tap: -1 rough, 0 okay, 1 rested.
    public var rating: Double?
    /// Minutes listened, when nothing else is known.
    public var listenedMin: Double?
    public init(latencyMin: Double? = nil, asleepMin: Double? = nil, rating: Double? = nil, listenedMin: Double? = nil) {
        self.latencyMin = latencyMin; self.asleepMin = asleepMin; self.rating = rating; self.listenedMin = listenedMin
    }
}
