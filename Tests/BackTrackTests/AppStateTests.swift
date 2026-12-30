import XCTest
@testable import BackTrackCore

final class AppStateTests: XCTestCase {
    func testRebuildingLineupDoesNotDuplicateIssues() {
        let state = AppState()
        state.setlists = [Setlist(
            sourceURL: URL(fileURLWithPath: "/tmp/s.json"),
            name: "S",
            items: [.song(name: "Missing")]
        )]
        state.setlistLoadIssues = ["bad.json: unreadable"]
        state.rebuildLineup()
        state.rebuildLineup()
        XCTAssertEqual(state.setlistIssues, [
            "bad.json: unreadable",
            "setlist 'S': song 'Missing' not found in Songs/",
        ])
    }

    func testAudienceOnlyPlaysDrumsWhereThereAreButtons() throws {
        let songs = SongLoader.loadAll(from: URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent()
            .appendingPathComponent("Fixtures/AudienceDrums"))
        XCTAssertEqual(songs.issues, [])
        let state = AppState()
        state.songs = songs.songs
        state.rebuildLineup()
        let part = try XCTUnwrap(state.currentPart)

        XCTAssertTrue(state.audiencePlaysDrums(in: part))
        state.platformCapabilities = .performOnly
        XCTAssertFalse(state.audiencePlaysDrums(in: part))
    }
}
