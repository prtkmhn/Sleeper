// Shared types. Mirrors web/src/core/types.ts.
import Foundation

public enum LayerName: String, CaseIterable, Codable, Sendable {
    case pad, bass, bells, pulse, arp, noise, rain, wind, waves, fire, vinyl
    case birds, stream, thunder, crickets

    /// Nature layers the user can mix freely (Nature Elements).
    public static let nature: [LayerName] = [.birds, .stream, .thunder, .wind, .rain, .fire, .waves, .crickets]
}

public struct Layers: Codable, Equatable, Sendable {
    public var pad = 0.0, bass = 0.0, bells = 0.0, pulse = 0.0, arp = 0.0, noise = 0.0
    public var rain = 0.0, wind = 0.0, waves = 0.0, fire = 0.0, vinyl = 0.0
    public var birds = 0.0, stream = 0.0, thunder = 0.0, crickets = 0.0
    public init() {}

    public subscript(_ k: LayerName) -> Double {
        get {
            switch k {
            case .pad: return pad
            case .bass: return bass
            case .bells: return bells
            case .pulse: return pulse
            case .arp: return arp
            case .noise: return noise
            case .rain: return rain
            case .wind: return wind
            case .waves: return waves
            case .fire: return fire
            case .vinyl: return vinyl
            case .birds: return birds
            case .stream: return stream
            case .thunder: return thunder
            case .crickets: return crickets
            }
        }
        set {
            switch k {
            case .pad: pad = newValue
            case .bass: bass = newValue
            case .bells: bells = newValue
            case .pulse: pulse = newValue
            case .arp: arp = newValue
            case .noise: noise = newValue
            case .rain: rain = newValue
            case .wind: wind = newValue
            case .waves: waves = newValue
            case .fire: fire = newValue
            case .vinyl: vinyl = newValue
            case .birds: birds = newValue
            case .stream: stream = newValue
            case .thunder: thunder = newValue
            case .crickets: crickets = newValue
            }
        }
    }
}

public enum NoiseColor: String, CaseIterable, Codable, Sendable {
    case white, pink, brown, blue, violet, grey, green, deep, soft
}

public struct ParamRange: Codable, Equatable, Sendable {
    public var base: Double, min: Double, max: Double, daylight: Double
}

public struct TempoSpec: Codable, Equatable, Sendable {
    public var base: Double, min: Double, max: Double, heartRateGain: Double
}

public struct IntensitySpec: Codable, Equatable, Sendable {
    public var base: Double, night: Double, sleepFadeMinutes: Double, sleepFloor: Double
}

public enum PulseFollows: String, Codable, Sendable { case heartRate, cadence, none }

public struct ModeSpec: Codable, Equatable, Identifiable, Sendable {
    public var id: String
    public var name: String
    public var tagline: String
    public var palette: [String]
    public var rootMidi: Int
    public var scale: [Int]
    public var progression: [Int]
    public var chordSeconds: Double
    public var tempo: TempoSpec
    public var brightness: ParamRange
    public var density: ParamRange
    public var intensity: IntensitySpec
    public var layers: Layers
    public var noiseColor: NoiseColor
    public var reverb: Double
    public var padShape: Double
    public var pulseFollows: PulseFollows
    public var breathRate: Double
    public var swing: Double
    public var weatherTexture: Bool
    public var dipBoost: Double
    public var orchestra: Orchestra
    /// "music", "nature", "tones" or "artist": where the mode sits on the home screen.
    public var group: String
    /// Wear headphones for this one (binaural or spatial).
    public var headphones: Bool?
    public var tone: ToneSpec?
    public var orbit: OrbitSpec?
    public var tune: TuneSpec?
    /// Calming modes: meet the heart rate, then lead it down instead of following it up.
    public var entrain: Bool?
}

/// A steady tone under the music: binaural beat (beat > 0), masking tone or Solfeggio.
public struct ToneSpec: Codable, Equatable, Sendable {
    public var freqs: [Double], beat: Double, level: Double, amRate: Double, amDepth: Double
}

/// Moves the music around the head. rate in turns per second, depth 0..1.
public struct OrbitSpec: Codable, Equatable, Sendable { public var rate: Double, depth: Double }

/// A user slider on the mode (soft to techno): what each end is called.
public struct TuneSpec: Codable, Equatable, Sendable { public var low: String, high: String }

/// Recorded instruments (VSCO-2 Community Edition, CC0; upright piano by Ivy Audio).
public enum Instrument: String, Codable, CaseIterable, Sendable {
    case piano, strings, harp, glock, flute, pizz, marimba, bells
}

/// Which recorded instruments a mode plays, and how its melody loops behave. Mirrors web/src/core/types.ts.
public struct Orchestra: Codable, Equatable, Sendable {
    public enum PadSource: String, Codable, Sendable { case strings, synth }
    public var pad: PadSource
    public var padBlend: Double
    public var melody: Instrument
    /// "none" or an instrument.
    public var sparkle: String
    public var arp: Instrument
    public var loops: Int
    public var loopSeconds: Double
    public var melodyOctave: Int

    public var sparkleInstrument: Instrument? { Instrument(rawValue: sparkle) }
}

public enum WeatherCondition: String, Codable, CaseIterable, Sendable {
    case clear, cloudy, rain, snow, fog, storm
}

/// Everything the outside world tells the engine. All optional except the clock.
public struct ContextInputs: Codable, Equatable, Sendable {
    public var hour: Double
    public var sunrise: Double?
    public var sunset: Double?
    public var heartRate: Double?
    public var restingHeartRate: Double?
    public var cadence: Double?
    public var temperatureC: Double?
    public var condition: WeatherCondition?
    public var sessionMinutes: Double?
    public init(hour: Double, sunrise: Double? = nil, sunset: Double? = nil, heartRate: Double? = nil,
                restingHeartRate: Double? = nil, cadence: Double? = nil, temperatureC: Double? = nil,
                condition: WeatherCondition? = nil, sessionMinutes: Double? = nil) {
        self.hour = hour; self.sunrise = sunrise; self.sunset = sunset; self.heartRate = heartRate
        self.restingHeartRate = restingHeartRate; self.cadence = cadence; self.temperatureC = temperatureC
        self.condition = condition; self.sessionMinutes = sessionMinutes
    }
}

public enum CircadianPhase: String, Codable, Sendable { case rise, peak, dip, windDown, night }
public enum LeadingInput: String, Codable, CaseIterable, Sendable { case time, daylight, heartRate, steps, weather, session }

public struct SoundParams: Codable, Equatable, Sendable {
    public var tempo: Double
    public var brightness: Double
    public var density: Double
    public var intensity: Double
    public var warmth: Double
    public var daylight: Double
    /// 0...1 how far a sleep session has settled: slower harmony, softer and darker.
    public var settle: Double
    public var layers: Layers
    public var phase: CircadianPhase
    public var leading: LeadingInput
}

/// User-side mixer: multiplies layer levels; 1 = as designed.
public typealias LayerTrims = [LayerName: Double]
