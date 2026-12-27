// What the iPhone does for the page in the night and no browser can: it listens for snoring, follows how the head turns
// in AirPods, asks Health how long you slept, and keeps the screen on while you swim.
// The page's half is web/src/night/bridge.ts. LullWeb passes the messages on.
import AVFoundation
import UIKit

@MainActor
final class LullNight {
    /// The page reads this before it starts, so it offers only what this iPhone can do. The songs lie in the app.
    static var can: String {
        "globalThis.lullCan = { snore: true, awake: true, inside: true, "
            + "head: \(HeadTracker.available), health: \(HeartSource.available) };"
    }

    private let heart = HeartSource()
    private let head = HeadTracker(turn: StereoTurn())
    private var mic: NightMic?
    private var wantsMic = false
    private var told: Float = 0
    private var toldAt = Date.distantPast

    /// The microphone is open, so the sound of the app has to leave room for it.
    var listening: Bool { mic != nil }

    init() {
        head.onTurn = { [weak self] angle in self?.turned(angle) }
        // Headphones that come or go change the microphone's format, and its engine stops.
        NotificationCenter.default.addObserver(forName: .AVAudioEngineConfigurationChange, object: nil, queue: .main) { _ in
            Task { @MainActor in LullWeb.shared.listenAgain() }
        }
    }

    // MARK: Snoring

    /// "on"; "no" when you said no to the microphone; "later" when iOS does not open it now, as behind the lock screen.
    func listen(_ on: Bool) async -> String {
        wantsMic = on
        guard on else {
            closeMic()
            return "off"
        }
        guard await NightListener.requestMic() else { return "no" }
        guard wantsMic else { return "off" }
        return openMic() ? "on" : "later"
    }

    /// After a call, an alarm or other headphones. False: it could not be opened again, and the page is told.
    func reopen() -> Bool {
        guard let mic, !mic.running else { return true }
        return openMic()
    }

    private func openMic() -> Bool {
        closeMic()
        LullNight.makeRoom()
        let fresh = NightMic { kind in Task { @MainActor in LullWeb.shared.ask("heard", kind) } }
        guard fresh.start() else { return false }
        mic = fresh
        return true
    }

    private func closeMic() {
        mic?.stop()
        mic = nil
    }

    /// Music and microphone at once: AirPods stay in high quality, the speaker stays loud, and the page's sound goes on.
    static func makeRoom() {
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.playAndRecord, mode: .default, options: [.mixWithOthers, .allowBluetoothA2DP, .defaultToSpeaker])
        try? session.setActive(true)
    }

    // MARK: The head

    func follow(_ on: Bool) -> Bool {
        guard on else {
            head.stop()
            return false
        }
        guard HeadTracker.available else { return false }
        told = 0
        head.start()
        return true
    }

    /// A dozen times a second is enough: the page glides between two angles.
    private func turned(_ angle: Float) {
        let now = Date()
        guard abs(angle - told) > 0.008, now.timeIntervalSince(toldAt) > 0.08 else { return }
        told = angle
        toldAt = now
        LullWeb.shared.ask("head", Double(angle))
    }

    // MARK: The morning and the screen

    /// Last night from Health, in minutes. It asks for permission only when a finger asked for it.
    func lastNight(ask: Bool) async -> [String: Any]? {
        if ask {
            guard await heart.requestAccess() else { return nil }
        }
        guard let night = await heart.lastNight(), night.asleep > 0 else { return nil }
        return ["asleep": night.asleep.rounded(), "deep": night.deep.rounded(), "rem": night.rem.rounded()]
    }

    func holdScreen(_ on: Bool) { UIApplication.shared.isIdleTimerDisabled = on }

    /// The page is gone: nothing listens, nothing follows, and the screen may go dark.
    func rest() {
        wantsMic = false
        closeMic()
        head.stop()
        holdScreen(false)
    }
}

/// The microphone while the page plays. Every piece of sound goes to Apple's own classifier on the phone and is forgotten.
/// It belongs to no actor: the sound arrives on a thread of its own.
final class NightMic: @unchecked Sendable {
    private let engine = AVAudioEngine()
    private let listener = NightListener()

    var running: Bool { engine.isRunning }

    /// `heard`: "snoring" or "cough", on the main queue.
    init(heard: @escaping (String) -> Void) { listener.onSound = heard }

    func start() -> Bool {
        let input = engine.inputNode
        let format = input.outputFormat(forBus: 0)
        guard format.sampleRate > 0, format.channelCount > 0, listener.start(format: format) else { return false }
        input.installTap(onBus: 0, bufferSize: 8192, format: format) { [listener] buffer, when in
            listener.analyze(buffer, at: when.sampleTime)
        }
        engine.prepare()
        do { try engine.start() } catch {
            stop()
            return false
        }
        return true
    }

    func stop() {
        engine.inputNode.removeTap(onBus: 0)
        engine.stop()
        listener.stop()
    }
}
