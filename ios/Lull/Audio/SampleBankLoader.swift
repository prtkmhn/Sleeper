// Loads the recorded instruments shipped in the app bundle (samples/, shared with the web app).
// Decoding happens off the main thread; each instrument goes to the engine as soon as it is ready.
import AVFoundation
import LullCore

enum SampleBankLoader {
    private struct BankFile: Decodable {
        struct Zone: Decodable { let file: String; let midi: Int; let tune: Double; let loop: [Double]? }
        let instruments: [String: [Zone]]
    }

    /// Strings and the melody voices first, so the music turns "real" quickly.
    private static let order: [Instrument] = [.strings, .piano, .harp, .glock, .bells, .marimba, .flute, .pizz]

    static func load(onInstrument: @escaping (SampleBank) -> Void) {
        DispatchQueue.global(qos: .userInitiated).async {
            guard let dir = Bundle.main.url(forResource: "samples", withExtension: nil),
                  let json = try? Data(contentsOf: dir.appendingPathComponent("bank.json")),
                  let spec = try? JSONDecoder().decode(BankFile.self, from: json) else { return }
            for inst in order {
                guard let zones = spec.instruments[inst.rawValue] else { continue }
                let loaded = zones.compactMap { z -> SampleZone? in
                    guard let (data, rate) = decode(dir.appendingPathComponent(z.file)) else { return nil }
                    var zone = SampleZone(midi: z.midi, tune: z.tune, data: data, rate: rate)
                    if let loop = z.loop, loop.count == 2 {
                        zone.loopStart = Int((loop[0] * rate).rounded())
                        zone.loopEnd = min(data.count - 2, Int((loop[1] * rate).rounded()))
                    }
                    return zone
                }
                if !loaded.isEmpty { onInstrument([inst: loaded]) }
            }
        }
    }

    private static func decode(_ url: URL) -> ([Float], Double)? {
        guard let file = try? AVAudioFile(forReading: url) else { return nil }
        let format = file.processingFormat
        let frames = AVAudioFrameCount(file.length)
        guard frames > 0, let buf = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: frames),
              (try? file.read(into: buf)) != nil, let ch = buf.floatChannelData else { return nil }
        let n = Int(buf.frameLength)
        return (Array(UnsafeBufferPointer(start: ch[0], count: n)), format.sampleRate)
    }
}
