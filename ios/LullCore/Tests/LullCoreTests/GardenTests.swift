import XCTest
@testable import LullCore

final class GardenTests: XCTestCase {
    private var cal: Calendar { var c = Calendar(identifier: .gregorian); c.timeZone = TimeZone(identifier: "UTC")!; return c }
    private func day(_ m: Int, _ d: Int, _ h: Int = 12) -> Date { cal.date(from: DateComponents(year: 2026, month: m, day: d, hour: h))! }

    func testEveryModeHasAGardenHome() {
        XCTAssertEqual(Garden.sounds.count, 16)
        XCTAssertEqual(Set(Garden.sounds).count, 16)
        for id in Garden.sounds { XCTAssertEqual(Modes.byId(id).id, id, "\(id) has music") }
        for m in Modes.all {
            let g = Garden.mode(m.id)
            XCTAssertTrue(Garden.sounds.contains(Modes.replacement(m.id)), "\(m.id) leads to a sound that is shown")
            XCTAssertTrue((0..<6).contains(g.place), m.id)
            XCTAssertFalse(g.animals.isEmpty, m.id)
            for a in g.animals { XCTAssertTrue(Garden.hasAnimalName(a), "\(m.id) \(a) has a name") }
        }
    }

    /// A song keeps its lead animal every day (you ride it), and the sixteen do not all have the same one.
    func testAnimalsAreVariedAndTheLeadStays() {
        XCTAssertEqual(Garden.dayOfYear(day(1, 1), calendar: cal), 0)
        XCTAssertEqual(Garden.dayOfYear(day(12, 31), calendar: cal), 364)
        for d in [day(12, 18), day(12, 19)] {
            XCTAssertEqual(Garden.animal(for: "focus", on: d, calendar: cal), "manta")
            XCTAssertEqual(Garden.animals(for: "focus", on: d, calendar: cal), ["manta", "parrotfish", "clownfish", "anemone"])
            XCTAssertEqual(Garden.animal(for: "sleep", on: d, calendar: cal), "spermWhale")
        }
        let leads = Garden.sounds.map { Garden.animal(for: $0, on: day(1, 1), calendar: cal) }
        XCTAssertGreaterThanOrEqual(Set(leads).count, 8)
        XCTAssertLessThan(leads.filter { $0 == "jelly" }.count, 4)
    }

    func testAnimalsOfAComposedSoundTakeTurns() {
        let c = Recipes.toMode(Recipes.sketch("floating through a nebula"))
        Modes.register(c)
        let one = Garden.animals(for: c.mode.id, on: day(1, 1), calendar: cal), two = Garden.animals(for: c.mode.id, on: day(1, 2), calendar: cal)
        XCTAssertGreaterThan(one.count, 1)
        XCTAssertEqual(Set(one), Set(two))
        XCTAssertNotEqual(one.first, two.first)
    }

    func testDepthAndBands() {
        XCTAssertEqual(Garden.band(of: "focus"), .shallow)
        XCTAssertEqual(Garden.band(of: "sleep"), .floor)
        XCTAssertNil(Garden.step("focus", -1))
        XCTAssertNil(Garden.step("sleep", 1))
        XCTAssertEqual(Garden.step("focus", 1).map(Garden.band(of:)), .mid)
        XCTAssertEqual(Garden.next(inBand: Garden.next(inBand: "relax", 1), -1), "relax")
        let sleep = Garden.scene(for: "sleep", date: day(12, 18, 22), daylight: 0, weather: nil, tempoBpm: nil, playing: true, calendar: cal)
        let focus = Garden.scene(for: "focus", date: day(12, 18, 10), daylight: 1, weather: .rain, tempoBpm: 80, playing: true, calendar: cal)
        XCTAssertLessThan(sleep.depth, focus.depth)
        XCTAssertGreaterThan(sleep.night, focus.night)
        XCTAssertEqual(sleep.rain, 0)
        XCTAssertGreaterThan(focus.rain, 0.5)
        XCTAssertEqual(focus.tint.count, 3)
        XCTAssertEqual(focus.realm, "lagoon")
        XCTAssertEqual(focus.mode, "focus")
        XCTAssertEqual(focus.species, Garden.animals(for: "focus", on: day(12, 18, 10), calendar: cal))
        let rain = Garden.scene(for: "rain", date: day(12, 18), daylight: 1, weather: nil, tempoBpm: nil, playing: true, calendar: cal)
        XCTAssertEqual(rain.rain, 0.52, accuracy: 0.005)
    }

    func testFourWorldsWithFourSoundsEach() {
        XCTAssertEqual(Set(Garden.sounds.map(Garden.realm(of:))), Set(Garden.mapRealms))
        XCTAssertEqual(Garden.mapRealms.count, 4)
        for r in Garden.mapRealms {
            XCTAssertEqual(Garden.modes(inRealm: r).count, 4, r)
            for id in Garden.modes(inRealm: r) { XCTAssertEqual(Garden.realm(of: id), r, id) }
            XCTAssertNotEqual(Garden.realmName(r), r.capitalized, "\(r) has a name")
        }
        for gone in ["drift", "ember"] { XCTAssertEqual(Garden.modes(inRealm: gone), []) }
        XCTAssertEqual(Garden.realm(of: "winddown"), Garden.realm(of: "lullaby"), "an older sound lives where its successor does")
        XCTAssertTrue(Garden.zoneName("focus").hasSuffix("· Awake"))
        XCTAssertTrue(Garden.zoneName("sleep").hasSuffix("· Asleep"))
    }

    func testOceanLayerAndPluck() {
        let e = LullEngine(sampleRate: 48000, seed: 11)
        e.setMode(Modes.byId("sleep"), Context.soundParams(Modes.byId("sleep"), ContextInputs(hour: 23)))
        e.setOcean(OceanParams(amount: 1, depth: 1, animals: ["spermWhale", "blueWhale"]))
        e.play()
        var l = [Float](repeating: 0, count: 512), r = l
        var peak: Float = 0, bad = 0
        for _ in 0..<(48000 * 12 / 512) {
            l.withUnsafeMutableBufferPointer { lp in r.withUnsafeMutableBufferPointer { rp in e.render(left: lp.baseAddress!, right: rp.baseAddress!, frames: 512) } }
            for v in l + r { if !v.isFinite { bad += 1 }; peak = max(peak, abs(v)) }
        }
        XCTAssertEqual(bad, 0)
        XCTAssertLessThanOrEqual(peak, 1)
        XCTAssertGreaterThan(peak, 0.001)
        let n = e.telemetry.notes
        e.pluck(x: 0.2, y: 0.5)
        l.withUnsafeMutableBufferPointer { lp in r.withUnsafeMutableBufferPointer { rp in e.render(left: lp.baseAddress!, right: rp.baseAddress!, frames: 512) } }
        XCTAssertEqual(e.telemetry.notes, n + 1)
    }

    func testJourneyOfLifeRisesThroughTheEras() {
        let eras = Garden.journey
        XCTAssertEqual(eras.count, 7)
        XCTAssertEqual(eras.first?.realm, "dawn")
        XCTAssertEqual(eras.last?.realm, "surface")
        for (i, e) in eras.enumerated() {
            XCTAssertNotEqual(Garden.realmName(e.realm), e.realm.capitalized, "\(e.realm) has a name")
            XCTAssertEqual(Modes.byId(e.mode).id, e.mode, "\(e.realm) plays a real soundscape")
            XCTAssertFalse(e.species.isEmpty)
            XCTAssertFalse(e.line.isEmpty)
            if i > 0 { XCTAssertGreaterThan(e.depth, eras[i - 1].depth, "the sea rises toward the light") }
        }
        XCTAssertEqual(Garden.era(at: 0)?.index, 0)
        XCTAssertEqual(Garden.era(at: 0.5)?.index, 3)
        XCTAssertEqual(Garden.era(at: 1)?.index, 6)
        let start = Garden.journeyScene(progress: 0, date: Date(), daylight: 1, weather: nil, tempoBpm: nil, playing: true)
        XCTAssertEqual(start?.realm, "dawn")
        XCTAssertEqual(start?.species, ["cell"])
        let late = Garden.journeyScene(progress: 0.99, date: Date(), daylight: 1, weather: nil, tempoBpm: nil, playing: true)
        let early = Garden.journeyScene(progress: 6.05 / 7, date: Date(), daylight: 1, weather: nil, tempoBpm: nil, playing: true)
        XCTAssertLessThan(late!.night, early!.night, "night turns to dawn at the end")
        XCTAssertEqual(Sessions.byId("journey")?.journey, true)
        XCTAssertEqual(Garden.band(atDepth: -78), .floor)
        XCTAssertEqual(Garden.band(atDepth: -4), .shallow)
    }

    func testJourneyVoicesRender() {
        let e = LullEngine(sampleRate: 48000, seed: 3)
        e.setMode(Modes.byId("hibernation"), Context.soundParams(Modes.byId("hibernation"), ContextInputs(hour: 23)))
        e.setOcean(OceanParams(amount: 1, depth: 0.2, animals: ["cell", "lighthouse", "trilobite", "plesiosaur"]))
        e.play()
        var l = [Float](repeating: 0, count: 512), r = l
        var peak: Float = 0, bad = 0
        for _ in 0..<(48000 * 40 / 512) {
            l.withUnsafeMutableBufferPointer { lp in r.withUnsafeMutableBufferPointer { rp in e.render(left: lp.baseAddress!, right: rp.baseAddress!, frames: 512) } }
            for v in l + r { if !v.isFinite { bad += 1 }; peak = max(peak, abs(v)) }
        }
        XCTAssertEqual(bad, 0)
        XCTAssertLessThanOrEqual(peak, 1)
    }

    func testEachWorldHasItsOwnVoice() {
        let ws = Garden.mapRealms.compactMap { Garden.worldMusic(for: $0) }
        XCTAssertEqual(ws.count, 4)
        XCTAssertEqual(Set(ws.map { "\($0.lead.rawValue)/\($0.bedKind.rawValue)/\($0.contour.rawValue)/\($0.pace)" }).count, 4)
        for e in Garden.journey { XCTAssertNotNil(Garden.worldMusic(for: e.realm), "\(e.realm) sings") }
    }

    func testComposerPlaysBackWhatYouDrew() {
        let c = Composer(seed: 5)
        c.setWorld(Garden.worldMusic(for: "lagoon"))
        var t = 0.0
        while t < 3 { c.step(0.01, tempo: 72); t += 0.01 }
        for d in [7, 5, 3, 1] { c.hear(d) }
        var back: [Int] = []
        t = 0
        while t < 5 {
            c.step(0.01, tempo: 72)
            if t > 3.4 && back.isEmpty { back = c.out.filter { !$0.chord && $0.hold > 0.3 }.map(\.deg) }
            t += 0.01
        }
        XCTAssertEqual(back, [7, 5, 3, 1])
    }

    func testDrawnMelodyIsMarkedAsItComesBack() {
        let c = Composer(seed: 5)
        c.setWorld(Garden.worldMusic(for: "lagoon"))
        var t = 0.0
        while t < 3 { c.step(0.01, tempo: 72); t += 0.01 }
        for d in [7, 5, 3, 1] { c.hear(d) }
        var echo: [Int] = []
        t = 0
        while t < 5 { c.step(0.01, tempo: 72); if echo.isEmpty { echo = c.out.compactMap(\.echo) }; t += 0.01 }
        XCTAssertEqual(echo, [0, 1, 2, 3])
    }

    func testWorldVoicesRender() {
        for r in Garden.mapRealms {
            let m = Modes.byId(Garden.modes(inRealm: r)[0])
            let e = LullEngine(sampleRate: 48000, seed: 9)
            e.setMode(m, Context.soundParams(m, ContextInputs(hour: 14)))
            e.setWorld(Garden.worldMusic(for: r))
            e.setTexture(0.9)
            e.play()
            var l = [Float](repeating: 0, count: 512), rr = l
            var peak: Float = 0, bad = 0
            for _ in 0..<(48000 * 20 / 512) {
                l.withUnsafeMutableBufferPointer { lp in rr.withUnsafeMutableBufferPointer { rp in e.render(left: lp.baseAddress!, right: rp.baseAddress!, frames: 512) } }
                for v in l + rr { if !v.isFinite { bad += 1 }; peak = max(peak, abs(v)) }
            }
            XCTAssertEqual(bad, 0, r)
            XCTAssertLessThanOrEqual(peak, 1, r)
            XCTAssertGreaterThan(peak, 0.01, r)
        }
    }

    func testSmartPickMatchesTheWebApp() {
        let cases: [(PickInputs, String)] = [
            (PickInputs(hour: 7, daylight: 0.8), "uplift"), (PickInputs(hour: 10, daylight: 1), "focus"),
            (PickInputs(hour: 14, daylight: 1), "study"), (PickInputs(hour: 18, daylight: 0.3), "relax"),
            (PickInputs(hour: 21, daylight: 0), "lullaby"), (PickInputs(hour: 23.5, daylight: 0), "sleep"),
            (PickInputs(hour: 10, daylight: 1, cadence: 120), "move"),
            (PickInputs(hour: 11, daylight: 1, heartRate: 100, restingHeartRate: 60), "recovery"),
            (PickInputs(hour: 11, daylight: 1, weather: .rain), "rain"),
            (PickInputs(hour: 19, daylight: 0.2, weather: .storm), "rain"),
            (PickInputs(hour: 18, daylight: 0.4, stepsToday: 14000), "recovery"),
            (PickInputs(hour: 7, daylight: 0.5, sleptMinutes: 300), "wake"),
            (PickInputs(hour: 2, daylight: 0, sleptMinutes: 120), "hibernation"),
        ]
        for (i, want) in cases { XCTAssertEqual(SmartPick.pick(i).mode, want, "hour \(i.hour)") }
        for h in 0..<24 { XCTAssertTrue(Garden.sounds.contains(SmartPick.pick(PickInputs(hour: Double(h), daylight: 0.5)).mode), "hour \(h) picks a sound that is shown") }
    }
}

final class GestureTests: XCTestCase {
    private func line(_ x0: Double, _ y0: Double, _ x1: Double, _ y1: Double, _ ms: Double) -> [TouchPoint] {
        (0...8).map { i in TouchPoint(x: x0 + (x1 - x0) * Double(i) / 8, y: y0 + (y1 - y0) * Double(i) / 8, t: ms * Double(i) / 8) }
    }
    private func loop(_ n: Int) -> [TouchPoint] {
        (0...(40 * n)).map { i in TouchPoint(x: 200 + 80 * cos(Double(i) / 40 * 2 * .pi), y: 400 + 80 * sin(Double(i) / 40 * 2 * .pi), t: Double(i) * 20) }
    }

    func testTapHoldSwipeCircle() {
        XCTAssertEqual(Gestures.read([TouchPoint(x: 10, y: 10, t: 0), TouchPoint(x: 11, y: 10, t: 120)], cx: 200, cy: 400, r: 50), .tap)
        XCTAssertEqual(Gestures.read([TouchPoint(x: 10, y: 10, t: 0), TouchPoint(x: 11, y: 10, t: 900)], cx: 200, cy: 400, r: 50), .hold)
        XCTAssertEqual(Gestures.read(line(200, 200, 200, 500, 250), cx: 200, cy: 400, r: 50), .swipe(.down))
        XCTAssertEqual(Gestures.read(line(200, 500, 200, 200, 250), cx: 200, cy: 400, r: 50), .swipe(.up))
        XCTAssertEqual(Gestures.read(line(300, 300, 60, 300, 250), cx: 200, cy: 400, r: 50), .swipe(.left))
        XCTAssertEqual(Gestures.read(line(60, 300, 300, 300, 2500), cx: 200, cy: 400, r: 50), .stir)
        XCTAssertEqual(Gestures.turns(loop(1), cx: 200, cy: 400), 1, accuracy: 0.05)
        XCTAssertEqual(Gestures.read(loop(2), cx: 200, cy: 400, r: 50), .circle(loops: 2))
    }

    struct SongsCase: Decodable { struct Grown: Decodable { let n: Int; let recipe: Recipe; let id: String }; let realm: String; let songs: [String]; let grown: [Grown] }

    /// Each world has the same songs, and grows the same new ones, on iPhone and on the web. The web writes and checks this
    /// list in web/test/ios-copies.test.ts.
    func testWorldSongsMatchTheWeb() throws {
        let url = try XCTUnwrap(Bundle.module.url(forResource: "web-now", withExtension: "json", subdirectory: "Fixtures"))
        struct Now: Decodable { let songs: [SongsCase] }
        let cases = try JSONDecoder().decode(Now.self, from: Data(contentsOf: url)).songs
        XCTAssertGreaterThanOrEqual(cases.count, 4)
        Garden.registerSongs()
        for c in cases {
            XCTAssertEqual(Array(Garden.songs(inRealm: c.realm).prefix(c.songs.count)), c.songs, c.realm)
            for id in c.songs {
                XCTAssertEqual(Garden.realm(of: id), c.realm, id)
                XCTAssertGreaterThan(Garden.why(id).count, 10, id)
            }
            for g in c.grown {
                let r = try XCTUnwrap(Garden.growSong(c.realm, g.n))
                XCTAssertEqual(r, g.recipe, "\(c.realm) \(g.n)")
                XCTAssertEqual(Recipes.toMode(r).mode.id, g.id, "\(c.realm) \(g.n)")
            }
        }
    }
}
