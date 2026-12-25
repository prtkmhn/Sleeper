import Foundation

private struct ModesFile: Codable { var version: Int; var noiseColors: [NoiseColor]; var modes: [ModeSpec] }

public enum Modes {
    /// Loaded from the same modes.json the web app uses (copied from shared/).
    public static let all: [ModeSpec] = {
        guard let url = Bundle.module.url(forResource: "modes", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let file = try? JSONDecoder().decode(ModesFile.self, from: data) else {
            assertionFailure("modes.json missing or invalid")
            return []
        }
        return file.modes
    }()

    public static func byId(_ id: String) -> ModeSpec { composed(id)?.mode ?? builtIn(id) }
    /// Only the modes that ship with the app (composed ones grow from these).
    public static func builtIn(_ id: String) -> ModeSpec { all.first { $0.id == id } ?? all[0] }

    /// Eight older sounds were folded into the sixteen that are shown now. Saved or asked for, they lead to their successor.
    /// Mirrors replacementModeId in web/src/core/modes.ts.
    public static func replacement(_ id: String) -> String { successors[id] ?? id }
    private static let successors = ["binaural": "deeperfocus", "noise": "rain", "asmr": "relax", "winddown": "lullaby",
                                     "fireside": "rain", "solfeggio": "recovery", "tinnitus": "ocean", "orbit": "odyssey"]

    /// Soundscapes composed from words (see Recipe.swift), added at run time.
    public static func register(_ c: ComposedMode) { registry.set(c) }
    public static func composed(_ id: String) -> ComposedMode? { registry.get(id) }
    /// Every composed soundscape, oldest first.
    public static func allComposed() -> [ComposedMode] { registry.all() }
    private static let registry = ComposedRegistry()
}

/// Thread-safe store of composed modes: the audio thread and the UI both look modes up.
private final class ComposedRegistry: @unchecked Sendable {
    private var map: [String: ComposedMode] = [:]
    private var order: [String] = []
    private let lock = NSLock()
    func set(_ c: ComposedMode) {
        lock.lock(); defer { lock.unlock() }
        if map[c.mode.id] == nil { order.append(c.mode.id) }
        map[c.mode.id] = c
    }
    func all() -> [ComposedMode] { lock.lock(); defer { lock.unlock() }; return order.compactMap { map[$0] } }
    func get(_ id: String) -> ComposedMode? { lock.lock(); defer { lock.unlock() }; return map[id] }
}
