// Lull on Apple Watch: the same sound engine, made on the watch and played to your
// Bluetooth headphones. Runs on its own, with no iPhone needed.
import AVFoundation
import LullCore
import os
import SwiftUI

@main
struct LullWatchApp: App {
    @StateObject private var player = WatchPlayer()
    var body: some Scene {
        WindowGroup { WatchHome().environmentObject(player) }
    }
}

/// Never blocks the audio thread: the renderer only ever tries the lock.
final class WatchLock: @unchecked Sendable {
    private let p: UnsafeMutablePointer<os_unfair_lock>
    init() { p = .allocate(capacity: 1); p.initialize(to: os_unfair_lock()) }
    deinit { p.deinitialize(count: 1); p.deallocate() }
    func lock() { os_unfair_lock_lock(p) }
    func unlock() { os_unfair_lock_unlock(p) }
    func tryLock() -> Bool { os_unfair_lock_trylock(p) }
}

@MainActor
final class WatchPlayer: ObservableObject {
    @Published private(set) var mode: ModeSpec = Modes.byId("relax")
    @Published private(set) var spec: SessionSpec?
    @Published private(set) var playing = false
    @Published private(set) var endsAt: Date?
    @Published var error: String?
    @Published private(set) var heartRate: Double?
    @Published private(set) var breathing = false
    @Published private(set) var inhaling = false

    private let heart = WorkoutHeart()
    private let pacer = BreathPacer()

    private let av = AVAudioEngine()
    private var engine: LullEngine?
    private let lock = WatchLock()
    private var began = Date()
    private var total: Double = 0
    private var timer: Timer?

    private func withEngine(_ body: (LullEngine) -> Void) {
        guard let e = engine else { return }
        lock.lock(); body(e); lock.unlock()
    }

    private func params() -> SoundParams {
        var m = mode
        var shape: SessionShape?
        if let s = spec, total > 0 {
            let sh = Sessions.shape(s, elapsed: Date().timeIntervalSince(began), total: total)
            shape = sh
            if let out = s.outroMode, sh.phase == .outro || sh.phase == .done { m = Modes.byId(out) }
        }
        let hour = Double(Calendar.current.component(.hour, from: Date())) + Double(Calendar.current.component(.minute, from: Date())) / 60
        let mins = playing ? Date().timeIntervalSince(began) / 60 : nil
        var p = Context.soundParams(m, ContextInputs(hour: hour, heartRate: heartRate, restingHeartRate: heart.resting, sessionMinutes: mins))
        if let sh = shape { p = Sessions.apply(p, sh) }
        return p
    }

    private var engineMode = ""

    private func build() {
        let sr = 44_100.0
        let e = LullEngine(sampleRate: sr, seed: UInt32.random(in: 1...UInt32.max))
        engine = e
        let format = AVAudioFormat(standardFormatWithSampleRate: sr, channels: 2)!
        let lock = self.lock
        let node = AVAudioSourceNode(format: format) { isSilence, _, frameCount, abl -> OSStatus in
            let list = UnsafeMutableAudioBufferListPointer(abl)
            let n = Int(frameCount)
            guard list.count >= 1, let l = list[0].mData?.assumingMemoryBound(to: Float.self) else { return noErr }
            let r = list.count > 1 ? (list[1].mData?.assumingMemoryBound(to: Float.self) ?? l) : l
            if lock.tryLock() {
                e.render(left: l, right: r, frames: n)
                isSilence.pointee = ObjCBool(e.isSilent)
                lock.unlock()
            } else {
                for i in 0..<n { l[i] = 0; r[i] = 0 }
            }
            return noErr
        }
        av.attach(node)
        av.connect(node, to: av.mainMixerNode, format: format)
    }

    func play(mode m: ModeSpec) {
        spec = nil
        total = 0
        endsAt = nil
        mode = m
        began = Date()
        start()
    }

    func play(session s: SessionSpec) {
        spec = s
        mode = Modes.byId(s.mode)
        began = Date()
        total = s.intervals == true ? 0 : s.defaultMinutes * 60
        endsAt = total > 0 ? began.addingTimeInterval(total) : nil
        start()
    }

    /// The watch speaker can't play long audio, so the system asks for headphones first.
    private func start() {
        let session = AVAudioSession.sharedInstance()
        do {
            try session.setCategory(.playback, mode: .default, policy: .longFormAudio, options: [])
        } catch {
            self.error = "Couldn't set up audio."
            return
        }
        session.activate(options: []) { ok, _ in
            Task { @MainActor in
                guard ok else { self.error = "Connect Bluetooth headphones to play."; return }
                self.startEngine()
            }
        }
    }

    private func startEngine() {
        if engine == nil { build() }
        do {
            if !av.isRunning { try av.start() }
        } catch {
            self.error = "Couldn't start audio."
            return
        }
        let m = mode, p = params()
        engineMode = m.id
        withEngine { $0.setMode(m, p); $0.setVolume(0.8); $0.play() }
        playing = true
        if !heart.running {
            Task { await heart.start { [weak self] v in self?.heartRate = v } }
        }
        timer?.invalidate()
        timer = Timer.scheduledTimer(withTimeInterval: 5, repeats: true) { [weak self] _ in
            Task { @MainActor in self?.tick() }
        }
    }

    private func tick() {
        guard playing else { return }
        if let end = endsAt, Date() >= end { stop(); return }
        let p = params()
        let m = spec.flatMap { s -> ModeSpec? in
            guard let out = s.outroMode, total > 0 else { return nil }
            let ph = Sessions.shape(s, elapsed: Date().timeIntervalSince(began), total: total).phase
            return ph == .outro || ph == .done ? Modes.byId(out) : nil
        } ?? mode
        if m.id != engineMode {
            engineMode = m.id
            withEngine { $0.setMode(m, p) }
        } else {
            withEngine { $0.setParams(p) }
        }
    }

    func stop() {
        if spec?.endChime ?? true { withEngine { $0.chime() } }
        withEngine { $0.pause() }
        playing = false
        heart.stop()
        heartRate = nil
        setBreathing(false)
        timer?.invalidate()
        timer = nil
        endsAt = nil
        spec = nil
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 2_000_000_000)
            if !self.playing {
                self.av.pause()
                try? AVAudioSession.sharedInstance().setActive(false)
            }
        }
    }

    var title: String { spec?.name ?? mode.name }

    /// Haptic breathing: a tap up to breathe in, a tap down to breathe out.
    func setBreathing(_ on: Bool) {
        breathing = on
        if on {
            pacer.onPhase = { [weak self] i in self?.inhaling = i }
            pacer.start { [weak self] in self?.heartRate }
        } else {
            pacer.stop()
        }
    }
}

struct WatchHome: View {
    @EnvironmentObject var player: WatchPlayer

    var body: some View {
        NavigationStack {
            List {
                if player.playing {
                    Section {
                        VStack(alignment: .leading, spacing: 4) {
                            Text(player.title).font(.headline)
                            if let end = player.endsAt {
                                Text(end, style: .timer).font(.caption).monospacedDigit().foregroundStyle(.secondary)
                            }
                        }
                        if let hr = player.heartRate {
                            Label("\(Int(hr)) bpm", systemImage: "heart.fill").font(.caption).foregroundStyle(.pink)
                        }
                        Toggle(isOn: Binding(get: { player.breathing }, set: { player.setBreathing($0) })) {
                            Text(player.breathing ? (player.inhaling ? "Breathe in" : "Breathe out") : "Breathing taps")
                                .animation(.easeInOut, value: player.inhaling)
                        }
                        .accessibilityHint("Taps your wrist to pace slow breathing")
                        Button(role: .destructive) { player.stop() } label: { Label("Stop", systemImage: "stop.fill") }
                    }
                }
                Section("Sessions") {
                    ForEach(Sessions.all) { s in
                        Button { player.play(session: s) } label: {
                            VStack(alignment: .leading) {
                                Text(s.name)
                                Text(s.intervals == true ? "Intervals" : "\(Int(s.defaultMinutes)) min").font(.caption2).foregroundStyle(.secondary)
                            }
                        }
                    }
                }
                Section("Soundscapes") {
                    ForEach(Modes.all) { m in
                        Button { player.play(mode: m) } label: {
                            HStack {
                                Circle().fill(Color(watchHex: m.palette.first ?? "#444444")).frame(width: 10, height: 10)
                                Text(m.name)
                            }
                        }
                    }
                }
                if let e = player.error {
                    Text(e).font(.caption).foregroundStyle(.orange)
                }
            }
            .navigationTitle("Lull")
        }
    }
}

extension Color {
    init(watchHex hex: String) {
        let s = hex.trimmingCharacters(in: CharacterSet(charactersIn: "#"))
        let v = UInt64(s, radix: 16) ?? 0x444444
        self.init(red: Double((v >> 16) & 0xFF) / 255, green: Double((v >> 8) & 0xFF) / 255, blue: Double(v & 0xFF) / 255)
    }
}
