// DSP building blocks. Mirrors web/src/dsp/primitives.ts and voices.ts line for line.
// No allocation in per-sample methods; safe on the real-time audio thread.
import Foundation

let twoPi = Double.pi * 2

@inline(__always) func polyBlep(_ t: Double, _ dt: Double) -> Double {
    if t < dt { let x = t / dt; return x + x - x * x - 1 }
    if t > 1 - dt { let x = (t - 1) / dt; return x * x + x + x + 1 }
    return 0
}

/// Topology-preserving state variable filter (Simper).
final class Svf {
    private var ic1 = 0.0, ic2 = 0.0, g = 0.0, k = 1.0, a1 = 0.0, a2 = 0.0, a3 = 0.0
    var lp = 0.0, bp = 0.0, hp = 0.0
    private let sr: Double
    init(_ sr: Double) { self.sr = sr }
    @inline(__always) func set(_ cutoff: Double, _ q: Double) {
        let c = Swift.min(cutoff, sr * 0.45)
        g = tan(Double.pi * c / sr)
        k = 1 / q
        a1 = 1 / (1 + g * (g + k))
        a2 = g * a1
        a3 = g * a2
    }
    @inline(__always) func tick(_ v0: Double) {
        let v3 = v0 - ic2
        let v1 = a1 * ic1 + a2 * v3
        let v2 = ic2 + a2 * ic1 + a3 * v3
        ic1 = 2 * v1 - ic1
        ic2 = 2 * v2 - ic2
        lp = v2; bp = v1; hp = v0 - k * v1 - v2
    }
    func reset() { ic1 = 0; ic2 = 0 }
}

/// One-pole lowpass, also used as a parameter smoother.
final class OnePole {
    var y = 0.0
    private var a = 0.0
    init(_ sr: Double, _ hz: Double) { setHz(sr, hz) }
    func setHz(_ sr: Double, _ hz: Double) { a = exp(-twoPi * hz / sr) }
    @inline(__always) func tick(_ x: Double) -> Double { y = x + a * (y - x); return y }
}

/// xorshift32 white noise, identical on every platform.
struct WhiteNoise {
    private var s: UInt32
    init(_ seed: UInt32) { s = seed == 0 ? 0x9E37_79B9 : seed }
    @inline(__always) mutating func tick() -> Double {
        var x = s
        x ^= x << 13
        x ^= x >> 17
        x ^= x << 5
        s = x
        return Double(x) / 4_294_967_296.0 * 2 - 1
    }
}

final class ColoredNoise {
    private var w: WhiteNoise
    private var b0 = 0.0, b1 = 0.0, b2 = 0.0, b3 = 0.0, b4 = 0.0, b5 = 0.0, b6 = 0.0
    private var brown = 0.0, lastW = 0.0, lastPink = 0.0
    private let f1: Svf, f2: Svf
    private(set) var color: NoiseColor = .pink
    init(_ sr: Double, _ seed: UInt32) {
        w = WhiteNoise(seed)
        f1 = Svf(sr); f2 = Svf(sr)
        setColor(.pink)
    }
    func setColor(_ c: NoiseColor) {
        color = c
        switch c {
        case .green: f1.set(500, 0.7)
        case .grey: f1.set(220, 0.6); f2.set(7000, 0.6)
        case .deep: f1.set(140, 0.6)
        case .soft: f1.set(1800, 0.6)
        default: break
        }
    }
    @inline(__always) private func pink() -> Double {
        let white = w.tick()
        b0 = 0.99886 * b0 + white * 0.0555179
        b1 = 0.99332 * b1 + white * 0.0750759
        b2 = 0.969 * b2 + white * 0.153852
        b3 = 0.8665 * b3 + white * 0.3104856
        b4 = 0.55 * b4 + white * 0.5329522
        b5 = -0.7616 * b5 - white * 0.016898
        let p = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362
        b6 = white * 0.115926
        lastW = white
        return p * 0.11
    }
    @inline(__always) private func brownTick() -> Double {
        let white = w.tick()
        brown = (brown + 0.02 * white) / 1.02
        lastW = white
        return brown * 3.5
    }
    @inline(__always) func tick() -> Double {
        switch color {
        case .white: return w.tick() * 0.5
        case .pink: return pink()
        case .brown: return brownTick()
        case .blue:
            let p = pink(); let d = p - lastPink; lastPink = p; return d * 1.6
        case .violet:
            let x = w.tick(); let d = x - lastW; lastW = x; return d * 0.32
        case .grey:
            let p = pink(); f1.tick(p); f2.tick(p)
            return (p * 0.6 + f1.lp * 1.1 + f2.hp * 0.9) * 0.8
        case .green:
            let p = pink(); f1.tick(p); return f1.bp * 2.2
        case .deep:
            let b = brownTick(); f1.tick(b); return f1.lp * 1.4
        case .soft:
            let p = pink(); f1.tick(p); return f1.lp * 1.5
        }
    }
}

/// Delay line with fractional read. Float storage, like the web's Float32Array.
final class DelayLine {
    private var buf: [Float]
    private var w = 0
    init(_ len: Int) { buf = [Float](repeating: 0, count: len) }
    @inline(__always) func write(_ x: Double) { buf[w] = Float(x); w = (w + 1) % buf.count }
    @inline(__always) func read(_ delay: Double) -> Double {
        let len = buf.count
        var r = Double(w) - delay
        while r < 0 { r += Double(len) }
        let i = Int(r.rounded(.down))
        let f = r - Double(i)
        let a = Double(buf[i % len]), b = Double(buf[(i + 1) % len])
        return a + (b - a) * f
    }
}

/// 8-line feedback delay network reverb with damping and slow modulation.
final class FdnReverb {
    private var lines: [DelayLine] = []
    private var lens: [Double] = []
    private var damp: [OnePole] = []
    private var out = [Double](repeating: 0, count: 8)
    private let pre: DelayLine
    private var modPhase = 0.0
    private let modInc: Double
    private let sr: Double
    var feedback = 0.86
    init(_ sr: Double) {
        self.sr = sr
        pre = DelayLine(Int((sr * 0.05).rounded()))
        modInc = twoPi * 0.13 / sr
        let base: [Double] = [1559, 1787, 2003, 2269, 2459, 2687, 2903, 3121]
        let scale = sr / 44100
        for b in base {
            let l = (b * scale * 1.35).rounded()
            lens.append(l)
            lines.append(DelayLine(Int(l) + 64))
            damp.append(OnePole(sr, 5200))
        }
    }
    func setDamping(_ hz: Double) { for d in damp { d.setHz(sr, hz) } }
    @inline(__always) func tick(_ input: Double) -> (Double, Double) {
        pre.write(input)
        let x = pre.read(sr * 0.025)
        modPhase += modInc
        if modPhase > twoPi { modPhase -= twoPi }
        let m = sin(modPhase) * 6
        for i in 0..<8 {
            let d = lens[i] + (i % 2 == 0 ? m : -m)
            out[i] = damp[i].tick(lines[i].read(d))
        }
        var sum = 0.0
        for i in 0..<8 { sum += out[i] }
        let h = sum * 0.25
        for i in 0..<8 { lines[i].write(x * 0.35 + (out[i] - h) * feedback) }
        return ((out[0] + out[2] + out[4] + out[6]) * 0.5, (out[1] + out[3] + out[5] + out[7]) * 0.5)
    }
}

@inline(__always) func softClip(_ x: Double) -> Double {
    if x > 1.5 { return 1 }
    if x < -1.5 { return -1 }
    return x - (4.0 / 27.0) * x * x * x
}

@inline(__always) func panGains(_ p: Double) -> (Double, Double) {
    let a = (p + 1) * Double.pi / 4
    return (cos(a), sin(a))
}

// MARK: - Voices

final class PadVoice {
    var active = false, releasing = false
    private var p0 = 0.0, p1 = 0.0, p2 = 0.0, i0 = 0.0, i1 = 0.0, i2 = 0.0
    private var env = 0.0, attackRate = 0.0, releaseRate = 0.0
    private let fL: Svf, fR: Svf
    private var lfoPhase = 0.0, lfoInc = 0.0, shPhase = 0.0, shInc = 0.0
    var outL = 0.0, outR = 0.0, pan = 0.0
    var age = 0
    private let sr: Double
    init(_ sr: Double) { self.sr = sr; fL = Svf(sr); fR = Svf(sr) }

    func start(freq: Double, attack: Double, release: Double, detuneCents: Double, pan: Double, seedPhase: Double) {
        let d = pow(2, detuneCents / 1200)
        i0 = freq / sr; i1 = freq * d / sr; i2 = freq / d / sr
        shInc = twoPi * freq * 2.0 / sr
        p0 = seedPhase.truncatingRemainder(dividingBy: 1)
        p1 = (seedPhase * 1.618).truncatingRemainder(dividingBy: 1)
        p2 = (seedPhase * 2.414).truncatingRemainder(dividingBy: 1)
        attackRate = 1 / Swift.max(0.01, attack * sr)
        releaseRate = 1 / Swift.max(0.01, release * sr)
        active = true; releasing = false
        self.pan = pan; age = 0; env = 0
        lfoPhase = seedPhase * twoPi
        lfoInc = twoPi * (0.05 + seedPhase.truncatingRemainder(dividingBy: 0.07)) / sr
        fL.reset(); fR.reset()
    }
    func release() { releasing = true }

    @inline(__always) private func osc(_ t: inout Double, _ dt: Double, _ shape: Double) -> Double {
        t += dt
        if t >= 1 { t -= 1 }
        let saw = 2 * t - 1 - polyBlep(t, dt)
        let tri = 1 - 4 * abs(t - 0.5)
        return tri + (saw - tri) * shape
    }

    @inline(__always) func tick(shape: Double, cutoff: Double, updateFilter: Bool, shimmer: Double) {
        guard active else { outL = 0; outR = 0; return }
        age += 1
        if releasing {
            env -= releaseRate * Swift.max(0.15, env)
            if env <= 0.0005 { env = 0; active = false; outL = 0; outR = 0; return }
        } else if env < 1 {
            env = Swift.min(1, env + attackRate * (0.2 + env))
        }
        let o0 = osc(&p0, i0, shape), o1 = osc(&p1, i1, shape), o2 = osc(&p2, i2, shape)
        lfoPhase += lfoInc
        shPhase += shInc
        if shPhase > twoPi { shPhase -= twoPi }
        if updateFilter {
            let wob = 1 + 0.18 * sin(lfoPhase)
            let c = cutoff * wob * (0.55 + 0.45 * env)
            fL.set(c, 0.6)
            fR.set(c * 1.04, 0.6)
        }
        fL.tick((o0 + o1 * 1.35 + o2 * 0.65) * 0.3)
        fR.tick((o0 + o1 * 0.65 + o2 * 1.35) * 0.3)
        let sh = sin(shPhase) * shimmer * 0.12 * (0.6 + 0.4 * sin(lfoPhase * 1.7))
        let e = env * env
        outL = (fL.lp + sh) * e
        outR = (fR.lp + sh) * e
    }
}

final class BellVoice {
    var active = false
    private var cPhase = 0.0, mPhase = 0.0, cInc = 0.0, mInc = 0.0, amp = 0.0, decay = 0.0
    private var index = 0.0, indexDecay = 0.0, attack = 0.0, attackInc = 0.0
    var pan = 0.0, gain = 1.0
    private let sr: Double
    init(_ sr: Double) { self.sr = sr }
    func start(freq: Double, ratio: Double, index: Double, decaySec: Double, pan: Double, gain: Double) {
        cInc = twoPi * freq / sr
        mInc = twoPi * freq * ratio / sr
        cPhase = 0; mPhase = 0; amp = 1
        decay = exp(-6.9 / (decaySec * sr))
        self.index = index
        indexDecay = exp(-6.9 / (decaySec * 0.35 * sr))
        attack = 0; attackInc = 1 / (0.004 * sr)
        self.pan = pan; self.gain = gain; active = true
    }
    @inline(__always) func tick() -> Double {
        guard active else { return 0 }
        cPhase += cInc; mPhase += mInc
        if cPhase > twoPi { cPhase -= twoPi }
        if mPhase > twoPi { mPhase -= twoPi }
        if attack < 1 { attack = Swift.min(1, attack + attackInc) }
        let s = sin(cPhase + index * sin(mPhase))
        amp *= decay
        index *= indexDecay
        if amp < 0.0003 { active = false }
        return s * amp * attack * gain
    }
}

final class KickVoice {
    var active = false
    private var phase = 0.0, t = 0
    var gain = 1.0
    private let sr: Double
    init(_ sr: Double) { self.sr = sr }
    func trigger(_ gain: Double) { active = true; t = 0; phase = 0; self.gain = gain }
    @inline(__always) func tick() -> Double {
        guard active else { return 0 }
        let sec = Double(t) / sr
        t += 1
        let f = 44 + 70 * exp(-sec * 38)
        phase += twoPi * f / sr
        let a = exp(-sec * 9) * Swift.min(1, sec * 600)
        if sec > 0.6 { active = false }
        return sin(phase) * a * gain
    }
}

final class BurstVoice {
    var active = false
    private var amp = 0.0, decay = 0.0
    private let filter: Svf
    private var noise: WhiteNoise
    private var mode = 1
    var pan = 0.0
    private let sr: Double
    init(_ sr: Double, seed: UInt32) { self.sr = sr; filter = Svf(sr); noise = WhiteNoise(seed) }
    func trigger(freq: Double, q: Double, decaySec: Double, gain: Double, pan: Double, mode: Int) {
        filter.reset()
        filter.set(freq, q)
        amp = gain
        decay = exp(-6.9 / (decaySec * sr))
        self.pan = pan; self.mode = mode; active = true
    }
    @inline(__always) func tick() -> Double {
        guard active else { return 0 }
        filter.tick(noise.tick())
        let y = mode == 0 ? filter.lp : mode == 1 ? filter.bp : filter.hp
        amp *= decay
        if amp < 0.0002 { active = false }
        return y * amp
    }
}

final class DropVoice {
    var active = false
    private var phase = 0.0, f0 = 0.0, t = 0, len = 1
    var gain = 0.0, pan = 0.0
    private let sr: Double
    init(_ sr: Double) { self.sr = sr }
    func trigger(freq: Double, gain: Double, pan: Double) {
        f0 = freq; t = 0; len = Int((sr * 0.03).rounded()); phase = 0
        self.gain = gain; self.pan = pan; active = true
    }
    @inline(__always) func tick() -> Double {
        guard active else { return 0 }
        let x = Double(t) / Double(len)
        t += 1
        if t >= len { active = false }
        let f = f0 * (1 + 1.4 * x)
        phase += twoPi * f / sr
        let env = sin(Double.pi * Swift.min(1, x * 6)) * exp(-x * 5)
        return sin(phase) * env * gain
    }
}

/// Slow random walk for natural variation (gusts, flicker, swell).
final class Drift {
    private var v = 0.5, target = 0.5, count = 0
    private let sm: OnePole
    private let every: Int
    init(_ sr: Double, every: Int, hz: Double) { sm = OnePole(sr, hz); self.every = every }
    @inline(__always) func tick(_ rng: inout Rng) -> Double {
        count -= 1
        if count <= 0 { count = every; target = rng.next() }
        v = sm.tick(target)
        return v
    }
}
