import LullCore
import SwiftUI

struct HomeView: View {
    @EnvironmentObject var session: SessionModel
    @EnvironmentObject var store: Store
    @State private var showPlayer = false
    @State private var showSettings = false
    @State private var openSession: SessionSpec?
    /// Set when the list is shown over the garden: picking closes the list instead of opening the player.
    var onPick: (() -> Void)? = nil

    private func open() { if let onPick { onPick() } else { showPlayer = true } }

    private let columns = [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)]

    var body: some View {
        ZStack(alignment: .bottom) {
            Color(hex: "#07080D").ignoresSafeArea()
            ScrollView {
                VStack(alignment: .leading, spacing: 22) {
                    header
                    hero
                    PromptField { open() }
                    if showMorning { MorningCard() }
                    if showTonight { TonightCard { open() } }
                    EnergyCard(sunrise: session.sun?.sunrise ?? 6.5)
                    if !store.favorites.isEmpty {
                        KeyRow(title: "Favorites", keys: store.favorites) { open() }
                    }
                    if !store.recents.isEmpty {
                        KeyRow(title: "Recent", keys: store.recents) { open() }
                    }
                    ForEach(SessionGroups.order, id: \.id) { g in
                        let list = Sessions.all.filter { $0.group == g.id }
                        if !list.isEmpty {
                            VStack(alignment: .leading, spacing: 10) {
                                SectionTitle(text: g.title)
                                ScrollView(.horizontal) {
                                    HStack(spacing: 12) {
                                        ForEach(list) { sp in SessionCard(spec: sp) { openSession = sp } }
                                    }
                                }
                                .scrollIndicators(.hidden)
                            }
                        }
                    }
                    ForEach(SessionGroups.modeGroups, id: \.id) { g in
                        let list = Modes.all.filter { $0.group == g.id }
                        if !list.isEmpty {
                            SectionTitle(text: g.title).padding(.top, 4)
                            LazyVGrid(columns: columns, spacing: 12) {
                                ForEach(list) { m in
                                    ModeTile(mode: m, active: session.playing && session.soundingMode.id == m.id,
                                             favorite: store.favorites.contains("m:\(m.id)")) {
                                        session.select(m)
                                        open()
                                    }
                                    .contextMenu {
                                        Button {
                                            store.toggleFavorite("m:\(m.id)")
                                        } label: {
                                            Label(store.favorites.contains("m:\(m.id)") ? "Remove from favorites" : "Add to favorites", systemImage: "heart")
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
                .padding(.horizontal, 20)
                .padding(.top, 12)
                .padding(.bottom, session.playing || store.sessions.count > 0 ? 110 : 30)
            }
            .scrollIndicators(.hidden)

            if session.playing || session.endsAt != nil {
                NowPlayingBar { open() }
                    .padding(.horizontal, 12)
                    .padding(.bottom, 8)
                    .transition(.move(edge: .bottom).combined(with: .opacity))
            }
        }
        .animation(.spring(duration: 0.4), value: session.playing)
        .fullScreenCover(isPresented: $showPlayer) { PlayerView() }
        .sheet(isPresented: $showSettings) { SettingsSheet().presentationDetents([.large]) }
        .sheet(item: $openSession) { sp in
            SessionSheet(spec: sp) { open() }
                .presentationDetents([.medium])
                .presentationBackground(.ultraThinMaterial)
                .environment(\.colorScheme, .dark)
        }
        .alert("Something went wrong", isPresented: Binding(get: { session.lastError != nil }, set: { if !$0 { session.lastError = nil } })) {
            Button("OK", role: .cancel) {}
        } message: {
            Text(session.lastError ?? "")
        }
    }

    private var header: some View {
        HStack(alignment: .top) {
            VStack(alignment: .leading, spacing: 6) {
                Text(Format.greeting())
                    .font(.lull(32, .light))
                    .foregroundStyle(.white)
                contextLine
            }
            Spacer()
            Button { showSettings = true } label: {
                Image(systemName: "person.crop.circle")
                    .font(.system(size: 24, weight: .light))
                    .foregroundStyle(.white.opacity(0.8))
                    .frame(width: 44, height: 44)
            }
            .accessibilityLabel("Profile and settings")
        }
    }

    private var showMorning: Bool {
        guard let last = store.lastSleep else { return false }
        let h = SessionModel.hourNow()
        return h >= 4 && h < 14 && Date().timeIntervalSince(last.end) < 18 * 3600
    }

    private var showTonight: Bool {
        let h = SessionModel.hourNow()
        return (h >= 19 || h < 3) && !session.playing
    }

    private var contextLine: some View {
        HStack(spacing: 8) {
            if let name = session.place?.name {
                Text(name)
            }
            if let w = session.weather {
                Label(Format.temperature(w.temperatureC), systemImage: Format.symbol(w.condition))
            }
            if let sun = session.sun {
                let hour = SessionModel.hourNow()
                if hour < sun.sunrise {
                    Label(Format.clock(sun.sunrise), systemImage: "sunrise")
                } else if hour < sun.sunset {
                    Label(Format.clock(sun.sunset), systemImage: "sunset")
                } else {
                    Label(Format.clock(sun.sunrise), systemImage: "sunrise")
                }
            }
            if session.place == nil && !store.useLocation {
                Button("Add your sky and weather") { Task { await session.enableLocation() } }
                    .foregroundStyle(.white.opacity(0.8))
            }
        }
        .font(.lull(14))
        .foregroundStyle(.white.opacity(0.6))
        .labelStyle(.titleAndIcon)
    }

    private var hero: some View {
        let m = Modes.byId(Format.suggestedMode())
        return Button {
            session.select(m)
            open()
        } label: {
            ZStack(alignment: .bottomLeading) {
                Visual(palette: m.colors, playing: true)
                    .frame(height: 230)
                    .clipShape(RoundedRectangle(cornerRadius: 28, style: .continuous))
                VStack(alignment: .leading, spacing: 6) {
                    Text("Right now")
                        .font(.lull(12, .semibold))
                        .textCase(.uppercase)
                        .tracking(1.2)
                        .foregroundStyle(.white.opacity(0.7))
                    Text(m.name)
                        .font(.lull(34, .light))
                    Text(m.tagline)
                        .font(.lull(15))
                        .foregroundStyle(.white.opacity(0.75))
                }
                .foregroundStyle(.white)
                .padding(22)
                Image(systemName: "play.fill")
                    .font(.system(size: 18))
                    .foregroundStyle(.black)
                    .frame(width: 52, height: 52)
                    .background(.white, in: Circle())
                    .padding(20)
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomTrailing)
            }
            .frame(height: 230)
        }
        .buttonStyle(PressScale())
        .accessibilityLabel("Play \(m.name), suggested for right now")
    }
}

struct ModeTile: View {
    let mode: ModeSpec
    let active: Bool
    var favorite = false
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            VStack(alignment: .leading, spacing: 0) {
                HStack {
                    Image(systemName: Format.symbol(forMode: mode.id))
                        .font(.system(size: 18, weight: .light))
                    Spacer()
                    if favorite { Image(systemName: "heart.fill").font(.system(size: 12)).opacity(0.8) }
                    if mode.headphones == true { Image(systemName: "headphones").font(.system(size: 12)).opacity(0.8) }
                    if active {
                        Image(systemName: "waveform")
                            .symbolEffect(.variableColor.iterative, options: .repeating)
                            .font(.system(size: 14))
                    }
                }
                Spacer(minLength: 24)
                Text(mode.name)
                    .font(.lull(18, .medium))
                    .lineLimit(1)
                    .minimumScaleFactor(0.8)
                Text(mode.tagline)
                    .font(.lull(12))
                    .foregroundStyle(.white.opacity(0.7))
                    .lineLimit(2, reservesSpace: true)
                    .padding(.top, 3)
            }
            .foregroundStyle(.white)
            .padding(16)
            .frame(maxWidth: .infinity, minHeight: 150, alignment: .leading)
            .background {
                ZStack {
                    mode.gradient
                    RadialGradient(colors: [mode.colors[2].opacity(0.55), .clear], center: .init(x: 0.85, y: 0.15), startRadius: 0, endRadius: 120)
                }
            }
            .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
            .overlay {
                RoundedRectangle(cornerRadius: 22, style: .continuous)
                    .strokeBorder(.white.opacity(active ? 0.6 : 0.08), lineWidth: active ? 1.5 : 1)
            }
        }
        .buttonStyle(PressScale())
        .accessibilityLabel("\(mode.name). \(mode.tagline)")
    }
}

struct NowPlayingBar: View {
    @EnvironmentObject var session: SessionModel
    let open: () -> Void

    var body: some View {
        HStack(spacing: 14) {
            Circle()
                .fill(RadialGradient(colors: [session.mode.colors[2], session.mode.colors[1]], center: .center, startRadius: 0, endRadius: 22))
                .frame(width: 40, height: 40)
                .accessibilityHidden(true)
                .scaleEffect(1 + 0.12 * session.telemetry.breath)
            VStack(alignment: .leading, spacing: 2) {
                Text(session.title)
                    .font(.lull(16, .medium))
                    .lineLimit(1)
                if let r = session.remaining {
                    Text(Format.countdown(r)).font(.lull(13).monospacedDigit()).foregroundStyle(.white.opacity(0.6))
                } else {
                    Text(session.leadingLine).font(.lull(13)).foregroundStyle(.white.opacity(0.6)).lineLimit(1)
                }
            }
            Spacer()
            Button { session.toggle() } label: {
                Image(systemName: session.playing ? "pause.fill" : "play.fill")
                    .font(.system(size: 18))
                    .frame(width: 44, height: 44)
            }
            .accessibilityLabel(session.playing ? "Pause" : "Play")
        }
        .foregroundStyle(.white)
        .padding(.horizontal, 14)
        .padding(.vertical, 10)
        .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
        .environment(\.colorScheme, .dark)
        .contentShape(Rectangle())
        .onTapGesture(perform: open)
        .accessibilityElement(children: .contain)
        .accessibilityAction(named: "Open player", open)
    }
}

struct PressScale: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.97 : 1)
            .animation(.spring(duration: 0.25), value: configuration.isPressed)
    }
}
