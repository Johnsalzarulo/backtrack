import XCTest
@testable import BackTrackCore

// Tweak mode saves songs back to disk and the file watcher reloads them,
// so whatever is saved must load again with nothing lost.
final class SongSaveTests: XCTestCase {
    private var dir: URL!

    override func setUpWithError() throws {
        dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    }

    override func tearDownWithError() throws {
        try FileManager.default.removeItem(at: dir)
    }

    func testUnusedSoundNamesSurviveSave() throws {
        let song = try loadSong(sounds: #""pad": "strings", "bass": "moog","#)
        let reloaded = try saveAndReload(song)
        XCTAssertEqual(reloaded.padSound, "strings")
        XCTAssertEqual(reloaded.bassSound, "moog")
    }

    func testRaisingLevelsKeepsExistingSounds() throws {
        let song = try loadSong(sounds: #""pad": "strings", "bass": "moog","#)
        let padded = try XCTUnwrap(song.settingPadLevel(1, part: "verse", availableSounds: ["choir"]))
        let both = try XCTUnwrap(padded.settingBassLevel(2, part: "verse", availableSounds: ["sub"]))
        let reloaded = try saveAndReload(both)
        XCTAssertEqual(reloaded.padSound, "strings")
        XCTAssertEqual(reloaded.bassSound, "moog")
        XCTAssertEqual(reloaded.parts["verse"]?.padLevel, 1)
        XCTAssertEqual(reloaded.parts["verse"]?.bassLevel, 2)
    }

    func testRaisingLevelsWithoutSoundsPicksOne() throws {
        let song = try loadSong(sounds: "")
        let padded = try XCTUnwrap(song.settingPadLevel(1, part: "verse", availableSounds: ["choir"]))
        let both = try XCTUnwrap(padded.settingBassLevel(1, part: "verse", availableSounds: ["sub"]))
        let reloaded = try saveAndReload(both)
        XCTAssertEqual(reloaded.padSound, "choir")
        XCTAssertEqual(reloaded.bassSound, "sub")
    }

    func testRaisingLevelsWithNoSoundsAvailableDoesNothing() throws {
        let song = try loadSong(sounds: "")
        XCTAssertNil(song.settingPadLevel(1, part: "verse", availableSounds: []))
        XCTAssertNil(song.settingBassLevel(1, part: "verse", availableSounds: []))
    }

    func testAllFieldsSurviveSave() throws {
        let song = try loadSong(sounds: #""pad": "strings", "theme": "light", "visualizer": "ink", "countIn": 2,"#, part: #"""
            , "pad": 3, "repeats": 2, "lyrics": "la\nla", "visuals": ["a.gif", "b.gif"], "visualMode": "beat",
            "visualizer": "orbit", "visualEffect": "chroma", "videoClip": "c.mp4", "videoClipVolume": 50
            """#)
        let reloaded = try saveAndReload(song)
        XCTAssertEqual(String(describing: reloaded), String(describing: song))
    }

    private func loadSong(sounds: String, part: String = "") throws -> Song {
        let json = """
            {"name": "T", "key": "C", "bpm": 100, "kit": "k", \(sounds) "structure": ["verse"],
             "parts": {"verse": {"pattern": "Basic 4/4", "chords": ["C", "Am7"]\(part)}}}
            """
        try Data(json.utf8).write(to: dir.appendingPathComponent("t.json"))
        return try reload()
    }

    private func saveAndReload(_ song: Song) throws -> Song {
        try SongLoader.save(song)
        return try reload()
    }

    private func reload() throws -> Song {
        let result = SongLoader.loadAll(from: dir)
        XCTAssertEqual(result.issues, [])
        return try XCTUnwrap(result.songs.first)
    }
}
