// Plays LullEngine through AVAudioEngine. The engine renders straight into the
// output buffers on the real-time thread; the UI changes it under a tiny unfair lock.
import AVFoundation
import LullCore
import os

final class UnfairLock: @unchecked Sendable {
    private let p: UnsafeMutablePointer<os_unfair_lock>
    init() {
        p = .allocate(capacity: 1)
        p.initialize(to: os_unfair_lock())
    }
    deinit { p.deinitialize(count: 1); p.deallocate() }
    @inline(__always) func lock() { os_unfair_lock_lock(p) }
    @inline(__always) func unlock() { os_unfair_lock_unlock(p) }
    @inline(__always) func tryLock() -> Bool { os_unfair_lock_trylock(p) }
    @inline(__always) func with<T>(_ body: () -> T) -> T { lock(); defer { unlock() }; return body() }
}

final class AudioPlayer: NSObject, @unchecked Sendable {
    static let shared = AudioPlayer()

    private let avEngine = AVAudioEngine()
    private var source: AVAudioSourceNode?
    private var lull: LullEngine?
    private let lock = UnfairLock()
    private(set) var isRunning = false
    /// Recorded instruments loaded so far; kept so a rebuilt engine gets them back at once.
    private var bank: SampleBank = [:]
    private var bankRequested = false

    /// Called on the main queue when the system pauses us (a call, unplugged headphones)
    /// or lets us resume.
    var onInterruption: ((_ shouldPlay: Bool) -> Void)?

    private override init() {
        super.init()
        let nc = NotificationCenter.default
        nc.addObserver(self, selector: #selector(handleInterruption(_:)),
                       name: AVAudioSession.interruptionNotification, object: nil)
        nc.addObserver(self, selector: #selector(handleRouteChange(_:)),
                       name: AVAudioSession.routeChangeNotification, object: nil)
        nc.addObserver(self, selector: #selector(handleReset(_:)),
                       name: AVAudioSession.mediaServicesWereResetNotification, object: nil)
        // AirPods connecting, a speaker switching sample rate: the engine stops itself and must be started again.
        nc.addObserver(self, selector: #selector(handleConfigChange(_:)),
                       name: .AVAudioEngineConfigurationChange, object: avEngine)
    }

    // MARK: Setup

    func start() throws {
        if isRunning { return }
        let session = AVAudioSession.sharedInstance()
        try session.setCategory(.playback, mode: .default, options: [])
        // ~40 ms buffers: drawn notes still feel instant, and the CPU wakes far less often through a long night.
        try? session.setPreferredIOBufferDuration(0.04)
        try session.setActive(true)
        if source == nil { build(sampleRate: session.sampleRate > 0 ? session.sampleRate : 48_000) }
        avEngine.prepare()
        try avEngine.start()
        isRunning = true
    }

    private func build(sampleRate: Double) {
        let engine = LullEngine(sampleRate: sampleRate, seed: UInt32.random(in: 1...UInt32.max))
        engine.setBank(bank)
        lull = engine
        if !bankRequested {
            bankRequested = true
            SampleBankLoader.load { [weak self] part in
                DispatchQueue.main.async {
                    guard let self else { return }
                    for (k, v) in part { self.bank[k] = v }
                    self.apply { $0.setBank(part) }
                }
            }
        }
        let format = AVAudioFormat(standardFormatWithSampleRate: sampleRate, channels: 2)!
        let lock = self.lock
        let node = AVAudioSourceNode(format: format) { isSilence, _, frameCount, audioBufferList -> OSStatus in
            let abl = UnsafeMutableAudioBufferListPointer(audioBufferList)
            let frames = Int(frameCount)
            guard abl.count >= 1, let l = abl[0].mData?.assumingMemoryBound(to: Float.self) else { return noErr }
            let r = abl.count > 1 ? (abl[1].mData?.assumingMemoryBound(to: Float.self) ?? l) : l
            // Never block the audio thread: if the UI holds the lock this instant, output silence once.
            if lock.tryLock() {
                engine.render(left: l, right: r, frames: frames)
                let silent = engine.isSilent
                lock.unlock()
                isSilence.pointee = ObjCBool(silent)
            } else {
                for i in 0..<frames { l[i] = 0; r[i] = 0 }
            }
            return noErr
        }
        source = node
        avEngine.attach(node)
        avEngine.connect(node, to: avEngine.mainMixerNode, format: format)
        avEngine.mainMixerNode.outputVolume = 1
    }

    func stopEngine() {
        avEngine.pause()
        isRunning = false
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }

    // MARK: Control (main thread)

    func apply(_ body: (LullEngine) -> Void) {
        guard let lull else { return }
        lock.with { body(lull) }
    }

    var telemetry: EngineTelemetry {
        guard let lull else { return EngineTelemetry() }
        return lock.with { lull.telemetry }
    }

    // MARK: System events

    @objc private func handleInterruption(_ n: Notification) {
        guard let info = n.userInfo,
              let raw = info[AVAudioSessionInterruptionTypeKey] as? UInt,
              let type = AVAudioSession.InterruptionType(rawValue: raw) else { return }
        switch type {
        case .began:
            isRunning = false
            DispatchQueue.main.async { self.onInterruption?(false) }
        case .ended:
            let opts = (info[AVAudioSessionInterruptionOptionKey] as? UInt).map(AVAudioSession.InterruptionOptions.init(rawValue:)) ?? []
            if opts.contains(.shouldResume) {
                DispatchQueue.main.async { self.onInterruption?(true) }
            }
        @unknown default: break
        }
    }

    @objc private func handleRouteChange(_ n: Notification) {
        guard let raw = n.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt,
              let reason = AVAudioSession.RouteChangeReason(rawValue: raw) else { return }
        if reason == .oldDeviceUnavailable {
            // Headphones came out: pause rather than blast the room.
            DispatchQueue.main.async { self.onInterruption?(false) }
        }
    }

    @objc private func handleReset(_ n: Notification) {
        // The audio server restarted: rebuild everything from scratch, and keep playing if we were.
        DispatchQueue.main.async {
            let was = self.isRunning
            if let s = self.source { self.avEngine.detach(s) }
            self.source = nil
            self.lull = nil
            self.isRunning = false
            self.onInterruption?(false)
            if was { self.onInterruption?(true) }
        }
    }

    @objc private func handleConfigChange(_ n: Notification) {
        DispatchQueue.main.async {
            guard self.isRunning, !self.avEngine.isRunning else { return }
            self.avEngine.prepare()
            if (try? self.avEngine.start()) == nil {
                self.isRunning = false
                self.onInterruption?(false)
            }
        }
    }

    /// Lets the session model re-send mode and params after a rebuild.
    var hasEngine: Bool { lull != nil }
}
