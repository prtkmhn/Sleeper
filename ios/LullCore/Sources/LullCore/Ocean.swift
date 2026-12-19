// The ocean voice layer: whale song, dolphin whistles, sperm-whale clicks, sonar pings, bubbles and the water's
// rumble, chosen by today's animals and coloured by depth, under a slow four-minute tide.
// Mirrors web/src/dsp/ocean.ts. Real-time safe: no allocation inside `tick`.
import Foundation

public struct OceanParams: Equatable, Sendable {
    /// 0 turns the layer off; 1 is full.
    public var amount: Double
    /// 0 at the surface .. 1 on the sea floor.
    public var depth: Double
    /// Today's animals (garden.json ids).
    public var animals: [String]
    public init(amount: Double, depth: Double, animals: [String]) {
        self.amount = amount; self.depth = depth; self.animals = animals
    }
}

private enum Call { case song, low, whistle, click, chime, horn }

private let calls: [String: Call] = [
    "humpback": .song, "blueWhale": .low, "spermWhale": .click, "orca": .whistle, "dolphin": .whistle,
    "beluga": .whistle, "narwhal": .click,
    // the Journey of Life: glassy first cells, ticking trilobites, sea reptiles, and a far foghorn at the end
    "cell": .chime, "trilobite": .click, "ichthyosaur": .whistle, "plesiosaur": .low, "lighthouse": .horn,
]

private let chimeSteps: [Double] = [1, 9.0 / 8, 5.0 / 4, 3.0 / 2, 5.0 / 3, 2]

@inline(__always) private func smoothstep(_ x: Double) -> Double { x * x * (3 - 2 * x) }

/// A sung, gliding tone: one whale phrase or one dolphin whistle.
final class Glide {
    var active = false
    private let sr: Double
    private var ph = 0.0, vph = 0.0, t = 0.0, dur = 1.0
    private var f0 = 100.0, f1 = 100.0, fMid = 100.0, vib = 0.0, vibRate = 5.0, gain = 0.0, harm = 0.3
    var pan = 0.0
    init(_ sr: Double) { self.sr = sr }
    func start(_ f0: Double, _ fMid: Double, _ f1: Double, dur: Double, gain: Double, harm: Double, vib: Double, vibRate: Double, pan: Double, delay: Double = 0) {
        self.f0 = f0; self.fMid = fMid; self.f1 = f1; self.dur = dur; self.gain = gain; self.harm = harm
        self.vib = vib; self.vibRate = vibRate; self.pan = pan; t = -delay; ph = 0; vph = 0; active = true
    }
    @inline(__always) func tick() -> Double {
        if !active { return 0 }
        t += 1 / sr
        if t < 0 { return 0 }
        let p = t / dur
        if p >= 1 { active = false; return 0 }
        let f = p < 0.5 ? f0 + (fMid - f0) * smoothstep(p * 2) : fMid + (f1 - fMid) * smoothstep((p - 0.5) * 2)
        vph += twoPi * vibRate / sr
        if vph > twoPi { vph -= twoPi }
        ph += twoPi * f * (1 + vib * sin(vph)) / sr
        if ph > twoPi * 64 { ph -= twoPi * 64 }
        let env = pow(sin(Double.pi * p), 1.5)
        let s = sin(ph) + harm * sin(ph * 2 + 0.6) + harm * 0.4 * sin(ph * 3 + 1.1)
        return s * env * gain
    }
}

/// A short ringing blip: a bubble, a sonar ping, or one click.
final class Blip {
    var active = false
    private let sr: Double
    private var ph = 0.0, f = 0.0, rise = 1.0, amp = 0.0, decay = 0.0
    var pan = 0.0
    init(_ sr: Double) { self.sr = sr }
    func start(_ freq: Double, rise risePerSec: Double, seconds: Double, gain: Double, pan: Double) {
        f = freq; rise = exp(log(1 + risePerSec) / sr); amp = gain
        decay = exp(-6.9 / (seconds * sr)); self.pan = pan; ph = 0; active = true
    }
    @inline(__always) func tick() -> Double {
        if !active { return 0 }
        ph += twoPi * f / sr
        if ph > twoPi { ph -= twoPi }
        f *= rise
        amp *= decay
        if amp < 0.0002 { active = false }
        return sin(ph) * amp
    }
}

final class Ocean {
    private let sr: Double
    private var rng: Rng
    private var glides: [Glide] = []
    private var blips: [Blip] = []
    private let rumble: ColoredNoise, swish: ColoredNoise
    private let rumbleLp: Svf, swishBp: Svf
    private var amount = 0.0, amountS = 0.0, depth = 0.5
    private var kinds: [Call] = []
    private var nextCall = 0, clickLeft = 0, clickNext = 0, nextPing = 0
    private var clickGap = 0.0, clickPan = 0.0, tidePh = 0.0
    /// Notes of a glassy chime waiting to ring, counted down in samples; -1 is a free slot.
    private var chimeAt = [Int](repeating: -1, count: 6)
    private var chimeF = [Double](repeating: 0, count: 6)
    private var chimePan = [Double](repeating: 0, count: 6)
    /// 0..1, the slow swell of the tide.
    private(set) var tide = 0.5
    private static let tideSeconds = 240.0

    init(_ sr: Double, seed: UInt32) {
        self.sr = sr
        rng = Rng(seed: seed &* 13 &+ 5)
        rumble = ColoredNoise(sr, seed &* 13 &+ 6); rumble.setColor(.brown)
        swish = ColoredNoise(sr, seed &* 13 &+ 7); swish.setColor(.pink)
        rumbleLp = Svf(sr); rumbleLp.set(110, 0.7)
        swishBp = Svf(sr); swishBp.set(900, 0.5)
        for _ in 0..<6 { glides.append(Glide(sr)) }
        for _ in 0..<24 { blips.append(Blip(sr)) }
        tidePh = rng.next() * twoPi
        nextCall = Int(sr * rng.range(4, 9))
        nextPing = Int(sr * rng.range(10, 20))
    }

    var active: Bool { amount > 0 || amountS > 0.0005 }

    /// The next animal call comes now.
    func callSoon() { nextCall = Swift.min(nextCall, Int((sr * 0.25).rounded())) }

    func set(_ p: OceanParams) {
        amount = max(0, min(1, p.amount))
        depth = max(0, min(1, p.depth))
        kinds = p.animals.compactMap { calls[$0] }
    }

    private func freeGlide() -> Glide? { glides.first { !$0.active } }
    private func freeBlip() -> Blip { blips.first { !$0.active } ?? blips[0] }

    private func call() {
        let kind = kinds.isEmpty ? Call.song : kinds[rng.int(kinds.count)]
        let pan = rng.range(-0.8, 0.8)
        switch kind {
        case .song, .low:
            let low = kind == .low
            let base = low ? rng.range(70, 95) : rng.range(140, 320)
            let mid = base * (low ? 0.92 : rng.range(1.3, 2.2)), end = base * (low ? 0.85 : rng.range(0.6, 1.1))
            let dur = low ? rng.range(6, 9) : rng.range(2.5, 5), vr = rng.range(3, 6)
            freeGlide()?.start(base, mid, end, dur: dur, gain: low ? 0.16 : 0.09, harm: low ? 0.5 : 0.35,
                               vib: low ? 0.004 : 0.012, vibRate: vr, pan: pan)
            if !low && rng.chance(0.6) {
                let m2 = base * rng.range(1.8, 2.6), d2 = rng.range(1.8, 3.2), delay = rng.range(1.5, 3)
                freeGlide()?.start(base * 1.5, m2, base * 1.2, dur: d2, gain: 0.06, harm: 0.3, vib: 0.015, vibRate: 5, pan: -pan, delay: delay)
            }
        case .whistle:
            let n = 2 + rng.int(2)
            for i in 0..<n {
                guard let g = freeGlide() else { break }
                let f = rng.range(5000, 9000)
                let m = f * rng.range(1.1, 1.5), e = f * rng.range(0.7, 1.05), d = rng.range(0.25, 0.7), vr = rng.range(14, 30)
                g.start(f, m, e, dur: d, gain: 0.018, harm: 0.05, vib: 0.02, vibRate: vr, pan: pan, delay: Double(i) * rng.range(0.3, 0.6))
            }
        case .chime:
            let n = 3 + rng.int(3)
            let root = rng.range(1500, 2100)
            for i in 0..<n {
                chimeAt[i] = Int((sr * (Double(i) * rng.range(0.18, 0.42))).rounded())
                chimeF[i] = root * chimeSteps[rng.int(chimeSteps.count)]
                chimePan[i] = max(-1, min(1, pan + rng.range(-0.3, 0.3)))
            }
        case .horn:
            let d1 = rng.range(3.2, 4.2)
            freeGlide()?.start(131, 129, 127, dur: d1, gain: 0.05, harm: 0.9, vib: 0.002, vibRate: 0.6, pan: pan * 0.5)
            let d2 = rng.range(3.0, 3.8), delay = rng.range(4.4, 5.2)
            freeGlide()?.start(98, 97, 96, dur: d2, gain: 0.045, harm: 0.9, vib: 0.002, vibRate: 0.6, pan: pan * 0.5, delay: delay)
        case .click:
            clickLeft = 10 + rng.int(14)
            clickGap = rng.range(0.25, 0.45)
            clickNext = 0
            clickPan = pan
        }
    }

    /// The ocean for one sample, stereo.
    @inline(__always) func tick() -> (Double, Double) {
        amountS += (amount - amountS) * 0.00002
        if amountS < 0.0005 && amount == 0 { tide = 0.5; return (0, 0) }
        let a = amountS, d = depth
        tidePh += twoPi / (Self.tideSeconds * sr)
        if tidePh > twoPi { tidePh -= twoPi }
        tide = 0.5 - 0.5 * cos(tidePh)
        let swell = 0.6 + 0.4 * tide

        nextCall -= 1
        if nextCall <= 0 {
            call()
            nextCall = Int(sr * rng.range(14, 34) * (1.3 - 0.5 * tide))
        }
        for i in 0..<6 where chimeAt[i] >= 0 {
            if chimeAt[i] == 0 { freeBlip().start(chimeF[i], rise: 0, seconds: rng.range(1.2, 2.2), gain: 0.022, pan: chimePan[i]) }
            chimeAt[i] -= 1
        }
        if clickLeft > 0 {
            clickNext -= 1
            if clickNext <= 0 {
                freeBlip().start(rng.range(2400, 3400), rise: 0, seconds: 0.012, gain: 0.05, pan: clickPan)
                clickLeft -= 1
                clickGap *= 0.93
                clickNext = Int(sr * clickGap)
            }
        }
        nextPing -= 1
        if nextPing <= 0 {
            if d > 0.45 { freeBlip().start([1320.0, 1480, 1760][rng.int(3)], rise: 0, seconds: 2.4, gain: 0.035 * d, pan: rng.range(-0.4, 0.4)) }
            nextPing = Int(sr * rng.range(18, 40))
        }
        if rng.next() < (2.2 - 1.9 * d) * swell / sr {
            let n = rng.chance(0.3) ? 3 : 1
            for _ in 0..<n {
                let f = rng.range(500, 1800) * (1 - 0.4 * d), r = rng.range(2, 5), s = rng.range(0.03, 0.07)
                let g = rng.range(0.02, 0.05), p = rng.range(-0.7, 0.7)
                freeBlip().start(f, rise: r, seconds: s, gain: g, pan: p)
            }
        }

        var L = 0.0, R = 0.0
        for g in glides where g.active {
            let s = g.tick()
            L += s * (0.5 - g.pan * 0.5); R += s * (0.5 + g.pan * 0.5)
        }
        for b in blips where b.active {
            let s = b.tick()
            L += s * (0.5 - b.pan * 0.5); R += s * (0.5 + b.pan * 0.5)
        }
        rumbleLp.tick(rumble.tick())
        swishBp.tick(swish.tick())
        let bed = rumbleLp.lp * (0.1 + 0.35 * d) * swell + swishBp.bp * 0.02 * (1 - d) * swell
        return ((L + bed) * a, (R + bed) * a)
    }
}
