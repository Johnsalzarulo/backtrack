import XCTest
@testable import BackTrackCore

final class TransmissionLoaderTests: XCTestCase {
    func testExchangeIdsIgnoreCaseAndSpaces() throws {
        let result = try load("""
            {"id": "Gate", "green": {"label": "READ", "next": "First Text"}, "red": {"label": "DELETE", "next": "ABORT"}},
            {"id": " First Text ", "incoming": "hi", "autoAdvance": {"holdSeconds": 1, "next": "gate"}}
            """)
        XCTAssertEqual(result.issues, [])
        let script = try XCTUnwrap(result.interactives.first?.transmission)

        // Follow the links the way the show does.
        let gate = try XCTUnwrap(script.exchange(id: XCTUnwrap(script.firstExchangeId)))
        XCTAssertEqual(gate.red?.next, .abort)
        guard case .exchange(let textId)? = gate.green?.next else { return XCTFail("green goes nowhere") }
        let text = try XCTUnwrap(script.exchange(id: textId))
        XCTAssertEqual(text.incoming, "hi")
        guard case .exchange(let backId)? = text.autoAdvance?.next else { return XCTFail("autoAdvance goes nowhere") }
        XCTAssertEqual(script.exchange(id: backId), gate)
    }

    func testIdsDifferingOnlyByCaseAreDuplicates() throws {
        let result = try load(#"{"id": "a"}, {"id": "A"}"#)
        XCTAssertTrue(result.interactives.isEmpty)
        XCTAssertEqual(result.issues.count, 1)
    }

    private func load(_ exchanges: String) throws -> AudienceInteractiveLoader.Result {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: dir) }
        let json = #"{"name": "T", "kind": "transmission", "exchanges": ["# + exchanges + "]}"
        try Data(json.utf8).write(to: dir.appendingPathComponent("t.json"))
        return AudienceInteractiveLoader.loadAll(from: dir)
    }
}
