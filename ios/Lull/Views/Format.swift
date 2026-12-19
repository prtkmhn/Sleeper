import Foundation
import LullCore
import SwiftUI

enum Format {
    static func condition(_ c: WeatherCondition) -> String {
        switch c {
        case .clear: return "Clear"
        case .cloudy: return "Cloudy"
        case .rain: return "Rain"
        case .snow: return "Snow"
        case .fog: return "Fog"
        case .storm: return "Storm"
        }
    }

    static func symbol(_ c: WeatherCondition) -> String {
        switch c {
        case .clear: return "sun.max"
        case .cloudy: return "cloud"
        case .rain: return "cloud.rain"
        case .snow: return "cloud.snow"
        case .fog: return "cloud.fog"
        case .storm: return "cloud.bolt.rain"
        }
    }

    static func temperature(_ c: Double) -> String {
        let f = MeasurementFormatter()
        f.numberFormatter.maximumFractionDigits = 0
        f.unitStyle = .short
        return f.string(from: Measurement(value: c, unit: UnitTemperature.celsius))
    }

    static func clock(_ hour: Double) -> String {
        let h = ((hour.truncatingRemainder(dividingBy: 24)) + 24).truncatingRemainder(dividingBy: 24)
        var c = DateComponents()
        c.hour = Int(h)
        c.minute = Int(((h - Double(Int(h))) * 60).rounded()) % 60
        let date = Calendar.current.date(from: c) ?? Date()
        return date.formatted(date: .omitted, time: .shortened)
    }

    static func greeting(_ d: Date = Date()) -> String {
        let h = Calendar.current.component(.hour, from: d)
        switch h {
        case ..<5: return "Still up"
        case ..<12: return "Good morning"
        case ..<17: return "Good afternoon"
        case ..<22: return "Good evening"
        default: return "Good night"
        }
    }

    static func countdown(_ t: TimeInterval) -> String {
        let s = max(0, Int(t.rounded()))
        let h = s / 3600, m = (s / 60) % 60, sec = s % 60
        return h > 0 ? String(format: "%d:%02d:%02d", h, m, sec) : String(format: "%d:%02d", m, sec)
    }

    /// What to suggest right now, by time of day. Same as the web app.
    static func suggestedMode(_ hour: Double = SessionModel.hourNow()) -> String {
        switch hour {
        case 5..<9: return "uplift"
        case 9..<13: return "focus"
        case 13..<16: return "study"
        case 16..<21: return "relax"
        default: return "sleep"
        }
    }

    static func symbol(forMode id: String) -> String {
        switch id {
        case "focus": return "scope"
        case "relax": return "leaf"
        case "sleep": return "moon.stars"
        case "move": return "figure.walk"
        case "study": return "book"
        case "recovery": return "wind"
        case "uplift": return "sun.horizon"
        case "rain": return "cloud.rain"
        case "fireside": return "flame"
        case "ocean": return "water.waves"
        case "noise": return "waveform"
        case "hibernation": return "moon.zzz"
        case "nature": return "bird"
        case "solfeggio": return "tuningfork"
        case "odyssey": return "headphones"
        case "orbit": return "circle.dotted"
        case "winddown": return "sunset"
        case "lullaby": return "star"
        case "deeperfocus": return "dial.medium"
        case "tinnitus": return "ear"
        case "binaural": return "brain.head.profile"
        case "wake": return "alarm"
        case "asmr": return "hand.tap"
        default: return "circle"
        }
    }
}

extension ModeSpec {
    var colors: [Color] { palette.map { Color(hex: $0) } }
    var gradient: LinearGradient {
        LinearGradient(colors: [colors[0], colors[1]], startPoint: .topLeading, endPoint: .bottomTrailing)
    }
}

extension Font {
    static func lull(_ size: CGFloat, _ weight: Font.Weight = .regular) -> Font {
        .system(size: size, weight: weight, design: .default)
    }
}
