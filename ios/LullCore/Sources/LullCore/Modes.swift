import Foundation

private struct ModesFile: Codable { var version: Int; var noiseColors: [NoiseColor]; var modes: [ModeSpec] }

public enum Modes {
    /// Loaded from the same modes.json the web app uses (copied from shared/).
    public static let all: [ModeSpec] = {
        guard let url = Bundle.module.url(forResource: "modes", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let file = try? JSONDecoder().decode(ModesFile.self, from: data) else {
            assertionFailure("modes.json missing or invalid")
            return []
        }
        return file.modes
    }()

    public static func byId(_ id: String) -> ModeSpec { all.first { $0.id == id } ?? all[0] }
}
