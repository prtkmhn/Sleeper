// Buttons on the Lock Screen Live Activity and in Control Center. The intents are compiled into the widget
// extension too, but the system runs them in the app, where LullApp sets `handle`.
import AppIntents
import Foundation

public enum LullRemote {
    /// "toggle", "next", "stop" or "sleep". Set by the app at launch.
    @MainActor public static var handle: ((String) async -> Void)?
}

public struct LullToggleIntent: LiveActivityIntent {
    public static var title: LocalizedStringResource = "Play or pause Lull"
    public static var description = IntentDescription("Pauses Lull, or plays it again.")
    public init() {}
    @MainActor public func perform() async throws -> some IntentResult {
        await LullRemote.handle?("toggle")
        return .result()
    }
}

public struct LullNextIntent: LiveActivityIntent {
    public static var title: LocalizedStringResource = "Next song in Lull"
    public static var description = IntentDescription("Plays the next of the sixteen songs.")
    public init() {}
    @MainActor public func perform() async throws -> some IntentResult {
        await LullRemote.handle?("next")
        return .result()
    }
}

public struct LullStopIntent: LiveActivityIntent {
    public static var title: LocalizedStringResource = "Stop Lull"
    public init() {}
    @MainActor public func perform() async throws -> some IntentResult {
        await LullRemote.handle?("stop")
        return .result()
    }
}

/// Bedtime in one tap: Sleep, fading out after 90 minutes.
public struct LullSleepIntent: LiveActivityIntent {
    public static var title: LocalizedStringResource = "Sleep with Lull"
    public static var description = IntentDescription("Plays Sleep and fades out after 90 minutes.")
    public init() {}
    @MainActor public func perform() async throws -> some IntentResult {
        await LullRemote.handle?("sleep")
        return .result()
    }
}
