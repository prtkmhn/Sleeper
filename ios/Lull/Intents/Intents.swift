// Siri, Shortcuts, Spotlight and the Action button: "Start Focus in Lull".
import AppIntents
import LullCore

enum LullModeOption: String, AppEnum {
    case focus, relax, sleep, move, study, recovery, uplift, rain, fireside, ocean, noise
    case hibernation, nature, solfeggio, odyssey, orbit, winddown, lullaby, deeperfocus, tinnitus, binaural, wake, asmr

    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Mode"
    static var caseDisplayRepresentations: [LullModeOption: DisplayRepresentation] = [
        .focus: "Focus", .relax: "Relax", .sleep: "Sleep", .move: "Move", .study: "Study",
        .recovery: "Recovery", .uplift: "Uplift", .rain: "Rainy Outside", .fireside: "Fireside",
        .ocean: "Ocean", .noise: "Colored Noise",
        .hibernation: "Hibernation", .nature: "Nature Elements", .solfeggio: "Solfeggio", .odyssey: "8D Odyssey",
        .orbit: "Spatial Orbit", .winddown: "Wind Down", .lullaby: "Lullaby", .deeperfocus: "Deeper Focus",
        .tinnitus: "Tinnitus Relief", .binaural: "40 Hz Binaural", .wake: "Wake Up", .asmr: "ASMR",
    ]
}

enum LullSessionOption: String, AppEnum {
    case deepwork, focustimer, quicktask, read, create, chores, gamma40
    case powernap, wakeup, babysleep, meditate, selfcare, anxiety, tinnitus, brainmassage, asmr

    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Session"
    static var caseDisplayRepresentations: [LullSessionOption: DisplayRepresentation] = [
        .deepwork: "Deep Work", .focustimer: "Focus Timer", .quicktask: "Quick Task", .read: "Read", .create: "Create",
        .chores: "Chores", .gamma40: "40 Hz Focus", .powernap: "Power Nap", .wakeup: "Wake Up", .babysleep: "Baby Sleep",
        .meditate: "Meditate", .selfcare: "Self-Care", .anxiety: "Ease Anxiety", .tinnitus: "Tinnitus Relief",
        .brainmassage: "Brain Massage", .asmr: "ASMR",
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
        SessionModel.shared.startSession(session.rawValue, minutes: minutes)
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

/// "Compose rain on a tin roof with a slow cello": the on-device model writes a new soundscape and it plays.
struct ComposeSoundscapeIntent: AudioPlaybackIntent {
    static var title: LocalizedStringResource = "Compose a soundscape"
    static var description = IntentDescription("Describe a place, a mood or a memory. Lull composes a new soundscape from it, on your iPhone, and plays it.")

    @Parameter(title: "Description", requestValueDialog: "What should it sound like?")
    var words: String

    init() {}

    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let (c, _) = await SoundComposer.compose(words)
        SessionModel.shared.select(c.mode)
        return .result(dialog: "Playing \(c.mode.name).")
    }
}

/// A Focus filter: pick what Lull plays when a Focus turns on (Sleep Focus → Sleep until you're asleep).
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
        let s = SessionModel.shared
        let m = Modes.byId(mode.rawValue)
        if autoplay || s.playing {
            s.select(m)
            if mode == .sleep || mode == .hibernation || mode == .lullaby { s.setTimer(.untilAsleep) }
        } else {
            Store.shared.lastMode = m.id
        }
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
