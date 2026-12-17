import LullCore
import SwiftUI

struct Onboarding: View {
    @EnvironmentObject var session: SessionModel
    @EnvironmentObject var store: Store
    @State private var page = 0

    var body: some View {
        ZStack {
            Visual(palette: Modes.byId(page == 0 ? "relax" : page == 1 ? "focus" : "sleep").colors, playing: true)
                .animation(.easeInOut(duration: 1.2), value: page)
            VStack(alignment: .leading, spacing: 16) {
                Spacer()
                switch page {
                case 0:
                    Text("Sound that\nfollows your day").font(.lull(40, .light))
                    Text("Lull composes calm, endless music on your iPhone. It shifts with the time, the light outside, the weather, your heart rate and your steps.")
                        .font(.lull(17)).foregroundStyle(.white.opacity(0.8))
                case 1:
                    Text("Make it yours").font(.lull(40, .light))
                    Text("Share your rough location for sunrise, sunset and weather. You can add heart rate and steps later. Nothing leaves your phone.")
                        .font(.lull(17)).foregroundStyle(.white.opacity(0.8))
                    Button {
                        Task { await session.enableLocation(); page = 2 }
                    } label: { primaryLabel("Use my location") }
                    Button("Not now") { page = 2 }
                        .font(.lull(16)).foregroundStyle(.white.opacity(0.75))
                        .frame(maxWidth: .infinity)
                default:
                    Text("Headphones help").font(.lull(40, .light))
                    Text("Lull keeps playing with the screen locked. Set a timer and it fades out gently on its own.")
                        .font(.lull(17)).foregroundStyle(.white.opacity(0.8))
                }
                if page != 1 {
                    Button {
                        if page == 0 { page = 1 } else { store.onboarded = true }
                    } label: { primaryLabel(page == 0 ? "Continue" : "Start listening") }
                }
                HStack(spacing: 8) {
                    ForEach(0..<3) { i in
                        Capsule().fill(.white.opacity(i == page ? 0.9 : 0.25)).frame(width: i == page ? 22 : 8, height: 8)
                    }
                }
                .frame(maxWidth: .infinity)
                .padding(.top, 8)
                .animation(.spring(duration: 0.3), value: page)
            }
            .foregroundStyle(.white)
            .padding(28)
            .padding(.bottom, 12)
        }
    }

    private func primaryLabel(_ s: String) -> some View {
        Text(s)
            .font(.lull(17, .medium))
            .frame(maxWidth: .infinity)
            .padding(.vertical, 16)
            .background(.white, in: Capsule())
            .foregroundStyle(.black)
    }
}
