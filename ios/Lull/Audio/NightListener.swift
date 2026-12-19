// Opt-in: listens through the night for snoring and coughing with Apple's on-device sound classifier
// (SoundAnalysis). Nothing is recorded or kept, only counts for the morning. When snoring starts, Lull
// raises a soft noise bed for ten minutes so a partner sleeps through it.
import AVFoundation
import Foundation
import SoundAnalysis

final class NightListener: NSObject, SNResultsObserving, @unchecked Sendable {
    private var analyzer: SNAudioStreamAnalyzer?
    private let queue = DispatchQueue(label: "lull.night-listener")
    private var lastSnore = Date.distantPast
    private var lastCough = Date.distantPast
    /// Main queue: "snoring" or "cough", at most once per 30 s each.
    var onSound: ((String) -> Void)?

    static func requestMic() async -> Bool {
        await AVAudioApplication.requestRecordPermission()
    }

    /// Starts analysing the given input format. Feed it with `analyze`.
    func start(format: AVAudioFormat) -> Bool {
        guard let req = try? SNClassifySoundRequest(classifierIdentifier: .version1) else { return false }
        req.overlapFactor = 0            // one look per window: half the work of the default, plenty for snores
        let a = SNAudioStreamAnalyzer(format: format)
        guard (try? a.add(req, withObserver: self)) != nil else { return false }
        analyzer = a
        return true
    }

    func analyze(_ buffer: AVAudioPCMBuffer, at frame: AVAudioFramePosition) {
        queue.async { [weak self] in self?.analyzer?.analyze(buffer, atAudioFramePosition: frame) }
    }

    func stop() {
        queue.async { [weak self] in self?.analyzer?.completeAnalysis(); self?.analyzer = nil }
    }

    func request(_ request: SNRequest, didProduce result: SNResult) {
        guard let r = result as? SNClassificationResult else { return }
        let now = Date()
        if let c = r.classification(forIdentifier: "snoring"), c.confidence > 0.7, now.timeIntervalSince(lastSnore) > 30 {
            lastSnore = now
            DispatchQueue.main.async { self.onSound?("snoring") }
        }
        if let c = r.classification(forIdentifier: "cough"), c.confidence > 0.7, now.timeIntervalSince(lastCough) > 30 {
            lastCough = now
            DispatchQueue.main.async { self.onSound?("cough") }
        }
    }
}

/// Tonight's counts, kept for the morning report. Reset each evening.
enum NightSounds {
    private static let key = "lull.nightSounds"
    struct Counts: Codable { var day: Date; var snoring = 0; var cough = 0 }

    static func add(_ kind: String) {
        var c = current() ?? Counts(day: Date())
        if Date().timeIntervalSince(c.day) > 16 * 3600 { c = Counts(day: Date()) }
        if kind == "snoring" { c.snoring += 1 } else { c.cough += 1 }
        if let d = try? JSONEncoder().encode(c) { UserDefaults.standard.set(d, forKey: key) }
    }

    static func current() -> Counts? {
        guard let d = UserDefaults.standard.data(forKey: key) else { return nil }
        return try? JSONDecoder().decode(Counts.self, from: d)
    }
}
