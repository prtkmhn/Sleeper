import ActivityKit
import AppIntents
import LullCore
import SwiftUI
import WidgetKit

@main
struct LullWidgetBundle: WidgetBundle {
    var body: some Widget {
        ModesWidget()
        LullLiveActivity()
        if #available(iOSApplicationExtension 18.0, *) {
            LullPlayControl()
            LullSleepControl()
        }
    }
}

// MARK: Control Center, Lock Screen and Action button

@available(iOSApplicationExtension 18.0, *)
struct LullPlayControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "LullPlayPause") {
            ControlWidgetButton(action: LullToggleIntent()) {
                Label("Lull", systemImage: "waveform")
            }
        }
        .displayName("Play or pause Lull")
        .description("Pauses the sound, or plays it again.")
    }
}

@available(iOSApplicationExtension 18.0, *)
struct LullSleepControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "LullSleep") {
            ControlWidgetButton(action: LullSleepIntent()) {
                Label("Sleep", systemImage: "moon.zzz")
            }
        }
        .displayName("Sleep with Lull")
        .description("Plays Sleep until you fall asleep.")
    }
}

// MARK: Home and Lock Screen widget

struct ModesEntry: TimelineEntry {
    let date: Date
    let suggested: ModeSpec
}

struct ModesProvider: TimelineProvider {
    func placeholder(in context: TimelineProviderContext) -> ModesEntry { entry(at: Date()) }
    func getSnapshot(in context: TimelineProviderContext, completion: @escaping (ModesEntry) -> Void) { completion(entry(at: Date())) }
    func getTimeline(in context: TimelineProviderContext, completion: @escaping (Timeline<ModesEntry>) -> Void) {
        // The suggestion changes at 5, 9, 13, 16 and 21 o'clock; refresh at each.
        let cal = Calendar.current
        let now = Date()
        var entries = [entry(at: now)]
        for h in [5, 9, 13, 16, 21] {
            if let d = cal.nextDate(after: now, matching: DateComponents(hour: h, minute: 0), matchingPolicy: .nextTime) {
                entries.append(entry(at: d))
            }
        }
        entries.sort { $0.date < $1.date }
        completion(Timeline(entries: entries, policy: .atEnd))
    }

    private func entry(at d: Date) -> ModesEntry {
        let h = Double(Calendar.current.component(.hour, from: d))
        let id: String
        switch h {
        case 5..<9: id = "uplift"
        case 9..<13: id = "focus"
        case 13..<16: id = "study"
        case 16..<21: id = "relax"
        default: id = "sleep"
        }
        return ModesEntry(date: d, suggested: Modes.byId(id))
    }
}

struct ModesWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "LullModes", provider: ModesProvider()) { e in
            ModesWidgetView(entry: e)
        }
        .configurationDisplayName("Lull")
        .description("Start the right sound for right now in one tap.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular])
        .contentMarginsDisabled()
    }
}

struct ModesWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: ModesEntry

    private var colors: [Color] { entry.suggested.palette.map { Color(hex: $0) } }

    var body: some View {
        switch family {
        case .accessoryCircular:
            ZStack {
                AccessoryWidgetBackground()
                Image(systemName: "waveform").font(.system(size: 20))
            }
            .widgetURL(LullLink.play(entry.suggested.id))
            .containerBackground(.clear, for: .widget)
        case .accessoryRectangular:
            VStack(alignment: .leading) {
                Text("Lull").font(.caption2).foregroundStyle(.secondary)
                Text(entry.suggested.name).font(.headline)
                Text(entry.suggested.tagline).font(.caption2).lineLimit(1)
            }
            .widgetURL(LullLink.play(entry.suggested.id))
            .containerBackground(.clear, for: .widget)
        case .systemMedium:
            medium
        default:
            small
        }
    }

    private var small: some View {
        VStack(alignment: .leading, spacing: 4) {
            Image(systemName: "waveform").font(.system(size: 16, weight: .light))
            Spacer()
            Text("Right now").font(.system(size: 11, weight: .semibold)).textCase(.uppercase).opacity(0.7)
            Text(entry.suggested.name).font(.system(size: 22, weight: .light)).lineLimit(1).minimumScaleFactor(0.7)
            Text(entry.suggested.tagline).font(.system(size: 11)).opacity(0.75).lineLimit(2)
        }
        .foregroundStyle(.white)
        .padding(14)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .containerBackground(for: .widget) { widgetBackground(colors) }
        .widgetURL(LullLink.play(entry.suggested.id))
    }

    private var medium: some View {
        let others = ["focus", "relax", "sleep", "rain"].filter { $0 != entry.suggested.id }.prefix(3).map { Modes.byId($0) }
        return HStack(spacing: 10) {
            Link(destination: LullLink.play(entry.suggested.id)) {
                VStack(alignment: .leading, spacing: 4) {
                    Spacer()
                    Text("Right now").font(.system(size: 11, weight: .semibold)).textCase(.uppercase).opacity(0.7)
                    Text(entry.suggested.name).font(.system(size: 24, weight: .light)).lineLimit(1).minimumScaleFactor(0.7)
                    Text(entry.suggested.tagline).font(.system(size: 11)).opacity(0.75).lineLimit(2)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            }
            VStack(spacing: 6) {
                ForEach(others, id: \.id) { m in
                    Link(destination: LullLink.play(m.id)) {
                        HStack {
                            Text(m.name).font(.system(size: 13, weight: .medium)).lineLimit(1)
                            Spacer(minLength: 0)
                            Image(systemName: "play.fill").font(.system(size: 9))
                        }
                        .padding(.horizontal, 10)
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                        .background(.white.opacity(0.14), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                    }
                }
            }
            .frame(width: 130)
        }
        .foregroundStyle(.white)
        .padding(14)
        .containerBackground(for: .widget) { widgetBackground(colors) }
    }
}

private func widgetBackground(_ c: [Color]) -> some View {
    ZStack {
        LinearGradient(colors: [c[0], c[1]], startPoint: .topLeading, endPoint: .bottomTrailing)
        RadialGradient(colors: [c[2].opacity(0.6), .clear], center: .init(x: 0.8, y: 0.2), startRadius: 0, endRadius: 140)
    }
}

// MARK: Live Activity

private extension ActivityViewContext where Attributes == LullActivityAttributes {
    var name: String { state.name ?? attributes.modeName }
    var colors: [String] { state.palette ?? attributes.palette }
}

struct LullLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: LullActivityAttributes.self) { ctx in
            LockScreenActivity(ctx: ctx)
                .activityBackgroundTint(Color(hex: ctx.colors.first ?? "#000000").opacity(0.85))
                .activitySystemActionForegroundColor(.white)
                .widgetURL(LullLink.open)
        } dynamicIsland: { ctx in
            let accent = Color(hex: ctx.colors.count > 2 ? ctx.colors[2] : "#FFFFFF")
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Orb(colors: ctx.colors).frame(width: 36, height: 36).padding(.leading, 4)
                }
                DynamicIslandExpandedRegion(.center) {
                    VStack(spacing: 2) {
                        Text(ctx.state.phaseLabel ?? ctx.name).font(.headline)
                        Text(ctx.state.leadingLine).font(.caption).foregroundStyle(.secondary).lineLimit(1)
                    }
                }
                DynamicIslandExpandedRegion(.trailing) {
                    if let end = ctx.state.endsAt {
                        Text(timerInterval: Date()...max(Date(), end), countsDown: true)
                            .font(.headline.monospacedDigit())
                            .frame(width: 64)
                    }
                }
                DynamicIslandExpandedRegion(.bottom) {
                    ActivityButtons(playing: ctx.state.playing)
                }
            } compactLeading: {
                Orb(colors: ctx.colors).frame(width: 18, height: 18)
            } compactTrailing: {
                if let end = ctx.state.endsAt {
                    Text(timerInterval: Date()...max(Date(), end), countsDown: true)
                        .monospacedDigit()
                        .frame(width: 44)
                        .foregroundStyle(accent)
                } else {
                    Image(systemName: ctx.state.playing ? "waveform" : "pause.fill").foregroundStyle(accent)
                }
            } minimal: {
                Orb(colors: ctx.colors).frame(width: 16, height: 16)
            }
            .widgetURL(LullLink.open)
        }
    }
}

struct LockScreenActivity: View {
    let ctx: ActivityViewContext<LullActivityAttributes>
    var body: some View {
        HStack(spacing: 14) {
            Orb(colors: ctx.colors).frame(width: 44, height: 44)
            VStack(alignment: .leading, spacing: 2) {
                Text(ctx.state.phaseLabel.map { "\(ctx.name) · \($0)" } ?? ctx.name)
                    .font(.headline).lineLimit(1).minimumScaleFactor(0.8)
                Text(ctx.state.leadingLine).font(.caption).opacity(0.75).lineLimit(1)
            }
            Spacer()
            if let end = ctx.state.endsAt {
                Text(timerInterval: Date()...max(Date(), end), countsDown: true)
                    .font(.title3.monospacedDigit())
                    .multilineTextAlignment(.trailing)
                    .minimumScaleFactor(0.7)
                    .frame(width: 64)
            }
            ActivityButtons(playing: ctx.state.playing, compact: true)
        }
        .foregroundStyle(.white)
        .padding(16)
    }
}

/// Play/pause, next and stop, right on the Lock Screen and in the Dynamic Island; they run without opening the app.
struct ActivityButtons: View {
    let playing: Bool
    var compact = false
    var body: some View {
        HStack(spacing: compact ? 8 : 16) {
            Button(intent: LullToggleIntent()) {
                Image(systemName: playing ? "pause.fill" : "play.fill")
                    .frame(width: 36, height: 36)
                    .background(.white.opacity(0.18), in: Circle())
            }
            .accessibilityLabel(playing ? "Pause" : "Play")
            Button(intent: LullNextIntent()) {
                Image(systemName: "forward.fill")
                    .frame(width: 36, height: 36)
                    .background(.white.opacity(0.12), in: Circle())
            }
            .accessibilityLabel("Next song")
            if !compact {
                Button(intent: LullStopIntent()) {
                    Image(systemName: "stop.fill")
                        .frame(width: 36, height: 36)
                        .background(.white.opacity(0.12), in: Circle())
                }
                .accessibilityLabel("Stop")
            }
        }
        .buttonStyle(.plain)
        .font(.system(size: 15, weight: .semibold))
        .foregroundStyle(.white)
    }
}

struct Orb: View {
    let colors: [String]
    var body: some View {
        let c = colors.map { Color(hex: $0) }
        Circle().fill(RadialGradient(colors: [c.count > 2 ? c[2] : .white, c.count > 1 ? c[1] : .gray], center: .center, startRadius: 0, endRadius: 24))
    }
}
