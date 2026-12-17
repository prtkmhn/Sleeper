import XCTest
@testable import LullCore

private func fixture<T: Decodable>(_ name: String, as: T.Type) throws -> T {
    let url = try XCTUnwrap(Bundle.module.url(forResource: name, withExtension: "json", subdirectory: "Fixtures"))
    return try JSONDecoder().decode(T.self, from: Data(contentsOf: url))
}

final class ModesTests: XCTestCase {
    func testElevenModes() {
        XCTAssertEqual(Modes.all.count, 11)
        XCTAssertEqual(Set(Modes.all.map(\.id)).count, 11)
        XCTAssertEqual(Modes.byId("nope").id, Modes.all[0].id)
        for m in Modes.all {
            XCTAssertEqual(m.palette.count, 3)
            XCTAssertLessThanOrEqual(m.tempo.min, m.tempo.base)
            XCTAssertLessThanOrEqual(m.tempo.base, m.tempo.max)
        }
    }
}

final class RngTests: XCTestCase {
    struct F: Decodable { let seed: UInt32; let values: [Double] }
    func testMatchesWeb() throws {
        let f = try fixture("rng", as: F.self)
        var r = Rng(seed: f.seed)
        for v in f.values { XCTAssertEqual(r.next(), v, accuracy: 1e-15) }
    }
}

final class SolarTests: XCTestCase {
    struct Expected: Decodable { let sunrise: Double; let sunset: Double }
    struct Case: Decodable { let name: String; let lat: Double; let lon: Double; let day: Int; let utc: Double; let expected: Expected? }
    func testMatchesWeb() throws {
        for c in try fixture("solar", as: [Case].self) {
            let got = Solar.sunTimes(lat: c.lat, lon: c.lon, dayOfYear: c.day, utcOffsetHours: c.utc)
            if let e = c.expected {
                let g = try XCTUnwrap(got, c.name)
                XCTAssertEqual(g.sunrise, e.sunrise, accuracy: 1e-9, c.name)
                XCTAssertEqual(g.sunset, e.sunset, accuracy: 1e-9, c.name)
            } else {
                XCTAssertNil(got, c.name)
            }
        }
    }
}

final class ContextTests: XCTestCase {
    struct Case: Decodable { let mode: String; let input: ContextInputs; let expected: SoundParams }
    func testMatchesWebFixtures() throws {
        let cases = try fixture("context-cases", as: [Case].self)
        XCTAssertGreaterThan(cases.count, 100)
        for (i, c) in cases.enumerated() {
            let got = Context.soundParams(Modes.byId(c.mode), c.input)
            let e = c.expected
            let tag = "case \(i) \(c.mode)"
            XCTAssertEqual(got.tempo, e.tempo, accuracy: 1e-9, tag)
            XCTAssertEqual(got.brightness, e.brightness, accuracy: 1e-9, tag)
            XCTAssertEqual(got.density, e.density, accuracy: 1e-9, tag)
            XCTAssertEqual(got.intensity, e.intensity, accuracy: 1e-9, tag)
            XCTAssertEqual(got.warmth, e.warmth, accuracy: 1e-9, tag)
            XCTAssertEqual(got.daylight, e.daylight, accuracy: 1e-9, tag)
            XCTAssertEqual(got.phase, e.phase, tag)
            XCTAssertEqual(got.leading, e.leading, tag)
            for k in LayerName.allCases { XCTAssertEqual(got.layers[k], e.layers[k], accuracy: 1e-9, "\(tag) \(k)") }
        }
    }

    func testCadenceFolding() {
        XCTAssertEqual(Context.cadenceTempo(300, 90, 176), 150)
        XCTAssertEqual(Context.cadenceTempo(50, 90, 176), 100)
    }
}

final class EngineTests: XCTestCase {
    struct Sample: Decodable { let index: Int; let left: Double; let right: Double }
    struct Golden: Decodable {
        let mode: String; let seed: UInt32; let sampleRate: Double; let hour: Double
        let heartRate: Double; let restingHeartRate: Double; let cadence: Double
        let samples: [Sample]; let notes: Int; let beats: Int; let windowRms: [Double]
    }

    private func render(_ id: String, seconds: Double, seed: UInt32 = 3, input: ContextInputs, sr: Double = 48000) -> (LullEngine, [Float], [Float]) {
        let mode = Modes.byId(id)
        let e = LullEngine(sampleRate: sr, seed: seed)
        e.setMode(mode, Context.soundParams(mode, input))
        e.play()
        let n = Int(sr * seconds)
        var L = [Float](repeating: 0, count: n), R = [Float](repeating: 0, count: n)
        L.withUnsafeMutableBufferPointer { lp in
            R.withUnsafeMutableBufferPointer { rp in
                var i = 0
                while i < n {
                    let k = min(128, n - i)
                    e.render(left: lp.baseAddress! + i, right: rp.baseAddress! + i, frames: k)
                    i += k
                }
            }
        }
        return (e, L, R)
    }

    /// Same notes, same beats and the same loudness envelope as the web engine.
    func testMatchesWebGolden() throws {
        for g in try fixture("engine-golden", as: [Golden].self) {
            let input = ContextInputs(hour: g.hour, heartRate: g.heartRate, restingHeartRate: g.restingHeartRate, cadence: g.cadence)
            let (e, L, R) = render(g.mode, seconds: 2, seed: g.seed, input: input, sr: g.sampleRate)
            XCTAssertEqual(e.telemetry.notes, g.notes, "\(g.mode) notes")
            XCTAssertEqual(e.telemetry.beats, g.beats, "\(g.mode) beats")
            let n = Int(g.sampleRate / 4)
            for (w, expected) in g.windowRms.enumerated() {
                var acc = 0.0
                for i in (w * n)..<((w + 1) * n) { acc += Double(L[i] * L[i] + R[i] * R[i]) }
                let rms = (acc / Double(2 * n)).squareRoot()
                XCTAssertEqual(rms, expected, accuracy: max(1e-6, expected * 0.05), "\(g.mode) window \(w)")
            }
            // Early samples, before filters have had time to diverge by rounding, should match closely.
            for s in g.samples where s.index < 5000 {
                XCTAssertEqual(Double(L[s.index]), s.left, accuracy: 1e-4, "\(g.mode) L[\(s.index)]")
            }
        }
    }

    struct SampledGolden: Decodable {
        let mode: String; let seed: UInt32; let sampleRate: Double; let seconds: Double; let hour: Double
        let heartRate: Double; let restingHeartRate: Double; let cadence: Double
        let notes: Int; let beats: Int; let windowRms: [Double]
    }

    /// The recorded-instrument path (melody loops, strings, sampled arp) matches the web engine too.
    func testMatchesWebGoldenWithSamples() throws {
        let bank = TestBank.make()
        for g in try fixture("engine-sampled", as: [SampledGolden].self) {
            let mode = Modes.byId(g.mode)
            let e = LullEngine(sampleRate: g.sampleRate, seed: g.seed)
            e.setBank(bank)
            let input = ContextInputs(hour: g.hour, heartRate: g.heartRate, restingHeartRate: g.restingHeartRate, cadence: g.cadence)
            e.setMode(mode, Context.soundParams(mode, input))
            e.play()
            let n = Int(g.sampleRate * g.seconds)
            var L = [Float](repeating: 0, count: n), R = [Float](repeating: 0, count: n)
            L.withUnsafeMutableBufferPointer { lp in
                R.withUnsafeMutableBufferPointer { rp in
                    var i = 0
                    while i < n { let k = min(128, n - i); e.render(left: lp.baseAddress! + i, right: rp.baseAddress! + i, frames: k); i += k }
                }
            }
            XCTAssertEqual(e.telemetry.notes, g.notes, "\(g.mode) notes")
            XCTAssertEqual(e.telemetry.beats, g.beats, "\(g.mode) beats")
            let w = Int(g.sampleRate / 2)
            for (k, expected) in g.windowRms.enumerated() {
                var acc = 0.0
                for i in (k * w)..<((k + 1) * w) { acc += Double(L[i] * L[i] + R[i] * R[i]) }
                let rms = (acc / Double(2 * w)).squareRoot()
                XCTAssertEqual(rms, expected, accuracy: max(1e-6, expected * 0.05), "\(g.mode) window \(k)")
            }
        }
    }

    func testVoiceLeadingMovesALittle() {
        let a = voiceLead([], [62, 65, 69, 72], 55, 81)
        let b = voiceLead(a, [67, 71, 74, 77], 55, 81)
        var move = 0
        for i in 0..<4 { move += abs(a[i] - b[i]) }
        XCTAssertLessThanOrEqual(move, 10)
        XCTAssertEqual(Set(b.map { $0 % 12 }), [7, 11, 2, 5])
    }

    func testEveryModeIsCleanWithSamples() {
        let bank = TestBank.make()
        for m in Modes.all {
            let e = LullEngine(sampleRate: 48000, seed: 11)
            e.setBank(bank)
            e.setMode(m, Context.soundParams(m, ContextInputs(hour: 11, heartRate: 70, restingHeartRate: 62, cadence: 150)))
            e.play()
            let n = 48000 * 8
            var L = [Float](repeating: 0, count: n), R = [Float](repeating: 0, count: n)
            L.withUnsafeMutableBufferPointer { lp in
                R.withUnsafeMutableBufferPointer { rp in
                    var i = 0
                    while i < n { let k = min(128, n - i); e.render(left: lp.baseAddress! + i, right: rp.baseAddress! + i, frames: k); i += k }
                }
            }
            var acc = 0.0, peak: Float = 0
            for i in 144_000..<n {
                XCTAssertTrue(L[i].isFinite && R[i].isFinite)
                acc += Double(L[i] * L[i] + R[i] * R[i])
                peak = max(peak, abs(L[i]), abs(R[i]))
            }
            let db = 20 * log10((acc / Double(2 * (n - 144_000))).squareRoot())
            XCTAssertLessThanOrEqual(peak, 1, m.id)
            XCTAssertGreaterThan(db, -45, m.id)
            XCTAssertLessThan(db, -10, m.id)
        }
    }

    func testEveryModeIsCleanAndAudible() {
        for m in Modes.all {
            let (_, L, R) = render(m.id, seconds: 6, input: ContextInputs(hour: 11, heartRate: 70, restingHeartRate: 62, cadence: 150))
            var acc = 0.0, peak: Float = 0
            for i in 144_000..<L.count {
                XCTAssertTrue(L[i].isFinite && R[i].isFinite)
                acc += Double(L[i] * L[i] + R[i] * R[i])
                peak = max(peak, abs(L[i]), abs(R[i]))
            }
            let db = 20 * log10((acc / Double(2 * (L.count - 144_000))).squareRoot())
            XCTAssertLessThanOrEqual(peak, 1, m.id)
            XCTAssertGreaterThan(db, -40, m.id)
            XCTAssertLessThan(db, -12, m.id)
        }
    }

    func testPausedIsSilent() {
        let mode = Modes.byId("focus")
        let e = LullEngine(sampleRate: 48000, seed: 1)
        e.setMode(mode, Context.soundParams(mode, ContextInputs(hour: 12)))
        var L = [Float](repeating: 1, count: 4800), R = [Float](repeating: 1, count: 4800)
        L.withUnsafeMutableBufferPointer { l in R.withUnsafeMutableBufferPointer { r in e.render(left: l.baseAddress!, right: r.baseAddress!, frames: 4800) } }
        XCTAssertEqual(L.map { abs($0) }.max() ?? 1, 0)
    }

    func testRealtimeFast() {
        // Worst case: storm rain plus every recorded voice. 5 s of audio must render in under 1.5 s on a shared CI machine
        // (optimized build); a phone core is at least as fast, so this leaves the audio thread mostly idle.
        let bank = TestBank.make()
        for id in ["rain", "move", "focus"] {
            let mode = Modes.byId(id)
            let e = LullEngine(sampleRate: 48000, seed: 1)
            e.setBank(bank)
            e.setMode(mode, Context.soundParams(mode, ContextInputs(hour: 12, cadence: 160, condition: .storm)))
            e.play()
            var L = [Float](repeating: 0, count: 512), R = [Float](repeating: 0, count: 512)
            let t0 = Date()
            for _ in 0..<(48000 * 5 / 512) {
                L.withUnsafeMutableBufferPointer { l in R.withUnsafeMutableBufferPointer { r in e.render(left: l.baseAddress!, right: r.baseAddress!, frames: 512) } }
            }
            XCTAssertLessThan(Date().timeIntervalSince(t0), 1.5, id)
        }
    }
}
