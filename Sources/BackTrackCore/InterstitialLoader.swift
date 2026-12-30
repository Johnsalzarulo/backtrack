import Foundation

// Discovers and validates interstitials under ~/BackTrack/Interstitials/.
// Mirrors SongLoader / CountdownLoader so the Coordinator can drive
// all three through the same plumbing — file watcher, issues list, etc.
package enum InterstitialLoader {
    package struct Result {
        package let interstitials: [Interstitial]
        package let issues: [String]
    }

    package static func defaultDirectory() -> URL {
        MacContentStore().rootURL.appendingPathComponent("Interstitials")
    }

    package static func loadAll() -> Result {
        loadAll(from: defaultDirectory())
    }

    package static func loadAll(from dir: URL) -> Result {
        let (items, issues) = JSONFolder.load(dir) { (raw: InterstitialJSON, url: URL) in
            try compile(raw, sourceURL: url)
        }
        return Result(interstitials: items, issues: issues)
    }

    private static func compile(_ raw: InterstitialJSON, sourceURL: URL) throws -> Interstitial {
        // Driven off InterstitialKind(rawValue:) so a new case in the
        // enum is automatically parseable — no second list to keep
        // in sync.
        let normalizedKind = raw.kind
            .lowercased()
            .trimmingCharacters(in: .whitespacesAndNewlines)
        guard let kind = InterstitialKind(rawValue: normalizedKind) else {
            let known = InterstitialKind.allCases.map(\.rawValue).joined(separator: ", ")
            throw ContentError(
                "kind '\(raw.kind)' — expected one of: \(known)"
            )
        }

        // Required content field per kind.
        switch kind {
        case .text:
            guard let txt = raw.text, !txt.isEmpty else {
                throw ContentError("text interstitial must have non-empty 'text'")
            }
        case .image:
            guard let img = raw.image, !img.isEmpty else {
                throw ContentError("image interstitial must have non-empty 'image'")
            }
        case .video:
            guard let vid = raw.video, !vid.isEmpty else {
                throw ContentError("video interstitial must have non-empty 'video'")
            }
        }

        let volume = raw.volume ?? 100
        guard (0...200).contains(volume) else {
            throw ContentError("volume \(volume) out of range (0-200)")
        }

        let theme = try SongLoader.parseTheme(raw.theme, context: "interstitial") ?? .dark

        // For video kind, duration is ignored — the clip's actual
        // length determines auto-advance. For text/image, an optional
        // duration auto-advances after that many seconds.
        let duration: TimeInterval?
        if kind == .video {
            duration = nil
        } else if let d = raw.duration, d > 0 {
            duration = TimeInterval(d)
        } else {
            duration = nil
        }

        return Interstitial(
            sourceURL: sourceURL,
            name: raw.name,
            kind: kind,
            text: raw.text,
            image: raw.image,
            video: raw.video,
            volume: volume,
            loop: raw.loop ?? false,
            duration: duration,
            notes: raw.notes ?? "",
            theme: theme
        )
    }
}
