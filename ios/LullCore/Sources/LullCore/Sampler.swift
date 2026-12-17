import Foundation

// Sampler: plays real instrument recordings with pitch shifting, seamless baked loops for
// sustained notes, a soft two-pole tone filter and a slightly delayed second read head for width.
// Line-for-line port of web/src/dsp/sampler.ts.

public struct SampleZone: Sendable {
    public var midi: Int
    /// Measured pitch error of the recording in semitones.
    public var tune: Double
    public var data: [Float]
    public var rate: Double
    public var loopStart: Int?
    public var loopEnd: Int?
    public init(midi: Int, tune: Double, data: [Float], rate: Double, loopStart: Int? = nil, loopEnd: Int? = nil) {
        self.midi = midi; self.tune = tune; self.data = data; self.rate = rate
        self.loopStart = loopStart; self.loopEnd = loopEnd
    }
}

public typealias SampleBank = [Instrument: [SampleZone]]

/// Nearest recorded note; ties go to the lower zone.
func pickZone(_ zones: [SampleZone], _ midi: Int) -> Int {
    var best = 0
    var bestD = abs(midi - zones[0].midi)
    for i in 1..<zones.count {
        let d = abs(midi - zones[i].midi)
        if d < bestD { best = i; bestD = d }
    }
    return best
}

private func toneRange(_ inst: Instrument) -> (Double, Double) {
    switch inst {
    case .piano: return (1100, 5200)
    case .strings: return (1300, 5600)
    case .harp: return (2200, 6800)
    case .glock: return (3000, 7000)
    case .flute: return (2000, 6000)
    case .pizz: return (1200, 4200)
    case .marimba: return (1600, 5200)
    case .bells: return (2600, 7400)
    }
}

final class SamplerVoice {
    var active = false, releasing = false
    var age = 0
    var outL = 0.0, outR = 0.0
    private let sr: Double
    private var data: [Float] = []
    private var loopStart = -1.0, loopEnd = -1.0
    private var posL = 0.0, posR = 0.0, inc = 0.0
    private var env = 0.0, attackInc = 1.0, releaseMul = 0.9999
    private var holdLeft = 0, gain = 0.0, gl = 0.7, gr = 0.7, a = 0.5
    private var l1 = 0.0, l2 = 0.0, r1 = 0.0, r2 = 0.0
    private var delay = 0

    init(_ sr: Double) { self.sr = sr }

    func start(_ inst: Instrument, _ zone: SampleZone, midi: Int, velocity: Double, attack: Double, hold: Double,
               release: Double, pan: Double, bright: Double, widthMs: Double, delaySec: Double) {
        data = zone.data
        if let s = zone.loopStart, let e = zone.loopEnd { loopStart = Double(s); loopEnd = Double(e) } else { loopStart = -1; loopEnd = -1 }
        inc = pow(2, (Double(midi - zone.midi) - zone.tune) / 12) * (zone.rate / sr)
        posL = 0
        posR = -(widthMs / 1000) * zone.rate
        env = 0
        attackInc = 1 / Swift.max(1, attack * sr)
        releaseMul = exp(-6.9 / Swift.max(1, release * sr))
        holdLeft = hold.isFinite ? Int((hold * sr).rounded()) : -1
        gain = 0.25 + 0.75 * velocity * velocity
        let ang = (Swift.max(-1, Swift.min(1, pan)) + 1) * Double.pi / 4
        gl = cos(ang); gr = sin(ang)
        let (lo, span) = toneRange(inst)
        let cutoff = Swift.min(0.45 * sr, lo + span * (0.35 * bright + 0.65 * bright * velocity) + 400 * velocity)
        a = 1 - exp(-2 * Double.pi * cutoff / sr)
        l1 = 0; l2 = 0; r1 = 0; r2 = 0
        delay = Swift.max(0, Int((delaySec * sr).rounded()))
        active = true; releasing = false; age = 0
    }

    func stop() { releasing = true }

    @inline(__always) private func read(_ p: Double) -> Double {
        if p < 0 { return 0 }
        let i = Int(p.rounded(.down))
        let f = p - Double(i)
        let n = data.count
        let x0 = i > 0 && i - 1 < n ? Double(data[i - 1]) : 0
        let x1 = i < n ? Double(data[i]) : 0
        let x2 = i + 1 < n ? Double(data[i + 1]) : 0
        let x3 = i + 2 < n ? Double(data[i + 2]) : 0
        let c1 = 0.5 * (x2 - x0)
        let c2 = x0 - 2.5 * x1 + 2 * x2 - 0.5 * x3
        let c3 = 0.5 * (x3 - x0) + 1.5 * (x1 - x2)
        return ((c3 * f + c2) * f + c1) * f + x1
    }

    @inline(__always) private func advance(_ p: Double) -> Double {
        var q = p + inc
        if loopEnd >= 0 && q >= loopEnd { q -= loopEnd - loopStart }
        return q
    }

    func tick() {
        guard active else { outL = 0; outR = 0; return }
        if delay > 0 { delay -= 1; outL = 0; outR = 0; return }
        age += 1
        if holdLeft > 0 {
            holdLeft -= 1
            if holdLeft == 0 { releasing = true }
        }
        if releasing {
            env *= releaseMul
            if env < 0.0003 { active = false; outL = 0; outR = 0; return }
        } else if env < 1 {
            env = Swift.min(1, env + attackInc)
        }
        let sl = read(posL), sr2 = read(posR)
        posL = advance(posL); posR = advance(posR)
        if loopEnd < 0 && posL >= Double(data.count) { active = false; outL = 0; outR = 0; return }
        l1 += a * (sl - l1); l2 += a * (l1 - l2)
        r1 += a * (sr2 - r1); r2 += a * (r1 - r2)
        let g = env * gain
        outL = l2 * g * gl * 1.41
        outR = (0.6 * l2 + 0.4 * r2) * g * gr * 1.41
    }
}

/// Moves each voice of the last chord to the nearest note of the new chord (smallest total motion), inside [lo, hi].
public func voiceLead(_ prev: [Int], _ chord: [Int], _ lo: Int, _ hi: Int) -> [Int] {
    let pcs = chord.map { (($0 % 12) + 12) % 12 }
    if prev.count != pcs.count {
        return chord.map { c -> Int in
            var x = c
            while x < lo { x += 12 }
            while x > hi { x -= 12 }
            return x
        }.sorted()
    }
    func near(_ from: Int, _ pc: Int) -> Int {
        var x = from - ((((from - pc) % 12) + 12) % 12)
        if from - x > 6 { x += 12 }
        while x < lo { x += 12 }
        while x > hi { x -= 12 }
        return x
    }
    var best: [Int] = []
    var bestCost = Int.max
    var used = [Bool](repeating: false, count: pcs.count)
    var acc: [Int] = []
    func perm() {
        if acc.count == pcs.count {
            let out = acc.enumerated().map { near(prev[$0.offset], $0.element) }
            var cost = 0
            for i in 0..<out.count { cost += abs(out[i] - prev[i]) }
            cost += (out.count - Set(out).count) * 24
            if cost < bestCost { bestCost = cost; best = out }
            return
        }
        for i in 0..<pcs.count where !used[i] {
            used[i] = true; acc.append(pcs[i])
            perm()
            acc.removeLast(); used[i] = false
        }
    }
    perm()
    return best.sorted()
}

/// Tiny synthetic bank built from formulas; mirrors web/src/dsp/testbank.ts so tests can compare engines.
public enum TestBank {
    public static func make() -> SampleBank {
        let rate = 44100.0
        var bank: SampleBank = [:]
        for inst in Instrument.allCases {
            let sustained = inst == .strings || inst == .flute
            let midis = inst == .bells ? [0] : [48, 60, 72]
            bank[inst] = midis.map { midi in
                let hz = inst == .bells ? 660 : 440 * pow(2, Double(midi - 69) / 12)
                var data = [Float](repeating: 0, count: Int(rate))
                for i in 0..<data.count {
                    let env = sustained ? Swift.min(1, Double(i) / 441) : exp(-3 * Double(i) / rate)
                    data[i] = Float(sin(2 * Double.pi * hz * Double(i) / rate) * env * 0.5)
                }
                return SampleZone(midi: midi, tune: 0, data: data, rate: rate,
                                  loopStart: sustained ? 11025 : nil, loopEnd: sustained ? 33075 : nil)
            }
        }
        return bank
    }
}
