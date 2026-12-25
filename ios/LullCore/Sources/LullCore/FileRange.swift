/// Which part of a file a web page asks for. A player on the page reads a song in parts ("bytes=0-1", then the rest).
public enum FileRange {
    /// The bytes a Range header means in a file of this size, or nil when it asks for nothing that is there.
    public static func parse(_ header: String?, size: Int) -> Range<Int>? {
        guard let header, header.hasPrefix("bytes="), size > 0 else { return nil }
        let ends = header.dropFirst(6).split(separator: "-", omittingEmptySubsequences: false).map(String.init)
        guard ends.count == 2 else { return nil }
        if ends[0].isEmpty {
            guard let last = Int(ends[1]), last > 0 else { return nil }
            return max(0, size - last)..<size
        }
        guard let from = Int(ends[0]), from < size else { return nil }
        guard !ends[1].isEmpty else { return from..<size }
        guard let to = Int(ends[1]), to >= from else { return nil }
        return from..<min(size, to + 1)
    }
}
