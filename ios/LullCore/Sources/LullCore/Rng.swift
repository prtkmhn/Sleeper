/// mulberry32: same algorithm and outputs as web/src/core/rng.ts.
public struct Rng: Sendable {
    private var s: UInt32
    public init(seed: UInt32) { s = seed }

    public mutating func next() -> Double {
        s = s &+ 0x6D2B_79F5
        var t = s
        t = (t ^ (t >> 15)) &* (t | 1)
        t ^= t &+ ((t ^ (t >> 7)) &* (t | 61))
        return Double(t ^ (t >> 14)) / 4_294_967_296.0
    }
    public mutating func range(_ a: Double, _ b: Double) -> Double { a + (b - a) * next() }
    public mutating func int(_ n: Int) -> Int { Int((next() * Double(n)).rounded(.down)) }
    public mutating func chance(_ p: Double) -> Bool { next() < p }
    public mutating func pick<T>(_ arr: [T]) -> T { arr[int(arr.count)] }
}
