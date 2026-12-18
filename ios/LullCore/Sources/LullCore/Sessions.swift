// Timed sessions (like Endel's scenarios), "describe it" prompts and the energy curve.
// Mirrors web/src/core/sessions.ts and is tested against the same fixtures.
import Foundation

public struct SessionArc: Codable, Equatable, Sendable {
    public var introMinutes: Double, outroMinutes: Double
    public var start: Double, body: Double, end: Double
    public var brightStart: Double, brightEnd: Double
    public var tempoStart: Double, tempoEnd: Double
}

public struct SessionSpec: Codable, Equatable, Identifiable, Sendable {
    public var id: String, name: String, tagline: String, mode: String, group: String
    public var defaultMinutes: Double, minMinutes: Double, maxMinutes: Double
    public var arc: SessionArc
    public var endChime: Bool
    public var outroMode: String?
    public var headphones: Bool?
    public var intervals: Bool?
    /// The Journey of Life: the music and the sea move through the eras of life as the session goes on.
    public var journey: Bool?
}

public enum SessionPhase: String, Codable, Sendable { case intro, body, outro, done }

public struct SessionShape: Codable, Equatable, Sendable {
    public var phase: SessionPhase
    public var progress: Double
    public var level: Double
    public var bright: Double
    public var tempo: Double
}

public struct PromptResult: Equatable, Sendable {
    public var sessionId: String?
    public var modeId: String
    public var minutes: Int?
    public var layers: [LayerName: Double]
    public var label: String
}

public enum EnergyTrend: String, Sendable { case rising, falling, steady }

private struct Keywords: Codable { var id: String; var words: [String] }
private struct PromptTable: Codable { var sessions: [Keywords]; var modes: [Keywords]; var layers: [Keywords] }
private struct SessionsFile: Codable { var version: Int; var sessions: [SessionSpec]; var prompt: PromptTable }

public enum Sessions {
    private static let file: SessionsFile? = {
        guard let url = Bundle.module.url(forResource: "sessions", withExtension: "json"),
              let data = try? Data(contentsOf: url) else { return nil }
        return try? JSONDecoder().decode(SessionsFile.self, from: data)
    }()

    public static var all: [SessionSpec] { file?.sessions ?? [] }
    public static func byId(_ id: String) -> SessionSpec? { all.first { $0.id == id } }

    /// Where a session is at `elapsed` seconds of `total`: eases in, holds, then eases out.
    public static func shape(_ s: SessionSpec, elapsed: Double, total: Double) -> SessionShape {
        let a = s.arc
        let T = Swift.max(1, total)
        let t = clamp(elapsed, 0, T)
        let intro = Swift.min(a.introMinutes * 60, T * 0.3)
        let outro = Swift.min(a.outroMinutes * 60, T * 0.3)
        let outroAt = T - outro
        var phase = SessionPhase.body
        var level = a.body, bright = 0.0, tempo = 1.0
        if elapsed >= T {
            phase = .done; level = a.end; bright = a.brightEnd; tempo = a.tempoEnd
        } else if intro > 0 && t < intro {
            phase = .intro
            let u = smoothstep(0, 1, t / intro)
            level = a.start + (a.body - a.start) * u
            bright = a.brightStart * (1 - u)
            tempo = a.tempoStart + (1 - a.tempoStart) * u
        } else if outro > 0 && t >= outroAt {
            phase = .outro
            let u = smoothstep(0, 1, (t - outroAt) / outro)
            level = a.body + (a.end - a.body) * u
            bright = a.brightEnd * u
            tempo = 1 + (a.tempoEnd - 1) * u
        }
        return SessionShape(phase: phase, progress: t / T, level: level, bright: bright, tempo: tempo)
    }

    public static func apply(_ p: SoundParams, _ sh: SessionShape) -> SoundParams {
        var o = p
        o.intensity = clamp01(p.intensity * sh.level)
        o.brightness = clamp01(p.brightness + sh.bright)
        o.density = clamp01(p.density + sh.bright * 0.5)
        o.tempo = p.tempo * sh.tempo
        return o
    }

    /// The soft-to-techno slider (Deeper Focus). t = 0 soft, 1 techno.
    public static func applyTune(_ p: SoundParams, _ mode: ModeSpec, _ t: Double) -> SoundParams {
        guard mode.tune != nil else { return p }
        let u = clamp01(t)
        var o = p
        o.layers.pulse = clamp01(p.layers.pulse + 0.45 * u)
        o.layers.arp = clamp01(p.layers.arp + 0.25 * u)
        o.layers.pad = clamp01(p.layers.pad * (1 - 0.35 * u))
        o.tempo = p.tempo * (1 + 0.65 * u)
        o.brightness = clamp01(p.brightness + 0.15 * u)
        o.density = clamp01(p.density + 0.15 * u)
        return o
    }

    /// Adds extra layers (from a prompt, or the Nature mixer) on top of the mode's own.
    public static func applyLayerAdds(_ p: SoundParams, _ adds: [LayerName: Double]) -> SoundParams {
        var o = p
        for (k, v) in adds where v != 0 { o.layers[k] = clamp01(o.layers[k] + v) }
        return o
    }

    private static func best(_ list: [Keywords], _ tokens: [String]) -> String? {
        var id: String?
        var score = 0
        for k in list {
            var n = 0
            for t in tokens where k.words.contains(t) { n += 1 }
            if n > score { score = n; id = k.id }
        }
        return id
    }

    private static let unit = try? NSRegularExpression(pattern: #"(\d+(?:\.\d+)?)\s*(hours|hour|hrs|hr|h|minutes|minute|mins|min|m)\b"#)

    /// Turns "calm rainy reading for 45 min" into a session, a mode and extra layers. All on the device.
    public static func parsePrompt(_ text: String) -> PromptResult {
        let low = text.lowercased()
        var cleaned = ""
        for u in low.unicodeScalars {
            let ok = (u.value >= 97 && u.value <= 122) || (u.value >= 48 && u.value <= 57)
            cleaned.unicodeScalars.append(ok ? u : " ")
        }
        let tokens = cleaned.split(separator: " ").map(String.init)
        var minutes: Int?
        let ns = low as NSString
        if let re = unit, let m = re.firstMatch(in: low, range: NSRange(location: 0, length: ns.length)) {
            let n = Double(ns.substring(with: m.range(at: 1))) ?? 0
            let u = ns.substring(with: m.range(at: 2))
            let raw = u.hasPrefix("h") ? n * 60 : n
            minutes = Int(clamp(raw, 5, 240).rounded())
        }
        let table = file?.prompt
        var modeId = "relax"
        var sessionId: String?
        if let s = best(table?.sessions ?? [], tokens) {
            sessionId = s
            modeId = byId(s)?.mode ?? "relax"
        } else if let md = best(table?.modes ?? [], tokens) {
            modeId = md
        }
        var layers: [LayerName: Double] = [:]
        for k in table?.layers ?? [] where tokens.contains(where: { k.words.contains($0) }) {
            if let name = LayerName(rawValue: k.id) { layers[name] = 0.35 }
        }
        let collapsed = text.split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
        let trimmed = String(collapsed.prefix(40))
        let label = trimmed.isEmpty ? "Your session" : trimmed.prefix(1).uppercased() + trimmed.dropFirst()
        return PromptResult(sessionId: sessionId, modeId: modeId, minutes: minutes, layers: layers, label: label)
    }

    /// A typical day's energy, 0..1. Shifts with sunrise.
    public static func energy(hour: Double, sunrise: Double = 6.5) -> Double {
        let low = sunrise - 2.5
        let x = fmod(fmod(hour - low, 24) + 24, 24)
        var e = 0.5 - 0.42 * cos(2 * Double.pi * x / 24)
        e += 0.14 * exp(-pow(x - 6.5, 2) / (2 * 1.6 * 1.6))
        e -= 0.16 * exp(-pow(x - 10.5, 2) / (2 * 1.1 * 1.1))
        e -= 0.12 * smoothstep(15, 19, x)
        return clamp01(e)
    }

    public static func trend(hour: Double, sunrise: Double = 6.5) -> EnergyTrend {
        let d = energy(hour: hour + 0.25, sunrise: sunrise) - energy(hour: hour, sunrise: sunrise)
        if d > 0.005 { return .rising }
        if d < -0.005 { return .falling }
        return .steady
    }
}
