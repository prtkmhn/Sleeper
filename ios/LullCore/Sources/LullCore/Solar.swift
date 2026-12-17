import Foundation

public enum Solar {
    /// Sunrise and sunset in local hours (NOAA approximation), nil in polar day or night.
    public static func sunTimes(lat: Double, lon: Double, dayOfYear: Int, utcOffsetHours: Double) -> (sunrise: Double, sunset: Double)? {
        let rad = Double.pi / 180
        let gamma = (2 * Double.pi / 365) * Double(dayOfYear - 1)
        let eqTime = 229.18 * (0.000075 + 0.001868 * cos(gamma) - 0.032077 * sin(gamma) - 0.014615 * cos(2 * gamma) - 0.040849 * sin(2 * gamma))
        let decl = 0.006918 - 0.399912 * cos(gamma) + 0.070257 * sin(gamma) - 0.006758 * cos(2 * gamma)
            + 0.000907 * sin(2 * gamma) - 0.002697 * cos(3 * gamma) + 0.00148 * sin(3 * gamma)
        let zenith = 90.833 * rad
        let cosH = cos(zenith) / (cos(lat * rad) * cos(decl)) - tan(lat * rad) * tan(decl)
        if cosH > 1 || cosH < -1 { return nil }
        let ha = acos(cosH) / rad
        let riseUtcMin = 720 - 4 * (lon + ha) - eqTime
        let setUtcMin = 720 - 4 * (lon - ha) - eqTime
        func wrap(_ h: Double) -> Double { let r = h.truncatingRemainder(dividingBy: 24); return r < 0 ? r + 24 : r }
        return (wrap(riseUtcMin / 60 + utcOffsetHours), wrap(setUtcMin / 60 + utcOffsetHours))
    }

    public static func dayOfYear(_ date: Date, calendar: Calendar = .current) -> Int {
        calendar.ordinality(of: .day, in: .year, for: date) ?? 1
    }
}
