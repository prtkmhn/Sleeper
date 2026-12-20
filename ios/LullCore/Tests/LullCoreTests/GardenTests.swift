import XCTest
@testable import LullCore

final class GardenTests: XCTestCase {
    private var cal: Calendar { var c = Calendar(identifier: .gregorian); c.timeZone = TimeZone(identifier: "UTC")!; return c }
    private func day(_ m: Int, _ d: Int, _ h: Int = 12) -> Date { cal.date(from: DateComponents(year: 2026, month: m, day: d, hour: h))! }

    func testEveryModeHasAGardenHome() {
        XCTAssertEqual(Modes.all.count, 23)
        for m in Modes.all {
            let g = Garden.mode(m.id)
            XCTAssertTrue((0..<6).contains(g.place), m.id)
            XCTAssertFalse(g.animals.isEmpty, m.id)
            for a in g.animals { XCTAssertTrue(Garden.hasAnimalName(a), "\(m.id) \(a) has a name") }
        }
    }

    func testAnimalsChangeByDayAndAreVaried() {
        XCTAssertEqual(Garden.dayOfYear(day(1, 1), calendar: cal), 0)
        XCTAssertNotEqual(Garden.animal(for: "focus", on: day(12, 18), calendar: cal), Garden.animal(for: "focus", on: day(12, 19), calendar: cal))
        var all = Set<String>()
        for m in Modes.all { for d in 1...2 { all.insert(Garden.animal(for: m.id, on: day(1, d), calendar: cal)) } }
        XCTAssertGreaterThanOrEqual(all.count, 8)
    }

    func testDepthAndBands() {
        XCTAssertEqual(Garden.band(of: "focus"), .shallow)
        XCTAssertEqual(Garden.band(of: "sleep"), .floor)
        XCTAssertNil(Garden.step("focus", -1))
        XCTAssertNil(Garden.step("sleep", 1))
        XCTAssertEqual(Garden.band(of: Garden.step("focus", 1)!), .mid)
        XCTAssertEqual(Garden.next(inBand: Garden.next(inBand: "relax", 1), -1), "relax")
        let sleep = Garden.scene(for: "sleep", date: day(12, 18, 22), daylight: 0, weather: nil, tempoBpm: nil, playing: true, calendar: cal)
        let focus = Garden.scene(for: "focus", date: day(12, 18, 10), daylight: 1, weather: .rain, tempoBpm: 80, playing: true, calendar: cal)
        XCTAssertLessThan(sleep.depth, focus.depth)
        XCTAssertGreaterThan(sleep.night, focus.night)
        XCTAssertEqual(sleep.rain, 0)
        XCTAssertGreaterThan(focus.rain, 0.5)
        XCTAssertEqual(focus.tint.count, 3)
        XCTAssertEqual(focus.realm, "lagoon")
        XCTAssertEqual(focus.species.count, 2)
        XCTAssertEqual(focus.species[0], Garden.animal(for: "focus", on: day(12, 18, 10), calendar: cal))
    }

    func testEveryModeLivesInARealm() {
        let realms: Set<String> = ["lagoon", "coral", "kelp", "drift", "ember", "abyss", "whales", "cambrian", "ediacara"]
        var used = Set<String>()
        for m in Modes.all {
            let r = Garden.realm(of: m.id)
            XCTAssertTrue(realms.contains(r), m.id)
            XCTAssertNotEqual(Garden.realmName(r), r.capitalized, "\(r) has a name")
            used.insert(r)
        }
        XCTAssertEqual(used, realms)
        XCTAssertTrue(Garden.zoneName("focus").hasSuffix("· Awake"))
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
        let realms = ["lagoon", "coral", "kelp", "drift", "ember", "abyss", "whales", "cambrian", "ediacara"]
        let ws = realms.compactMap { Garden.worldMusic(for: $0) }
        XCTAssertEqual(ws.count, 6)
        XCTAssertEqual(Set(ws.map { "\($0.lead.rawValue)/\($0.bedKind.rawValue)" }).count, 6)
        for r in realms { XCTAssertFalse(Garden.modes(inRealm: r).isEmpty, r) }
        XCTAssertEqual(Garden.modes(inRealm: "kelp").first, "relax")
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
        for r in ["lagoon", "drift", "abyss"] {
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
            (PickInputs(hour: 21, daylight: 0), "winddown"), (PickInputs(hour: 23.5, daylight: 0), "sleep"),
            (PickInputs(hour: 10, daylight: 1, cadence: 120), "move"),
            (PickInputs(hour: 11, daylight: 1, heartRate: 100, restingHeartRate: 60), "recovery"),
            (PickInputs(hour: 11, daylight: 1, weather: .rain), "rain"),
            (PickInputs(hour: 19, daylight: 0.2, weather: .storm), "fireside"),
            (PickInputs(hour: 18, daylight: 0.4, stepsToday: 14000), "recovery"),
            (PickInputs(hour: 7, daylight: 0.5, sleptMinutes: 300), "wake"),
            (PickInputs(hour: 2, daylight: 0, sleptMinutes: 120), "hibernation"),
        ]
        for (i, want) in cases { XCTAssertEqual(SmartPick.pick(i).mode, want, "hour \(i.hour)") }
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

    /// Each world has the same twelve songs, and grows the same new ones, on iPhone and on the web.
    func testWorldSongsMatchTheWeb() throws {
        let url = try XCTUnwrap(Bundle.module.url(forResource: "songs", withExtension: "json", subdirectory: "Fixtures"))
        let cases = try JSONDecoder().decode([SongsCase].self, from: Data(contentsOf: url))
        XCTAssertEqual(cases.count, 6)
        Garden.registerSongs()
        for c in cases {
            XCTAssertEqual(Array(Garden.songs(inRealm: c.realm).prefix(12)), c.songs, c.realm)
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
