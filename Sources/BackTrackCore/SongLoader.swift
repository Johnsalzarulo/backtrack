import Foundation

// Discovers songs under ~/BackTrack/Songs/*.json, decodes + validates each,
// and returns compiled Songs plus a flat list of human-readable issues.
// Issues are surfaced in the HUD's SONG ISSUES block so authoring mistakes
// are visible without opening the terminal.
package enum SongLoader {
    package struct Result {
        package let songs: [Song]
        package let issues: [String]
    }

    package static func defaultDirectory() -> URL {
        MacContentStore().songsDirectory()
    }

    package static func loadAll() -> Result {
        loadAll(from: defaultDirectory())
    }

    package static func loadAll(from dir: URL) -> Result {
        let (items, issues) = JSONFolder.load(dir) { (raw: SongJSON, url: URL) in
            try compile(raw, sourceURL: url)
        }
        return Result(songs: items, issues: issues)
    }

    // MARK: - Compilation

    private static func compile(_ raw: SongJSON, sourceURL: URL) throws -> Song {
        var parts: [String: Part] = [:]
        var usesPad = false
        var usesBass = false

        for (name, pjson) in raw.parts {
            let part = try compile(part: pjson, name: name)
            if part.padLevel > 0 { usesPad = true }
            if part.bassLevel > 0 { usesBass = true }
            parts[name] = part
        }

        // Structure must reference only defined parts.
        for ref in raw.structure where parts[ref] == nil {
            throw ContentError("unknown part '\(ref)' referenced in structure")
        }
        if raw.structure.isEmpty {
            throw ContentError("structure is empty")
        }
        // Require pad/bass sound names when any part actually uses them.
        if usesPad, (raw.pad?.isEmpty ?? true) {
            throw ContentError("parts use pad but song has no \"pad\" sound name")
        }
        if usesBass, (raw.bass?.isEmpty ?? true) {
            throw ContentError("parts use bass but song has no \"bass\" sound name")
        }

        let theme: VisualTheme = try parseTheme(raw.theme, context: "song") ?? .dark

        let visualizer = try parseVisualizer(raw.visualizer, context: "song") ?? .constellation

        let countIn = raw.countIn ?? 0
        guard countIn >= 0 else {
            throw ContentError("countIn must be >= 0 (got \(countIn))")
        }

        return Song(
            sourceURL: sourceURL,
            name: raw.name,
            key: raw.key ?? "",
            bpm: raw.bpm,
            kit: raw.kit,
            // Kept even when no part currently uses them: `save` writes
            // the Song back out, so dropping an unused name here would
            // erase it from the file.
            padSound: (raw.pad?.isEmpty ?? true) ? nil : raw.pad,
            bassSound: (raw.bass?.isEmpty ?? true) ? nil : raw.bass,
            parts: parts,
            structure: raw.structure,
            theme: theme,
            visualizer: visualizer,
            countIn: countIn
        )
    }

    // MARK: - Save

    // Serializes the compiled Song back to its source JSON file using
    // pretty-printed + sorted-keys output. This normalizes formatting
    // (whitespace, key order), so in-app saves produce a consistent
    // diff regardless of how the file was hand-authored originally.
    package static func save(_ song: Song) throws {
        let json = toJSON(song)
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        let data = try encoder.encode(json)
        try data.write(to: song.sourceURL)
    }

    private static func toJSON(_ song: Song) -> SongJSON {
        var parts: [String: PartJSON] = [:]
        for (name, part) in song.parts {
            // Omit both fields when there are no visuals; omit visualMode
            // when it doesn't matter (0 or 1 entry) so files stay clean.
            let visuals = part.visuals.isEmpty ? nil : VisualList(part.visuals)
            let mode: String? = part.visuals.count > 1 ? part.visualMode.rawValue : nil
            parts[name] = PartJSON(
                pattern: part.pattern,
                chords: part.chords.map { $0.display },
                repeats: part.repeats > 1 ? part.repeats : nil,
                pad: part.padLevel > 0 ? part.padLevel : nil,
                bass: part.bassLevel > 0 ? part.bassLevel : nil,
                lyrics: part.lyrics.isEmpty ? nil : part.lyrics,
                visuals: visuals,
                visualMode: mode,
                visualizer: part.visualizer?.rawValue,
                visualEffect: part.visualEffect == .none ? nil : part.visualEffect.rawValue,
                videoClip: part.videoClip,
                // Omit when default (100) so files stay tidy.
                videoClipVolume: part.videoClipVolume == 100 ? nil : part.videoClipVolume
            )
        }
        return SongJSON(
            name: song.name,
            key: song.key.isEmpty ? nil : song.key,
            bpm: song.bpm,
            kit: song.kit,
            pad: song.padSound,
            bass: song.bassSound,
            parts: parts,
            structure: song.structure,
            // Omit theme + visualizer + countIn on save when they're
            // defaults, so hand-authored songs that didn't set them
            // stay terse.
            theme: song.theme == .dark ? nil : song.theme.rawValue,
            visualizer: song.visualizer == .constellation ? nil : song.visualizer.rawValue,
            countIn: song.countIn > 0 ? song.countIn : nil
        )
    }

    private static func compile(part: PartJSON, name: String) throws -> Part {
        guard Generators.allPatternNames().contains(part.pattern) else {
            throw ContentError(
                "part '\(name)' references pattern '\(part.pattern)' which isn't defined in patterns.json"
            )
        }
        guard !part.chords.isEmpty else {
            throw ContentError("part '\(name)' chords cannot be empty")
        }
        let repeats = part.repeats ?? 1
        guard repeats >= 1 else {
            throw ContentError("part '\(name)' repeats must be >= 1")
        }
        let padLevel = part.pad ?? 0
        let bassLevel = part.bass ?? 0
        guard (0...3).contains(padLevel) else {
            throw ContentError("part '\(name)' pad level \(padLevel) out of range (0-3)")
        }
        guard (0...3).contains(bassLevel) else {
            throw ContentError("part '\(name)' bass level \(bassLevel) out of range (0-3)")
        }

        var parsed: [Chord] = []
        for symbol in part.chords {
            do {
                parsed.append(try ChordParser.parse(symbol))
            } catch let err as ChordParseError {
                throw ContentError("part '\(name)' chord '\(symbol)' — \(err.description)")
            }
        }

        let visuals = part.visuals?.items ?? []
        let visualMode: VisualCycleMode
        switch part.visualMode?.lowercased() {
        case nil, "", "bar":
            visualMode = .bar
        case "beat":
            visualMode = .beat
        case let other?:
            throw ContentError(
                "part '\(name)' visualMode '\(other)' — expected 'bar' or 'beat'"
            )
        }

        let visualizer = try parseVisualizer(part.visualizer, context: "part '\(name)'")

        let visualEffect = try PostEffectParser.parse(part.visualEffect, context: "part '\(name)'") ?? .none

        let videoClipVolume = part.videoClipVolume ?? 100
        guard (0...200).contains(videoClipVolume) else {
            throw ContentError("part '\(name)' videoClipVolume \(videoClipVolume) out of range (0-200)")
        }

        return Part(
            name: name,
            pattern: part.pattern,
            chords: parsed,
            repeats: repeats,
            padLevel: padLevel,
            bassLevel: bassLevel,
            lyrics: part.lyrics ?? "",
            visuals: visuals,
            visualMode: visualMode,
            visualizer: visualizer,
            visualEffect: visualEffect,
            videoClip: (part.videoClip?.isEmpty ?? true) ? nil : part.videoClip,
            videoClipVolume: videoClipVolume
        )
    }

    // Shared theme parser. Drives off `VisualTheme(rawValue:)` so adding
    // a new theme case automatically makes it parseable. Returns nil
    // for nil/empty so callers pick their own default. Throws on a
    // typed-but-unknown value so the HUD's issues block points the
    // performer at the offending file.
    package static func parseTheme(_ raw: String?, context: String) throws -> VisualTheme? {
        guard let raw = raw, !raw.isEmpty else { return nil }
        let normalized = raw.lowercased().trimmingCharacters(in: .whitespacesAndNewlines)
        guard !normalized.isEmpty else { return nil }
        if let theme = VisualTheme(rawValue: normalized) {
            return theme
        }
        let known = VisualTheme.allCases.map(\.rawValue).joined(separator: ", ")
        throw ContentError(
            "\(context) theme '\(raw)' — expected one of: \(known)"
        )
    }

    // Shared parser for both song-level and part-level visualizer names.
    // Empty/nil returns nil so callers can fall back to their own default.
    //
    // Drives off `VisualizerStyle(rawValue:)` rather than a hand-written
    // switch on case strings — adding a new case to VisualizerStyle now
    // automatically makes it parseable here, so the loader can't drift
    // out of sync with the enum the way it did when "oscilloscope" was
    // added in commit history. The error message also auto-builds from
    // `allCases`, so the "expected one of:" list stays accurate without
    // manual edits.
    private static func parseVisualizer(
        _ raw: String?,
        context: String
    ) throws -> VisualizerStyle? {
        guard let raw = raw, !raw.isEmpty else { return nil }
        let normalized = raw.lowercased()
        if let style = VisualizerStyle(rawValue: normalized) {
            return style
        }
        // Backward-compat aliases for the lyric styles, which used to
        // accept a no-hyphen form alongside the canonical hyphenated
        // raw value. Anything else falls through to a clear error.
        let aliases: [String: VisualizerStyle] = [
            "lyricsblock": .lyricsBlock,
            "lyricsline": .lyricsLine,
        ]
        if let style = aliases[normalized] {
            return style
        }
        let known = VisualizerStyle.allCases.map(\.rawValue).joined(separator: ", ")
        throw ContentError(
            "\(context) visualizer '\(raw)' — expected one of: \(known)"
        )
    }
}
