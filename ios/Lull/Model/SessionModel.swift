// The live session: what's playing, the timer, and every input that shapes the sound.
import ActivityKit
import Combine
import Foundation
import LullCore
import MediaPlayer
import SwiftUI
import UIKit

enum TimerChoice: Equatable {
    case none
    case minutes(Int)
    case intervals(work: Int, rest: Int)
    /// Plays until you fall asleep (heart settles near resting, or the phone sits locked), at most 90 minutes.
    case untilAsleep
}

@MainActor
final class SessionModel: ObservableObject {
    static let shared = SessionModel()

    @Published private(set) var mode: ModeSpec
    @Published private(set) var playing = false
    @Published private(set) var params: SoundParams
    @Published private(set) var timer: TimerChoice = .none
    @Published private(set) var endsAt: Date?
    @Published private(set) var onBreak = false
    @Published private(set) var fadingOut = false

    @Published private(set) var place: Place?
    @Published private(set) var sun: (sunrise: Double, sunset: Double)?
    @Published private(set) var weather: WeatherNow?
    @Published private(set) var heartRate: Double?
    @Published private(set) var cadence: Double?
    @Published private(set) var telemetry = EngineTelemetry()
    @Published var lastError: String?

    // A timed session (Endel's scenarios) or a "describe it" prompt.
    @Published private(set) var sessionSpec: SessionSpec?
    @Published private(set) var sessionShape: SessionShape?
    @Published private(set) var label: String?
    private var sessionBegan: Date?
    private var sessionTotal: Double = 0
    private var layerAdds: [LayerName: Double] = [:]
    private var engineModeId = ""
    private var ocean = OceanParams(amount: 0, depth: 0, animals: [])
    private var world: WorldMusic?
    private var worldRealm = ""
    private var alarmFiredDay = -1
    private var calmSince: Date?
    private var asleepCap: Date?
    private var snoreMaskUntil: Date?
    private var night: NightListener?
    private var hiddenSince: Date?

    let store = Store.shared
    private let audio = AudioPlayer.shared
    private let location = LocationProvider()
    private let steps = StepPace()
    private let heart = HeartSource()
    private lazy var head: HeadTracker = HeadTracker(turn: audio.turn)

    private var sessionStart: Date?
    private var playModeBeforeBreak: ModeSpec?
    private var tickTimer: Timer?
    private var telemetryTimer: Timer?
    private var fadeTask: Task<Void, Never>?
    private var activity: Activity<LullActivityAttributes>?
    private var lastWeatherFetch: Date?

    private init() {
        Garden.registerSongs()
        SoundComposer.restore()
        let m = Modes.byId(Store.shared.lastMode)
        mode = m
        params = Context.soundParams(m, ContextInputs(hour: SessionModel.hourNow()))
        audio.onInterruption = { [weak self] shouldPlay in
            guard let self else { return }
            if shouldPlay { self.play() } else { self.markPaused() }
        }
        setUpRemoteCommands()
        tickTimer = Timer.scheduledTimer(withTimeInterval: 5, repeats: true) { [weak self] _ in
            Task { @MainActor in self?.tick() }
        }
    }

    // MARK: Inputs → sound

    nonisolated static func hourNow(_ d: Date = Date()) -> Double {
        let c = Calendar.current.dateComponents([.hour, .minute, .second], from: d)
        return Double(c.hour ?? 0) + Double(c.minute ?? 0) / 60 + Double(c.second ?? 0) / 3600
    }

    var inputs: ContextInputs {
        ContextInputs(
            hour: Self.hourNow(),
            sunrise: sun?.sunrise,
            sunset: sun?.sunset,
            heartRate: store.useHeart ? heartRate : nil,
            restingHeartRate: store.restingHeartRate,
            cadence: store.useSteps ? cadence : nil,
            temperatureC: weather?.temperatureC,
            condition: weather?.condition,
            sessionMinutes: sessionStart.map { Date().timeIntervalSince($0) / 60 }
        )
    }

    /// What the engine should be playing: the session's closing mode near its end (Power Nap ends in Wake Up).
    var soundingMode: ModeSpec {
        if let sp = sessionSpec, let out = sp.outroMode, let sh = sessionShape, sh.phase == .outro || sh.phase == .done {
            return Modes.byId(out)
        }
        if let era = currentEra { return Modes.byId(era.mode) }
        return mode
    }

    /// The era of the Journey of Life that is playing now, or nil outside it.
    var currentEra: Era? {
        guard sessionSpec?.journey == true, let sh = sessionShape, sh.phase != .done else { return nil }
        return Garden.era(at: sh.progress)?.era
    }

    var title: String { onBreak ? "Break" : (label ?? sessionSpec?.name ?? mode.name) }

    private func updateShape() {
        guard let sp = sessionSpec, let began = sessionBegan, sessionTotal > 0 else { sessionShape = nil; return }
        sessionShape = Sessions.shape(sp, elapsed: Date().timeIntervalSince(began), total: sessionTotal)
    }

    func recompute(push: Bool = true) {
        updateShape()
        let m = soundingMode
        var p = Context.soundParams(m, inputs)
        p = Sessions.applyTune(p, m, store.tune)
        if m.id == "nature" {
            for k in LayerName.nature { if let v = store.nature[k.rawValue] { p.layers[k] = v } }
        }
        p = Sessions.applyLayerAdds(p, layerAdds)
        if let t = store.taste, isSleepy(m.id) { p = t.apply(p) }
        if let until = snoreMaskUntil, Date() < until { p = Sessions.applyLayerAdds(p, [.noise: 0.25]) }
        if let sh = sessionShape { p = Sessions.apply(p, sh) }
        params = p
        guard push else { return }
        if playing && !onBreak && m.id != engineModeId { pushMode(); return }
        audio.apply { $0.setParams(p) }
    }

    private func tick() {
        recompute()
        checkAlarm()
        checkTimer()
        refreshSunAndWeatherIfStale()
        updateNowPlaying()
    }

    // MARK: Playback

    func select(_ m: ModeSpec, autoplay: Bool = true) {
        let wasPlaying = playing
        if wasPlaying && (m.id != mode.id || sessionSpec != nil) { logCurrent() }
        clearSession()
        store.addRecent("m:\(m.id)")
        mode = m
        store.lastMode = m.id
        onBreak = false
        playModeBeforeBreak = nil
        recompute(push: false)
        pushMode()
        if m.pulseFollows == .cadence && store.useSteps { startSteps() }
        if autoplay || wasPlaying { play() }
        updateActivity()
    }

    private func pushMode() {
        let m = soundingMode, p = params, noise = m.id == "noise" ? store.noise : m.noiseColor
        engineModeId = m.id
        let trims = store.layerTrims, vol = store.volume, sea = ocean, w = world, tex = store.texture
        audio.apply {
            $0.setMode(m, p)
            $0.setNoiseColor(noise)
            $0.setTrims(trims)
            $0.setVolume(vol)
            $0.setOcean(sea)
            $0.setTexture(tex)
            $0.setWorld(w)
        }
    }

    func play() {
        if isSleepy(mode.id) { store.taste = myTaste.planned() }
        audio.reseed(myTaste.nightSeed)
        do {
            let fresh = !audio.hasEngine
            try audio.start()
            if fresh || !playing { pushMode() }
        } catch {
            lastError = "Couldn't start audio: \(error.localizedDescription)"
            return
        }
        fadeTask?.cancel(); fadeTask = nil; fadingOut = false
        if sessionStart == nil { sessionStart = Date() }
        if store.alarmOn, sessionSpec?.id != "wakeup" {
            let h = store.alarmHour, m = store.alarmMinute
            Task { await WakeAlarm.ensure(hour: h, minute: m) }
        }
        audio.apply { $0.play() }
        playing = true
        startTelemetry()
        if store.headTracking { head.start() }
        updateListener()
        if store.useHeart { heart.start { [weak self] v in self?.onHeart(v) } }
        if mode.pulseFollows == .cadence && store.useSteps { startSteps() }
        refreshSunAndWeatherIfStale()
        updateNowPlaying()
        startOrUpdateActivity()
    }

    func pause() {
        // Stopping the morning music means you're up: call off today's backstop alarm.
        if sessionSpec?.id == "wakeup" { WakeAlarm.cancel() }
        audio.apply { $0.pause() }
        markPaused()
    }

    private func markPaused() {
        guard playing else { return }
        playing = false
        logCurrent()
        steps.stop()
        heart.stop()
        head.stop()
        updateListener()
        updateNowPlaying()
        updateActivity()
        // Let the fade finish, then release the audio hardware so other apps can play.
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 1_500_000_000)
            if !self.playing { self.audio.stopEngine(); self.stopTelemetry() }
        }
    }

    func toggle() { playing ? pause() : play() }

    /// Stops gently over `seconds`, with a soft chime at the start.
    func fadeOutAndStop(seconds: Double = 30, chime: Bool = true) {
        guard playing, fadeTask == nil else { return }
        fadingOut = true
        if chime { audio.apply { $0.chime() } }
        let start = store.volume
        fadeTask = Task { @MainActor in
            let steps = 60
            for i in 1...steps {
                try? await Task.sleep(nanoseconds: UInt64(seconds / Double(steps) * 1_000_000_000))
                if Task.isCancelled { return }
                let v = start * (1 - Double(i) / Double(steps))
                self.audio.apply { $0.setVolume(v) }
            }
            self.pause()
            let vol = self.store.volume
            self.audio.apply { $0.setVolume(vol) }
            self.fadingOut = false
            self.fadeTask = nil
            self.timer = .none
            self.endsAt = nil
            self.clearSession()
            self.endActivity()
        }
    }

    // MARK: Sessions

    func startSession(_ id: String, minutes: Int? = nil, label: String? = nil, adds: [LayerName: Double] = [:]) {
        guard let sp = Sessions.byId(id) else { return }
        if playing { logCurrent() }
        fadeTask?.cancel(); fadeTask = nil; fadingOut = false
        let want = Double(minutes ?? Int(sp.defaultMinutes))
        let mins = Int(Swift.min(sp.maxMinutes, Swift.max(sp.minMinutes, want)))
        sessionSpec = sp
        self.label = label
        layerAdds = adds
        let began = Date()
        sessionBegan = began
        onBreak = false
        playModeBeforeBreak = nil
        if sp.intervals == true {
            sessionTotal = 0
            timer = .intervals(work: store.focusWork, rest: store.focusBreak)
            endsAt = began.addingTimeInterval(Double(store.focusWork) * 60)
        } else {
            sessionTotal = Double(mins) * 60
            timer = .minutes(mins)
            endsAt = began.addingTimeInterval(sessionTotal)
        }
        store.addRecent("s:\(sp.id)")
        let m = Modes.byId(sp.mode)
        mode = m
        store.lastMode = m.id
        recompute(push: false)
        pushMode()
        play()
        updateActivity()
    }

    /// "Calm rainy reading for 45 min" → a session or a mode, extra layers and a length. All on the device.
    func startPrompt(_ text: String) {
        let r = Sessions.parsePrompt(text)
        if let sid = r.sessionId {
            startSession(sid, minutes: r.minutes, label: r.label, adds: r.layers)
            return
        }
        // Anything that isn't one of the guided sessions becomes a soundscape of its own, composed from the words.
        Task { @MainActor in
            let (c, _) = await SoundComposer.compose(text)
            select(c.mode)
            label = c.mode.name
            layerAdds = [:]
            if let m = r.minutes { setTimer(.minutes(m)) }
            recompute()
            updateNowPlaying()
        }
    }

    /// Leaves the session but keeps the music playing.
    func endSession() {
        clearSession()
        timer = .none
        endsAt = nil
        recompute()
        updateActivity()
    }

    private func clearSession() {
        sessionSpec = nil
        sessionShape = nil
        label = nil
        layerAdds = [:]
        sessionBegan = nil
        sessionTotal = 0
    }

    func setTune(_ v: Double) {
        store.tune = v
        recompute()
    }

    func setNatureLevel(_ k: LayerName, _ v: Double) {
        store.nature[k.rawValue] = v
        recompute()
    }

    func resetNature() {
        store.nature = [:]
        recompute()
    }

    /// From 20 minutes before the wake time, Sleep slowly turns into Wake Up. Keeps working in the
    /// background because the app is already playing audio.
    private func checkAlarm() {
        guard store.alarmOn else { return }
        let now = Date()
        let day = Calendar.current.ordinality(of: .day, in: .era, for: now) ?? 0
        guard day != alarmFiredDay else { return }
        var diff = Self.hourNow(now) - (Double(store.alarmHour) + Double(store.alarmMinute) / 60)
        if diff < -12 { diff += 24 } else if diff > 12 { diff -= 24 }
        // Smart wake: the window opens 30 minutes early. A heart beating above resting means light sleep,
        // the easiest moment to surface, so the morning music starts then; otherwise 20 minutes before.
        guard diff >= -30.0 / 60, diff <= 0.5 else { return }
        let light = heartRate.map { $0 >= (store.restingHeartRate ?? 62) + 6 } ?? false
        guard light || diff >= -20.0 / 60 else { return }
        alarmFiredDay = day
        startSession("wakeup", minutes: 30)
    }

    func setAlarm(on: Bool, hour: Int, minute: Int) {
        store.alarmOn = on
        store.alarmHour = hour
        store.alarmMinute = minute
        alarmFiredDay = -1
        Task { if on { await WakeAlarm.schedule(hour: hour, minute: minute) } else { WakeAlarm.cancel() } }
    }

    /// Snore and cough listening while a sleep sound plays. Asks for the microphone the first time.
    func setListenNight(_ on: Bool) async {
        if on, !(await NightListener.requestMic()) { store.listenNight = false; return }
        store.listenNight = on
        updateListener()
    }

    private var sleepy: Bool { isSleepy(soundingMode.id) || timer == .untilAsleep }

    // MARK: Your taste

    /// Soundscapes for falling asleep: these learn your taste.
    static let sleepyModes: Set<String> = ["sleep", "hibernation", "lullaby", "winddown"]
    func isSleepy(_ id: String) -> Bool { Self.sleepyModes.contains(id) || id == store.tonightId }

    var myTaste: Taste {
        if let t = store.taste { return t }
        let t = Taste(seed: .random(in: 1...UInt32.max))
        store.taste = t
        return t
    }

    /// The morning card's tap (-1 rough, 0 okay, 1 rested) plus what Health saw. Teaches tonight's music.
    func rateNight(_ rating: Double, night: NightSummary?) {
        let last = store.lastSleep
        var r = NightResult(rating: rating, listenedMin: last?.minutes)
        if let n = night {
            r.asleepMin = n.asleep
            // Health often has no "in bed" sample; lights out is when Lull started playing.
            if let last, n.fellAsleep > last.start, n.fellAsleep.timeIntervalSince(last.start) < 3 * 3600 {
                r.latencyMin = n.fellAsleep.timeIntervalSince(last.start) / 60
            } else if n.latency > 0 { r.latencyMin = n.latency }
        }
        if r.latencyMin == nil, let last, let at = UserDefaults.standard.object(forKey: "lull.fellAsleepAt") as? Date, at > last.start, at <= last.end.addingTimeInterval(60) {
            r.latencyMin = at.timeIntervalSince(last.start) / 60
        }
        if let reward = Taste.reward(r) { store.taste = myTaste.learned(reward) }
        store.lastSleep = nil
    }

    /// Last night from Health, when you allowed it.
    func lastNight() async -> NightSummary? {
        guard store.useHeart else { return nil }
        return await heart.lastNight()
    }

    /// Tonight's sleep soundscape, composed for you from what Lull has learned and what's outside.
    func composeTonight() async {
        var words = ["a sleep soundscape for tonight"]
        words += myTaste.words
        if let w = weather { words.append(w.condition.rawValue + " outside") }
        let (c, _) = await SoundComposer.compose(words.joined(separator: ", "))
        store.tonightId = c.mode.id
        select(c.mode)
        setTimer(.untilAsleep)
    }

    private func updateListener() {
        let want = store.listenNight && playing && sleepy
        if want, night == nil {
            let l = NightListener()
            l.onSound = { [weak self] kind in
                NightSounds.add(kind)
                if kind == "snoring" { self?.snoreMaskUntil = Date().addingTimeInterval(600); self?.recompute() }
            }
            night = l
            audio.setListener(l)
        } else if !want, night != nil {
            night = nil
            audio.setListener(nil)
        }
    }

    func setHeadTracking(_ on: Bool) {
        store.headTracking = on
        if on && playing { head.start() } else { head.stop() }
    }

    func setVolume(_ v: Double) {
        store.volume = v
        if !fadingOut { audio.apply { $0.setVolume(v) } }
    }

    func setTrim(_ layer: LayerName, _ v: Double) {
        store.trims[layer.rawValue] = v
        let t = store.layerTrims
        audio.apply { $0.setTrims(t) }
    }

    /// The sea's own voices: whales, dolphins, clicks and bubbles for this depth and today's animals.
    func setOcean(_ p: OceanParams) {
        guard p != ocean else { return }
        ocean = p
        audio.apply { $0.setOcean(p) }
    }

    /// A note from drawing on the water, in the current key.
    /// Each world of the sea gives the music its own voice.
    func setWorld(realm: String) {
        guard realm != worldRealm else { return }
        worldRealm = realm
        world = Garden.worldMusic(for: realm)
        let w = world
        audio.apply { $0.setWorld(w) }
    }

    /// Two fingers turning on the water: the world's voice plays sparer or fuller.
    func setTexture(_ t: Double) {
        store.texture = Swift.max(0, Swift.min(1, t))
        let v = store.texture
        audio.apply { $0.setTexture(v) }
    }

    /// A double tap on the water: an animal calls out.
    func callAnimal() { audio.apply { $0.callAnimal() } }

    func pluck(x: Double, y: Double) {
        guard playing else { return }
        audio.apply { $0.pluck(x: x, y: y) }
    }

    func resetTrims() {
        store.trims = [:]
        audio.apply { $0.setTrims([:]) }
    }

    func setNoise(_ c: NoiseColor) {
        store.noise = c
        audio.apply { $0.setNoiseColor(c) }
    }

    func stopAll() {
        fadeTask?.cancel(); fadeTask = nil; fadingOut = false
        pause()
        timer = .none
        endsAt = nil
        clearSession()
        endActivity()
    }

    // MARK: Timer

    func setTimer(_ t: TimerChoice) {
        timer = t
        onBreak = false
        switch t {
        case .none: endsAt = nil
        case .minutes(let m): endsAt = Date().addingTimeInterval(Double(m) * 60)
        case .intervals(let w, _): endsAt = Date().addingTimeInterval(Double(w) * 60)
        case .untilAsleep: endsAt = nil; asleepCap = Date().addingTimeInterval(90 * 60); calmSince = nil
        }
        if !playing { play() } else { updateActivity() }
    }

    private func onHeart(_ v: Double) {
        heartRate = v
        let rest = store.restingHeartRate ?? 62
        if v <= rest + 3 { calmSince = calmSince ?? Date() } else { calmSince = nil }
        recompute()
    }

    /// True once you've likely fallen asleep: heart near resting for 8 minutes, or (no heart data)
    /// the phone locked for 25 minutes. Never in the first 10 minutes.
    var fellAsleep: Bool {
        guard let s = sessionStart, Date().timeIntervalSince(s) > 600 else { return false }
        if let c = calmSince, Date().timeIntervalSince(c) >= 480 { return true }
        if heartRate == nil, let h = hiddenSince, Date().timeIntervalSince(h) >= 1500 { return true }
        return false
    }

    private func checkTimer() {
        if playing, timer == .untilAsleep, fadeTask == nil {
            if fellAsleep { UserDefaults.standard.set(Date(), forKey: "lull.fellAsleepAt") }
            if fellAsleep || asleepCap.map({ Date() >= $0 }) == true { fadeOutAndStop(seconds: 120, chime: false) }
            return
        }
        guard playing, let end = endsAt, Date() >= end else { return }
        switch timer {
        case .none: endsAt = nil
        case .minutes: fadeOutAndStop(chime: sessionSpec?.endChime ?? true)
        case .untilAsleep: break
        case .intervals(let w, let r):
            audio.apply { $0.chime() }
            if onBreak {
                onBreak = false
                if let back = playModeBeforeBreak { switchSound(to: back) }
                playModeBeforeBreak = nil
                endsAt = Date().addingTimeInterval(Double(w) * 60)
            } else {
                onBreak = true
                playModeBeforeBreak = mode
                switchSound(to: Modes.byId("relax"))
                endsAt = Date().addingTimeInterval(Double(r) * 60)
            }
            updateActivity()
        }
    }

    /// Changes the sound for a focus break without touching the user's chosen mode.
    private func switchSound(to m: ModeSpec) {
        let p = Context.soundParams(m, inputs)
        engineModeId = m.id
        audio.apply { $0.setMode(m, p) }
    }

    var remaining: TimeInterval? { endsAt.map { max(0, $0.timeIntervalSinceNow) } }

    // MARK: Inputs

    func enableLocation() async {
        store.useLocation = true
        if let p = await location.requestPlace() {
            place = p
            updateSun()
            lastWeatherFetch = nil
            refreshSunAndWeatherIfStale()
        } else if location.denied {
            store.useLocation = false
            lastError = "Location is off for Lull. You can turn it on in Settings."
        }
    }

    func disableLocation() {
        store.useLocation = false
        place = nil; sun = nil; weather = nil
        recompute()
    }

    func setHeart(_ on: Bool) async {
        if on {
            guard HeartSource.available, await heart.requestAccess() else {
                lastError = "Health data isn't available on this device."
                return
            }
            store.useHeart = true
            if let rest = await heart.restingHeartRate() { store.restingHeartRate = rest.rounded() }
            if playing { heart.start { [weak self] v in self?.onHeart(v) } }
        } else {
            store.useHeart = false
            heart.stop()
            heartRate = nil
            recompute()
        }
    }

    func setSteps(_ on: Bool) {
        store.useSteps = on
        if on, playing { startSteps() } else { steps.stop(); cadence = nil; recompute() }
    }

    private func startSteps() {
        steps.start { [weak self] c in self?.cadence = c; self?.recompute() }
    }

    private func updateSun() {
        guard let p = place else { sun = nil; return }
        let offset = Double(TimeZone.current.secondsFromGMT()) / 3600
        sun = Solar.sunTimes(lat: p.lat, lon: p.lon, dayOfYear: Solar.dayOfYear(Date()), utcOffsetHours: offset)
    }

    private func refreshSunAndWeatherIfStale() {
        guard store.useLocation else { return }
        if place == nil {
            Task { await self.enableLocationQuietly() }
            return
        }
        updateSun()
        if let last = lastWeatherFetch, Date().timeIntervalSince(last) < 20 * 60 { return }
        lastWeatherFetch = Date()
        let p = place!
        Task {
            if let w = await WeatherService.fetch(lat: p.lat, lon: p.lon) {
                self.weather = w
                self.recompute()
            }
        }
    }

    private func enableLocationQuietly() async {
        guard location.authorized, let p = await location.requestPlace() else { return }
        place = p
        updateSun()
        refreshSunAndWeatherIfStale()
    }

    func onAppear() {
        if store.useLocation { Task { await enableLocationQuietly() } }
    }

    // MARK: Telemetry

    /// False while the app is off screen: nothing reads the telemetry then, so it isn't polled.
    private var visible = true

    func setVisible(_ v: Bool) {
        visible = v
        hiddenSince = v ? nil : (hiddenSince ?? Date())
        if v { if playing { startTelemetry() } } else { stopTelemetry() }
    }

    private func startTelemetry() {
        guard telemetryTimer == nil, visible else { return }
        telemetryTimer = Timer.scheduledTimer(withTimeInterval: 1.0 / 30, repeats: true) { [weak self] _ in
            Task { @MainActor in
                guard let self else { return }
                self.telemetry = self.audio.telemetry
            }
        }
    }

    private func stopTelemetry() {
        telemetryTimer?.invalidate()
        telemetryTimer = nil
    }

    // MARK: History

    private func logCurrent() {
        guard let start = sessionStart else { return }
        let end = Date()
        let minutes = end.timeIntervalSince(start) / 60
        store.log(SessionLog(modeId: mode.id, start: start, minutes: minutes, sessionId: sessionSpec?.id))
        if isSleepy(mode.id) && minutes >= 5 {
            // Keep the start of the night across pauses, so the morning knows when lights went out.
            let first = store.lastSleep.flatMap { start.timeIntervalSince($0.end) < 3600 ? $0.start : nil } ?? start
            store.lastSleep = LastSleep(start: first, end: end)
        }
        if store.saveMindful && ["focus", "relax", "recovery", "study"].contains(mode.id) {
            heart.saveMindful(start: start, end: end)
        }
        sessionStart = playing ? end : nil
    }

    // MARK: Words for the UI

    /// The soundscape that fits right now, from the time, light, weather and, when allowed, heart, steps and sleep.
    func smartPick() async -> Pick {
        var steps: Double?, slept: Double?
        if store.useHeart { steps = await heart.stepsToday(); slept = await heart.sleptLastNight() }
        let h = Self.hourNow()
        let day = Context.daylight(hour: h, sunrise: sun?.sunrise ?? 6.5, sunset: sun?.sunset ?? 18.5)
        return SmartPick.pick(PickInputs(hour: h, daylight: day, weather: weather?.condition, cadence: cadence ?? 0, heartRate: heartRate,
                                         restingHeartRate: store.restingHeartRate, stepsToday: steps, sleptMinutes: slept))
    }

    var leadingLine: String {
        switch params.leading {
        case .time:
            switch params.phase {
            case .rise: return "Tuned to your morning"
            case .peak: return "Tuned to your peak hours"
            case .dip: return "Lifting the afternoon dip"
            case .windDown: return "Tuned to your evening"
            case .night: return "Tuned to the night"
            }
        case .daylight: return params.daylight > 0.5 ? "Following the daylight" : "Following the dark outside"
        case .heartRate: return "Following your heart · \(heartRate.map { "\(Int($0))" } ?? "–") bpm"
        case .steps: return "Keeping pace · \(Int(cadence ?? 0)) steps/min"
        case .weather: return weather.map { "Shaped by the weather · \(Format.condition($0.condition))" } ?? "Shaped by the weather"
        case .session: return "Fading as you drift off"
        }
    }

    // MARK: Lock screen and Control Center

    private func setUpRemoteCommands() {
        let c = MPRemoteCommandCenter.shared()
        c.playCommand.addTarget { [weak self] _ in
            Task { @MainActor in self?.play() }
            return .success
        }
        c.pauseCommand.addTarget { [weak self] _ in
            Task { @MainActor in self?.pause() }
            return .success
        }
        c.togglePlayPauseCommand.addTarget { [weak self] _ in
            Task { @MainActor in self?.toggle() }
            return .success
        }
        c.nextTrackCommand.isEnabled = false
        c.previousTrackCommand.isEnabled = false
    }

    private var artworkCache: (String, MPMediaItemArtwork)?

    private func artwork() -> MPMediaItemArtwork {
        if let c = artworkCache, c.0 == mode.id { return c.1 }
        let art = Self.makeArtwork(mode.palette.map { UIColor(Color(hex: $0)) })
        artworkCache = (mode.id, art)
        return art
    }

    /// Built outside the main actor: the system asks for the image on a background thread.
    nonisolated private static func makeArtwork(_ colors: [UIColor]) -> MPMediaItemArtwork {
        let size = CGSize(width: 600, height: 600)
        let c0 = colors.first ?? .black, c1 = colors.count > 1 ? colors[1] : c0, c2 = colors.count > 2 ? colors[2] : .white
        let image = UIGraphicsImageRenderer(size: size).image { ctx in
            let cg = ctx.cgContext
            let space = CGColorSpaceCreateDeviceRGB()
            if let bg = CGGradient(colorsSpace: space, colors: [c0.cgColor, c1.cgColor] as CFArray, locations: [0, 1]) {
                cg.drawLinearGradient(bg, start: .zero, end: CGPoint(x: size.width, y: size.height), options: [])
            }
            if let glow = CGGradient(colorsSpace: space, colors: [c2.withAlphaComponent(0.9).cgColor, c2.withAlphaComponent(0).cgColor] as CFArray, locations: [0, 1]) {
                let c = CGPoint(x: size.width * 0.5, y: size.height * 0.52)
                cg.drawRadialGradient(glow, startCenter: c, startRadius: 0, endCenter: c, endRadius: size.width * 0.42, options: [])
            }
        }
        return MPMediaItemArtwork(boundsSize: size) { _ in image }
    }

    private func updateNowPlaying() {
        let center = MPNowPlayingInfoCenter.default()
        guard sessionStart != nil || playing else {
            center.nowPlayingInfo = nil
            return
        }
        var info: [String: Any] = [
            MPMediaItemPropertyTitle: title,
            MPMediaItemPropertyArtist: leadingLine,
            MPMediaItemPropertyAlbumTitle: "Lull",
            MPMediaItemPropertyArtwork: artwork(),
            MPNowPlayingInfoPropertyPlaybackRate: playing ? 1.0 : 0.0,
            MPNowPlayingInfoPropertyIsLiveStream: true,
        ]
        if let s = sessionStart { info[MPNowPlayingInfoPropertyElapsedPlaybackTime] = Date().timeIntervalSince(s) }
        center.nowPlayingInfo = info
    }

    // MARK: Live Activity

    private var activityState: LullActivityAttributes.ContentState {
        .init(playing: playing, endsAt: endsAt,
              phaseLabel: timer.isIntervals ? (onBreak ? "Break" : "Focus") : nil,
              leadingLine: leadingLine)
    }

    private func startOrUpdateActivity() {
        guard ActivityAuthorizationInfo().areActivitiesEnabled else { return }
        if let a = activity, a.attributes.modeId == mode.id {
            updateActivity()
            return
        }
        endActivity()
        let attrs = LullActivityAttributes(modeId: mode.id, modeName: mode.name, palette: mode.palette)
        activity = try? Activity.request(attributes: attrs, content: .init(state: activityState, staleDate: nil))
    }

    private func updateActivity() {
        guard let a = activity else { return }
        if a.attributes.modeId != mode.id { startOrUpdateActivity(); return }
        let state = activityState
        Task { await a.update(.init(state: state, staleDate: nil)) }
    }

    private func endActivity() {
        guard let a = activity else { return }
        activity = nil
        Task { await a.end(nil, dismissalPolicy: .immediate) }
    }

    // MARK: Deep links

    func handle(_ url: URL) {
        guard url.scheme == LullLink.scheme else { return }
        switch url.host {
        case "play":
            let id = url.pathComponents.dropFirst().first ?? store.lastMode
            select(Modes.byId(id))
        case "toggle":
            toggle()
        default:
            break
        }
    }

    /// Live Activity and Control Center buttons, Siri and the Focus filter.
    func remote(_ action: String) {
        switch action {
        case "toggle": toggle()
        case "stop": stopAll()
        case "sleep":
            select(Modes.byId("sleep"))
            setTimer(.untilAsleep)
        default: break
        }
    }
}

extension TimerChoice {
    var isIntervals: Bool { if case .intervals = self { return true } else { return false } }
}
