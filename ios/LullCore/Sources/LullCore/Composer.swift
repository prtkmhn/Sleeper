// The composer: each world of the sea has its own voice on top of the soundscape's harmony. A short motif is
// stated, answered, varied and developed; sections change every few minutes (a new motif, the old one returning,
// a quiet stretch); long rests keep it slow. What you draw on the water is heard back and taken up as the motif.
// The world also has a bed: an ostinato, swells, rolled chords, a shimmer, a heartbeat pulse or a drone.
// Mirrors web/src/dsp/composer.ts. It draws from its own random stream, so the soundscapes sound exactly as
// before when no world is set.
import Foundation

public struct WorldMusic: Codable, Equatable, Sendable {
    public enum Contour: String, Codable, Sendable { case step, leap, wave, stars, low }
    public enum BedKind: String, Codable, Sendable { case ostinato, swell, roll, shimmer, pulse, drone }
    public var lead: Instrument
    public var answer: Instrument
    public var bed: Instrument
    /// Octaves above the soundscape's root for the lead line.
    public var register: Int
    /// Beats per minute relative to the soundscape's tempo: 0.5 is half time.
    public var pace: Double
    /// Beats of rest after each phrase, before the texture shortens or stretches it.
    public var space: Double
    /// Rhythm cells in beats; motifs are cut from them.
    public var cells: [[Double]]
    public var contour: Contour
    public var bedKind: BedKind
    /// Beats between bed events.
    public var bedEvery: Double
    /// How long the lead's notes ring, seconds.
    public var sustain: Double
}

/// One note for the engine to play. `deg` counts scale steps from the lead's root, or chord tones for the bed.
public struct WorldNote: Sendable {
    public var at: Double
    public var deg: Int
    public var chord: Bool
    public var octave: Int
    public var inst: Instrument
    public var vel: Double
    public var pan: Double
    public var hold: Double
    public var fit: Bool
    /// Set on a melody you drew when it comes back: which of your notes this is (0 = the first).
    public var echo: Int? = nil
}

public final class Composer {
    private struct Motif { var deg: [Int]; var dur: [Double] }
    private var rng: Rng
    private var w: WorldMusic?
    private var motifA = Motif(deg: [0], dur: [1])
    private var motifB = Motif(deg: [0], dur: [1])
    private var section = 0
    private var sectionLeft = 0.0
    private var phrase = 0
    private var nextPhrase = 0.0
    private var nextBed = 0.0
    private var bedStep = 0
    private var heard: [Int] = []
    private var heardAgo = 99.0
    /// 0 sparse ... 1 full: two fingers turning on the water.
    public var texture = 0.5
    public private(set) var out: [WorldNote] = []

    public init(seed: UInt32) {
        rng = Rng(seed: seed ^ 0x5bd1_e995)
        out.reserveCapacity(32)
    }

    public var active: Bool { w != nil }

    public func setWorld(_ world: WorldMusic?) {
        let was = w
        w = world
        guard world != nil else { return }
        motifA = newMotif()
        motifB = newMotif()
        section = 0
        phrase = 0
        sectionLeft = rng.range(120, 200)
        nextPhrase = was != nil ? rng.range(2.5, 4.5) : rng.range(1.5, 3)
        nextBed = rng.range(0.5, 1.5)
        bedStep = 0
    }

    /// A note drawn on the water, in scale steps from the lead's root.
    public func hear(_ deg: Int) {
        if heardAgo > 6 { heard = [] }
        heard.append(deg)
        if heard.count > 8 { heard.removeFirst() }
        heardAgo = 0
    }

    /// Advances by dt seconds; new notes appear in `out`.
    public func step(_ dt: Double, tempo: Double) {
        out.removeAll(keepingCapacity: true)
        guard let w else { return }
        let beat = 60 / Swift.max(30, tempo * w.pace)
        heardAgo += dt
        sectionLeft -= dt
        if sectionLeft <= 0 {
            section = (section + 1) % 4
            phrase = 0
            sectionLeft = section == 3 ? rng.range(40, 70) : rng.range(120, 200)
            if section == 1 { motifB = newMotif() }
            if section == 2 { motifA = vary(motifA) }
        }
        nextBed -= dt
        if nextBed <= 0 {
            bed(w, beat: beat)
            nextBed += w.bedEvery * beat * (section == 3 ? 1.5 : 1)
        }
        nextPhrase -= dt
        // what you drew comes back, once you've paused, and becomes the motif
        if heard.count >= 3 && heardAgo > 3.5 {
            let m = Motif(deg: heard, dur: heard.indices.map { cellDur(w, $0) })
            heard = []
            let len = play(m, w.lead, lift: 0, beat: beat, vel: 0.62, w, echo: true)
            if section == 1 { motifB = m } else { motifA = m }
            nextPhrase = len + beat * 2
            return
        }
        if nextPhrase > 0 { return }
        let t = texture
        if section == 3 {
            // the quiet stretch: a single note now and then
            if rng.chance(0.35 + 0.4 * t) { _ = play(Motif(deg: [rng.int(5)], dur: [4]), w.answer, lift: 0, beat: beat, vel: 0.4, w) }
            nextPhrase = beat * (8 + rng.range(0, 6)) * (1.4 - 0.6 * t)
            return
        }
        let base = section == 1 ? motifB : motifA
        let inst = section == 1 ? w.answer : w.lead
        let other = section == 1 ? w.lead : w.answer
        var m: Motif
        var who = inst
        var lift = 0
        switch phrase % 4 {
        case 0: m = base
        case 1: m = answerOf(base); who = other
        case 2: m = develop(base)
        default: m = answerOf(develop(base)); who = other; lift = rng.chance(0.5) ? 1 : 0
        }
        let len = play(m, who, lift: lift, beat: beat, vel: 0.55 + 0.15 * t, w)
        // a fuller texture adds a second voice a third above, entering a little late
        if t > 0.72 && rng.chance(t - 0.4) {
            _ = play(Motif(deg: m.deg.map { $0 + 2 }, dur: m.dur), other, lift: lift, beat: beat, vel: 0.32, w, delay: beat * 0.5)
        }
        phrase += 1
        let rest = w.space * (1.5 - t) + (phrase % 4 == 0 ? 4 : 0)
        nextPhrase = len + beat * Swift.max(1, rest) * rng.range(0.85, 1.25)
    }

    /// Queues a motif; returns how long it lasts in seconds.
    private func play(_ m: Motif, _ inst: Instrument, lift: Int, beat: Double, vel: Double, _ w: WorldMusic, delay: Double = 0, echo: Bool = false) -> Double {
        var at = delay
        let pan = rng.range(-0.45, 0.45)
        let grace = texture > 0.6
        for i in 0..<m.deg.count {
            let d = m.dur[i % m.dur.count] * beat
            if grace && d > beat * 1.5 && rng.chance(0.35) {
                out.append(WorldNote(at: Swift.max(0, at - beat * 0.12), deg: m.deg[i] + 1, chord: false, octave: w.register + lift,
                                     inst: inst, vel: vel * 0.45, pan: pan, hold: 0.25, fit: false))
            }
            let accent = i == 0 ? 1 : 0.86 + 0.1 * sin(Double(i) * 2.1)
            out.append(WorldNote(at: at, deg: m.deg[i], chord: false, octave: w.register + lift, inst: inst, vel: vel * accent,
                                 pan: pan + (i % 2 == 1 ? 0.08 : -0.08), hold: Swift.min(w.sustain, d * 1.6),
                                 fit: i == m.deg.count - 1 || d >= beat * 2, echo: echo ? i : nil))
            at += d
        }
        return at - delay
    }

    private func bed(_ w: WorldMusic, beat: Double) {
        let s = bedStep
        bedStep += 1
        let soft = 0.75 + 0.5 * texture
        switch w.bedKind {
        case .ostinato:
            // root, fifth, octave, fifth: a soft marimba figure that keeps the reef moving
            let pat = [0, 2, 4, 2, 1, 2, 4, 3]
            for k in 0..<4 {
                out.append(WorldNote(at: Double(k) * beat * 0.5, deg: pat[(s * 4 + k) % 8], chord: true, octave: 0, inst: w.bed,
                                     vel: (k == 0 ? 0.34 : 0.24) * soft, pan: -0.3 + Double(k) * 0.2, hold: 0.6, fit: false))
            }
        case .swell:
            for k in 0..<3 {
                out.append(WorldNote(at: Double(k) * 0.08, deg: k, chord: true, octave: 0, inst: w.bed, vel: 0.22 * soft,
                                     pan: -0.4 + Double(k) * 0.4, hold: beat * w.bedEvery * 0.8, fit: false))
            }
        case .roll:
            for k in 0..<6 {
                out.append(WorldNote(at: Double(k) * 0.11, deg: k, chord: true, octave: 0, inst: w.bed, vel: (0.3 - Double(k) * 0.025) * soft,
                                     pan: -0.5 + Double(k) * 0.2, hold: 2.5, fit: false))
            }
        case .shimmer:
            let n = 3 + rng.int(3)
            for k in 0..<n {
                let at = Double(k) * rng.range(0.12, 0.3)
                let deg = 8 + rng.int(5)
                let vel = rng.range(0.12, 0.22) * soft
                let pan = rng.range(-0.8, 0.8)
                out.append(WorldNote(at: at, deg: deg, chord: false, octave: w.register, inst: w.bed, vel: vel, pan: pan, hold: 1.2, fit: true))
            }
        case .pulse:
            out.append(WorldNote(at: 0, deg: 0, chord: true, octave: -1, inst: w.bed, vel: 0.36 * soft, pan: 0, hold: 0.8, fit: false))
            out.append(WorldNote(at: beat * 0.42, deg: 0, chord: true, octave: -1, inst: w.bed, vel: 0.2 * soft, pan: 0, hold: 0.6, fit: false))
        case .drone:
            out.append(WorldNote(at: 0, deg: 0, chord: true, octave: -1, inst: w.bed, vel: 0.26 * soft, pan: -0.25, hold: beat * w.bedEvery, fit: false))
            out.append(WorldNote(at: 0.3, deg: 2, chord: true, octave: -1, inst: w.bed, vel: 0.2 * soft, pan: 0.25, hold: beat * w.bedEvery, fit: false))
        }
    }

    private func cellDur(_ w: WorldMusic, _ i: Int) -> Double {
        let c = w.cells[0]
        return c[i % c.count]
    }

    private func newMotif() -> Motif {
        guard let w else { return Motif(deg: [0], dur: [1]) }
        let cell = w.cells[rng.int(w.cells.count)]
        let n = Swift.max(2, Swift.min(7, cell.count))
        var deg: [Int] = []
        var d = w.contour == .stars ? 4 + rng.int(4) : w.contour == .low ? rng.int(2) : rng.int(5)
        for i in 0..<n {
            deg.append(d)
            switch w.contour {
            case .step: d += rng.chance(0.8) ? (rng.chance(0.5) ? 1 : -1) : (rng.chance(0.5) ? 2 : -2)
            case .leap: d += rng.pick([2, -1, 3, -2, 4, -3])
            case .wave: d += Double(i) < Double(n) / 2 ? 1 + rng.int(2) : -1 - rng.int(2)
            case .stars: d = 3 + rng.int(8)
            case .low: d += rng.pick([1, -1, 0, 2, -1]); d = Swift.max(-2, Swift.min(4, d))
            }
        }
        return Motif(deg: deg, dur: Array(cell.prefix(n)))
    }

    /// The answer: the shape turned upside down, coming home to rest on the root or the fifth.
    private func answerOf(_ m: Motif) -> Motif {
        let first = m.deg[0]
        var deg = m.deg.map { first - ($0 - first) }
        deg[deg.count - 1] = rng.chance(0.6) ? 0 : 4
        return Motif(deg: deg, dur: Array(m.dur.reversed()))
    }

    /// Development: moved up or down, stretched out, or its opening repeated a step higher.
    private func develop(_ m: Motif) -> Motif {
        let k = rng.int(3)
        if k == 0 { let sh = rng.pick([1, -1, 2]); return Motif(deg: m.deg.map { $0 + sh }, dur: m.dur) }
        if k == 1 { return Motif(deg: m.deg, dur: m.dur.map { $0 * 1.5 }) }
        let head = Array(m.deg.prefix(Swift.min(3, m.deg.count)))
        let hd = Array(m.dur.prefix(head.count))
        return Motif(deg: head + head.map { $0 + 2 }, dur: hd + hd)
    }

    private func vary(_ m: Motif) -> Motif {
        var deg = m.deg
        let i = rng.int(deg.count)
        deg[i] += rng.chance(0.5) ? 1 : -1
        return Motif(deg: deg, dur: m.dur)
    }
}
