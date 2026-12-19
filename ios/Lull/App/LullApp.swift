import LullCore
import SwiftUI

@main
struct LullApp: App {
    @StateObject private var session = SessionModel.shared
    @StateObject private var store = Store.shared

    var body: some Scene {
        WindowGroup {
            Group {
                if store.onboarded {
                    GardenView()
                } else {
                    Onboarding()
                }
            }
            .environmentObject(session)
            .environmentObject(store)
            .preferredColorScheme(.dark)
            .tint(.white)
            .onAppear { session.onAppear() }
            .onOpenURL { session.handle($0) }
        }
    }
}
