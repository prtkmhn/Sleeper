// Free weather from Open-Meteo: no key, no account. Same mapping as the web app.
import Foundation
import LullCore

struct WeatherNow: Codable, Equatable {
    var temperatureC: Double
    var code: Int
    var at: Date
    var condition: WeatherCondition { WeatherService.condition(fromWmo: code) }
}

enum WeatherService {
    static func condition(fromWmo code: Int) -> WeatherCondition {
        switch code {
        case 0, 1: return .clear
        case 2, 3: return .cloudy
        case 45, 48: return .fog
        case 71...77, 85, 86: return .snow
        case 95...: return .storm
        case 51...67, 80...82: return .rain
        default: return .cloudy
        }
    }

    private struct Response: Decodable {
        struct Current: Decodable { let temperature_2m: Double?; let weather_code: Int? }
        let current: Current?
    }

    static func fetch(lat: Double, lon: Double) async -> WeatherNow? {
        var c = URLComponents(string: "https://api.open-meteo.com/v1/forecast")!
        c.queryItems = [
            .init(name: "latitude", value: String(format: "%.2f", lat)),
            .init(name: "longitude", value: String(format: "%.2f", lon)),
            .init(name: "current", value: "temperature_2m,weather_code"),
        ]
        guard let url = c.url else { return nil }
        do {
            var req = URLRequest(url: url)
            req.timeoutInterval = 10
            let (data, resp) = try await URLSession.shared.data(for: req)
            guard (resp as? HTTPURLResponse)?.statusCode == 200 else { return nil }
            let r = try JSONDecoder().decode(Response.self, from: data)
            guard let t = r.current?.temperature_2m, let code = r.current?.weather_code else { return nil }
            return WeatherNow(temperatureC: t, code: code, at: Date())
        } catch {
            return nil
        }
    }
}
