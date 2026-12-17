// LullEngine: the generative soundscape synth. Mirrors web/src/dsp/engine.ts so the
// iPhone and the browser make the same music from the same mode spec.
// Real-time safe: no allocation, no locks inside `render`.
import Foundation

public struct EngineTelemetry: Equatable, Sendable {
    public var level = 0.0, breath = 0.0
    public var chord = 0, notes = 0, beats = 0
    public var wave = 0.0
    public init() {}
}

public final class LullEngine {
    private static let sub = 32

    public let sr: Double
    private var rng: Rng
    public private(set) var mode: ModeSpec?
    private var params: SoundParams?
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
    private var dcLx = 0.0, dcLy = 0.0, dcRx = 0.0, dcRy = 0.0

    private var sm: [OnePole] = []          // indexed by LayerName.allCases order
    private var lv = Layers()
    private let smBright, smIntensity, smGate, smVolume, smReverb, smLevel: OnePole
    private var cutoff = 1000.0, bright = 0.5, gain = 0.0, revMix = 0.3

    private var samplesToTick = 0, tick = 0, chordTimer = 0, chordIndex = 0
    private var chord = [0, 0, 0, 0]
    private var melodyStep = 0, arpIndex = 0
    private var breathPhase = 0.0, wavePhaseL = 0.0, wavePhaseR = 0.42, waveRate = 1.0 / 9.0
    private var subCount = 0
    private var chimeAt = [Int](repeating: 0, count: 8), chimeMidi = [Int](repeating: 0, count: 8), chimeCount = 0
    private var sampleClock = 0

    public private(set) var telemetry = EngineTelemetry()

    public init(sampleRate: Double, seed: UInt32 = 1) {
        // Build everything in locals first: a class may not touch `self` until every
        // stored property is set.
        let sr = sampleRate
        self.sr = sr
        rng = Rng(seed: seed)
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
        let ctl = sr / Double(LullEngine.sub)
        smBright = OnePole(ctl, 0.15); smIntensity = OnePole(ctl, 0.2); smGate = OnePole(ctl, 0.35)
        smVolume = OnePole(ctl, 4); smReverb = OnePole(ctl, 0.2); smLevel = OnePole(ctl, 3)
        // All stored properties are set; now the voice pools.
        for _ in LayerName.allCases { sm.append(OnePole(ctl, 0.25)) }
        for _ in 0..<12 { pads.append(PadVoice(sr)); padPan.append((0, 0)) }
        for _ in 0..<24 { bells.append(BellVoice(sr)); bellPan.append((0, 0)) }
        for _ in 0..<2 { kicks.append(KickVoice(sr)) }
        for i in 0..<4 { shakers.append(BurstVoice(sr, seed: UInt32(1000 + i))); shakerPan.append((0, 0)) }
        for _ in 0..<24 { drops.append(DropVoice(sr)); dropPan.append((0, 0)) }
        for i in 0..<16 { crackles.append(BurstVoice(sr, seed: UInt32(2000 + i))); cracklePan.append((0, 0)) }
    }

    // MARK: Control (call from the audio thread, or guard with your own lock)

    public func setMode(_ m: ModeSpec, _ p: SoundParams) {
        let first = mode == nil
        mode = m
        params = p
        noiseColor = m.noiseColor
        noiseL.setColor(m.noiseColor); noiseR.setColor(m.noiseColor)
        chordTimer = 0
        chordIndex = 0
        melodyStep = m.scale.count + 2
        if first { smBright.y = p.brightness; smReverb.y = m.reverb }
    }
    public func setParams(_ p: SoundParams) { params = p }
    public func setTrims(_ t: LayerTrims) { trims = t }
    public func setVolume(_ v: Double) { volume = Swift.max(0, Swift.min(1, v)) }
    public func setNoiseColor(_ c: NoiseColor) { noiseColor = c; noiseL.setColor(c); noiseR.setColor(c) }
    public func play() { gateTarget = 1 }
    public func pause() { gateTarget = 0 }
    public var isSilent: Bool { gateTarget == 0 && smGate.y < 0.0005 }

    /// Three soft rising bells: marks a focus break, its end, or a timer.
    public func chime() {
        guard let m = mode else { return }
        let base = m.rootMidi + 24
        for (i, step) in [0, 2, 4].enumerated() where chimeCount < chimeAt.count {
            chimeAt[chimeCount] = sampleClock + Int((Double(i) * 0.22 * sr).rounded())
            chimeMidi[chimeCount] = Music.scaleNote(base, m.scale, step)
            chimeCount += 1
        }
    }

    // MARK: Scheduling

    private func newChord() {
        guard let m = mode else { return }
        chordIndex = Music.nextChordIndex(chordIndex, m.progression.count, &rng)
        if telemetry.beats == 0 && telemetry.notes == 0 { chordIndex = 0 }
        let degree = m.progression[chordIndex]
        let notes = Music.chordNotes(m.rootMidi + 12, m.scale, degree, size: 4)
        for i in 0..<4 { chord[i] = notes[i % notes.count] }
        for p in pads where p.active && !p.releasing { p.release() }
        let attack = m.chordSeconds * 0.42
        let release = m.chordSeconds * 0.75
        if m.layers.pad > 0 {
            for i in 0..<notes.count {
                let vi = freePad()
                let pan = (Double(i) / Double(Swift.max(1, notes.count - 1)) - 0.5) * 1.5 + rng.range(-0.15, 0.15)
                let det = rng.range(5, 11)
                let ph = rng.next()
                pads[vi].start(freq: Music.midiToHz(Double(notes[i])), attack: attack, release: release, detuneCents: det, pan: pan, seedPhase: ph)
                padPan[vi] = panGains(Swift.max(-1, Swift.min(1, pan)))
            }
        }
        bassTarget = Music.midiToHz(Double(Music.scaleNote(m.rootMidi - 12, m.scale, degree)))
        chordTimer = Int((m.chordSeconds * sr * rng.range(0.85, 1.15)).rounded())
        telemetry.chord = chordIndex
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

        if m.layers.bells > 0 && lv.bells > 0.002 {
            let onBeat = t % 4 == 0
            let prob = density * (onBeat ? 0.3 : 0.08)
            if rng.chance(prob) {
                let lo = m.scale.count, hi = m.scale.count * 2 + 2
                melodyStep = Music.nextMelodyStep(melodyStep, lo, hi, &rng)
                var midi = Music.scaleNote(m.rootMidi + 12, m.scale, melodyStep)
                if rng.chance(0.4) { midi = chord[rng.int(4)] + 12 }
                let ratio = m.swing > 0 ? 1.0 : m.reverb > 0.4 ? 3.5 : 2.0
                let index = 0.4 + bright * 1.3
                let decay = 1.6 + (1 - density) * 3.6
                let g = rng.range(0.5, 1)
                let pan = rng.range(-0.75, 0.75)
                playBell(midi, ratio: ratio, index: index, decay: decay, gain: g, pan: pan)
            }
        }

        if m.layers.arp > 0 && lv.arp > 0.002 && rng.chance(0.55 + density * 0.4) {
            let n = chord[arpIndex % 4] + ((arpIndex / 4) % 2 == 0 ? 12 : 24)
            arpIndex += 1
            let i = freeBell()
            let pan = sin(Double(arpIndex) * 0.9) * 0.6
            bells[i].start(freq: Music.midiToHz(Double(n)), ratio: 1, index: 0.5 + bright * 1.4, decaySec: 0.32, pan: pan, gain: 0.6)
            bellPan[i] = panGains(pan)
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

    private func popChime() {
        guard chimeCount > 0, chimeAt[0] <= sampleClock else { return }
        let midi = chimeMidi[0]
        for i in 1..<chimeCount { chimeAt[i - 1] = chimeAt[i]; chimeMidi[i - 1] = chimeMidi[i] }
        chimeCount -= 1
        let pan = (rng.next() - 0.5) * 0.6
        playBell(midi, ratio: 2, index: 0.9, decay: 3.2, gain: 0.9, pan: pan)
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
                popChime()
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
                let g = lv.pad * 0.42 * breath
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
                let s = (sin(ph) + 0.28 * sin(2 * ph) + 0.08 * sin(3 * ph)) * lv.bass * 0.16 * bassEnv * breath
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

            let rm = revMix
            if rm > 0.001 {
                let (rl, rr) = reverb.tick((L + R) * 0.5)
                L = L * (1 - rm * 0.35) + rl * rm * 0.9
                R = R * (1 - rm * 0.35) + rr * rm * 0.9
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
