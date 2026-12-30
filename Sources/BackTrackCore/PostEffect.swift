import Foundation

// Post-processing visual effect applied on top of the entire visuals
// window — runs above the synth visualizer, GIFs, lyric typography,
// AND the countdown view, so a single setting styles "what the
// audience sees" regardless of which deck is active.
//
// Song parts and countdowns both carry an optional `visualEffect` field.
// `.none` is the no-op. Tweak mode cycles in declaration order. The
// implementations live in PostEffectsView.swift.
package enum PostEffect: String, CaseIterable {
    case none
    case glitch
    case tracking
    case chroma
}

// Shared parser used by both SongLoader and CountdownLoader. Returns
// nil for a missing/empty value so the loader can decide what default
// to apply. Throws with the field name in the error message so the
// HUD's issues block points at the right place.
//
// Drives off `PostEffect(rawValue:)` so adding a new effect case
// automatically makes it parseable — no hand-maintained case list to
// drift out of sync with the enum.
package enum PostEffectParser {
    package static func parse(_ raw: String?, context: String) throws -> PostEffect? {
        guard let raw = raw, !raw.isEmpty else { return nil }
        let normalized = raw.lowercased()
        if let effect = PostEffect(rawValue: normalized) {
            return effect
        }
        let known = PostEffect.allCases.map(\.rawValue).joined(separator: ", ")
        throw ContentError(
            "\(context) visualEffect '\(raw)' — expected one of: \(known)"
        )
    }
}
