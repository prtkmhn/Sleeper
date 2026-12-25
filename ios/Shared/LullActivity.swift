// Shared by the app and the widget extension: the Live Activity and deep links.
import ActivityKit
import Foundation
import SwiftUI

public struct LullActivityAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        public var playing: Bool
        /// When a timer is set, the moment it ends.
        public var endsAt: Date?
        /// "Focus" or "Break" during focus intervals.
        public var phaseLabel: String?
        public var leadingLine: String
        /// The song now, when it is not the one the card began with.
        public var name: String?
        public var palette: [String]?

        public init(playing: Bool, endsAt: Date?, phaseLabel: String?, leadingLine: String, name: String? = nil, palette: [String]? = nil) {
            self.playing = playing
            self.endsAt = endsAt
            self.phaseLabel = phaseLabel
            self.leadingLine = leadingLine
            self.name = name
            self.palette = palette
        }
    }

    public var modeId: String
    public var modeName: String
    public var palette: [String]

    public init(modeId: String, modeName: String, palette: [String]) {
        self.modeId = modeId
        self.modeName = modeName
        self.palette = palette
    }
}

public enum LullLink {
    public static let scheme = "lull"
    public static func play(_ modeId: String) -> URL { URL(string: "lull://play/\(modeId)")! }
    public static let toggle = URL(string: "lull://toggle")!
    public static let open = URL(string: "lull://open")!
}

public extension Color {
    /// "#RRGGBB" → Color. Falls back to grey.
    init(hex: String) {
        var s = hex.trimmingCharacters(in: .whitespaces)
        if s.hasPrefix("#") { s.removeFirst() }
        var v: UInt64 = 0
        guard s.count == 6, Scanner(string: s).scanHexInt64(&v) else {
            self = Color(white: 0.4)
            return
        }
        self = Color(
            .sRGB,
            red: Double((v >> 16) & 0xFF) / 255,
            green: Double((v >> 8) & 0xFF) / 255,
            blue: Double(v & 0xFF) / 255,
            opacity: 1
        )
    }
}
