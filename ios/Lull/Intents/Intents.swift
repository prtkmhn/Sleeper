// Siri, Shortcuts, Spotlight and the Action button: "Start Focus in Lull".
import AppIntents
import LullCore

enum LullModeOption: String, AppEnum {
    case focus, relax, sleep, move, study, recovery, uplift, rain, fireside, ocean, noise

    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Mode"
    static var caseDisplayRepresentations: [LullModeOption: DisplayRepresentation] = [
        .focus: "Focus", .relax: "Relax", .sleep: "Sleep", .move: "Move", .study: "Study",
        .recovery: "Recovery", .uplift: "Uplift", .rain: "Rainy Outside", .fireside: "Fireside",
        .ocean: "Ocean", .noise: "Colored Noise",
    ]
}

struct PlayModeIntent: AudioPlaybackIntent {
    static var title: LocalizedStringResource = "Play a Lull mode"
    static var description = IntentDescription("Starts adaptive sound in the mode you pick.")

    @Parameter(title: "Mode", default: .focus)
    var mode: LullModeOption

    @Parameter(title: "Minutes", description: "Optional timer. Leave empty to play until you stop.")
    var minutes: Int?

    init() {}
    init(mode: LullModeOption) { self.mode = mode }

    @MainActor
    func perform() async throws -> some IntentResult {
        let s = SessionModel.shared
        s.select(Modes.byId(mode.rawValue))
        if let m = minutes, m > 0 { s.setTimer(.minutes(m)) }
        return .result()
    }
}

struct StopIntent: AudioPlaybackIntent {
    static var title: LocalizedStringResource = "Stop Lull"
    @MainActor
    func perform() async throws -> some IntentResult {
        SessionModel.shared.stopAll()
        return .result()
    }
}

struct LullShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: PlayModeIntent(), phrases: [
            "Start \(\.$mode) in \(.applicationName)",
            "Play \(\.$mode) on \(.applicationName)",
            "\(.applicationName) \(\.$mode)",
        ], shortTitle: "Play a mode", systemImageName: "waveform")
        AppShortcut(intent: StopIntent(), phrases: [
            "Stop \(.applicationName)",
        ], shortTitle: "Stop", systemImageName: "stop.fill")
    }
}
