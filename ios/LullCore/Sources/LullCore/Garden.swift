// Deep Garden: where each soundscape lives in the underwater world, which sea animal swims there today,
// and the scene the 3D garden draws. Mirrors web/src/core/garden.ts and reads the same garden.json and stages.json.
import Foundation

public enum Band: String, Codable, CaseIterable, Sendable {
    case shallow, mid, deep, floor

    /// How the band feels, shown as the depth marks at the side of the screen.
    public var feel: String {
        switch self { case .shallow: "Awake"; case .mid: "Steady"; case .deep: "Calm"; case .floor: "Asleep" }
    }
}

public struct GardenMode: Sendable {
    public var band: Band; public var place: Int
    /// Who plays its music, the lead animal first.
    public var animals: [String]
    /// The realm (theme world) the soundscape lives in: lagoon, coral, kelp or abyss.
    public var realm: String
    /// Why it lives in that world.
    public var why: String
}

/// How deep a soundscape lies and where along the reef (shared/garden.json modes).
private struct GardenSpot: Codable { var band: Band; var place: Int }

/// The sixteen sounds and their four worlds (shared/stages.json), as far as the phone needs them.
private struct StageFile: Codable {
    struct World: Codable { var name: String; var stages: [String] }
    struct Player: Codable { var species: String; var role: String }
    struct Look: Codable { var palette: [String] }
    struct Stage: Codable { var world: String; var line: String; var cast: [Player]; var ambience: [String: Double]; var look: Look }
    var worlds: [String: World]
    var stages: [String: Stage]
}

/// One of a world's own songs (shared/garden.json realmSongs): the few choices that give it its sound, and why it lives there.
public struct SongSeed: Codable, Sendable {
    public var name: String; public var why: String; public var base: String; public var key: String; public var scale: String
    public var tempo: Double; public var melody: String
    public var sparkle: String?; public var arp: String?; public var pad: String?
    public var brightness: Double?; public var density: Double?; public var chordSeconds: Double?
    public var layers: [String: Double]?
}

private struct RealmInfo: Codable { var name: String; var music: String?; var deep: String?; var mid: String?; var top: String? }

private struct GardenFile: Codable {
    var bands: [String: Double]
    var bandOrder: [Band]
    var animalNames: [String: String]
    var modes: [String: GardenSpot]
    var realms: [String: RealmInfo]?
    var journey: [Era]?
    var worldMusic: [String: WorldMusic]?
    var realmSongs: [String: [SongSeed]]?
}

/// One era of the Journey of Life: where in the sea it is, what lives there, what the music plays, and what to read.
public struct Era: Codable, Equatable, Sendable {
    public var realm: String
    public var mode: String
    public var depth: Double
    public var species: [String]
    /// Ocean voices heard in this era (animal calls, and "lighthouse" for the foghorn at the end).
    public var voices: [String]
    public var when: String
    public var line: String
}

public struct GardenScene: Codable, Equatable, Sendable {
    public var place: Int
    public var depth: Double
    public var night: Double
    public var glow: Double
    public var tint: [Double]
    public var tintAmt: Double
    public var rain: Double
    public var tempo: Double
    public var species: [String]
    public var seed: Int
    public var realm: String
    /// The sound whose place this is, by its id.
    public var mode: String
}

public enum Garden {
    private static func read<T: Decodable>(_ name: String, _ empty: T) -> T {
        do {
            guard let url = Bundle.module.url(forResource: name, withExtension: "json") else { throw CocoaError(.fileNoSuchFile) }
            return try JSONDecoder().decode(T.self, from: Data(contentsOf: url))
        } catch {
            // Said out loud in every build: a file that stops fitting would otherwise empty the whole sea without a word.
            print("Lull: \(name).json cannot be read: \(error)")
            assertionFailure("\(name).json missing or invalid")
            return empty
        }
    }
    private static let file = read("garden", GardenFile(bands: [:], bandOrder: Band.allCases, animalNames: [:], modes: [:], realms: nil, journey: nil, worldMusic: nil, realmSongs: nil))
    private static let stageFile = read("stages", StageFile(worlds: [:], stages: [:]))

    /// The sixteen sounds, in the order the app shows them, deepest world first.
    public static let sounds: [String] = ["abyss", "kelp", "lagoon", "coral"].flatMap { stageFile.worlds[$0]?.stages ?? [] }

    private static let homes: [String: GardenMode] = {
        var out: [String: GardenMode] = [:]
        for (id, s) in stageFile.stages {
            guard let spot = file.modes[id] else { continue }
            out[id] = GardenMode(band: spot.band, place: spot.place, animals: s.cast.filter { $0.role != "scenery" }.map(\.species), realm: s.world, why: s.line)
        }
        return out
    }()
    private static let focus = homes["focus"] ?? GardenMode(band: .shallow, place: 0, animals: ["manta"], realm: "lagoon", why: "")

    public static var bands: [Band] { file.bandOrder }
    public static func depth(_ b: Band) -> Double { file.bands[b.rawValue] ?? -16 }
    public static func animalName(_ a: String) -> String { file.animalNames[a] ?? a }
    public static func hasAnimalName(_ a: String) -> Bool { file.animalNames[a] != nil }
    public static func mode(_ id: String) -> GardenMode {
        if let g = homes[Modes.replacement(id)] { return g }
        guard let c = Modes.composed(id) else { return focus }
        // A composed soundscape sits at its base mode's depth, in the realm it was composed for, among those who live there.
        var g = homes[Modes.replacement(c.base)] ?? focus
        if file.realms?[c.realm] != nil { g.realm = c.realm }
        if let cast = stageFile.worlds[c.realm]?.stages.first.flatMap({ homes[$0]?.animals }) { g.animals = cast }
        return g
    }
    public static func band(of id: String) -> Band { mode(id).band }
    public static func realm(of id: String) -> String { mode(id).realm }
    public static func realmName(_ realm: String) -> String { stageFile.worlds[realm]?.name ?? file.realms?[realm]?.name ?? realm.capitalized }

    /// The name card shown when you arrive somewhere, e.g. "Kelp Forest · Steady".
    public static func zoneName(_ id: String) -> String { "\(realmName(realm(of: id))) · \(band(of: id).feel)" }

    /// The voice a world gives the music, by realm (shared/garden.json worldMusic).
    public static func worldMusic(for realm: String) -> WorldMusic? {
        guard let key = file.realms?[realm]?.music else { return nil }
        return file.worldMusic?[key]
    }

    /// The four sounds that live in a world, in the order the app shows them.
    public static func modes(inRealm r: String) -> [String] { stageFile.worlds[r]?.stages ?? [] }

    // MARK: each world's songs

    /// A world's song as a recipe: what it doesn't say comes from its base mode, and it wears the world's colours.
    public static func songRecipe(_ realm: String, _ s: SongSeed) -> Recipe {
        let b = Modes.byId(s.base)
        let c = file.realms?[realm]
        let palette = c.flatMap { r in r.deep.flatMap { d in r.mid.flatMap { m in r.top.map { [d, m, $0] } } } } ?? b.palette
        return Recipe(name: s.name, tagline: s.why, base: s.base, key: s.key, scale: s.scale, tempo: s.tempo,
                      chordSeconds: s.chordSeconds ?? b.chordSeconds, brightness: s.brightness ?? b.brightness.base,
                      density: s.density ?? b.density.base, melody: s.melody, sparkle: s.sparkle ?? b.orchestra.sparkle,
                      arp: s.arp ?? b.orchestra.arp.rawValue, pad: s.pad ?? b.orchestra.pad.rawValue,
                      layers: s.layers ?? [:], realm: realm, palette: palette)
    }

    /// The songs, registered once so they play like any other soundscape.
    private static let songIds: [String: [String]] = {
        var out: [String: [String]] = [:]
        for (r, list) in file.realmSongs ?? [:] {
            out[r] = list.map { s in let c = Recipes.toMode(songRecipe(r, s)); Modes.register(c); return c.mode.id }
        }
        return out
    }()

    /// Registers every world's songs; call once at launch, before a saved soundscape is looked up by id.
    public static func registerSongs() { _ = songIds }

    /// Everything that plays in a world: its soundscapes, its own songs, then the ones grown or composed there.
    public static func songs(inRealm r: String) -> [String] {
        let own = modes(inRealm: r) + (songIds[r] ?? [])
        let grown = Modes.allComposed().filter { $0.realm == r && !own.contains($0.mode.id) }.map(\.mode.id)
        return own + grown
    }

    /// Why a soundscape lives where it does.
    public static func why(_ id: String) -> String { homes[Modes.replacement(id)]?.why ?? Modes.byId(id).tagline }

    /// The n-th song grown from a world's own: one song's tune and pace blended with another's voice and textures,
    /// moved up a fifth each time round the list. Pure, so the same n always grows the same song. Mirrors growSong.
    public static func growSong(_ realm: String, _ n: Int) -> Recipe? {
        guard let list = file.realmSongs?[realm], !list.isEmpty else { return nil }
        _ = songIds
        let ia = n % list.count
        var ib = (n * 5 + 3) % list.count
        if ib == ia { ib = (ia + 1) % list.count }
        let a = songRecipe(realm, list[ia]), b = songRecipe(realm, list[ib])
        let key = Recipes.keys[((Recipes.keys.firstIndex(of: a.key) ?? 0) + 7 * (1 + n / list.count)) % 12]
        var layers: [String: Double] = [:]
        for k in Set(a.layers.keys).union(b.layers.keys) { layers[k] = Swift.max(a.layers[k] ?? 0, b.layers[k] ?? 0) * 0.8 }
        var r = a
        r.name = "\(a.name) in \(key)"; r.tagline = "Grown from \(a.name) and \(b.name)"; r.key = key
        r.tempo = ((a.tempo + b.tempo) / 2).rounded(.toNearestOrAwayFromZero)
        r.brightness = (a.brightness + b.brightness) / 2; r.density = (a.density + b.density) / 2
        r.melody = b.melody; r.layers = layers
        return r
    }

    /// The next song a world can grow that isn't playing in it yet.
    public static func nextGrowth(_ realm: String) -> Recipe? {
        for n in 0..<240 {
            guard let r = growSong(realm, n) else { return nil }
            if Modes.composed(Recipes.toMode(r).mode.id) == nil { return r }
        }
        return nil
    }

    /// The four worlds on the ocean map, from the surface down.
    public static let mapRealms = ["coral", "lagoon", "kelp", "abyss"]

    /// Soundscapes in a band, in the app's usual order.
    public static func modes(in b: Band) -> [String] { sounds.filter { homes[$0]?.band == b } }

    public static func dayOfYear(_ d: Date, calendar: Calendar = .current) -> Int {
        (calendar.ordinality(of: .day, in: .year, for: d) ?? 1) - 1
    }

    /// The lead animal of a soundscape. One of the sixteen keeps its lead; a composed one has another lead each day.
    public static func animal(for id: String, on d: Date, calendar: Calendar = .current) -> String {
        animals(for: id, on: d, calendar: calendar).first ?? "manta"
    }

    /// Every kind of animal of a soundscape, today's lead first: each plays its own part of the music.
    public static func animals(for id: String, on d: Date, calendar: Calendar = .current) -> [String] {
        let a = mode(id).animals
        guard !a.isEmpty, homes[Modes.replacement(id)] == nil else { return a }
        let i = dayOfYear(d, calendar: calendar) % a.count
        return Array(a[i...] + a[..<i])
    }

    /// The next soundscape across (+1 / -1) within the same band, wrapping round.
    public static func next(inBand id: String, _ dir: Int) -> String {
        let list = modes(in: band(of: id))
        guard let i = list.firstIndex(of: Modes.replacement(id)), !list.isEmpty else { return id }
        return list[(i + dir + list.count) % list.count]
    }

    /// Rise (-1) or sink (+1) one band; nil at the surface or the floor.
    public static func step(_ id: String, _ dir: Int) -> String? {
        guard let i = bands.firstIndex(of: band(of: id)) else { return nil }
        let j = i + dir
        guard j >= 0, j < bands.count else { return nil }
        return modes(in: bands[j]).first
    }

    public static func rgb(_ hex: String) -> [Double] {
        let n = Int(hex.dropFirst(hex.hasPrefix("#") ? 1 : 0), radix: 16) ?? 0
        return [Double((n >> 16) & 255) / 255, Double((n >> 8) & 255) / 255, Double(n & 255) / 255]
    }

    /// What the 3D garden shows for a soundscape: its depth and place, today's animal, night, rain and the mood colour.
    public static func scene(for id: String, date: Date, daylight: Double, weather: WeatherCondition?, tempoBpm: Double?, playing: Bool,
                             calendar: Calendar = .current) -> GardenScene {
        let own = Modes.replacement(id), g = mode(own), m = Modes.byId(own), stage = stageFile.stages[own]
        let deepness = Double(bands.firstIndex(of: g.band) ?? 0) / Double(max(1, bands.count - 1))
        let wet: Double = weather == .storm ? 1 : weather == .rain ? 0.75 : weather == .snow ? 0.3 : 0
        let rainLayer = stage.map { max($0.ambience["rain"] ?? 0, ($0.ambience["thunder"] ?? 0) * 0.8) } ?? max(m.layers[.rain], m.layers[.thunder] * 0.8)
        let night = min(1, max(0, 1 - daylight) * 0.85 + deepness * 0.25)
        let tempo = tempoBpm.map { min(1.4, max(0.5, $0 / 80)) } ?? 1
        let index = (sounds.firstIndex(of: id) ?? -1) + 1
        return GardenScene(
            place: g.place, depth: depth(g.band), night: night, glow: playing ? 0.6 : 0.25,
            tint: waterTint(rgb(stage?.look.palette.dropFirst().first ?? m.palette[1])), tintAmt: tintAmount(deepness),
            rain: g.band == .floor ? 0 : min(1, max(wet, rainLayer * 0.8)),
            tempo: tempo, species: animals(for: id, on: date, calendar: calendar),
            seed: dayOfYear(date, calendar: calendar) * 31 + index, realm: g.realm, mode: own)
    }

    static func tintAmount(_ deepness: Double) -> Double { 0.1 + 0.12 * deepness }

    // MARK: The Journey of Life

    /// From the first cells at a deep vent up to people on the shore, rising toward the light as time goes on.
    public static var journey: [Era] { file.journey ?? [] }

    /// Which era a journey session is in at progress p (0..1), and how far through that era it is.
    public static func era(at p: Double) -> (index: Int, era: Era, within: Double)? {
        let list = journey
        guard !list.isEmpty else { return nil }
        let x = min(0.999999, max(0, p)) * Double(list.count)
        let i = Int(x.rounded(.down))
        return (i, list[i], x - Double(i))
    }

    /// The band an era's depth sits in, for the depth marks and the ocean's colour.
    public static func band(atDepth d: Double) -> Band { d > -12 ? .shallow : d > -30 ? .mid : d > -60 ? .deep : .floor }

    /// The garden for a moment of the journey. The last era's night turns to dawn as it ends.
    public static func journeyScene(progress p: Double, date: Date, daylight: Double, weather: WeatherCondition?, tempoBpm: Double?,
                                    playing: Bool, calendar: Calendar = .current) -> GardenScene? {
        guard let at = era(at: p) else { return nil }
        let e = at.era, index = at.index
        var s = scene(for: e.mode, date: date, daylight: daylight, weather: weather, tempoBpm: tempoBpm, playing: playing, calendar: calendar)
        let deepness = min(1, max(0, -e.depth / 80))
        let last = index == journey.count - 1
        s.place = index; s.depth = e.depth; s.realm = e.realm; s.species = e.species; s.mode = "journey-\(e.realm)"
        s.night = last ? 0.92 - 0.75 * min(1, at.within * 1.4) : min(1, 0.25 + deepness * 0.7)
        s.rain = 0; s.seed = 7_000 + index * 97; s.tintAmt = 0.05
        return s
    }

    /// The mood colour pulled halfway toward open-water blue, so warm palettes tint the sea without turning it grey.
    public static func waterTint(_ c: [Double]) -> [Double] {
        let w = [0.16, 0.58, 0.9]
        return (0..<3).map { c[$0] * 0.55 + w[$0] * 0.45 }
    }
}
