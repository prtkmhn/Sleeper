import LullCore
import SwiftUI

struct PlayerView: View {
    @EnvironmentObject var session: SessionModel
    @EnvironmentObject var store: Store
    @Environment(\.dismiss) private var dismiss
    @State private var sheet: Sheet?

    enum Sheet: String, Identifiable {
        case timer, mix, sensors
        var id: String { rawValue }
    }

    private var shownMode: ModeSpec { session.onBreak ? Modes.byId("relax") : session.soundingMode }
    private var favKey: String { session.sessionSpec.map { "s:\($0.id)" } ?? "m:\(session.mode.id)" }

    var body: some View {
        ZStack {
            Visual(palette: shownMode.colors,
                   level: session.telemetry.level,
                   breath: shownMode.breathRate > 0 ? session.telemetry.breath : 0,
                   playing: session.playing,
                   intensity: session.params.intensity)
                .animation(.easeInOut(duration: 1.2), value: shownMode.id)

            VStack(spacing: 0) {
                topBar
                Spacer()
                breathText
                Spacer()
                VStack(spacing: 8) {
                    Text(session.title)
                        .font(.lull(40, .light))
                        .lineLimit(2)
                        .minimumScaleFactor(0.6)
                    Text(session.leadingLine)
                        .font(.lull(15))
                        .foregroundStyle(.white.opacity(0.7))
                        .contentTransition(.opacity)
                        .animation(.easeInOut, value: session.leadingLine)
                    if let r = session.remaining {
                        TimelineView(.periodic(from: .now, by: 1)) { _ in
                            Text(Format.countdown(session.remaining ?? r))
                                .font(.lull(17).monospacedDigit())
                                .foregroundStyle(.white.opacity(0.85))
                        }
                        .padding(.top, 4)
                    }
                }
                .multilineTextAlignment(.center)
                .padding(.horizontal, 24)
                if let sh = session.sessionShape { sessionBar(sh) }
                if let tune = shownMode.tune {
                    VStack(spacing: 4) {
                        Slider(value: Binding(get: { store.tune }, set: { session.setTune($0) }), in: 0...1)
                            .tint(.white)
                        HStack { Text(tune.low); Spacer(); Text(tune.high) }
                            .font(.lull(13)).foregroundStyle(.white.opacity(0.6))
                    }
                    .frame(maxWidth: 420)
                    .padding(.horizontal, 28)
                    .padding(.top, 18)
                }
                if shownMode.headphones == true {
                    Label("Best with headphones", systemImage: "headphones")
                        .font(.lull(13)).foregroundStyle(.white.opacity(0.6))
                        .padding(.top, 12)
                }
                controls
                    .padding(.top, 36)
                Button { sheet = .sensors } label: {
                    Label("What shapes the sound", systemImage: "sparkles")
                        .font(.lull(14))
                        .foregroundStyle(.white.opacity(0.75))
                        .padding(.vertical, 10)
                        .padding(.horizontal, 16)
                        .background(.white.opacity(0.08), in: Capsule())
                }
                .padding(.top, 26)
                .padding(.bottom, 20)
            }
            .foregroundStyle(.white)
        }
        .statusBarHidden(false)
        .sheet(item: $sheet) { s in
            Group {
                switch s {
                case .timer: TimerSheet()
                case .mix: MixerSheet()
                case .sensors: SensorsSheet()
                }
            }
            .presentationDetents([.medium, .large])
            .presentationBackground(.ultraThinMaterial)
            .environment(\.colorScheme, .dark)
        }
        .gesture(DragGesture().onEnded { v in if v.translation.height > 120 { dismiss() } })
    }

    private var topBar: some View {
        HStack {
            Button { dismiss() } label: {
                Image(systemName: "chevron.down")
                    .font(.system(size: 18, weight: .medium))
                    .frame(width: 44, height: 44)
            }
            .accessibilityLabel("Close player")
            Spacer()
            Text(shownMode.tagline)
                .font(.lull(13))
                .foregroundStyle(.white.opacity(0.6))
            Spacer()
            Button { store.toggleFavorite(favKey) } label: {
                Image(systemName: store.favorites.contains(favKey) ? "heart.fill" : "heart")
                    .font(.system(size: 16))
                    .frame(width: 44, height: 44)
            }
            .accessibilityLabel(store.favorites.contains(favKey) ? "Remove from favorites" : "Add to favorites")
            Button { session.stopAll(); dismiss() } label: {
                Image(systemName: "stop.fill")
                    .font(.system(size: 14))
                    .frame(width: 44, height: 44)
            }
            .accessibilityLabel("Stop")
        }
        .padding(.horizontal, 12)
    }

    private func sessionBar(_ sh: SessionShape) -> some View {
        VStack(spacing: 6) {
            GeometryReader { g in
                ZStack(alignment: .leading) {
                    Capsule().fill(.white.opacity(0.14))
                    Capsule().fill(.white.opacity(0.85)).frame(width: g.size.width * min(1, max(0, sh.progress)))
                }
            }
            .frame(height: 4)
            HStack {
                Text(phaseText(sh.phase))
                Spacer()
                Button("End session") { session.endSession() }
                    .font(.lull(13, .medium))
            }
            .font(.lull(13))
            .foregroundStyle(.white.opacity(0.65))
        }
        .frame(maxWidth: 420)
        .padding(.horizontal, 28)
        .padding(.top, 18)
        .animation(.linear(duration: 1), value: sh.progress)
    }

    private func phaseText(_ p: SessionPhase) -> String {
        switch p {
        case .intro: return "Easing in"
        case .body: return "In the flow"
        case .outro: return session.sessionSpec?.outroMode != nil ? "Bringing you back" : "Easing out"
        case .done: return "Done"
        }
    }

    @ViewBuilder private var breathText: some View {
        if store.breathGuide && shownMode.breathRate > 0 && session.playing {
            let b = session.telemetry.breath
            Text(b > 0.5 ? "Breathe out" : "Breathe in")
                .font(.lull(20, .light))
                .foregroundStyle(.white.opacity(0.55 + 0.4 * abs(b - 0.5) * 2))
                .contentTransition(.opacity)
                .animation(.easeInOut(duration: 1.5), value: b > 0.5)
        }
    }

    private var controls: some View {
        HStack(spacing: 44) {
            RoundIcon(system: session.endsAt != nil ? "timer.circle.fill" : "timer", label: "Timer") { sheet = .timer }
            Button { session.toggle() } label: {
                Image(systemName: session.playing ? "pause.fill" : "play.fill")
                    .font(.system(size: 30))
                    .foregroundStyle(.black)
                    .frame(width: 84, height: 84)
                    .background(.white, in: Circle())
                    .contentTransition(.symbolEffect(.replace))
            }
            .buttonStyle(PressScale())
            .accessibilityLabel(session.playing ? "Pause" : "Play")
            RoundIcon(system: "slider.vertical.3", label: "Mix") { sheet = .mix }
        }
    }
}

struct RoundIcon: View {
    let system: String
    let label: String
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            VStack(spacing: 6) {
                Image(systemName: system)
                    .font(.system(size: 20, weight: .light))
                    .frame(width: 52, height: 52)
                    .background(.white.opacity(0.1), in: Circle())
                Text(label).font(.lull(12)).foregroundStyle(.white.opacity(0.7))
            }
        }
        .buttonStyle(PressScale())
        .accessibilityLabel(label)
    }
}
