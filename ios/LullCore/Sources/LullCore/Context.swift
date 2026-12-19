// The adaptive mapping. Mirrors web/src/core/context.ts and is tested against its fixtures.
import Foundation

@inline(__always) func clamp(_ x: Double, _ a: Double, _ b: Double) -> Double { Swift.min(b, Swift.max(a, x)) }
@inline(__always) func clamp01(_ x: Double) -> Double { clamp(x, 0, 1) }
@inline(__always) func lerp(_ a: Double, _ b: Double, _ t: Double) -> Double { a + (b - a) * t }
func smoothstep(_ e0: Double, _ e1: Double, _ x: Double) -> Double {
    let t = clamp01((x - e0) / (e1 - e0))
    return t * t * (3 - 2 * t)
}

public enum Context {
    public static func daylight(hour: Double, sunrise: Double = 6.5, sunset: Double = 18.5) -> Double {
        let up = smoothstep(sunrise - 0.5, sunrise + 1.5, hour)
        let down = 1 - smoothstep(sunset - 1.5, sunset + 0.5, hour)
        return clamp01(up * down)
    }

    public static func phase(hour: Double) -> CircadianPhase {
        if hour >= 4.5 && hour < 9 { return .rise }
        if hour >= 9 && hour < 13 { return .peak }
        if hour >= 13 && hour < 16 { return .dip }
        if hour >= 16 && hour < 21 { return .windDown }
        return .night
    }

    static let weatherBrightness: [WeatherCondition: Double] = [
        .clear: 0.03, .cloudy: -0.02, .rain: -0.05, .snow: -0.03, .fog: -0.04, .storm: -0.06,
    ]

    public static func cadenceTempo(_ cadence: Double, _ lo: Double, _ hi: Double) -> Double {
        var t = cadence
        var i = 0
        while i < 4 && t > hi { t /= 2; i += 1 }
        i = 0
        while i < 4 && t < lo { t *= 2; i += 1 }
        return clamp(t, lo, hi)
    }

    public static func soundParams(_ mode: ModeSpec, _ inp: ContextInputs) -> SoundParams {
        let r = inp.hour.truncatingRemainder(dividingBy: 24)
        let hour = (r + 24).truncatingRemainder(dividingBy: 24)
        let dl = daylight(hour: hour, sunrise: inp.sunrise ?? 6.5, sunset: inp.sunset ?? 18.5)
        let ph = phase(hour: hour)

        var contrib: [LeadingInput: Double] = [.time: 0.01, .daylight: 0, .heartRate: 0, .steps: 0, .weather: 0, .session: 0]

        let d = dl - 0.5
        var brightness = mode.brightness.base + mode.brightness.daylight * d
        var density = mode.density.base + mode.density.daylight * d
        contrib[.daylight] = abs(mode.brightness.daylight * d) + abs(mode.density.daylight * d)

        if ph == .dip && mode.dipBoost > 0 {
            brightness += mode.dipBoost * 0.5
            density += mode.dipBoost
            contrib[.time]! += mode.dipBoost * 1.5
        }

        var warmth = 0.5
        var layers = mode.layers
        var weatherDelta = 0.0
        if let c = inp.condition {
            let wd = weatherBrightness[c]!
            brightness += wd
            weatherDelta += abs(wd)
            if c == .rain || c == .storm { density -= 0.03 }
            if mode.weatherTexture {
                switch c {
                case .rain: layers.rain += 0.22; weatherDelta += 0.22
                case .storm: layers.rain += 0.3; layers.wind += 0.1; weatherDelta += 0.4
                case .snow: layers.wind += 0.06; weatherDelta += 0.06
                case .fog: layers.noise += 0.02; weatherDelta += 0.02
                default: break
                }
            }
        }
        if let t = inp.temperatureC {
            warmth = clamp01(0.5 + (12 - t) / 40)
            let wd = -0.03 * (warmth - 0.5) * 2
            brightness += wd
            weatherDelta += abs(wd) + abs(warmth - 0.5) * 0.1
        }
        contrib[.weather] = weatherDelta

        var tempo = mode.tempo.base
        if mode.pulseFollows == .cadence, let cad = inp.cadence, cad >= 40 {
            tempo = cadenceTempo(cad, mode.tempo.min, mode.tempo.max)
            contrib[.steps] = abs(tempo - mode.tempo.base) / Swift.max(1, mode.tempo.max - mode.tempo.min) + 0.2
        } else if let hr = inp.heartRate, mode.tempo.heartRateGain > 0 {
            let rest = inp.restingHeartRate ?? 62
            let delta = mode.tempo.heartRateGain * (hr - rest)
            tempo = mode.tempo.base + delta
            if mode.entrain == true, let mins = inp.sessionMinutes {
                // meet the heart where it is, then lead it: after a few minutes the pace settles below the mode's own
                let lead = smoothstep(2, 14, mins)
                tempo = lerp(tempo, Swift.min(tempo, mode.tempo.base) * 0.92, lead)
            }
            contrib[.heartRate] = abs(delta) / Swift.max(1, mode.tempo.max - mode.tempo.min) + 0.05
        }
        tempo = clamp(tempo, mode.tempo.min, mode.tempo.max)

        var intensity = mode.intensity.base * lerp(1, mode.intensity.night, 1 - dl)
        var settle = 0.0
        if mode.intensity.sleepFadeMinutes > 0, let mins = inp.sessionMinutes {
            let f = clamp01(mins / mode.intensity.sleepFadeMinutes)
            intensity *= lerp(1, mode.intensity.sleepFloor, f)
            contrib[.session] = f * (1 - mode.intensity.sleepFloor)
            // falling asleep with you: the pace slows toward the bottom of its range, the light dims, notes thin out
            settle = f * f * (3 - 2 * f)
            tempo = lerp(tempo, mode.tempo.min, settle * 0.8)
            brightness -= 0.12 * settle
            density -= 0.2 * settle
        }

        for k in LayerName.allCases { layers[k] = clamp01(layers[k]) }

        var leading = LeadingInput.time
        var best = contrib[.time]!
        for k in [LeadingInput.daylight, .heartRate, .steps, .weather, .session] where contrib[k]! > best + 1e-9 {
            best = contrib[k]!
            leading = k
        }

        return SoundParams(
            tempo: tempo,
            brightness: clamp(brightness, mode.brightness.min, mode.brightness.max),
            density: clamp(density, mode.density.min, mode.density.max),
            intensity: clamp01(intensity),
            warmth: warmth,
            daylight: dl,
            settle: settle,
            layers: layers,
            phase: ph,
            leading: leading
        )
    }
}
