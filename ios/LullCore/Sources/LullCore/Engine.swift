// LullEngine: the generative soundscape synth. Mirrors web/src/dsp/engine.ts so the
// iPhone and the browser make the same music from the same mode spec.
// Real-time safe: no allocation, no locks inside `render`.
import Foundation

public struct EngineTelemetry: Equatable, Sendable {
    public var level = 0.0, breath = 0.0
    public var chord = 0, notes = 0, beats = 0
    public var wave = 0.0
    /// Semitones the music has moved from the mode's home key.
    public var key = 0
    /// Drawn-melody notes played back so far, and which drawn note sounded last (0 = the first).
    public var echoes = 0, echoAt = 0
    public init() {}
}

public final class LullEngine {
    private static let sub = 32

    public let sr: Double
    private var rng: Rng
    /// Its own stream for phrasing, key changes and arp shapes, so the rest of the music keeps its sequence.
    private var mrng: Rng
    public private(set) var mode: ModeSpec?
    /// What is heard now: the goal, or a glide toward it after a swipe to a neighbouring soundscape.
    private var params: SoundParams?
    private var goal: SoundParams?
    private var blendFrom: SoundParams?
    private var blendLeft = 0.0
    /// Seconds left of the glide between soundscapes; 0 when settled.
    public var blending: Double { blendLeft }
    private var trims: LayerTrims = [:]
    private var volume = 0.8
    private var gateTarget = 0.0
    public private(set) var noiseColor: NoiseColor = .pink

    private var pads: [PadVoice] = [], padPan: [(Double, Double)] = []
    private var bells: [BellVoice] = [], bellPan: [(Double, Double)] = []
    private var kicks: [KickVoice] = []
    private var shakers: [BurstVoice] = [], shakerPan: [(Double, Double)] = []
    private var drops: [DropVoice] = [], dropPan: [(Double, Double)] = []
    private var crackles: [BurstVoice] = [], cracklePan: [(Double, Double)] = []

    private let noiseL, noiseR, rainNoise, windNoise, waveNoiseL, waveNoiseR, fireNoise, hissNoise: ColoredNoise
    private let rainHp, rainLp, windBp, windBp2, waveLpL, waveLpR, fireLp, hissLp: Svf
    private let gust, windCenter, fireFlicker, rainSwell: Drift

    private var bassPhase = 0.0, bassFreq = 55.0, bassTarget = 55.0, bassEnv = 0.0

    private let reverb: FdnReverb
    private let extras: Extras
    private let ocean: Ocean
    private let composer: Composer
    private let mixLpL: Svf, mixLpR: Svf
    private var oceanDepth = 0.0
    private var dcLx = 0.0, dcLy = 0.0, dcRx = 0.0, dcRy = 0.0

    private var sm: [OnePole] = []          // indexed by LayerName.allCases order
    private var lv = Layers()
    private let smBright, smIntensity, smGate, smVolume, smReverb, smLevel: OnePole
    private var cutoff = 1000.0, bright = 0.5, gain = 0.0, revMix = 0.3

    private var samplesToTick = 0, tick = 0, chordTimer = 0, chordIndex = 0
    private var chord = [0, 0, 0, 0]
    private var arpIndex = 0
    private var breathPhase = 0.0, wavePhaseL = 0.0, wavePhaseR = 0.42, waveRate = 1.0 / 9.0
    private var subCount = 0
    private struct QueuedNote { var at: Int; var midi: Int; var vel: Double; var pan: Double; var kind: Kind; var first: Bool
        var inst: Instrument? = nil; var hold: Double = 2; var echo: Int? = nil
        enum Kind { case melody, sparkle, chime, pluck, world } }
    private struct MelodyLoop { var period: Double; var next: Int; var degrees: [Int]; var gaps: [Double]; var pan: Double; var arc: Double }
    /// Arpeggio shapes over the chord's four tones; a new one is picked with each chord.
    private static let arpPatterns: [[Int]] = [[0, 1, 2, 3], [0, 1, 2, 3, 2, 1], [0, 2, 1, 3], [0, 3, 1, 2], [0, 2, 3, 1, 3, 2]]
    /// Neighbouring keys the music can move to, in semitones.
    private static let keyMoves = [7, -5, 5, -7, 2, -2]
    private var padMidi: [Int] = []
    private var samplerMidi: [Int] = []
    /// Semitones away from the mode's home key, after the music has moved.
    private var keyShift = 0
    private var chordsToModulate = 0
    private var arpPattern: [Int] = [0, 1, 2, 3]
    private var noteQueue: [QueuedNote] = []
    private var loops: [MelodyLoop] = []
    private var voiced: [Int] = []
    private var samplers: [SamplerVoice] = []
    private var samplerBus: [Int] = []
    private var bank: SampleBank = [:]
    private var busGain = [Double](repeating: 0, count: 6)
    private static let busPad = 0, busBass = 1, busMelody = 2, busArp = 3, busChime = 4, busWorld = 5
    /// Loop lengths relative to the shortest, chosen so they almost never line up (Eno, Music for Airports).
    private static let loopRatios: [Double] = [1, 1.27, 1.61, 2.03, 2.57, 3.19]
    private var sampleClock = 0

    public private(set) var telemetry = EngineTelemetry()

    public init(sampleRate: Double, seed: UInt32 = 1) {
        // Build everything in locals first: a class may not touch `self` until every
        // stored property is set.
        let sr = sampleRate
        self.sr = sr
        rng = Rng(seed: seed)
        mrng = Rng(seed: seed ^ 0x9E37_79B9)
        let s = seed &* 7
        func noise(_ k: UInt32, _ c: NoiseColor? = nil) -> ColoredNoise {
            let n = ColoredNoise(sr, s &+ k)
            if let c { n.setColor(c) }
            return n
        }
        func svf(_ f: Double? = nil, _ q: Double = 0.7) -> Svf {
            let v = Svf(sr)
            if let f { v.set(f, q) }
            return v
        }
        noiseL = noise(1); noiseR = noise(2)
        rainNoise = noise(3, .pink); windNoise = noise(4, .pink)
        waveNoiseL = noise(5, .brown); waveNoiseR = noise(6, .brown)
        fireNoise = noise(7, .brown); hissNoise = noise(8, .white)
        rainHp = svf(450, 0.7); rainLp = svf(6500, 0.6)
        windBp = svf(); windBp2 = svf()
        waveLpL = svf(); waveLpR = svf()
        fireLp = svf(380, 0.7); hissLp = svf(5200, 0.6)
        gust = Drift(sr, every: Int((sr * 2.2).rounded()), hz: 0.35)
        windCenter = Drift(sr, every: Int((sr * 3.1).rounded()), hz: 0.2)
        fireFlicker = Drift(sr, every: Int((sr * 0.4).rounded()), hz: 2.5)
        rainSwell = Drift(sr, every: Int((sr * 4).rounded()), hz: 0.15)
        let rev = FdnReverb(sr)
        rev.setDamping(7000)
        reverb = rev
        extras = Extras(sr, seed: seed)
        ocean = Ocean(sr, seed: seed)
        composer = Composer(seed: seed)
        mixLpL = svf(); mixLpR = svf()
        let ctl = sr / Double(LullEngine.sub)
        smBright = OnePole(ctl, 0.15); smIntensity = OnePole(ctl, 0.2); smGate = OnePole(ctl, 0.35)
        smVolume = OnePole(ctl, 4); smReverb = OnePole(ctl, 0.2); smLevel = OnePole(ctl, 3)
        // All stored properties are set; now the voice pools.
        for _ in LayerName.allCases { sm.append(OnePole(ctl, 0.25)) }
        for _ in 0..<12 { pads.append(PadVoice(sr)); padPan.append((0, 0)); padMidi.append(-1) }
        for _ in 0..<24 { bells.append(BellVoice(sr)); bellPan.append((0, 0)) }
        for _ in 0..<2 { kicks.append(KickVoice(sr)) }
        for i in 0..<4 { shakers.append(BurstVoice(sr, seed: UInt32(1000 + i))); shakerPan.append((0, 0)) }
        for _ in 0..<24 { drops.append(DropVoice(sr)); dropPan.append((0, 0)) }
        for i in 0..<16 { crackles.append(BurstVoice(sr, seed: UInt32(2000 + i))); cracklePan.append((0, 0)) }
        for _ in 0..<40 { samplers.append(SamplerVoice(sr)); samplerBus.append(0); samplerMidi.append(-1) }
        noteQueue.reserveCapacity(64)
    }

    // MARK: Control (call from the audio thread, or guard with your own lock)

    public func setMode(_ m: ModeSpec, _ p: SoundParams) {
        let first = mode == nil
        // while sounding, the old soundscape's tempo, light, density and layers glide into the new one
        blendFrom = !first && gateTarget > 0 ? params : nil
        blendLeft = blendFrom != nil ? blendSeconds : 0
        mode = m
        goal = p
        if blendFrom == nil { params = p }
        noiseColor = m.noiseColor
        noiseL.setColor(m.noiseColor); noiseR.setColor(m.noiseColor)
        chordTimer = 0
        chordIndex = 0
        noteQueue.removeAll { $0.kind != .chime }
        keyShift = 0
        chordsToModulate = 30 + mrng.int(40)
        initLoops()
        extras.setTone(m.tone)
        extras.setOrbit(m.orbit)
        if first { smBright.y = p.brightness; smReverb.y = m.reverb }
    }
    public func setParams(_ p: SoundParams) { goal = p; if blendFrom == nil { params = p } }
    /// Recorded instruments. Until they arrive the engine plays its synth voices in their place.
    public func setBank(_ b: SampleBank) { for (k, v) in b { bank[k] = v } }
    public var hasSamples: Bool { !bank.isEmpty }
    public func setTrims(_ t: LayerTrims) { trims = t }
    public func setVolume(_ v: Double) { volume = Swift.max(0, Swift.min(1, v)) }
    public func setNoiseColor(_ c: NoiseColor) { noiseColor = c; noiseL.setColor(c); noiseR.setColor(c) }
    public func play() { gateTarget = 1 }
    public func pause() { gateTarget = 0 }
    /// The world of the sea you're in gives the music its own voice on top; nil for none.
    public func setWorld(_ w: WorldMusic?) { composer.setWorld(w) }
    /// 0 sparse ... 1 full: how much the world's voice plays, from two fingers turning on the water.
    public func setTexture(_ t: Double) { composer.texture = Swift.max(0, Swift.min(1, t)) }
    /// An animal calls out now (a double tap on the water).
    public func callAnimal() { ocean.callSoon() }
    public var isSilent: Bool { gateTarget == 0 && smGate.y < 0.0005 }

    /// Three soft rising bells: marks a focus break, its end, or a timer.
    public func chime() {
        guard let m = mode else { return }
        let base = m.rootMidi + keyShift + 24
        for (i, step) in [0, 2, 4].enumerated() {
            enqueue(QueuedNote(at: sampleClock + Int((Double(i) * 0.22 * sr).rounded()), midi: Music.scaleNote(base, m.scale, step),
                               vel: 0.7, pan: Double(i - 1) * 0.3, kind: .chime, first: i == 0))
        }
    }

    /// The sea itself: whale song, whistles, clicks, pings, bubbles, the tide, and the depth's muffled light.
    public func setOcean(_ p: OceanParams) {
        ocean.set(p)
        oceanDepth = Swift.max(0, Swift.min(1, p.depth))
    }

    /// A note plucked by a finger on the water: x -1...1 is left to right, y -1...1 is low to high.
    public func pluck(x: Double, y: Double) {
        guard let m = mode else { return }
        let step = Int(((Swift.max(-1, Swift.min(1, y)) + 1) * 5).rounded())
        let midi = fitToChord(Music.scaleNote(m.rootMidi + keyShift + 12, m.scale, step))
        enqueue(QueuedNote(at: sampleClock, midi: midi, vel: 0.45, pan: Swift.max(-1, Swift.min(1, x)) * 0.8, kind: .pluck, first: false))
        composer.hear(step)
    }

    // MARK: Scheduling

    private func newChord() {
        guard let m = mode, let p = params else { return }
        // After a long stretch in one key the music moves to a neighbouring one and arrives on its home chord.
        // Not in tones modes, and not once a sleep session has settled.
        var moved = false
        if m.scale.count >= 5 && m.progression.count > 1 {
            chordsToModulate -= 1
            if chordsToModulate <= 0 && p.settle < 0.3 {
                let opts = Self.keyMoves.filter { abs(keyShift + $0) <= 7 }
                keyShift += opts[mrng.int(opts.count)]
                chordsToModulate = 30 + mrng.int(40)
                moved = true
            }
        }
        chordIndex = Music.nextChordIndex(chordIndex, m.progression.count, &rng)
        if moved { chordIndex = 0 }
        if telemetry.beats == 0 && telemetry.notes == 0 { chordIndex = 0 }
        let root = m.rootMidi + keyShift
        let degree = m.progression[chordIndex]
        let notes = Music.chordNotes(root + 12, m.scale, degree, size: 4)
        for i in 0..<4 { chord[i] = notes[i % notes.count] }
        voiced = voiceLead(voiced, notes, root + 5, root + 31)
        // Notes the old and new chords share keep ringing; only the voices that move let go and come back in.
        var padKept = [Bool](repeating: false, count: voiced.count)
        for j in 0..<pads.count where pads[j].active && !pads[j].releasing {
            if let i = voiced.indices.first(where: { !padKept[$0] && voiced[$0] == padMidi[j] }) { padKept[i] = true } else { pads[j].release() }
        }
        var strKept = [Bool](repeating: false, count: voiced.count)
        for j in 0..<samplers.count where samplerBus[j] == Self.busPad && samplers[j].active && !samplers[j].releasing {
            if let i = voiced.indices.first(where: { !strKept[$0] && voiced[$0] == samplerMidi[j] }) { strKept[i] = true } else { samplers[j].stop() }
        }
        stopBus(Self.busBass)
        let attack = m.chordSeconds * 0.42
        let release = m.chordSeconds * 0.75
        let strings = m.orchestra.pad == .strings ? bank[.strings] : nil
        if m.layers.pad > 0 {
            var stagger = 0.0
            for i in 0..<voiced.count {
                let pan = (Double(i) / Double(Swift.max(1, voiced.count - 1)) - 0.5) * 1.5 + rng.range(-0.15, 0.15)
                let det = rng.range(5, 11)
                let ph = rng.next()
                if !padKept[i] {
                    let vi = freePad()
                    pads[vi].start(freq: Music.midiToHz(Double(voiced[i])), attack: attack, release: release, detuneCents: det, pan: pan, seedPhase: ph)
                    padPan[vi] = panGains(Swift.max(-1, Swift.min(1, pan)))
                    padMidi[vi] = voiced[i]
                }
                let width = rng.range(6, 14)
                if let strings, !strKept[i] {
                    // the string players come in one after another, not all on the same bow stroke
                    let cl = Swift.max(-1, Swift.min(1, pan * 0.8))
                    playSample(.strings, strings, voiced[i], vel: 0.55, attack: m.chordSeconds * 0.35, hold: .infinity,
                               release: m.chordSeconds * 0.55, pan: cl, width: width, bus: Self.busPad, delay: stagger)
                    stagger += mrng.range(0.25, 0.9)
                }
            }
        }
        let bassMidi = Music.scaleNote(root - 12, m.scale, degree)
        bassTarget = Music.midiToHz(Double(bassMidi))
        let bassWidth = rng.range(3, 7)
        if m.layers.bass > 0, let strings {
            playSample(.strings, strings, bassMidi, vel: 0.5, attack: m.chordSeconds * 0.3, hold: .infinity,
                       release: m.chordSeconds * 0.5, pan: 0, width: bassWidth, bus: Self.busBass)
        }
        // Chords don't all last the same: some linger, a few pass quickly; a settled sleep session slows them right down.
        let linger = [1.0, 1, 1, 0.75, 1.5, 2][mrng.int(6)] * (1 + 1.5 * p.settle)
        chordTimer = Int((m.chordSeconds * sr * rng.range(0.85, 1.15) * linger).rounded())
        arpPattern = Self.arpPatterns[mrng.int(Self.arpPatterns.count)]
        arpIndex = 0
        telemetry.chord = chordIndex
        telemetry.key = keyShift
    }

    private func freePad() -> Int {
        var best = 0
        for (i, p) in pads.enumerated() {
            if !p.active { return i }
            if p.releasing && (!pads[best].releasing || p.age > pads[best].age) { best = i }
        }
        return best
    }

    private func freeBell() -> Int {
        for i in 0..<bells.count where !bells[i].active { return i }
        return rng.int(bells.count)
    }
    private func freeShaker() -> Int {
        for i in 0..<shakers.count where !shakers[i].active { return i }
        return rng.int(shakers.count)
    }
    private func freeDrop() -> Int {
        for i in 0..<drops.count where !drops[i].active { return i }
        return rng.int(drops.count)
    }
    private func freeCrackle() -> Int {
        for i in 0..<crackles.count where !crackles[i].active { return i }
        return rng.int(crackles.count)
    }

    private func freeSampler() -> Int {
        var best = -1, bestAge = -1
        for i in 0..<samplers.count {
            let v = samplers[i]
            if !v.active { return i }
            let age = v.age + (v.releasing ? 1_000_000_000 : 0)
            if age > bestAge { bestAge = age; best = i }
        }
        return best
    }

    private func stopBus(_ bus: Int) {
        for i in 0..<samplers.count where samplerBus[i] == bus && samplers[i].active { samplers[i].stop() }
    }

    private func playSample(_ inst: Instrument, _ zones: [SampleZone], _ midi: Int, vel: Double, attack: Double, hold: Double,
                            release: Double, pan: Double, width: Double, bus: Int, delay: Double = 0) {
        let i = freeSampler()
        samplers[i].start(inst, zones[pickZone(zones, midi)], midi: midi, velocity: vel, attack: attack, hold: hold,
                          release: release, pan: pan, bright: bright, widthMs: width, delaySec: delay)
        samplerBus[i] = bus
        samplerMidi[i] = midi
    }

    /// Eno-style tape loops: each repeats a short phrase on its own period, so the music never quite repeats.
    private func initLoops() {
        guard let m = mode else { return }
        let o = m.orchestra
        loops = []
        let n = Swift.max(1, Swift.min(Self.loopRatios.count, o.loops))
        let len = m.scale.count
        for i in 0..<n {
            let period = o.loopSeconds * Self.loopRatios[i]
            let count = 1 + rng.int(3)
            var degrees: [Int] = [], gaps: [Double] = []
            var d = len + rng.int(len + 2)
            var at = 0.0
            for _ in 0..<count {
                degrees.append(d); gaps.append(at)
                d += rng.chance(0.5) ? -1 - rng.int(2) : 1 + rng.int(2)
                d = Swift.max(len - 2, Swift.min(len * 2 + 3, d))
                at += rng.range(0.35, 1.1)
            }
            let next = sampleClock + Int(((0.15 + Double(i) * 0.6 + rng.range(0, 0.5)) * o.loopSeconds * sr * 0.5).rounded())
            // each loop has its own seat in the room, alternating sides and spreading outwards
            let pan = (i % 2 == 0 ? 1.0 : -1.0) * (0.12 + 0.43 * (Double(i) / Double(Swift.max(1, n - 1))))
            loops.append(MelodyLoop(period: period, next: next, degrees: degrees, gaps: gaps, pan: pan, arc: mrng.range(0, twoPi)))
        }
    }

    private func runLoops() {
        guard let m = mode, let p = params else { return }
        let o = m.orchestra
        let density = p.density
        let active = Swift.max(1, Int((Double(loops.count) * (0.35 + 0.65 * density)).rounded()))
        let stretch = Swift.max(0.6, Swift.min(1.6, 72 / p.tempo))
        let base = m.rootMidi + keyShift + 12 * (1 + o.melodyOctave)
        for i in 0..<loops.count {
            if sampleClock < loops[i].next { continue }
            loops[i].next += Int((loops[i].period * stretch * sr).rounded())
            if i >= active || m.layers.bells <= 0 { continue }
            if !rng.chance((0.62 + 0.3 * density) * (composer.active ? 0.55 : 1)) { continue }
            if rng.chance(0.15) {
                let k = rng.int(loops[i].degrees.count)
                loops[i].degrees[k] += rng.chance(0.5) ? 1 : -1
            }
            // a slow swell over the loop's repeats, so its phrases rise and fall instead of landing at random levels
            loops[i].arc += 0.9
            let swell = 0.8 + 0.2 * sin(loops[i].arc)
            for k in 0..<loops[i].degrees.count {
                let midi = fitToChord(Music.scaleNote(base, m.scale, loops[i].degrees[k]))
                let vel = rng.range(0.55, 0.75) * swell * (k == 0 ? 1 : 0.85 - 0.05 * Double(k))
                let pan = Swift.max(-0.9, Swift.min(0.9, loops[i].pan + mrng.range(-0.08, 0.08)))
                // played by hand: notes after the first sit a touch early or late
                let feel = k == 0 ? 0 : Int((mrng.range(-0.012, 0.02) * sr).rounded())
                let at = sampleClock + Int((loops[i].gaps[k] * stretch * sr).rounded()) + feel
                enqueue(QueuedNote(at: at, midi: midi, vel: vel, pan: pan, kind: .melody, first: k == 0))
            }
            if o.sparkle != "none" && rng.chance(0.18 * density + 0.04) {
                let step = loops[i].degrees[0] + rng.int(3)
                let midi = fitToChord(Music.scaleNote(base + 12, m.scale, step))
                let at = sampleClock + Int((rng.range(0.6, 1.8) * sr).rounded())
                let pan = rng.range(-0.8, 0.8)
                enqueue(QueuedNote(at: at, midi: midi, vel: 0.4, pan: pan, kind: .sparkle, first: false))
            }
        }
    }

    /// The world's own voice: turns the composer's notes into pitches in this soundscape's key and harmony.
    private func runComposer() {
        guard let m = mode, let p = params else { return }
        composer.step(Double(Self.sub) / sr, tempo: p.tempo)
        for n in composer.out {
            var midi: Int
            if n.chord {
                midi = chord[n.deg % 4] + 12 * (n.deg / 4) + 12 * n.octave
            } else {
                midi = Music.scaleNote(m.rootMidi + keyShift + 12 * (1 + n.octave), m.scale, n.deg)
            }
            if n.fit { midi = fitToChord(midi) }
            while midi > 100 { midi -= 12 }
            while midi < 28 { midi += 12 }
            enqueue(QueuedNote(at: sampleClock + Int((n.at * sr).rounded()), midi: midi, vel: n.vel, pan: n.pan, kind: .world, first: false,
                               inst: n.inst, hold: n.hold, echo: n.echo))
        }
    }

    /// Non-chord tones lean onto a nearby chord tone more often than not.
    private func fitToChord(_ midi: Int) -> Int {
        let pc = ((midi % 12) + 12) % 12
        var hit = false
        for c in chord where ((c % 12) + 12) % 12 == pc { hit = true }
        if hit || !rng.chance(0.55) { return midi }
        for d in [-1, 1, -2, 2] {
            let q = (((midi + d) % 12) + 12) % 12
            for c in chord where ((c % 12) + 12) % 12 == q { return midi + d }
        }
        return midi
    }

    private func enqueue(_ note: QueuedNote) {
        var i = noteQueue.count
        while i > 0 && noteQueue[i - 1].at > note.at { i -= 1 }
        noteQueue.insert(note, at: i)
    }

    private func playQueued(_ q: QueuedNote) {
        if let e = q.echo { telemetry.echoes += 1; telemetry.echoAt = e }
        guard let m = mode, let p = params else { return }
        let o = m.orchestra
        let density = p.density
        let width = rng.range(4, 12)
        if q.kind == .chime {
            if let glock = bank[.glock] {
                playSample(.glock, glock, q.midi, vel: q.vel, attack: 0.002, hold: .infinity, release: 1.5, pan: q.pan, width: width, bus: Self.busChime)
                if q.first, let bells = bank[.bells] {
                    playSample(.bells, bells, bells[0].midi, vel: 0.6, attack: 0.002, hold: .infinity, release: 2, pan: 0, width: width, bus: Self.busChime)
                }
            } else {
                playBell(q.midi, ratio: 2, index: 0.9, decay: 3.2, gain: 0.9, pan: q.pan)
            }
            return
        }
        if q.kind == .world {
            let inst = q.inst ?? o.melody
            if let z = bank[inst] {
                let sustained = inst == .flute || inst == .strings
                playSample(inst, z, q.midi, vel: q.vel, attack: sustained ? 0.15 : 0.002, hold: q.hold, release: sustained ? 1.8 : 1.6,
                           pan: q.pan, width: width, bus: Self.busWorld)
            } else {
                playBell(q.midi, ratio: 3.5, index: 0.5, decay: 2.4, gain: q.vel * 0.9, pan: q.pan)
            }
            telemetry.notes += 1
            return
        }
        if q.kind == .pluck {
            let name: Instrument = bank[.glock] != nil ? .glock : (o.sparkleInstrument ?? o.melody)
            if let z = bank[name] {
                playSample(name, z, q.midi, vel: q.vel, attack: 0.002, hold: .infinity, release: 1.8, pan: q.pan, width: width, bus: Self.busChime)
            } else {
                playBell(q.midi, ratio: 3.5, index: 0.6, decay: 2.6, gain: q.vel, pan: q.pan)
            }
            return
        }
        let inst: Instrument = q.kind == .sparkle ? (o.sparkleInstrument ?? o.melody) : o.melody
        if let zones = bank[inst] {
            let sustained = inst == .flute || inst == .strings
            let hold = sustained ? 1.2 + (1 - density) * 1.5 : 2.5 + (1 - density) * 3
            playSample(inst, zones, q.midi, vel: q.vel, attack: sustained ? 0.12 : 0.002, hold: hold,
                       release: sustained ? 1.4 : 1.6, pan: q.pan, width: width, bus: Self.busMelody)
            telemetry.notes += 1
        } else {
            let ratio = m.swing > 0 ? 1.0 : m.reverb > 0.4 ? 3.5 : 2.0
            playBell(q.midi, ratio: ratio, index: 0.4 + bright * 1.3, decay: 1.6 + (1 - density) * 3.6, gain: q.vel * 1.2, pan: q.pan)
        }
    }

    private func playBell(_ midi: Int, ratio: Double, index: Double, decay: Double, gain: Double, pan: Double) {
        let i = freeBell()
        bells[i].start(freq: Music.midiToHz(Double(midi)), ratio: ratio, index: index, decaySec: decay, pan: pan, gain: gain)
        bellPan[i] = panGains(pan)
        telemetry.notes += 1
    }

    private func onTick() {
        guard let m = mode, let p = params else { return }
        let t = tick
        let density = p.density

        if m.layers.arp > 0 && lv.arp > 0.002 && rng.chance((0.55 + density * 0.4) * (1 - 0.7 * p.settle)) {
            let pat = arpPattern
            let n = chord[pat[arpIndex % pat.count]] + ((arpIndex / pat.count) % 2 == 0 ? 12 : 24)
            arpIndex += 1
            let pan = sin(Double(arpIndex) * 0.9) * 0.6
            if let zones = bank[m.orchestra.arp] {
                playSample(m.orchestra.arp, zones, n, vel: t % 4 == 0 ? 0.75 : 0.55, attack: 0.002, hold: 1.4, release: 0.7,
                           pan: pan, width: 5, bus: Self.busArp)
            } else {
                let i = freeBell()
                bells[i].start(freq: Music.midiToHz(Double(n)), ratio: 1, index: 0.5 + bright * 1.4, decaySec: 0.32, pan: pan, gain: 0.6)
                bellPan[i] = panGains(pan)
            }
            telemetry.notes += 1
        }

        if m.layers.pulse > 0 {
            let everyBeat = m.pulseFollows == .cadence
            if (everyBeat && t % 4 == 0) || (!everyBeat && t % 8 == 0) {
                kicks[(t / 4) % 2].trigger(t % 16 == 0 ? 1 : 0.8)
                telemetry.beats += 1
            }
            if t % 4 == 2 {
                let i = freeShaker()
                let pan = rng.range(-0.3, 0.3)
                shakers[i].trigger(freq: everyBeat ? 7000 : 5200, q: 0.9, decaySec: everyBeat ? 0.06 : 0.045,
                                   gain: everyBeat ? 0.9 : 0.45, pan: pan, mode: everyBeat ? 1 : 2)
                shakerPan[i] = panGains(pan)
            }
        } else if t % 4 == 0 {
            telemetry.beats += 1
        }
    }

    private func tickLength() -> Double {
        guard let m = mode, let p = params else { return sr / 8 }
        let base = (60 / p.tempo / 4) * sr
        return tick % 2 == 0 ? base * (1 + m.swing) : base * (1 - m.swing)
    }

    private func control() {
        if let a = blendFrom, let b = goal {
            blendLeft -= Double(Self.sub) / sr
            if blendLeft <= 0 { blendFrom = nil; blendLeft = 0; params = b }
            else { params = blendParams(a, b, 1 - blendLeft / blendSeconds) }
        }
        guard let m = mode, let p = params else { return }
        for (i, k) in LayerName.allCases.enumerated() {
            lv[k] = sm[i].tick(p.layers[k] * (trims[k] ?? 1))
        }
        bright = smBright.tick(p.brightness)
        cutoff = 220 * pow(2, bright * 6.0)
        let intensity = smIntensity.tick(p.intensity)
        let gate = smGate.tick(gateTarget)
        let vol = smVolume.tick(volume)
        gain = intensity * gate * vol
        revMix = smReverb.tick(m.reverb)
        busGain[Self.busPad] = lv.pad * 0.5
        busGain[Self.busBass] = lv.bass * 0.55
        busGain[Self.busMelody] = pow(lv.bells, 0.6) * 0.9
        busGain[Self.busArp] = lv.arp * 0.38
        busGain[Self.busChime] = Swift.max(lv.bells + lv.arp, 0.3) * 0.5
        busGain[Self.busWorld] = (mode?.layers.bells ?? 0) > 0 ? 0.62 : 0.3
        let wc = windCenter.tick(&rng)
        windBp.set(220 + 820 * wc, 1.4)
        windBp2.set(500 + 1400 * wc, 3)
        let eL = waveEnv(wavePhaseL), eR = waveEnv(wavePhaseR)
        waveLpL.set(250 + 2600 * eL * eL, 0.7)
        waveLpR.set(250 + 2600 * eR * eR, 0.7)
        telemetry.wave = (eL + eR) * 0.5
    }

    @inline(__always) private func waveEnv(_ x: Double) -> Double {
        if x < 0.55 { let u = x / 0.55; return u * u * (3 - 2 * u) }
        return exp(-(x - 0.55) * 5.5)
    }

    // MARK: Audio

    /// Render `frames` stereo samples. Pointers may be the same buffer for mono output.
    public func render(left outL: UnsafeMutablePointer<Float>, right outR: UnsafeMutablePointer<Float>, frames: Int) {
        guard let m = mode, params != nil else {
            for n in 0..<frames { outL[n] = 0; outR[n] = 0 }
            return
        }
        let breathInc = m.breathRate > 0 ? (twoPi * (m.breathRate / 60)) / sr : 0
        let dropRate = 38 / sr, crackleRate = 9 / sr, popRate = 0.7 / sr, vinylRate = 4 / sr

        for n in 0..<frames {
            let sc = subCount
            subCount -= 1
            if sc <= 0 {
                subCount = Self.sub - 1
                control()
                runLoops()
                if composer.active && gateTarget > 0 { runComposer() }
                while let q = noteQueue.first, q.at <= sampleClock { noteQueue.removeFirst(); playQueued(q) }
            }
            sampleClock += 1
            let updateFilter = subCount == Self.sub - 1
            let p = params!

            let ct = chordTimer
            chordTimer -= 1
            if ct <= 0 { newChord() }
            let st = samplesToTick
            samplesToTick -= 1
            if st <= 0 {
                onTick()
                tick += 1
                samplesToTick = Int(tickLength().rounded())
            }

            var L = 0.0, R = 0.0

            var breath = 1.0
            if breathInc > 0 {
                breathPhase += breathInc
                if breathPhase > twoPi { breathPhase -= twoPi }
                let b = 0.5 - 0.5 * cos(breathPhase)
                breath = 0.7 + 0.3 * b
                telemetry.breath = b
            } else {
                telemetry.breath = 0
            }

            if lv.pad > 0.0005 {
                let shape = m.padShape * (1 - p.warmth * 0.4)
                let g = lv.pad * 0.42 * breath * (bank[.strings] != nil && m.orchestra.pad == .strings ? m.orchestra.padBlend : 1)
                let shimmer = bright * bright
                for i in 0..<pads.count where pads[i].active {
                    let v = pads[i]
                    v.tick(shape: shape, cutoff: cutoff, updateFilter: updateFilter, shimmer: shimmer)
                    L += v.outL * g * padPan[i].0 * 1.41
                    R += v.outR * g * padPan[i].1 * 1.41
                }
            }

            if lv.bass > 0.0005 {
                bassFreq += (bassTarget - bassFreq) * 0.00004
                bassPhase += twoPi * bassFreq / sr
                if bassPhase > twoPi { bassPhase -= twoPi }
                bassEnv += (1 - bassEnv) * 0.00002
                let ph = bassPhase
                let cello = bank[.strings] != nil && m.orchestra.pad == .strings ? 0.55 : 1.0
                let s = (sin(ph) + 0.28 * sin(2 * ph) + 0.08 * sin(3 * ph)) * lv.bass * 0.16 * bassEnv * breath * cello
                L += s; R += s
            }

            do {
                let g = Swift.max(lv.bells + lv.arp, 0.3) * 0.22
                for i in 0..<bells.count where bells[i].active {
                    let s = bells[i].tick() * g
                    L += s * bellPan[i].0
                    R += s * bellPan[i].1
                }
            }

            for i in 0..<samplers.count where samplers[i].active {
                let v = samplers[i]
                v.tick()
                let bus = samplerBus[i]
                let g = busGain[bus] * (bus <= Self.busBass ? breath : 1)
                L += v.outL * g
                R += v.outR * g
            }

            if lv.pulse > 0.0005 {
                let g = lv.pulse * 0.55
                for k in kicks where k.active { let s = k.tick() * g; L += s; R += s }
                let gs = lv.pulse * 0.12
                for i in 0..<shakers.count where shakers[i].active {
                    let s = shakers[i].tick() * gs
                    L += s * shakerPan[i].0
                    R += s * shakerPan[i].1
                }
            }

            if lv.noise > 0.0005 {
                let g = lv.noise * 0.55
                L += noiseL.tick() * g
                R += noiseR.tick() * g
            }

            if lv.rain > 0.0005 {
                let swell = 0.8 + 0.2 * rainSwell.tick(&rng)
                rainHp.tick(rainNoise.tick())
                rainLp.tick(rainHp.hp)
                let bed = rainLp.lp * lv.rain * 0.5 * swell
                L += bed; R += bed * 0.92
                if rng.next() < dropRate * lv.rain * 1.6 {
                    let i = freeDrop()
                    let pan = rng.range(-0.95, 0.95)
                    let f = rng.range(1600, 4600)
                    let gn = rng.range(0.04, 0.16) * lv.rain
                    drops[i].trigger(freq: f, gain: gn, pan: pan)
                    dropPan[i] = panGains(pan)
                }
                for i in 0..<drops.count where drops[i].active {
                    let s = drops[i].tick()
                    L += s * dropPan[i].0
                    R += s * dropPan[i].1
                }
            }

            if lv.wind > 0.0005 {
                let g = lv.wind * (0.3 + 0.7 * gust.tick(&rng)) * 1.6
                let w = windNoise.tick()
                windBp.tick(w); windBp2.tick(w)
                let s = (windBp.bp + windBp2.bp * 0.25) * g
                L += s; R += s * 0.85
            }

            if lv.waves > 0.0005 {
                wavePhaseL += waveRate / sr
                wavePhaseR += waveRate * 0.97 / sr
                if wavePhaseL >= 1 { wavePhaseL -= 1; waveRate = 1 / rng.range(7.5, 11.5) }
                if wavePhaseR >= 1 { wavePhaseR -= 1 }
                let eL = waveEnv(wavePhaseL), eR = waveEnv(wavePhaseR)
                waveLpL.tick(waveNoiseL.tick())
                waveLpR.tick(waveNoiseR.tick())
                L += waveLpL.lp * lv.waves * (0.12 + 0.88 * eL) * 1.2
                R += waveLpR.lp * lv.waves * (0.12 + 0.88 * eR) * 1.2
            }

            if lv.fire > 0.0005 {
                let fl = 0.6 + 0.4 * fireFlicker.tick(&rng)
                fireLp.tick(fireNoise.tick())
                let roar = fireLp.lp * lv.fire * 0.9 * fl
                L += roar; R += roar
                if rng.next() < crackleRate * lv.fire * 1.5 {
                    let i = freeCrackle()
                    let pan = rng.range(-0.7, 0.7)
                    let f = rng.range(1800, 6500), d = rng.range(0.003, 0.018), gn = rng.range(0.15, 0.55) * lv.fire
                    crackles[i].trigger(freq: f, q: 0.8, decaySec: d, gain: gn, pan: pan, mode: 2)
                    cracklePan[i] = panGains(pan)
                }
                if rng.next() < popRate * lv.fire {
                    let i = freeCrackle()
                    let pan = rng.range(-0.5, 0.5)
                    let f = rng.range(700, 1400)
                    crackles[i].trigger(freq: f, q: 2.5, decaySec: 0.035, gain: 0.7 * lv.fire, pan: pan, mode: 1)
                    cracklePan[i] = panGains(pan)
                }
            }

            if lv.vinyl > 0.0005 {
                hissLp.tick(hissNoise.tick())
                let h = hissLp.lp * lv.vinyl * 0.05
                L += h; R += h
                if rng.next() < vinylRate {
                    let i = freeCrackle()
                    let pan = rng.range(-0.2, 0.2)
                    let f = rng.range(2500, 7000), gn = rng.range(0.2, 0.6) * lv.vinyl
                    crackles[i].trigger(freq: f, q: 0.7, decaySec: 0.002, gain: gn, pan: pan, mode: 2)
                    cracklePan[i] = panGains(pan)
                }
            }

            if lv.fire > 0.0005 || lv.vinyl > 0.0005 {
                for i in 0..<crackles.count where crackles[i].active {
                    let s = crackles[i].tick()
                    L += s * cracklePan[i].0
                    R += s * cracklePan[i].1
                }
            }

            // Nature: birds, stream, thunder, crickets
            if lv.birds > 0.0005 || lv.stream > 0.0005 || lv.thunder > 0.0005 || lv.crickets > 0.0005 {
                let (nl, nr) = extras.nature(NatureLevels(birds: lv.birds, stream: lv.stream, thunder: lv.thunder, crickets: lv.crickets))
                L += nl; R += nr
            }

            // The sea, inside the same space as the music
            if ocean.active {
                let (sl, sr2) = ocean.tick()
                L += sl; R += sr2
            }

            // Orbit: the whole mix circles the head
            if extras.hasOrbit {
                let (ol, or) = extras.spatial(L, R)
                L = ol; R = or
            }

            let rm = revMix
            if rm > 0.001 {
                let (rl, rr) = reverb.tick((L + R) * 0.5)
                L = L * (1 - rm * 0.35) + rl * rm * 0.9
                R = R * (1 - rm * 0.35) + rr * rm * 0.9
            }

            // Steady tones stay dry so the beat is clean
            if extras.hasTone {
                let (tl, tr) = extras.tones()
                L += tl; R += tr
            }

            // Deeper water muffles the sound; the tide opens it a little as it rises
            if ocean.active {
                if updateFilter {
                    let c = 16000 * pow(0.2, oceanDepth) * (0.8 + 0.4 * ocean.tide)
                    mixLpL.set(c, 0.6); mixLpR.set(c, 0.6)
                }
                mixLpL.tick(L); mixLpR.tick(R)
                L = mixLpL.lp; R = mixLpR.lp
            }

            let yl = L - dcLx + 0.9975 * dcLy
            dcLx = L; dcLy = yl
            let yr = R - dcRx + 0.9975 * dcRy
            dcRx = R; dcRy = yr
            let g = gain * 1.8
            let ol = softClip(yl * g), or = softClip(yr * g)
            outL[n] = Float(ol)
            outR[n] = Float(or)
            if updateFilter { telemetry.level = smLevel.tick(abs(ol) + abs(or)) }
        }
    }
}

/// How long a swipe between neighbouring soundscapes glides, in seconds.
public let blendSeconds = 6.0

/// The sound part way from one soundscape to the next (k 0...1, eased so it leaves and lands gently).
public func blendParams(_ a: SoundParams, _ b: SoundParams, _ k: Double) -> SoundParams {
    let e = k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k)
    func mix(_ x: Double, _ y: Double) -> Double { x + (y - x) * e }
    var r = b
    for n in LayerName.allCases { r.layers[n] = mix(a.layers[n], b.layers[n]) }
    r.tempo = mix(a.tempo, b.tempo); r.brightness = mix(a.brightness, b.brightness); r.density = mix(a.density, b.density)
    r.intensity = mix(a.intensity, b.intensity); r.warmth = mix(a.warmth, b.warmth)
    return r
}
