// Smart pick: the soundscape that fits right now, from the time, the light, the weather and, when you allow them,
// your steps, heart rate and last night's sleep. Mirrors web/src/core/smartpick.ts.
import Foundation

public struct PickInputs: Sendable {
    public var hour: Double
    public var daylight: Double
    public var weather: WeatherCondition?
    public var cadence: Double
    public var heartRate: Double?
    public var restingHeartRate: Double
    public var stepsToday: Double?
    public var sleptMinutes: Double?

    public init(hour: Double, daylight: Double, weather: WeatherCondition? = nil, cadence: Double = 0, heartRate: Double? = nil,
                restingHeartRate: Double = 62, stepsToday: Double? = nil, sleptMinutes: Double? = nil) {
        self.hour = hour; self.daylight = daylight; self.weather = weather; self.cadence = cadence; self.heartRate = heartRate
        self.restingHeartRate = restingHeartRate; self.stepsToday = stepsToday; self.sleptMinutes = sleptMinutes
    }
}

public struct Pick: Equatable, Sendable { public var mode: String; public var why: String }

public enum SmartPick {
    public static func pick(_ i: PickInputs) -> Pick {
        let h = (i.hour.truncatingRemainder(dividingBy: 24) + 24).truncatingRemainder(dividingBy: 24)
        let hrUp = i.heartRate.map { $0 - i.restingHeartRate } ?? 0
        let wet = i.weather == .rain || i.weather == .storm
        let shortNight = (i.sleptMinutes ?? 9999) < 360
        if i.cadence >= 90 { return Pick(mode: "move", why: "You are on the move") }
        if h >= 22 || h < 5 { return Pick(mode: shortNight ? "hibernation" : "sleep", why: "Late, time to rest") }
        if hrUp >= 25 && i.cadence < 40 { return Pick(mode: "recovery", why: "Your heart is racing while you sit") }
        if h >= 5 && h < 9 {
            if shortNight { return Pick(mode: "wake", why: "A short night, so a gentle start") }
            return i.daylight < 0.3 ? Pick(mode: "wake", why: "Morning, still dark out") : Pick(mode: "uplift", why: "Good morning")
        }
        if h >= 13 && h < 15.5 && hrUp < 5 { return Pick(mode: "study", why: "The afternoon dip") }
        if h >= 9 && h < 17 { return wet ? Pick(mode: "rain", why: "Rain outside, steady work inside") : Pick(mode: "focus", why: "Working hours") }
        if h >= 17 && h < 20 {
            if (i.stepsToday ?? 0) > 9000 { return Pick(mode: "recovery", why: "A big day on your feet") }
            return wet ? Pick(mode: "fireside", why: "A wet evening") : Pick(mode: "relax", why: "Evening")
        }
        return Pick(mode: "winddown", why: "Winding down for bed")
    }
}
