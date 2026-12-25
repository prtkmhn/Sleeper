import XCTest
@testable import LullCore

final class FileRangeTests: XCTestCase {
    func testPartsOfAFile() {
        XCTAssertEqual(FileRange.parse("bytes=0-1", size: 100), 0..<2)
        XCTAssertEqual(FileRange.parse("bytes=40-", size: 100), 40..<100)
        XCTAssertEqual(FileRange.parse("bytes=40-900", size: 100), 40..<100)
        XCTAssertEqual(FileRange.parse("bytes=-10", size: 100), 90..<100)
        XCTAssertEqual(FileRange.parse("bytes=-900", size: 100), 0..<100)
        for wrong in [nil, "", "bytes=", "bytes=-", "bytes=100-", "bytes=9-3", "bytes=0-1,4-5", "lines=0-1"] {
            XCTAssertNil(FileRange.parse(wrong, size: 100), wrong ?? "none")
        }
        XCTAssertNil(FileRange.parse("bytes=0-1", size: 0))
    }
}
