import Charts
import LullCore
import SwiftUI

struct SheetHeader: View {
    let title: String
    var body: some View {
        Text(title)
            .font(.lull(22, .light))
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.bottom, 6)
    }
}

// MARK: Timer

struct TimerSheet: View {
    @EnvironmentObject var session: SessionModel
    @EnvironmentObject var store: Store
    @Environment(\.dismiss) private var dismiss

    private let presets = [5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240]
    @State private var custom: Double = 30

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                SheetHeader(title: "Timer")
                Text("Ends with a soft chime and a 30 second fade.")
                    .font(.lull(14)).foregroundStyle(.secondary)
                FlowRow {
                    ForEach(presets, id: \.self) { m in
                        Chip(text: Format.length(m), on: session.timer == .minutes(m)) { session.setTimer(.minutes(m)); dismiss() }
                    }
                    Chip(text: "Until I'm asleep", on: session.timer == .untilAsleep) { session.setTimer(.untilAsleep); dismiss() }
                        .accessibilityHint("Fades out once your heart settles or the phone has been locked a while")
                    Chip(text: "Off", on: session.timer == .none) { session.setTimer(.none); dismiss() }
                }
                HStack {
                    Text("Custom · \(Format.length(Int(custom)))").font(.lull(14)).foregroundStyle(.secondary)
                    Spacer()
                    Button("Set") { session.setTimer(.minutes(Int(custom))); dismiss() }.font(.lull(15, .medium))
                }
                Slider(value: $custom, in: 5...240, step: 5)
                if let sp = session.sessionSpec {
                    Button("End \(sp.name) session, keep playing") { session.endSession(); dismiss() }
                        .font(.lull(15))
                }
                Divider().overlay(.white.opacity(0.1))
                Text("Focus intervals").font(.lull(17, .medium))
                Text("Work, then a Relax break, on repeat. A chime marks each switch.")
                    .font(.lull(14)).foregroundStyle(.secondary)
                Stepper("Work: \(store.focusWork) min", value: $store.focusWork, in: 5...120, step: 5)
                Stepper("Break: \(store.focusBreak) min", value: $store.focusBreak, in: 1...30)
                Button {
                    session.setTimer(.intervals(work: store.focusWork, rest: store.focusBreak))
                    dismiss()
                } label: {
                    Text("Start intervals")
                        .font(.lull(16, .medium))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 14)
                        .background(.white, in: Capsule())
                        .foregroundStyle(.black)
                }
                Divider().overlay(.white.opacity(0.1))
                AlarmSection()
            }
            .padding(24)
        }
    }
}

// MARK: Mixer

struct MixerSheet: View {
    @EnvironmentObject var session: SessionModel
    @EnvironmentObject var store: Store

    private var isNature: Bool { session.soundingMode.id == "nature" }

    private var layers: [LayerName] {
        LayerName.allCases.filter { k in
            !(isNature && LayerName.nature.contains(k)) && (session.soundingMode.layers[k] > 0 || session.params.layers[k] > 0)
        }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                SheetHeader(title: "Mix")
                VStack(alignment: .leading) {
                    Text("Volume").font(.lull(14)).foregroundStyle(.secondary)
                    Slider(value: Binding(get: { store.volume }, set: { session.setVolume($0) }), in: 0...1)
                }
                if isNature {
                    Text("Nature elements").font(.lull(17, .medium))
                    ForEach(LayerName.nature, id: \.self) { k in
                        VStack(alignment: .leading, spacing: 2) {
                            Text(label(k)).font(.lull(14)).foregroundStyle(.secondary)
                            Slider(value: Binding(get: { store.nature[k.rawValue] ?? session.soundingMode.layers[k] },
                                                  set: { session.setNatureLevel(k, $0) }), in: 0...1)
                        }
                    }
                    Text("Music").font(.lull(17, .medium))
                }
                ForEach(layers, id: \.self) { k in
                    VStack(alignment: .leading, spacing: 2) {
                        Text(label(k)).font(.lull(14)).foregroundStyle(.secondary)
                        Slider(value: Binding(get: { store.trims[k.rawValue] ?? 1 }, set: { session.setTrim(k, $0) }), in: 0...2)
                    }
                }
                if session.mode.id == "noise" || session.mode.layers.noise > 0 {
                    Text("Noise color").font(.lull(14)).foregroundStyle(.secondary)
                    FlowRow {
                        ForEach(NoiseColor.allCases, id: \.self) { c in
                            Chip(text: c.rawValue.capitalized, on: store.noise == c) { session.setNoise(c) }
                        }
                    }
                }
                Button("Reset mix") { session.resetTrims(); if isNature { session.resetNature() } }
                    .font(.lull(15))
                    .padding(.top, 6)
            }
            .padding(24)
        }
    }

    private func label(_ k: LayerName) -> String { k.label }
}

// MARK: What shapes the sound

struct SensorsSheet: View {
    @EnvironmentObject var session: SessionModel
    @EnvironmentObject var store: Store

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                SheetHeader(title: "What shapes the sound")
                Text(session.leadingLine).font(.lull(15)).foregroundStyle(.secondary)

                Row(icon: "clock", title: "Time of day", detail: phaseText)
                Row(icon: "sun.horizon", title: "Daylight",
                    detail: session.sun.map { "Sunrise \(Format.clock($0.sunrise)) · Sunset \(Format.clock($0.sunset))" } ?? "Using a typical day") {
                    Toggle("", isOn: Binding(get: { store.useLocation }, set: { on in
                        if on { Task { await session.enableLocation() } } else { session.disableLocation() }
                    })).labelsHidden()
                }
                Row(icon: "cloud.sun", title: "Weather",
                    detail: session.weather.map { "\(Format.condition($0.condition)) · \(Format.temperature($0.temperatureC))" } ?? (store.useLocation ? "Checking…" : "Needs location"))
                Row(icon: "heart", title: "Heart rate",
                    detail: session.heartRate.map { "\(Int($0)) bpm now · resting \(Int(store.restingHeartRate))" } ?? (store.useHeart ? "Waiting for your Apple Watch" : "From Apple Watch via Health")) {
                    Toggle("", isOn: Binding(get: { store.useHeart }, set: { on in Task { await session.setHeart(on) } })).labelsHidden()
                }
                Row(icon: "figure.walk", title: "Steps",
                    detail: session.cadence.map { "\(Int($0)) steps/min" } ?? "Sets the beat in Move mode") {
                    Toggle("", isOn: Binding(get: { store.useSteps }, set: { session.setSteps($0) })).labelsHidden()
                }

                VStack(alignment: .leading, spacing: 8) {
                    Text("Right now").font(.lull(14)).foregroundStyle(.secondary)
                    Meter(name: "Tempo", value: (session.params.tempo - 40) / 140, text: "\(Int(session.params.tempo)) bpm")
                    Meter(name: "Brightness", value: session.params.brightness, text: percent(session.params.brightness))
                    Meter(name: "Density", value: session.params.density, text: percent(session.params.density))
                    Meter(name: "Warmth", value: session.params.warmth, text: percent(session.params.warmth))
                }
                .padding(.top, 8)

                Text("Everything stays on your iPhone. Weather comes from Open-Meteo using a location rounded to about 1 km.")
                    .font(.lull(12)).foregroundStyle(.tertiary)
                    .padding(.top, 6)
            }
            .padding(24)
        }
    }

    private var phaseText: String {
        switch session.params.phase {
        case .rise: return "Morning rise"
        case .peak: return "Peak hours"
        case .dip: return "Afternoon dip"
        case .windDown: return "Winding down"
        case .night: return "Night"
        }
    }

    private func percent(_ v: Double) -> String { "\(Int((v * 100).rounded()))%" }
}

struct Row<Trailing: View>: View {
    let icon: String
    let title: String
    let detail: String
    @ViewBuilder var trailing: () -> Trailing

    var body: some View {
        HStack(spacing: 14) {
            Image(systemName: icon)
                .font(.system(size: 18, weight: .light))
                .frame(width: 36, height: 36)
                .background(.white.opacity(0.08), in: Circle())
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.lull(16, .medium))
                Text(detail).font(.lull(13)).foregroundStyle(.secondary)
            }
            Spacer()
            trailing()
        }
    }
}

extension Row where Trailing == EmptyView {
    init(icon: String, title: String, detail: String) {
        self.init(icon: icon, title: title, detail: detail) { EmptyView() }
    }
}

struct Meter: View {
    let name: String
    let value: Double
    let text: String
    var body: some View {
        HStack {
            Text(name).font(.lull(13)).frame(width: 84, alignment: .leading)
            GeometryReader { g in
                ZStack(alignment: .leading) {
                    Capsule().fill(.white.opacity(0.1))
                    Capsule().fill(.white.opacity(0.75)).frame(width: g.size.width * min(1, max(0, value)))
                }
            }
            .frame(height: 6)
            Text(text).font(.lull(12).monospacedDigit()).foregroundStyle(.secondary).frame(width: 64, alignment: .trailing)
        }
        .animation(.easeInOut(duration: 0.8), value: value)
    }
}

// MARK: Settings and stats

struct SettingsSheet: View {
    @EnvironmentObject var session: SessionModel
    @EnvironmentObject var store: Store

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    HStack(spacing: 0) {
                        Stat(value: "\(store.totalMinutes)", label: "minutes")
                        Stat(value: "\(store.streak)", label: "day streak")
                        Stat(value: store.favoriteMode.map { Modes.byId($0).name } ?? "–", label: "favorite")
                    }
                    Chart(store.lastWeek) { d in
                        BarMark(x: .value("Day", d.day, unit: .day), y: .value("Minutes", d.minutes))
                            .foregroundStyle(Color(hex: "#8FD3FF").gradient)
                            .cornerRadius(4)
                    }
                    .chartXAxis { AxisMarks(values: .stride(by: .day)) { _ in AxisValueLabel(format: .dateTime.weekday(.narrow)) } }
                    .frame(height: 120)
                    InsightsList()
                } header: { Text("Your listening") }

                Section {
                    Toggle("Breathing guide", isOn: $store.breathGuide)
                    Toggle("Sound stays put when you turn your head", isOn: Binding(get: { store.headTracking }, set: { session.setHeadTracking($0) }))
                        .accessibilityHint("With AirPods, the music stays where it is as you move your head")
                    Toggle("Listen for snoring at night", isOn: Binding(get: { store.listenNight }, set: { on in Task { await session.setListenNight(on) } }))
                        .accessibilityHint("On your iPhone only. Softens snoring with gentle noise and counts it for your morning. Nothing is recorded.")
                    Toggle("Save sessions as Mindful Minutes", isOn: $store.saveMindful)
                    Stepper("Resting heart rate: \(Int(store.restingHeartRate))", value: $store.restingHeartRate, in: 40...100)
                } header: { Text("Sound") }

                Section {
                    Text("Lull makes its music on your iPhone from your time of day, daylight, weather, heart rate and steps. No account, no tracking, no ads. Your history and settings never leave this device.")
                        .font(.lull(14))
                        .foregroundStyle(.secondary)
                } header: { Text("Privacy") }
            }
            .navigationTitle("You")
            .navigationBarTitleDisplayMode(.inline)
        }
        .environment(\.colorScheme, .dark)
    }
}

struct Stat: View {
    let value: String
    let label: String
    var body: some View {
        VStack(spacing: 2) {
            Text(value).font(.lull(22, .light)).lineLimit(1).minimumScaleFactor(0.6)
            Text(label).font(.lull(11)).foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity)
    }
}

// MARK: Small pieces

struct Chip: View {
    let text: String
    let on: Bool
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            Text(text)
                .font(.lull(14, on ? .semibold : .regular))
                .padding(.horizontal, 14)
                .padding(.vertical, 9)
                .background(on ? Color.white : Color.white.opacity(0.1), in: Capsule())
                .foregroundStyle(on ? Color.black : Color.white)
        }
        .buttonStyle(.plain)
    }
}

/// Wrapping row of chips.
struct FlowRow: Layout {
    var spacing: CGFloat = 8
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let width = proposal.width ?? 340
        var x: CGFloat = 0, y: CGFloat = 0, rowH: CGFloat = 0
        for s in subviews {
            let sz = s.sizeThatFits(.unspecified)
            if x + sz.width > width && x > 0 { x = 0; y += rowH + spacing; rowH = 0 }
            x += sz.width + spacing
            rowH = max(rowH, sz.height)
        }
        return CGSize(width: width, height: y + rowH)
    }
    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var x = bounds.minX, y = bounds.minY, rowH: CGFloat = 0
        for s in subviews {
            let sz = s.sizeThatFits(.unspecified)
            if x + sz.width > bounds.maxX && x > bounds.minX { x = bounds.minX; y += rowH + spacing; rowH = 0 }
            s.place(at: CGPoint(x: x, y: y), proposal: ProposedViewSize(sz))
            x += sz.width + spacing
            rowH = max(rowH, sz.height)
        }
    }
}

extension LayerName {
    var label: String {
        switch self {
        case .pad: return "Pads"
        case .bass: return "Bass"
        case .bells: return "Bells"
        case .pulse: return "Pulse"
        case .arp: return "Arpeggio"
        case .noise: return "Noise"
        case .rain: return "Rain"
        case .wind: return "Wind"
        case .waves: return "Waves"
        case .fire: return "Fire"
        case .vinyl: return "Vinyl"
        case .birds: return "Birds"
        case .stream: return "Stream"
        case .thunder: return "Thunder"
        case .crickets: return "Forest night"
        }
    }
}
