// The overnight loop on Home: in the morning, what the night looked like and one tap that teaches tonight's
// music; in the evening, a sleep soundscape composed for you from what Lull has learned.
import LullCore
import SwiftUI

struct MorningCard: View {
    @EnvironmentObject var session: SessionModel
    @EnvironmentObject var store: Store
    @State private var night: NightSummary?
    @State private var thanked = false

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Good morning").font(.lull(13)).foregroundStyle(.white.opacity(0.6))
            if thanked {
                Text(thanks).font(.lull(18))
            } else {
                ForEach(lines, id: \.self) { Text($0).font(.lull(15)).foregroundStyle(.white.opacity(0.8)) }
                Text("How did you sleep?").font(.lull(20)).padding(.top, 2)
                HStack(spacing: 8) {
                    choice("Rough", -1)
                    choice("Okay", 0)
                    choice("Rested", 1)
                }
            }
        }
        .foregroundStyle(.white)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .background(.white.opacity(0.05), in: RoundedRectangle(cornerRadius: 22, style: .continuous))
        .task { night = await session.lastNight() }
        .accessibilityElement(children: .contain)
    }

    private func choice(_ label: String, _ rating: Double) -> some View {
        Button {
            session.rateNight(rating, night: night)
            withAnimation(.easeOut(duration: 0.3)) { thanked = true }
        } label: {
            Text(label).font(.lull(15)).frame(maxWidth: .infinity).padding(.vertical, 12)
                .background(.white.opacity(0.08), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        }
        .buttonStyle(.plain)
    }

    private var lines: [String] {
        var out: [String] = []
        if let n = night {
            var a = "Asleep \(Format.length(Int(n.asleep)))"
            if n.deep > 0 || n.rem > 0 { a += " · deep \(Format.length(Int(n.deep))) · REM \(Format.length(Int(n.rem)))" }
            out.append(a)
            if let hrv = n.hrv { out.append("Heart rate variability \(Int(hrv)) ms" + (n.lowestHeart.map { " · lowest \(Int($0)) bpm" } ?? "")) }
        }
        if let last = store.lastSleep, let at = UserDefaults.standard.object(forKey: "lull.fellAsleepAt") as? Date, at > last.start {
            out.append("You drifted off about \(max(1, Int(at.timeIntervalSince(last.start) / 60))) min after the music started")
        }
        if let s = NightSounds.current(), Date().timeIntervalSince(s.day) < 18 * 3600, s.snoring + s.cough > 0 {
            var parts: [String] = []
            if s.snoring > 0 { parts.append("snoring \(s.snoring)×") }
            if s.cough > 0 { parts.append("coughing \(s.cough)×") }
            out.append("Heard " + parts.joined(separator: ", "))
        }
        return out
    }

    private var thanks: String {
        let w = store.taste?.words ?? []
        return w.isEmpty ? "Thanks. Tonight's music will use that." : "Thanks. Your nights are leaning \(w.joined(separator: ", "))."
    }
}

struct TonightCard: View {
    @EnvironmentObject var session: SessionModel
    @EnvironmentObject var store: Store
    @State private var working = false
    var onStart: () -> Void

    var body: some View {
        Button {
            working = true
            Task {
                await session.composeTonight()
                working = false
                onStart()
            }
        } label: {
            HStack(spacing: 12) {
                Image(systemName: working ? "hourglass" : "moon.stars").font(.system(size: 20, weight: .light))
                VStack(alignment: .leading, spacing: 2) {
                    Text("Composed for you tonight").font(.lull(16, .medium))
                    Text(subtitle).font(.lull(13)).foregroundStyle(.white.opacity(0.6)).lineLimit(2)
                }
                Spacer()
            }
            .foregroundStyle(.white)
            .padding(16)
            .background(.white.opacity(0.05), in: RoundedRectangle(cornerRadius: 22, style: .continuous))
        }
        .buttonStyle(.plain)
        .disabled(working)
        .accessibilityHint("Makes a new sleep soundscape from what Lull has learned about your nights, and plays it until you fall asleep")
    }

    private var subtitle: String {
        let w = store.taste?.words ?? []
        let n = store.taste?.nights ?? 0
        if n == 0 { return "A new piece each night, learning what helps you sleep" }
        return "Learned from \(n) night\(n == 1 ? "" : "s")" + (w.isEmpty ? "" : ": " + w.joined(separator: ", "))
    }
}
