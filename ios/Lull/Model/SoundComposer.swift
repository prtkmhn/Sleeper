// Words in, a new soundscape out. On iPhones with Apple Intelligence (iOS 26), Apple's on-device Foundation Model
// writes the recipe: private, free and offline. Everywhere else the words are sketched into a recipe on the spot.
// Either way Recipes.toMode keeps every value safe, and composed soundscapes are kept so they come back next time.
import Foundation
import LullCore
#if canImport(FoundationModels)
import FoundationModels
#endif

enum SoundComposer {
    private static let key = "lull.composed"
    private static let keep = 48

    /// Composed soundscapes come back with the app, before anything asks for them by id.
    static func restore() {
        for r in saved() { Modes.register(Recipes.toMode(r)) }
    }

    /// True when Apple's on-device model is ready on this iPhone.
    static var modelReady: Bool {
        #if canImport(FoundationModels)
        if #available(iOS 26.0, *) {
            if case .available = SystemLanguageModel.default.availability { return true }
        }
        #endif
        return false
    }

    static func compose(_ words: String) async -> (ComposedMode, byModel: Bool) {
        let sketch = Recipes.sketch(words)
        var recipe = sketch
        var byModel = false
        #if canImport(FoundationModels)
        if #available(iOS 26.0, *), modelReady, let g = await askModel(words) {
            recipe = g.merged(over: sketch)
            byModel = true
        }
        #endif
        return (keepRecipe(recipe), byModel)
    }

    /// A new song grown from a world's own (registered and kept), or nil if the world has none to grow from.
    static func grow(inRealm realm: String) -> ComposedMode? {
        Garden.nextGrowth(realm).map(keepRecipe)
    }

    private static func keepRecipe(_ recipe: Recipe) -> ComposedMode {
        let c = Recipes.toMode(recipe)
        Modes.register(c)
        var list = saved().filter { Recipes.toMode($0).mode.id != c.mode.id }
        list.insert(recipe, at: 0)
        if let data = try? JSONEncoder().encode(Array(list.prefix(keep))) { UserDefaults.standard.set(data, forKey: key) }
        return c
    }

    private static func saved() -> [Recipe] {
        guard let data = UserDefaults.standard.data(forKey: key) else { return [] }
        return (try? JSONDecoder().decode([Recipe].self, from: data)) ?? []
    }

    #if canImport(FoundationModels)
    @available(iOS 26.0, *)
    private static func askModel(_ words: String) async -> GeneratedRecipe? {
        do {
            let session = LanguageModelSession(instructions: Recipes.instructions)
            let response = try await session.respond(to: words, generating: GeneratedRecipe.self)
            return response.content
        } catch {
            return nil
        }
    }
    #endif
}

#if canImport(FoundationModels)
@available(iOS 26.0, *)
@Generable
struct GeneratedLayers {
    @Guide(description: "Soft rhythmic pulse, 0 to 0.35") var pulse: Double
    @Guide(description: "Arpeggio, 0 to 0.35") var arp: Double
    @Guide(description: "Coloured noise bed, 0 to 0.6") var noise: Double
    @Guide(description: "Rain, 0 to 0.6") var rain: Double
    @Guide(description: "Wind, 0 to 0.6") var wind: Double
    @Guide(description: "Ocean waves, 0 to 0.6") var waves: Double
    @Guide(description: "Crackling fire, 0 to 0.6") var fire: Double
    @Guide(description: "Vinyl crackle, 0 to 0.6") var vinyl: Double
    @Guide(description: "Birdsong, 0 to 0.6") var birds: Double
    @Guide(description: "A stream, 0 to 0.6") var stream: Double
    @Guide(description: "Distant thunder, 0 to 0.6") var thunder: Double
    @Guide(description: "Crickets, 0 to 0.6") var crickets: Double
}

@available(iOS 26.0, *)
@Generable
struct GeneratedRecipe {
    @Guide(description: "A short poetic title, 2 to 4 words") var name: String
    @Guide(description: "One line that speaks to the listener") var tagline: String
    @Guide(description: "Closest existing soundscape: focus, relax, sleep, move, study, recovery, uplift, rain, fireside, ocean, hibernation, nature, wake or asmr")
    var base: String
    @Guide(description: "Musical key: C, C#, D, D#, E, F, F#, G, G#, A, A# or B") var key: String
    @Guide(description: "Scale: major pentatonic, minor pentatonic, major, minor, dorian, lydian, mixolydian, phrygian, in sen, hirajoshi or whole tone")
    var scale: String
    @Guide(description: "Beats per minute, 40 to 140") var tempo: Double
    @Guide(description: "Seconds each chord lasts, 5 to 30") var chordSeconds: Double
    @Guide(description: "0.1 dark to 0.9 bright") var brightness: Double
    @Guide(description: "0.1 sparse to 0.9 busy") var density: Double
    @Guide(description: "Lead instrument: piano, harp, glock, flute, marimba, bells, pizz or strings") var melody: String
    @Guide(description: "Occasional high answer: piano, harp, glock, flute, marimba, bells, pizz, strings or none") var sparkle: String
    @Guide(description: "Arpeggio instrument: piano, harp, glock, flute, marimba, bells, pizz or strings") var arp: String
    @Guide(description: "Pad: strings or synth") var pad: String
    var layers: GeneratedLayers
    @Guide(description: "Where in the sea: lagoon, coral, kelp, drift, ember or abyss") var realm: String
    @Guide(description: "Three hex colours like #0B1B3A, from deep to light") var palette: [String]

    func merged(over s: Recipe) -> Recipe {
        var r = s
        r.name = name; r.tagline = tagline; r.base = base.lowercased(); r.key = key.uppercased(); r.scale = scale.lowercased()
        r.tempo = tempo; r.chordSeconds = chordSeconds; r.brightness = brightness; r.density = density
        r.melody = melody.lowercased(); r.sparkle = sparkle.lowercased(); r.arp = arp.lowercased(); r.pad = pad.lowercased()
        r.realm = realm.lowercased(); r.palette = palette
        let l = layers
        let pairs: [(String, Double)] = [("pulse", l.pulse), ("arp", l.arp), ("noise", l.noise), ("rain", l.rain), ("wind", l.wind),
                                         ("waves", l.waves), ("fire", l.fire), ("vinyl", l.vinyl), ("birds", l.birds),
                                         ("stream", l.stream), ("thunder", l.thunder), ("crickets", l.crickets)]
        for (k, v) in pairs { r.layers[k] = v }
        return r
    }
}
#endif
