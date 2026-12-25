import XCTest
@testable import LullCore

private func fixture<T: Decodable>(_ name: String, as: T.Type) throws -> T {
    let url = try XCTUnwrap(Bundle.module.url(forResource: name, withExtension: "json", subdirectory: "Fixtures"))
    return try JSONDecoder().decode(T.self, from: Data(contentsOf: url))
}

final class ModesTests: XCTestCase {
    func testAllModes() {
        XCTAssertEqual(Modes.all.count, 24)
        XCTAssertEqual(Set(Modes.all.map(\.id)).count, 24)
        XCTAssertNotNil(Modes.byId("binaural").tone)
        XCTAssertNotNil(Modes.byId("odyssey").orbit)
        XCTAssertNotNil(Modes.byId("deeperfocus").tune)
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
            XCTAssertEqual(got.settle, e.settle, accuracy: 1e-9, tag)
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


final class BlendTests: XCTestCase {
    func testGlidesIntoTheNeighbour() {
        let study = Modes.byId("study"), sleep = Modes.byId("sleep")
        let e = LullEngine(sampleRate: 48000, seed: 11)
        e.setMode(study, Context.soundParams(study, ContextInputs(hour: 11)))
        e.play()
        var L = [Float](repeating: 0, count: 128), R = L
        func run(_ s: Double) { for _ in 0..<Int(48000 * s / 128) { L.withUnsafeMutableBufferPointer { l in R.withUnsafeMutableBufferPointer { r in e.render(left: l.baseAddress!, right: r.baseAddress!, frames: 128) } } } }
        run(1)
        e.setMode(sleep, Context.soundParams(sleep, ContextInputs(hour: 23)))
        XCTAssertEqual(e.blending, 6, accuracy: 0.001)
        run(3)
        XCTAssertGreaterThan(e.blending, 2.5); XCTAssertLessThan(e.blending, 3.5)
        run(4)
        XCTAssertEqual(e.blending, 0)
        let a = Context.soundParams(study, ContextInputs(hour: 11)), b = Context.soundParams(sleep, ContextInputs(hour: 23))
        XCTAssertEqual(blendParams(a, b, 0.5).tempo, (a.tempo + b.tempo) / 2, accuracy: 1e-9)
    }
}

final class SessionsTests: XCTestCase {
    struct Case: Decodable { let elapsed: Double; let shape: SessionShape }
    struct Shapes: Decodable { let id: String; let total: Double; let cases: [Case] }
    struct Expected: Decodable { let sessionId: String?; let modeId: String; let minutes: Int?; let layers: [String: Double]; let label: String }
    struct Prompt: Decodable { let text: String; let expected: Expected }
    struct EnergyPoint: Decodable { let hour: Double; let energy: Double }
    struct Energy: Decodable { let sunrise: Double; let values: [EnergyPoint] }
    struct F: Decodable { let shapes: [Shapes]; let energy: [Energy] }

    func testSixteenSessionsPointAtRealModes() {
        XCTAssertEqual(Sessions.all.count, 17)
        for s in Sessions.all {
            XCTAssertEqual(Modes.byId(s.mode).id, s.mode, s.id)
            if let o = s.outroMode { XCTAssertEqual(Modes.byId(o).id, o, s.id) }
            XCTAssertLessThanOrEqual(s.minMinutes, s.defaultMinutes)
            XCTAssertLessThanOrEqual(s.defaultMinutes, s.maxMinutes)
        }
    }

    func testMatchesWebFixtures() throws {
        let f = try fixture("sessions", as: F.self)
        for sh in f.shapes {
            let spec = try XCTUnwrap(Sessions.byId(sh.id))
            for c in sh.cases {
                let got = Sessions.shape(spec, elapsed: c.elapsed, total: sh.total)
                let tag = "\(sh.id) @\(c.elapsed)"
                XCTAssertEqual(got.phase, c.shape.phase, tag)
                XCTAssertEqual(got.level, c.shape.level, accuracy: 1e-9, tag)
                XCTAssertEqual(got.bright, c.shape.bright, accuracy: 1e-9, tag)
                XCTAssertEqual(got.tempo, c.shape.tempo, accuracy: 1e-9, tag)
                XCTAssertEqual(got.progress, c.shape.progress, accuracy: 1e-9, tag)
            }
        }
        struct Now: Decodable { let prompts: [Prompt] }
        let prompts = try fixture("web-now", as: Now.self).prompts
        XCTAssertEqual(prompts.count, 22)
        for p in prompts {
            let got = Sessions.parsePrompt(p.text)
            XCTAssertEqual(got.sessionId, p.expected.sessionId, p.text)
            XCTAssertEqual(got.modeId, p.expected.modeId, p.text)
            XCTAssertEqual(got.minutes, p.expected.minutes, p.text)
            XCTAssertEqual(got.label, p.expected.label, p.text)
            XCTAssertEqual(Dictionary(uniqueKeysWithValues: got.layers.map { ($0.key.rawValue, $0.value) }), p.expected.layers, p.text)
        }
        for e in f.energy {
            for v in e.values {
                XCTAssertEqual(Sessions.energy(hour: v.hour, sunrise: e.sunrise), v.energy, accuracy: 1e-9, "\(e.sunrise) \(v.hour)")
            }
        }
    }

    func testTuneAndLayerAdds() {
        let mode = Modes.byId("deeperfocus")
        let p = Context.soundParams(mode, ContextInputs(hour: 10))
        let techno = Sessions.applyTune(p, mode, 1)
        XCTAssertGreaterThan(techno.tempo, p.tempo * 1.5)
        XCTAssertGreaterThan(techno.layers.pulse, p.layers.pulse)
        let plain = Sessions.applyTune(p, Modes.byId("focus"), 1)
        XCTAssertEqual(plain, p)
        let added = Sessions.applyLayerAdds(p, [.birds: 0.35])
        XCTAssertEqual(added.layers.birds, 0.35, accuracy: 1e-12)
    }
}

final class ExtrasTests: XCTestCase {
    struct G: Decodable {
        let mode: String; let seed: UInt32; let sampleRate: Double; let seconds: Double; let hour: Double
        let extra: [String: Double]; let notes: Int; let windowRms: [Double]; let sideRms: [Double]
    }

    /// Nature, orbit and tones sound the same as on the web.
    func testMatchesWebGolden() throws {
        for g in try fixture("engine-extras", as: [G].self) {
            let mode = Modes.byId(g.mode)
            let e = LullEngine(sampleRate: g.sampleRate, seed: g.seed)
            var p = Context.soundParams(mode, ContextInputs(hour: g.hour))
            for (k, v) in g.extra { if let name = LayerName(rawValue: k) { p.layers[name] = v } }
            e.setMode(mode, p)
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
            let w = Int(g.sampleRate / 2)
            for k in 0..<g.windowRms.count {
                var acc = 0.0, side = 0.0
                for i in (k * w)..<((k + 1) * w) {
                    acc += Double(L[i] * L[i] + R[i] * R[i])
                    let d = Double(L[i] - R[i]); side += d * d
                }
                let rms = (acc / Double(2 * w)).squareRoot()
                let srms = (side / Double(w)).squareRoot()
                XCTAssertEqual(rms, g.windowRms[k], accuracy: max(1e-6, g.windowRms[k] * 0.05), "\(g.mode) window \(k)")
                XCTAssertEqual(srms, g.sideRms[k], accuracy: max(1e-5, g.sideRms[k] * 0.08), "\(g.mode) side \(k)")
            }
        }
    }
}

final class RecipeTests: XCTestCase {
    struct Case: Decodable {
        let prompt: String; let recipe: Recipe; let id: String; let realm: String; let base: String; let rootMidi: Int
        let scale: [Int]; let progression: [Int]; let tempo: TempoSpec; let chordSeconds: Double; let brightness: ParamRange
        let density: ParamRange; let layers: Layers; let orchestra: Orchestra; let palette: [String]; let name: String
    }

    /// The same words compose the same soundscape on iPhone and on the web (web/test/ios-copies.test.ts writes the list).
    func testMatchesWebFixture() throws {
        struct Now: Decodable { let recipes: [Case] }
        let cases = try fixture("web-now", as: Now.self).recipes
        XCTAssertEqual(cases.count, 11)
        for c in cases {
            let r = Recipes.sketch(c.prompt)
            XCTAssertEqual(r, c.recipe, "recipe for '\(c.prompt)'")
            let m = Recipes.toMode(c.recipe)
            XCTAssertEqual(m.mode.id, c.id, c.prompt)
            XCTAssertEqual(m.realm, c.realm, c.prompt)
            XCTAssertEqual(m.base, c.base, c.prompt)
            XCTAssertEqual(m.mode.name, c.name, c.prompt)
            XCTAssertEqual(m.mode.rootMidi, c.rootMidi, c.prompt)
            XCTAssertEqual(m.mode.scale, c.scale, c.prompt)
            XCTAssertEqual(m.mode.progression, c.progression, c.prompt)
            XCTAssertEqual(m.mode.tempo, c.tempo, c.prompt)
            XCTAssertEqual(m.mode.chordSeconds, c.chordSeconds, c.prompt)
            XCTAssertEqual(m.mode.brightness, c.brightness, c.prompt)
            XCTAssertEqual(m.mode.density, c.density, c.prompt)
            XCTAssertEqual(m.mode.layers, c.layers, c.prompt)
            XCTAssertEqual(m.mode.orchestra, c.orchestra, c.prompt)
            XCTAssertEqual(m.mode.palette, c.palette, c.prompt)
        }
    }

    func testNonsenseStillPlaysSafely() {
        let bad = Recipe(name: String(repeating: "x", count: 200), tagline: "", base: "binaural", key: "H", scale: "banana", tempo: 9999,
                         chordSeconds: -3, brightness: .nan, density: 7, melody: "kazoo", sparkle: "none", arp: "x", pad: "y",
                         layers: ["rain": 5, "pulse": 1, "thunder": -2], realm: "moon", palette: ["red", "#000000", "#ffffff"])
        let c = Recipes.toMode(bad)
        XCTAssertLessThanOrEqual(c.mode.name.count, 28)
        XCTAssertEqual(c.mode.tempo.base, 140)
        XCTAssertEqual(c.mode.chordSeconds, 5)
        XCTAssertEqual(c.mode.layers.rain, 0.6)
        XCTAssertEqual(c.mode.layers.pulse, 0.35)
        XCTAssertEqual(c.mode.layers.thunder, 0)
        XCTAssertEqual(c.realm, "lagoon")
        XCTAssertNil(c.mode.tone)
    }

    func testRegisteredModeLivesInItsRealm() {
        let c = Recipes.toMode(Recipes.sketch("floating through a nebula"))
        Modes.register(c)
        XCTAssertEqual(Modes.byId(c.mode.id), c.mode)
        XCTAssertEqual(Garden.realm(of: c.mode.id), "abyss")
        XCTAssertEqual(Garden.band(of: c.mode.id), Garden.band(of: c.base))
    }
}

final class TasteTests: XCTestCase {
    struct Case: Decodable {
        let seed: UInt32; let n: Int; let taste: Taste; let engineSeed: UInt32; let params: SoundParams
        let night: NightResult; let reward: Double?; let words: [String]
    }
    struct File: Decodable { let base: SoundParams; let cases: [Case] }

    /// Replays the web's fourteen nights for three listeners: same experiments, same learning, same sound.
    func testMatchesWebFixture() throws {
        let f = try fixture("taste", as: File.self)
        XCTAssertEqual(f.cases.count, 42)
        var t = Taste(seed: 1)
        for c in f.cases {
            if c.n == 0 { t = Taste(seed: c.seed) }
            t = t.planned()
            let tag = "seed \(c.seed) night \(c.n)"
            XCTAssertEqual(t.nights, c.taste.nights, tag)
            XCTAssertEqual(t.nightSeed, c.engineSeed, tag)
            for i in 0..<5 {
                XCTAssertEqual(t.lean[i], c.taste.lean[i], accuracy: 1e-9, tag)
                XCTAssertEqual(t.trial?[i] ?? 9, c.taste.trial?[i] ?? 9, accuracy: 1e-9, tag)
            }
            XCTAssertEqual(t.baseline, c.taste.baseline, accuracy: 1e-9, tag)
            let p = t.apply(f.base)
            XCTAssertEqual(p.tempo, c.params.tempo, accuracy: 1e-9, tag)
            XCTAssertEqual(p.brightness, c.params.brightness, accuracy: 1e-9, tag)
            XCTAssertEqual(p.warmth, c.params.warmth, accuracy: 1e-9, tag)
            XCTAssertEqual(p.density, c.params.density, accuracy: 1e-9, tag)
            for k in LayerName.allCases { XCTAssertEqual(p.layers[k], c.params.layers[k], accuracy: 1e-9, "\(tag) \(k)") }
            XCTAssertEqual(t.words, c.words, tag)
            let night = c.n % 3 == 0 ? NightResult(listenedMin: c.night.listenedMin) : c.night
            let r = Taste.reward(night)
            XCTAssertEqual(r ?? -1, c.reward ?? -1, accuracy: 1e-9, tag)
            if let r { t = t.learned(r) }
        }
    }

    func testNewListenerHearsTheDesign() {
        let p = Context.soundParams(Modes.byId("sleep"), ContextInputs(hour: 23))
        XCTAssertEqual(Taste(seed: 5).apply(p), p)
    }
}
