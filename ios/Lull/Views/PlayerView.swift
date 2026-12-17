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

    private var shownMode: ModeSpec { session.onBreak ? Modes.byId("relax") : session.mode }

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
                    Text(session.onBreak ? "Break" : session.mode.name)
                        .font(.lull(40, .light))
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
            Button { session.stopAll(); dismiss() } label: {
                Image(systemName: "stop.fill")
                    .font(.system(size: 14))
                    .frame(width: 44, height: 44)
            }
            .accessibilityLabel("Stop")
        }
        .padding(.horizontal, 12)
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
