// Composed soundscapes: a few words become a brand new mode, not a pick from the list.
// A Recipe is the small, safe shape a language model writes (Apple's Foundation Models on iPhone, Chrome's built-in
// model on the web). Recipes.toMode turns it into a full ModeSpec, clamping every value, so a strange answer can never
// break the engine. Recipes.sketch writes one from the words alone, with no model. Mirrors web/src/core/recipe.ts and
// is tested against the same fixture.
import Foundation

public struct Recipe: Codable, Equatable, Sendable {
    public var name: String
    public var tagline: String
    public var base: String
    public var key: String
    public var scale: String
    public var tempo: Double
    public var chordSeconds: Double
    public var brightness: Double
    public var density: Double
    public var melody: String
    public var sparkle: String
    public var arp: String
    public var pad: String
    /// Layer name → level.
    public var layers: [String: Double]
    public var realm: String
    public var palette: [String]

    public init(name: String, tagline: String, base: String, key: String, scale: String, tempo: Double, chordSeconds: Double,
                brightness: Double, density: Double, melody: String, sparkle: String, arp: String, pad: String,
                layers: [String: Double], realm: String, palette: [String]) {
        self.name = name; self.tagline = tagline; self.base = base; self.key = key; self.scale = scale; self.tempo = tempo
        self.chordSeconds = chordSeconds; self.brightness = brightness; self.density = density; self.melody = melody
        self.sparkle = sparkle; self.arp = arp; self.pad = pad; self.layers = layers; self.realm = realm; self.palette = palette
    }
}

/// A soundscape composed from words: the mode, the realm it lives in, and the mode it grew from.
public struct ComposedMode: Sendable {
    public var mode: ModeSpec
    public var realm: String
    public var base: String
}

public enum Recipes {
    public static let scales: [(name: String, steps: [Int])] = [
        ("major pentatonic", [0, 2, 4, 7, 9]),
        ("minor pentatonic", [0, 3, 5, 7, 10]),
        ("major", [0, 2, 4, 5, 7, 9, 11]),
        ("minor", [0, 2, 3, 5, 7, 8, 10]),
        ("dorian", [0, 2, 3, 5, 7, 9, 10]),
        ("lydian", [0, 2, 4, 6, 7, 9, 11]),
        ("mixolydian", [0, 2, 4, 5, 7, 9, 10]),
        ("phrygian", [0, 1, 3, 5, 7, 8, 10]),
        ("in sen", [0, 1, 5, 7, 10]),
        ("hirajoshi", [0, 2, 3, 7, 8]),
        ("whole tone", [0, 2, 4, 6, 8, 10]),
    ]
    public static var scaleNames: [String] { scales.map(\.name) }
    public static let keys = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
    public static let instruments = ["piano", "strings"]
    public static let realms = ["lagoon", "coral", "kelp", "drift", "ember", "abyss", "whales", "cambrian", "ediacara"]
    /// Modes a recipe may grow from: the music and nature ones (not the tones).
    public static var bases: [String] { Modes.all.filter { $0.group == "music" || $0.group == "nature" }.map(\.id) }
    /// Layers a recipe can set; the rest come from its base mode.
    public static let layerNames: [LayerName] = [.pulse, .arp, .noise, .rain, .wind, .waves, .fire, .vinyl, .birds, .stream, .thunder, .crickets]

    private static let progressions: [Int: [Int]] = [5: [0, 3, 1, 4, 2], 6: [0, 2, 4, 1, 3], 7: [0, 5, 3, 4, 1]]

    /// FNV-1a over UTF-16, for stable ids and keys from words.
    public static func hash(_ s: String) -> UInt32 {
        var h: UInt32 = 0x811c9dc5
        for u in s.utf16 { h ^= UInt32(u); h = h &* 0x01000193 }
        return h
    }

    private static func text(_ v: String, _ max: Int, _ fallback: String) -> String {
        let t = v.split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
        let cut = String(t.prefix(max))
        return cut.isEmpty ? fallback : cut
    }
    private static func isHex(_ s: String) -> Bool { s.range(of: "^#[0-9a-fA-F]{6}$", options: .regularExpression) != nil }
    private static func finite(_ v: Double, _ fallback: Double) -> Double { v.isFinite ? v : fallback }

    /// Strings sing where a flute would: only the recorded piano and strings lead a composed soundscape.
    private static func softer(_ i: Instrument) -> Instrument { i == .flute ? .strings : i }

    /// Turns any recipe, even a half-wrong one, into a mode the engine can play.
    public static func toMode(_ r: Recipe) -> ComposedMode {
        let base = Modes.builtIn(bases.contains(r.base) ? r.base : "relax")
        let scaleName = scales.contains { $0.name == r.scale } ? r.scale : "major pentatonic"
        let scale = scales.first { $0.name == scaleName }!.steps
        let keyIdx = keys.firstIndex(of: r.key) ?? 2
        var root = 48 + keyIdx
        if root > 56 { root -= 12 }
        let tempo = clamp(finite(r.tempo, base.tempo.base), 40, 140)
        let bright = clamp(finite(r.brightness, base.brightness.base), 0.1, 0.9)
        let dens = clamp(finite(r.density, base.density.base), 0.1, 0.9)
        var layers = base.layers
        for k in layerNames {
            if let v = r.layers[k.rawValue], v.isFinite { layers[k] = clamp(v, 0, k == .pulse || k == .arp ? 0.35 : 0.6) }
        }
        let melody = instruments.contains(r.melody) ? Instrument(rawValue: r.melody)! : softer(base.orchestra.melody)
        let sparkle = (instruments + ["none"]).contains(r.sparkle) ? r.sparkle : base.orchestra.sparkle
        let arp = instruments.contains(r.arp) ? Instrument(rawValue: r.arp)! : base.orchestra.arp
        let pad = Orchestra.PadSource(rawValue: r.pad) ?? base.orchestra.pad
        let palette = r.palette.count >= 3 && r.palette.prefix(3).allSatisfy(isHex) ? r.palette.prefix(3).map { $0.uppercased() } : base.palette
        let name = text(r.name, 28, "Your soundscape")
        let tagline = text(r.tagline, 60, "Composed from your words")
        let chordSeconds = clamp(finite(r.chordSeconds, base.chordSeconds), 5, 30)
        let id = "ai-" + String(hash("\(name)|\(scaleName)|\(keyIdx)|\(Int(tempo.rounded()))|\(melody.rawValue)"), radix: 36)
        var m = base
        m.id = id
        m.name = name
        m.tagline = tagline
        m.palette = palette
        m.rootMidi = root
        m.scale = scale
        m.progression = progressions[scale.count] ?? progressions[5]!
        m.chordSeconds = chordSeconds
        m.tempo.base = tempo
        m.tempo.min = Swift.max(36, (tempo * 0.85).rounded())
        m.tempo.max = (tempo * 1.15).rounded()
        m.brightness.base = bright; m.brightness.min = clamp01(bright - 0.25); m.brightness.max = clamp01(bright + 0.25)
        m.density.base = dens; m.density.min = clamp01(dens - 0.25); m.density.max = clamp01(dens + 0.25)
        m.layers = layers
        m.orchestra.melody = melody
        m.orchestra.sparkle = sparkle
        m.orchestra.arp = arp
        m.orchestra.pad = pad
        m.tone = nil
        m.orbit = nil
        m.tune = nil
        return ComposedMode(mode: m, realm: realms.contains(r.realm) ? r.realm : "lagoon", base: base.id)
    }

    // MARK: Sketching from words, no model

    private static let smallWords: Set<String> = ["a", "an", "the", "on", "in", "at", "of", "with", "by", "for", "to", "and", "or"]

    private static func add(_ r: inout Recipe, _ k: String, _ v: Double) { r.layers[k] = Swift.max(r.layers[k] ?? 0, v) }

    private static let nudges: [(words: Set<String>, apply: (inout Recipe) -> Void)] = [
        (["japan", "japanese", "kyoto", "tokyo", "zen", "temple", "koto", "shrine", "bamboo"], { r in r.scale = "in sen"; r.melody = "piano"; r.sparkle = "strings"; r.realm = "kelp" }),
        (["space", "stars", "star", "cosmos", "cosmic", "galaxy", "astronaut", "orbit", "nebula", "planet"], { r in r.scale = "lydian"; r.melody = "piano"; r.sparkle = "strings"; r.realm = "abyss"; r.chordSeconds += 6; r.palette = ["#05061A", "#3B2A8C", "#B9A8FF"] }),
        (["dark", "night", "midnight", "noir", "2am", "3am", "lonely", "sad", "melancholy", "blue", "grief"], { r in r.scale = r.scale == "major pentatonic" ? "minor pentatonic" : "dorian"; r.brightness -= 0.15; r.tempo -= 6; r.palette = ["#070B1A", "#26355E", "#7C8DB8"] }),
        (["happy", "sunny", "joy", "bright", "summer", "morning", "sunrise", "cheerful", "hopeful"], { r in r.scale = "major"; r.brightness += 0.15; r.tempo += 8; r.realm = "coral"; r.palette = ["#3A1C05", "#F29E38", "#FFE7A3"] }),
        (["forest", "woods", "birds", "spring", "garden", "meadow", "jungle"], { r in add(&r, "birds", 0.35); add(&r, "stream", 0.2); r.realm = "kelp"; r.melody = "strings" }),
        (["rain", "rainy", "drizzle", "storm", "stormy", "thunder", "monsoon"], { r in add(&r, "rain", 0.4); r.brightness -= 0.05 }),
        (["storm", "stormy", "thunder", "lightning"], { r in add(&r, "thunder", 0.3); add(&r, "wind", 0.2) }),
        (["fire", "fireplace", "cabin", "cozy", "cosy", "hearth", "campfire", "winter", "snow"], { r in add(&r, "fire", 0.35); r.realm = "ember"; r.pad = "strings" }),
        (["snow", "ice", "frozen", "arctic", "glacier", "winter", "cold"], { r in add(&r, "wind", 0.25); r.realm = "drift"; r.sparkle = "strings"; r.palette = ["#06141F", "#3C7A9E", "#D9F3FF"] }),
        (["ocean", "sea", "beach", "waves", "shore", "island", "tide"], { r in add(&r, "waves", 0.4); r.realm = "coral" }),
        (["cafe", "coffee", "jazz", "lofi", "lo", "vinyl", "record", "bookstore", "library"], { r in add(&r, "vinyl", 0.3); r.melody = "piano"; r.scale = "dorian"; add(&r, "pulse", 0.18) }),
        (["dream", "dreamy", "float", "floating", "cloud", "clouds", "ambient", "drift", "ethereal"], { r in r.melody = "strings"; r.chordSeconds += 6; r.density -= 0.1; r.pad = "synth" }),
        (["desert", "egypt", "arabic", "mystic", "mystery", "ancient", "sahara"], { r in r.scale = "phrygian"; r.melody = "strings"; r.realm = "ember" }),
        (["magic", "fairy", "wonder", "whimsical", "enchanted", "mystical"], { r in r.scale = "whole tone"; r.melody = "piano"; r.sparkle = "strings" }),
        (["crickets", "summer", "evening", "porch", "countryside"], { r in add(&r, "crickets", 0.3) }),
        (["focus", "work", "study", "code", "coding", "deep", "write", "writing"], { r in r.density += 0.1; add(&r, "pulse", 0.15) }),
        (["sleep", "tired", "calm", "relax", "unwind", "rest", "bed", "peace", "peaceful"], { r in r.tempo -= 10; r.density -= 0.15; r.brightness -= 0.08 }),
        (["energy", "run", "running", "workout", "gym", "dance", "party", "pump"], { r in r.tempo += 30; add(&r, "pulse", 0.3); add(&r, "arp", 0.25); r.melody = "piano"; r.realm = "lagoon" }),
    ]

    /// A recipe from the words alone. Deterministic, so the same words give the same soundscape.
    public static func sketch(_ words: String) -> Recipe {
        let p = Sessions.parsePrompt(words)
        let baseId = bases.contains(p.modeId) ? p.modeId : "relax"
        let base = Modes.builtIn(baseId)
        let h = hash(words.lowercased().trimmingCharacters(in: .whitespacesAndNewlines))
        var layers: [String: Double] = [:]
        for (k, v) in p.layers { layers[k.rawValue] = v }
        var r = Recipe(
            name: title(words), tagline: "Composed from your words", base: baseId, key: keys[Int(h % 12)],
            scale: scales.first { $0.steps == base.scale }?.name ?? "major pentatonic",
            tempo: base.tempo.base, chordSeconds: base.chordSeconds, brightness: base.brightness.base, density: base.density.base,
            melody: softer(base.orchestra.melody).rawValue, sparkle: base.orchestra.sparkle, arp: base.orchestra.arp.rawValue,
            pad: base.orchestra.pad.rawValue, layers: layers, realm: realms[Int((h >> 4) % UInt32(realms.count))], palette: base.palette)
        var tokens: [String] = []
        var cur = ""
        for u in words.lowercased().unicodeScalars {
            if ("a"..."z").contains(u) || ("0"..."9").contains(u) { cur.unicodeScalars.append(u) } else if !cur.isEmpty { tokens.append(cur); cur = "" }
        }
        if !cur.isEmpty { tokens.append(cur) }
        for n in nudges where tokens.contains(where: { n.words.contains($0) }) { n.apply(&r) }
        return r
    }

    /// "rain on a tin roof in kyoto at 2am" → "Rain on a Tin Roof".
    static func title(_ words: String) -> String {
        let cleaned = String(words.map { $0.isLetter || $0.isNumber || $0 == "'" || $0 == " " ? $0 : " " })
        var w = cleaned.split(whereSeparator: { $0.isWhitespace }).map(String.init).prefix(5).map { $0 }
        while w.count > 1 && smallWords.contains(w[w.count - 1].lowercased()) { w.removeLast() }
        if w.isEmpty { return "Your soundscape" }
        var t = w.enumerated().map { i, x -> String in
            let low = x.lowercased()
            return i > 0 && smallWords.contains(low) ? low : low.prefix(1).uppercased() + low.dropFirst()
        }.joined(separator: " ")
        if t.count > 28 {
            t = String(t.prefix(28))
            if let r = t.range(of: "\\s+\\S*$", options: .regularExpression) { t.removeSubrange(r) }
        }
        return t
    }

    /// What the model is told. The same words go to Chrome's model on the web.
    public static let instructions = """
    You are the composer inside Lull, an app that plays endless generative soundscapes in a living ocean.
    Turn the listener's words into a recipe for a new soundscape. Be evocative and specific: pick the scale, key, instruments,
    pace and textures that make the place or feeling they describe come alive. Name it like a short poem title (2 to 4 words)
    and write a one-line tagline that speaks to them. Keep it gentle enough to live with for an hour.
    Fields: base (closest existing soundscape), key, scale, tempo (bpm 40-140; 50-64 calm, 70-90 focus, 100+ energy),
    chordSeconds (5-30: how long each chord lasts), brightness (0.1 dark to 0.9 bright), density (0.1 sparse to 0.9 busy),
    melody and arp (piano or strings), sparkle (piano, strings or none), pad (strings or synth), layers (0 to 0.6 each; pulse and arp at most 0.35),
    realm (lagoon sunlit reef, coral sea surface, kelp kelp forest, drift ice cave, ember fire vents, abyss glowing deep),
    palette (three hex colours from deep to light).
    """
}
