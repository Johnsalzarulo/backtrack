import BackTrackCore
import Foundation

// Touch-transport actions for the iPad. The Mac's equivalent lives in
// KeyboardHandler: it also has timers and audience state to tear down, and
// its arrows wrap around the lineup where these stop at the ends.
final class ShowController {
    let state: AppState
    let clock: Clock

    init(state: AppState, clock: Clock) {
        self.state = state
        self.clock = clock
    }

    func toggleTransport() {
        clock.toggleTransport()
    }

    func nextLineupItem() { selectLineupItem(at: state.currentLineupIndex + 1) }
    func previousLineupItem() { selectLineupItem(at: state.currentLineupIndex - 1) }
    func nextPart() { clock.nextPart() }
    func previousPart() { clock.previousPart() }
    func toggleLoop() { state.loopCurrentPart.toggle() }

    func cycleSetlist() {
        guard !state.setlists.isEmpty else { return }
        let nextIndex = (state.currentSetlistIndex + 1) % (state.setlists.count + 1)
        state.currentSetlistIndex = nextIndex == state.setlists.count ? -1 : nextIndex
        state.currentLineupIndex = 0
        state.currentPartIndex = 0
        state.rebuildLineup()
    }

    func advanceAfterSongEnd() {
        if let next = LineupBuilder.nextSongLineupIndex(in: state.lineup, after: state.currentLineupIndex) {
            selectLineupItem(at: next)
        } else {
            clock.stop()
        }
    }

    private func selectLineupItem(at index: Int) {
        guard !state.lineup.isEmpty else { return }
        let clamped = max(0, min(index, state.lineup.count - 1))
        clock.stop()
        state.currentLineupIndex = clamped
        state.currentPartIndex = 0
        state.currentBar = 0
        state.currentBeat = 0
        state.loopCurrentPart = false
    }
}
