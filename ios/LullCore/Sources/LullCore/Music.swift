import Foundation

public enum Music {
    public static func midiToHz(_ m: Double) -> Double { 440 * pow(2, (m - 69) / 12) }

    public static func scaleNote(_ root: Int, _ scale: [Int], _ step: Int) -> Int {
        let n = scale.count
        let oct = Int((Double(step) / Double(n)).rounded(.down))
        let idx = ((step % n) + n) % n
        return root + oct * 12 + scale[idx]
    }

    public static func chordNotes(_ root: Int, _ scale: [Int], _ degree: Int, size: Int = 4) -> [Int] {
        if scale.count <= 2 { return [scaleNote(root, scale, degree), scaleNote(root, scale, degree + 1)] }
        return [0, 2, 4, 6].prefix(size).map { scaleNote(root, scale, degree + $0) }
    }

    public static func nextChordIndex(_ current: Int, _ length: Int, _ rng: inout Rng) -> Int {
        if length <= 1 { return 0 }
        if rng.chance(0.7) { return (current + 1) % length }
        var j = rng.int(length - 1)
        if j >= current { j += 1 }
        return j
    }

    public static func nextMelodyStep(_ prev: Int, _ lo: Int, _ hi: Int, _ rng: inout Rng) -> Int {
        let moves = [-2, -1, -1, 1, 1, 2, 0, 3, -3]
        var s = prev + rng.pick(moves)
        if s < lo { s = lo + (lo - s) }
        if s > hi { s = hi - (s - hi) }
        return max(lo, min(hi, s))
    }
}
