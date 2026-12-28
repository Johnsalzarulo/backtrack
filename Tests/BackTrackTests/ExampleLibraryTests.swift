import XCTest
@testable import BackTrackCore

// examples/BackTrack is what a new user copies to ~/BackTrack, so it has
// to load without a single HUD issue and resolve every setlist ref.
final class ExampleLibraryTests: XCTestCase {
    func testExampleLibraryLoadsCleanly() {
        let root = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent()  // BackTrackTests
            .deletingLastPathComponent()  // Tests
            .deletingLastPathComponent()  // repo root
            .appendingPathComponent("examples/BackTrack")
        Generators.loadPatterns(from: root.appendingPathComponent("Samples/patterns.json"))

        let songs = SongLoader.loadAll(from: root.appendingPathComponent("Songs"))
        let countdowns = CountdownLoader.loadAll(from: root.appendingPathComponent("Countdowns"))
        let interstitials = InterstitialLoader.loadAll(from: root.appendingPathComponent("Interstitials"))
        let interactives = AudienceInteractiveLoader.loadAll(from: root.appendingPathComponent("AudienceInteractives"))
        let setlists = SetlistLoader.loadAll(from: root.appendingPathComponent("Setlists"))

        XCTAssertEqual(songs.issues, [])
        XCTAssertEqual(countdowns.issues, [])
        XCTAssertEqual(interstitials.issues, [])
        XCTAssertEqual(interactives.issues, [])
        XCTAssertEqual(setlists.issues, [])
        XCTAssertFalse(setlists.setlists.isEmpty)

        for setlist in setlists.setlists {
            let built = LineupBuilder.build(LineupBuilder.Input(
                songs: songs.songs,
                countdowns: countdowns.countdowns,
                interstitials: interstitials.interstitials,
                audienceInteractives: interactives.interactives,
                activeSetlist: setlist,
                capabilities: .full
            ))
            XCTAssertEqual(built.resolveIssues, [])
            XCTAssertEqual(built.lineup.count, setlist.items.count)
        }
    }
}
