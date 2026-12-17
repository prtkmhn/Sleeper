// Shared types. Mirrors web/src/core/types.ts.
import Foundation

public enum LayerName: String, CaseIterable, Codable, Sendable {
    case pad, bass, bells, pulse, arp, noise, rain, wind, waves, fire, vinyl
}

public struct Layers: Codable, Equatable, Sendable {
    public var pad = 0.0, bass = 0.0, bells = 0.0, pulse = 0.0, arp = 0.0, noise = 0.0
    public var rain = 0.0, wind = 0.0, waves = 0.0, fire = 0.0, vinyl = 0.0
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
}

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
    public var layers: Layers
    public var phase: CircadianPhase
    public var leading: LeadingInput
}

/// User-side mixer: multiplies layer levels; 1 = as designed.
public typealias LayerTrims = [LayerName: Double]
