// Siri, Shortcuts, Spotlight and the Action button: "Start Focus in Lull".
import AppIntents
import LullCore

enum LullModeOption: String, AppEnum {
    case sleep, lullaby, hibernation, odyssey, study, relax, rain, nature
    case focus, deeperfocus, uplift, recovery, move, wake, ocean, skipping
    case ice, fire       // the two places far out in the ocean

    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Mode"
    static var caseDisplayRepresentations: [LullModeOption: DisplayRepresentation] = [
        .sleep: "Sleep", .lullaby: "Lullaby", .hibernation: "Hibernation", .odyssey: "8D Odyssey",
        .study: "Study", .relax: "Relax", .rain: "Rainy Outside", .nature: "Nature Elements",
        .focus: "Focus", .deeperfocus: "Deeper Focus", .uplift: "Uplift", .recovery: "Recovery",
        .move: "Move", .wake: "Wake Up", .ocean: "Ocean", .skipping: "Skipping Stones",
        .ice: "Ice Cave", .fire: "Fire Vents",
    ]
}

enum LullSessionOption: String, AppEnum {
    case deepwork, focustimer, quicktask, read, create, chores, gamma40
    case powernap, wakeup, babysleep, meditate, selfcare, anxiety, tinnitus, brainmassage, asmr, journey

    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Session"
    static var caseDisplayRepresentations: [LullSessionOption: DisplayRepresentation] = [
        .deepwork: "Deep Work", .focustimer: "Focus Timer", .quicktask: "Quick Task", .read: "Read", .create: "Create",
        .chores: "Chores", .gamma40: "Steady Focus", .powernap: "Power Nap", .wakeup: "Wake Up", .babysleep: "Baby Sleep",
        .meditate: "Meditate", .selfcare: "Self Care", .anxiety: "Anxiety Relief", .tinnitus: "Ocean Swell",
        .brainmassage: "Brain Massage", .asmr: "Kelp Canopy", .journey: "Journey of Life",
    ]
}

struct StartSessionIntent: AudioPlaybackIntent {
    static var title: LocalizedStringResource = "Start a Lull session"
    static var description = IntentDescription("Starts a timed session that eases in, holds, then eases out.")

    @Parameter(title: "Session", default: .deepwork)
    var session: LullSessionOption

    @Parameter(title: "Minutes", description: "Optional. Leave empty for the session's usual length.")
    var minutes: Int?

    init() {}

    @MainActor
    func perform() async throws -> some IntentResult {
        await LullWeb.shared.start("session", session.rawValue, minutes ?? 0)
        return .result()
    }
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
        await LullWeb.shared.start("play", mode.rawValue, minutes ?? 0)
        return .result()
    }
}

struct StopIntent: AudioPlaybackIntent {
    static var title: LocalizedStringResource = "Stop Lull"
    @MainActor
    func perform() async throws -> some IntentResult {
        LullWeb.shared.ask("stop")
        return .result()
    }
}

/// "Rain while I read for 45 minutes": Lull picks the sound, the layers and the length that fit the words.
struct ComposeSoundscapeIntent: AudioPlaybackIntent {
    static var title: LocalizedStringResource = "Compose a soundscape"
    static var description = IntentDescription("Say what you want to do or how you feel. Lull picks the sound that fits, on your iPhone, and plays it.")

    @Parameter(title: "Description", requestValueDialog: "What should it sound like?")
    var words: String

    init() {}

    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        await LullWeb.shared.start("say", words)
        return .result(dialog: "Playing it now.")
    }
}

/// A Focus filter: pick what Lull plays when a Focus turns on (Sleep Focus → Sleep, fading out after 90 minutes).
struct LullFocusFilter: SetFocusFilterIntent {
    static var title: LocalizedStringResource = "Set Lull's sound"
    static var description: IntentDescription? = IntentDescription("Lull switches to this sound when the Focus turns on.")

    @Parameter(title: "Sound", default: .sleep)
    var mode: LullModeOption

    @Parameter(title: "Start playing", default: true)
    var autoplay: Bool

    var displayRepresentation: DisplayRepresentation {
        DisplayRepresentation(title: "\(autoplay ? "Play" : "Switch to") \(LullModeOption.caseDisplayRepresentations[mode]?.title ?? "Sleep")")
    }

    @MainActor
    func perform() async throws -> some IntentResult {
        let bedtime = mode == .sleep || mode == .hibernation || mode == .lullaby
        if autoplay { await LullWeb.shared.start("play", mode.rawValue, bedtime ? 90 : 0) }
        else { LullWeb.shared.ask("pick", mode.rawValue) }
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
        AppShortcut(intent: StartSessionIntent(), phrases: [
            "Start \(\.$session) session in \(.applicationName)",
            "\(.applicationName) \(\.$session) session",
        ], shortTitle: "Start a session", systemImageName: "timer")
        AppShortcut(intent: ComposeSoundscapeIntent(), phrases: [
            "Compose a soundscape in \(.applicationName)",
            "\(.applicationName) compose something",
        ], shortTitle: "Compose", systemImageName: "sparkles")
        AppShortcut(intent: LullSleepIntent(), phrases: [
            "Sleep with \(.applicationName)",
            "\(.applicationName) help me sleep",
        ], shortTitle: "Sleep", systemImageName: "moon.zzz")
        AppShortcut(intent: StopIntent(), phrases: [
            "Stop \(.applicationName)",
        ], shortTitle: "Stop", systemImageName: "stop.fill")
    }
}
