// Extras: nature sounds, steady tones and the spatial orbit. Mirrors web/src/dsp/extras.ts,
// same order of operations, its own random stream so the core music is unchanged.
import Foundation

struct NatureLevels { var birds = 0.0, stream = 0.0, thunder = 0.0, crickets = 0.0 }

final class Extras {
    private struct Chirp { var active = false, t = 0.0, dur = 0.0, f0 = 0.0, f1 = 0.0, phase = 0.0, vib = 0.0, gain = 0.0, pl = 0.0, pr = 0.0 }
    private static let on = 0.0005
    private let sr: Double
    private var rng: Rng
    // birds
    private var chirps = [Chirp](repeating: Chirp(), count: 8)
    private var birdTimer: Int
    private var phraseLeft = 0, phraseKind = 0, nextChirp = 0
    private var phraseBase = 3000.0, phrasePan = 0.0
    // stream
    private let streamNoise, bedNoise: ColoredNoise
    private let streamBp: [Svf]
    private let bedHp: Svf
    private var streamC = [0.5, 0.5, 0.5], streamT = [0.5, 0.5, 0.5]
    private var streamCount = 0
    private static let streamBases = [700.0, 1300.0, 2400.0], streamGains = [0.5, 0.35, 0.25]
    // thunder
    private let thunderNoise, crackNoise: ColoredNoise
    private let thunderLp, crackBp: Svf
    private var thunderTimer: Int
    private var thunderEnv = 0.0, thunderAtt = 0.0, thunderDecay = 0.9999, crackEnv = 0.0, thunderPan = 0.0
    private let crackDecay: Double
    // crickets
    private var crPhase = [0.0, 0.0, 0.0], crPos = [0.0, 0.0, 0.0]
    private var crFreq = [4300.0, 4700.0, 5100.0]
    private let crPeriod = [0.9, 1.15, 1.37], crPan = [-0.6, 0.1, 0.7]
    private let leafNoise: ColoredNoise
    private let leafBp: Svf
    private var leafLevel = 0.5, leafTarget = 0.5
    // tones
    private var tone: ToneSpec?
    private var lastTone: ToneSpec?
    private var toneLevel = 0.0
    private var tonePhL = [0.0, 0.0, 0.0, 0.0], tonePhR = [0.0, 0.0, 0.0, 0.0]
    private var amPhase = 0.0
    // orbit
    private var orbit: OrbitSpec?
    private var orbitDepth = 0.0, theta = 0.0, backL = 0.0, backR = 0.0
    private let dly = DelayLine(128)

    init(_ sr: Double, seed: UInt32) {
        self.sr = sr
        rng = Rng(seed: seed &* 977 &+ 13)
        birdTimer = Int((sr * 1.5).rounded())
        let s = seed &* 11
        func noise(_ k: UInt32, _ c: NoiseColor) -> ColoredNoise { let n = ColoredNoise(sr, s &+ k); n.setColor(c); return n }
        func svf(_ f: Double, _ q: Double) -> Svf { let v = Svf(sr); v.set(f, q); return v }
        streamNoise = noise(1, .white)
        bedNoise = noise(2, .pink)
        streamBp = [Svf(sr), Svf(sr), Svf(sr)]
        bedHp = svf(300, 0.7)
        thunderNoise = noise(3, .brown)
        crackNoise = noise(4, .white)
        thunderLp = svf(200, 0.8)
        crackBp = svf(1500, 1)
        thunderTimer = Int((sr * 6).rounded())
        crackDecay = exp(-1 / (sr * 0.25))
        leafNoise = noise(5, .pink)
        leafBp = svf(3000, 0.8)
        for i in 0..<3 {
            crFreq[i] += rng.range(-150, 150)
            crPos[i] = rng.range(0, crPeriod[i])
        }
    }

    func setTone(_ t: ToneSpec?) {
        if let t, !t.freqs.isEmpty { tone = t; lastTone = t } else { tone = nil }
    }
    func setOrbit(_ o: OrbitSpec?) { orbit = o }
    var hasTone: Bool { tone != nil || toneLevel > Self.on }
    var hasOrbit: Bool { orbit != nil || orbitDepth > Self.on }

    /// Nature sounds for one sample.
    func nature(_ lv: NatureLevels) -> (Double, Double) {
        var L = 0.0, R = 0.0

        if lv.birds > Self.on {
            birdTimer -= 1
            if birdTimer <= 0 {
                phraseLeft = 3 + rng.int(5)
                phraseBase = rng.range(2600, 5200)
                phrasePan = rng.range(-0.9, 0.9)
                phraseKind = rng.int(3)
                nextChirp = 0
                birdTimer = Int(((sr * rng.range(1.5, 6)) / (0.3 + lv.birds)).rounded())
            }
            if phraseLeft > 0 {
                nextChirp -= 1
                if nextChirp <= 0 {
                    var ci = 0
                    for i in 0..<chirps.count where !chirps[i].active { ci = i; break }
                    var c = chirps[ci]
                    c.active = true
                    c.t = 0
                    c.dur = rng.range(0.04, 0.14)
                    c.f0 = phraseBase * rng.range(0.9, 1.15)
                    c.f1 = phraseKind == 0 ? c.f0 * 0.6 : phraseKind == 1 ? c.f0 * 1.3 : c.f0 * rng.range(0.95, 1.05)
                    c.gain = rng.range(0.05, 0.12)
                    let pan = phrasePan + rng.range(-0.1, 0.1)
                    let a = (Swift.min(1, Swift.max(-1, pan)) + 1) * 0.25 * Double.pi
                    c.pl = cos(a)
                    c.pr = sin(a)
                    chirps[ci] = c
                    nextChirp = Int((c.dur * sr + sr * rng.range(0.03, 0.12)).rounded())
                    phraseLeft -= 1
                }
            }
            let g = lv.birds * 0.9
            for i in 0..<chirps.count where chirps[i].active {
                let u = chirps[i].t / chirps[i].dur
                if u >= 1 { chirps[i].active = false; continue }
                chirps[i].vib += twoPi * 28 / sr
                let f = (chirps[i].f0 + (chirps[i].f1 - chirps[i].f0) * u) * (1 + 0.025 * sin(chirps[i].vib))
                chirps[i].phase += twoPi * f / sr
                if chirps[i].phase > twoPi { chirps[i].phase -= twoPi }
                let e = sin(Double.pi * u)
                let s = sin(chirps[i].phase) * e * e * chirps[i].gain * g
                L += s * chirps[i].pl
                R += s * chirps[i].pr
                chirps[i].t += 1 / sr
            }
        }

        if lv.stream > Self.on {
            streamCount -= 1
            if streamCount <= 0 {
                streamCount = Int((sr * 0.09).rounded())
                for i in 0..<3 { streamT[i] = rng.next() }
            }
            let w = streamNoise.tick()
            var s = 0.0
            for i in 0..<3 {
                streamC[i] += (streamT[i] - streamC[i]) * 0.0009
                if streamCount & 15 == 0 { streamBp[i].set(Self.streamBases[i] * (0.7 + 0.6 * streamC[i]), 6) }
                streamBp[i].tick(w)
                s += streamBp[i].bp * Self.streamGains[i]
            }
            bedHp.tick(bedNoise.tick())
            let bed = bedHp.hp * 0.18
            L += (s * 0.9 + bed) * lv.stream
            R += (s * 0.75 + bed * 0.9) * lv.stream
        }

        if lv.thunder > Self.on {
            thunderTimer -= 1
            if thunderTimer <= 0 {
                thunderEnv = 1
                thunderAtt = 0
                crackEnv = rng.next() < 0.5 ? 1 : 0
                thunderDecay = exp(-1 / (sr * rng.range(3, 7)))
                thunderPan = rng.range(-0.6, 0.6)
                thunderTimer = Int(((sr * rng.range(18, 45)) / (0.4 + lv.thunder)).rounded())
            }
            if thunderEnv > 0.0001 {
                thunderAtt += (1 - thunderAtt) * (1 / (sr * 0.4))
                thunderEnv *= thunderDecay
                thunderLp.tick(thunderNoise.tick())
                var s = thunderLp.lp * thunderEnv * thunderAtt * 1.6
                if crackEnv > 0.0001 {
                    crackEnv *= crackDecay
                    crackBp.tick(crackNoise.tick())
                    s += crackBp.bp * crackEnv * 0.35
                }
                s *= lv.thunder
                L += s * (1 - thunderPan * 0.5)
                R += s * (1 + thunderPan * 0.5)
            }
        }

        if lv.crickets > Self.on {
            let dt = 1 / sr
            for i in 0..<3 {
                crPos[i] += dt
                if crPos[i] >= crPeriod[i] { crPos[i] -= crPeriod[i] }
                crPhase[i] += twoPi * crFreq[i] / sr
                if crPhase[i] > twoPi { crPhase[i] -= twoPi }
                let pos = crPos[i]
                let k = (pos / 0.05).rounded(.down)
                let inP = pos - k * 0.05
                if k < 3 && inP < 0.03 {
                    let e = sin(Double.pi * inP / 0.03)
                    let s = sin(crPhase[i]) * e * lv.crickets * 0.035
                    L += s * (1 - crPan[i]) * 0.7
                    R += s * (1 + crPan[i]) * 0.7
                }
            }
            leafLevel += (leafTarget - leafLevel) * 0.00002
            if rng.next() < 0.5 / sr { leafTarget = rng.next() }
            leafBp.tick(leafNoise.tick())
            let leaf = leafBp.bp * (0.3 + 0.7 * leafLevel) * lv.crickets * 0.12
            L += leaf
            R += leaf * 0.9
        }
        return (L, R)
    }

    /// Moves the music around the head: level and time differences between the ears, duller from behind.
    func spatial(_ L: Double, _ R: Double) -> (Double, Double) {
        let target = orbit?.depth ?? 0
        orbitDepth += (target - orbitDepth) * 0.00003
        let m = (L + R) * 0.5
        dly.write(m)
        if let o = orbit {
            theta += twoPi * o.rate / sr
            if theta > twoPi { theta -= twoPi }
        }
        let p = sin(theta)
        let front = cos(theta)
        let ap = abs(p)
        let far = 1 - 0.45 * ap
        let late = dly.read(1 + 0.0007 * sr * ap) * far
        let pl = p >= 0 ? late : m
        let pr = p >= 0 ? m : late
        let c = 1 - 0.75 * Swift.max(0, -front)
        backL += (pl - backL) * c
        backR += (pr - backR) * c
        let d = orbitDepth
        return (L * (1 - d) + backL * d * 1.2, R * (1 - d) + backR * d * 1.2)
    }

    /// The steady tones (binaural beat, masking tone, Solfeggio).
    func tones() -> (Double, Double) {
        guard let t = tone ?? lastTone else { return (0, 0) }
        let target = tone != nil ? t.level : 0
        toneLevel += (target - toneLevel) * 0.00004
        amPhase += twoPi * t.amRate / sr
        if amPhase > twoPi { amPhase -= twoPi }
        let am = 1 - t.amDepth * (0.5 - 0.5 * cos(amPhase))
        let n = Swift.min(4, t.freqs.count)
        let g = (toneLevel * am * 0.3) / Double(n)
        var L = 0.0, R = 0.0
        for i in 0..<n {
            tonePhL[i] += twoPi * t.freqs[i] / sr
            if tonePhL[i] > twoPi { tonePhL[i] -= twoPi }
            tonePhR[i] += twoPi * (t.freqs[i] + t.beat) / sr
            if tonePhR[i] > twoPi { tonePhR[i] -= twoPi }
            L += sin(tonePhL[i])
            R += sin(tonePhR[i])
        }
        return (L * g, R * g)
    }
}
