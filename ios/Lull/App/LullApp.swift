import SwiftUI

@main
struct LullApp: App {
    init() {
        LullRemote.handle = { await LullWeb.shared.remote($0) }
        // `simctl launch … -play focus` starts a sound by itself, for checking a build without hands.
        if let id = UserDefaults.standard.string(forKey: "play") {
            LullWeb.shared.ask("play", id)
            LullWeb.shared.report()
        }
    }

    var body: some Scene {
        WindowGroup {
            LullWebView()
                .ignoresSafeArea()
                .background(Color("LaunchBackground").ignoresSafeArea())
                .persistentSystemOverlays(.hidden)
                .preferredColorScheme(.dark)
                .onOpenURL { LullWeb.shared.open($0) }
        }
    }
}
