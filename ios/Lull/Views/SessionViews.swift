// Round 2 screens: timed sessions, "describe it", the energy curve, favorites and weekly insights.
import LullCore
import SwiftUI

enum SessionGroups {
    static let order: [(id: String, title: String)] = [("focus", "Focus sessions"), ("rest", "Rest and sleep"), ("calm", "Calm and care")]
    static let modeGroups: [(id: String, title: String)] = [
        ("music", "Soundscapes"), ("nature", "Nature"), ("tones", "Tones and noise"), ("artist", "Original series"),
    ]
    static let ideas = ["Rain on a tin roof in Kyoto, 2am", "Floating through a nebula", "Cozy cabin, snow outside", "Sunny café, a record playing", "Deep work for 2 hours", "Power nap 25 min", "I feel anxious"]
}

extension Format {
    static func length(_ m: Int) -> String {
        if m < 60 { return "\(m) min" }
        if m % 60 == 0 { return "\(m / 60) h" }
        return "\(m / 60) h \(m % 60) min"
    }

    static func symbol(forSession s: SessionSpec) -> String {
        switch s.id {
        case "deepwork": return "brain"
        case "focustimer": return "timer"
        case "quicktask": return "bolt"
        case "read": return "book"
        case "create": return "paintbrush"
        case "chores": return "house"
        case "gamma40": return "waveform.path"
        case "powernap": return "powersleep"
        case "wakeup": return "alarm"
        case "babysleep": return "moon.stars"
        case "meditate": return "figure.mind.and.body"
        case "selfcare": return "heart"
        case "anxiety": return "wind"
        case "tinnitus": return "ear"
        case "brainmassage": return "headphones"
        case "asmr": return "hand.tap"
        default: return symbol(forMode: s.mode)
        }
    }
}

// MARK: Describe it

struct PromptField: View {
    @EnvironmentObject var session: SessionModel
    @State private var text = ""
    @FocusState private var focused: Bool
    let onStart: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 10) {
                Image(systemName: "sparkles").foregroundStyle(.white.opacity(0.6))
                TextField("", text: $text, prompt: Text("A place, a feeling, a moment").foregroundColor(.white.opacity(0.45)))
                    .font(.lull(16))
                    .foregroundStyle(.white)
                    .focused($focused)
                    .submitLabel(.go)
                    .onSubmit(go)
                Button("Go", action: go)
                    .font(.lull(15, .semibold))
                    .foregroundStyle(.black)
                    .padding(.horizontal, 16)
                    .padding(.vertical, 9)
                    .background(.white, in: Capsule())
                    .opacity(text.trimmingCharacters(in: .whitespaces).isEmpty ? 0.4 : 1)
                    .disabled(text.trimmingCharacters(in: .whitespaces).isEmpty)
            }
            .padding(.leading, 16)
            .padding(.trailing, 6)
            .padding(.vertical, 6)
            .background(.white.opacity(0.07), in: Capsule())
            .overlay(Capsule().strokeBorder(.white.opacity(0.08)))
            ScrollView(.horizontal) {
                HStack(spacing: 8) {
                    ForEach(SessionGroups.ideas, id: \.self) { idea in
                        Chip(text: idea, on: false) { text = idea; go() }
                    }
                }
            }
            .scrollIndicators(.hidden)
        }
    }

    private func go() {
        let t = text.trimmingCharacters(in: .whitespaces)
        guard !t.isEmpty else { return }
        focused = false
        session.startPrompt(t)
        text = ""
        onStart()
    }
}

// MARK: Energy curve

struct EnergyCard: View {
    let sunrise: Double

    var body: some View {
        TimelineView(.periodic(from: .now, by: 60)) { ctx in
            let hour = SessionModel.hourNow(ctx.date)
            let trend = Sessions.trend(hour: hour, sunrise: sunrise)
            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    Text("Your energy today").font(.lull(16, .medium))
                    Spacer()
                    Text(trend == .rising ? "↗ Rising" : trend == .falling ? "↘ Falling" : "→ Steady")
                        .font(.lull(13))
                        .foregroundStyle(trend == .rising ? Color(hex: "#FFD27A") : trend == .falling ? Color(hex: "#9EB0FF") : .white.opacity(0.7))
                        .padding(.horizontal, 10).padding(.vertical, 4)
                        .background(.white.opacity(0.08), in: Capsule())
                }
                curve(hour: hour).frame(height: 74)
                Text(line(hour: hour, trend: trend)).font(.lull(14)).foregroundStyle(.white.opacity(0.6))
            }
            .foregroundStyle(.white)
            .padding(16)
            .background(.white.opacity(0.05), in: RoundedRectangle(cornerRadius: 22, style: .continuous))
        }
    }

    private func curve(hour: Double) -> some View {
        GeometryReader { g in
            let w = g.size.width, h = g.size.height
            let pt = { (x: Double) -> CGPoint in
                CGPoint(x: w * x / 24, y: h * (1 - Sessions.energy(hour: x, sunrise: sunrise)) * 0.86 + h * 0.07)
            }
            let path = Path { p in
                p.move(to: pt(0))
                for i in 1...96 { p.addLine(to: pt(Double(i) / 4)) }
            }
            ZStack {
                path.stroke(LinearGradient(colors: [Color(hex: "#6E7FD9"), Color(hex: "#FFD27A"), Color(hex: "#FF9E7A"), Color(hex: "#6E7FD9")],
                                           startPoint: .leading, endPoint: .trailing),
                            style: StrokeStyle(lineWidth: 2.5, lineCap: .round, lineJoin: .round))
                Path { p in p.move(to: CGPoint(x: pt(hour).x, y: 0)); p.addLine(to: CGPoint(x: pt(hour).x, y: h)) }
                    .stroke(.white.opacity(0.3), style: StrokeStyle(lineWidth: 1, dash: [3, 4]))
                Circle().fill(.white).frame(width: 10, height: 10).position(pt(hour))
            }
        }
    }

    /// "Rising until about 11 AM": walks forward to the next turn of the curve.
    private func line(hour: Double, trend: EnergyTrend) -> String {
        var t = hour
        for _ in 0..<96 {
            t += 0.25
            if Sessions.trend(hour: t, sunrise: sunrise) != trend { break }
        }
        let at = Format.clock(t.truncatingRemainder(dividingBy: 24))
        switch trend {
        case .rising: return "Your energy is rising until about \(at)."
        case .falling: return "Your energy is easing off until about \(at)."
        case .steady: return "Your energy is steady until about \(at)."
        }
    }
}

// MARK: Session cards

struct SessionCard: View {
    let spec: SessionSpec
    let action: () -> Void

    var body: some View {
        let m = Modes.byId(spec.mode)
        Button(action: action) {
            VStack(alignment: .leading, spacing: 4) {
                Image(systemName: Format.symbol(forSession: spec)).font(.system(size: 18, weight: .light))
                Spacer(minLength: 16)
                Text(spec.name).font(.lull(17, .medium)).lineLimit(1).minimumScaleFactor(0.8)
                Text(spec.tagline).font(.lull(12)).foregroundStyle(.white.opacity(0.7)).lineLimit(2, reservesSpace: true)
                HStack(spacing: 6) {
                    Text(spec.intervals == true ? "Intervals" : Format.length(Int(spec.defaultMinutes)))
                    if spec.headphones == true { Image(systemName: "headphones") }
                }
                .font(.lull(12)).opacity(0.85).padding(.top, 4)
            }
            .foregroundStyle(.white)
            .padding(14)
            .frame(width: 168, height: 160, alignment: .leading)
            .background(LinearGradient(colors: [m.colors[1], m.colors[0]], startPoint: .topTrailing, endPoint: .bottomLeading))
            .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
        }
        .buttonStyle(PressScale())
        .accessibilityLabel("\(spec.name). \(spec.tagline)")
    }
}

struct SessionSheet: View {
    @EnvironmentObject var session: SessionModel
    @EnvironmentObject var store: Store
    @Environment(\.dismiss) private var dismiss
    let spec: SessionSpec
    let onStart: () -> Void
    @State private var minutes: Double = 30

    var body: some View {
        let m = Modes.byId(spec.mode)
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                HStack {
                    SheetHeader(title: spec.name)
                    Button { store.toggleFavorite("s:\(spec.id)") } label: {
                        Image(systemName: store.favorites.contains("s:\(spec.id)") ? "heart.fill" : "heart")
                            .font(.system(size: 20)).frame(width: 44, height: 44)
                    }
                    .accessibilityLabel(store.favorites.contains("s:\(spec.id)") ? "Remove from favorites" : "Add to favorites")
                }
                Text("\(spec.tagline). Plays \(m.name)\(spec.outroMode.map { ", then \(Modes.byId($0).name) to finish" } ?? "").")
                    .font(.lull(15)).foregroundStyle(.secondary)
                if spec.headphones == true {
                    Label("Use headphones: each ear hears something different.", systemImage: "headphones")
                        .font(.lull(14)).foregroundStyle(.secondary)
                }
                if spec.intervals == true {
                    Text("Work \(store.focusWork) min, break \(store.focusBreak) min, repeating. Change the blocks in Timer.")
                        .font(.lull(14)).foregroundStyle(.secondary)
                } else {
                    Text("Length · \(Format.length(Int(minutes)))").font(.lull(14)).foregroundStyle(.secondary)
                    Slider(value: $minutes, in: spec.minMinutes...spec.maxMinutes, step: spec.maxMinutes > 60 ? 5 : 1)
                }
                Button {
                    session.startSession(spec.id, minutes: Int(minutes))
                    dismiss()
                    onStart()
                } label: {
                    Text("Start")
                        .font(.lull(16, .medium))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 14)
                        .background(.white, in: Capsule())
                        .foregroundStyle(.black)
                }
            }
            .padding(24)
        }
        .onAppear { minutes = spec.defaultMinutes }
    }
}

// MARK: Favorites and recents

struct KeyRow: View {
    @EnvironmentObject var session: SessionModel
    let title: String
    let keys: [String]
    let onStart: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            SectionTitle(text: title)
            ScrollView(.horizontal) {
                HStack(spacing: 8) {
                    ForEach(keys, id: \.self) { key in
                        if let item = Self.resolve(key) {
                            Button {
                                if key.hasPrefix("s:") { session.startSession(String(key.dropFirst(2))) } else { session.select(Modes.byId(String(key.dropFirst(2)))) }
                                onStart()
                            } label: {
                                HStack(spacing: 8) {
                                    Circle().fill(item.color).frame(width: 8, height: 8)
                                    Text(item.name).font(.lull(14))
                                }
                                .padding(.horizontal, 14).padding(.vertical, 9)
                                .background(.white.opacity(0.1), in: Capsule())
                                .foregroundStyle(.white)
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
            }
            .scrollIndicators(.hidden)
        }
    }

    static func resolve(_ key: String) -> (name: String, color: Color)? {
        let id = String(key.dropFirst(2))
        if key.hasPrefix("s:") {
            guard let s = Sessions.byId(id) else { return nil }
            return (s.name, Modes.byId(s.mode).colors[2])
        }
        guard Modes.all.contains(where: { $0.id == id }) else { return nil }
        let m = Modes.byId(id)
        return (m.name, m.colors[2])
    }
}

struct SectionTitle: View {
    let text: String
    var body: some View {
        Text(text)
            .font(.lull(13, .semibold))
            .foregroundStyle(.white.opacity(0.5))
            .textCase(.uppercase)
            .tracking(1.2)
    }
}

// MARK: Wake-up alarm

struct AlarmSection: View {
    @EnvironmentObject var session: SessionModel
    @EnvironmentObject var store: Store

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Wake-up alarm").font(.lull(17, .medium))
            Text("Sleep plays through the night. 20 minutes before your time it slowly turns into Wake Up, with morning birds. Keep Lull playing and your iPhone charging.")
                .font(.lull(14)).foregroundStyle(.secondary)
            Toggle("Alarm", isOn: Binding(get: { store.alarmOn }, set: { session.setAlarm(on: $0, hour: store.alarmHour, minute: store.alarmMinute) }))
            DatePicker("Wake at", selection: Binding(get: {
                Calendar.current.date(bySettingHour: store.alarmHour, minute: store.alarmMinute, second: 0, of: Date()) ?? Date()
            }, set: { d in
                let c = Calendar.current.dateComponents([.hour, .minute], from: d)
                session.setAlarm(on: store.alarmOn, hour: c.hour ?? 7, minute: c.minute ?? 0)
            }), displayedComponents: .hourAndMinute)
        }
    }
}

// MARK: Weekly insights

struct InsightsList: View {
    @EnvironmentObject var store: Store

    var body: some View {
        let w = store.weekInsights
        VStack(alignment: .leading, spacing: 6) {
            if w.minutes > 0 {
                if w.lastWeekMinutes > 0 {
                    let d = w.minutes - w.lastWeekMinutes
                    Text("\(abs(d)) minutes \(d >= 0 ? "more" : "less") than last week.")
                } else {
                    Text("\(w.minutes) minutes over \(w.sessions) sessions this week.")
                }
            }
            if let top = w.topMode {
                Text("Most played: \(Modes.byId(top).name)\(w.topSession.flatMap { Sessions.byId($0)?.name }.map { ", and \($0) as a session" } ?? "").")
            }
            if let h = w.usualHour { Text("You usually start around \(Format.clock(h)).") }
            if w.longest > 0 { Text("Longest stretch: \(Format.length(w.longest)).") }
            if w.minutes == 0 { Text("Your week will show up here after a few sessions.") }
        }
        .font(.lull(14))
        .foregroundStyle(.secondary)
    }
}
