// swift-tools-version:5.9
import PackageDescription

let package = Package(
    name: "LullCore",
    platforms: [.iOS(.v17), .macOS(.v14), .watchOS(.v10)],
    products: [.library(name: "LullCore", targets: ["LullCore"])],
    targets: [
        .target(name: "LullCore", resources: [.copy("Resources/modes.json"), .copy("Resources/sessions.json"), .copy("Resources/garden.json"), .copy("Resources/stages.json")]),
        .testTarget(name: "LullCoreTests", dependencies: ["LullCore"], resources: [.copy("Fixtures")]),
    ]
)
