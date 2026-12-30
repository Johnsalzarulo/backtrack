import BackTrackCore
import AppKit

// NSEvent local-monitor key handler for the entire app. Every hotkey
// lives in `handle(_:)` as a flat switch — keeping them all in one
// place instead of scattered across views makes the keybinding surface
// easy to audit (and the HUD's keybinding readout in ContentView stays
// in sync by eye).
//
// Monitor is installed once after bootstrap and torn down in deinit.
// Key events that the handler consumes return nil from the monitor
// closure so AppKit doesn't propagate them to the focused control
// (e.g. so Space doesn't get interpreted as a button click).
final class KeyboardHandler {
    let state: AppState
    let clock: Clock
    let audio: AudioEngineController

    private var monitor: Any?

    private lazy var transmission = TransmissionController(state: state, audio: audio) { [weak self] in
        self?.nextLineupItem()
    }
    private lazy var lottery = LotteryController(state: state, audio: audio) { [weak self] in
        self?.nextLineupItem()
    }

    // Pending auto-advance for an interstitial that has a `duration`
    // set. Cancelled whenever the lineup cursor moves (so navigating
    // away early doesn't trigger an unrelated nav after the timer
    // fires). Video interstitials don't use this — they auto-advance
    // via the AVPlayer's didPlayToEndTime callback instead.
    private var interstitialAutoAdvance: DispatchWorkItem?

    // Pending revert for an audience-triggered song effect (the "1"
    // key during a song). Cancelled + rescheduled on each press so a
    // rapid double-tap cycles forward without ever timing out, and
    // cancelled on lineup-cursor moves so a drifting timer doesn't
    // clear an override on the *next* item.
    private var songEffectAutoRevert: DispatchWorkItem?

    // How long an audience-triggered effect stays on screen before
    // reverting to whatever the part's JSON specifies. Short enough
    // that the effect feels like a "moment", long enough that a slow
    // press-press-press still cycles each step visibly.
    private static let songEffectHoldSeconds: TimeInterval = 10

    // Pending auto-hide for the telemetry panel (the "2" key during a
    // song). Each tap toggles the panel; if turning ON we arm this
    // timer to hide it again after a few seconds in case the audience
    // forgets to tap a second time. Cancelled on a manual toggle-off
    // and on lineup moves.
    private var telemetryAutoHide: DispatchWorkItem?

    // How long the telemetry panel stays visible after a tap before
    // auto-hiding back to the song's normal visuals.
    private static let telemetryHoldSeconds: TimeInterval = 5

    init(state: AppState, clock: Clock, audio: AudioEngineController) {
        self.state = state
        self.clock = clock
        self.audio = audio
        // Bridge the closure VisualsView calls when an interstitial's
        // timer or video runs out. Captures self weakly so this
        // doesn't keep KeyboardHandler alive past app teardown.
        state.advanceLineupCursor = { [weak self] in
            self?.nextLineupItem()
        }
    }

    func install() {
        guard monitor == nil else { return }
        // KeyDown-only — every shortcut fires on press. The telemetry
        // panel used to listen for keyUp too (hold-to-show), but the
        // hardware audience buttons in the rig only signal on press,
        // so the model is now tap-to-toggle with a timer-driven
        // auto-hide. No keyUp interest, no focus-loss observer.
        monitor = NSEvent.addLocalMonitorForEvents(matching: .keyDown) { [weak self] event in
            guard let self = self else { return event }
            let handled = self.handle(event)
            // Audience hardware buttons ("1" / "2") are always consumed
            // even if no handler had work to do in the current context
            // (interstitial, idle, tweak mode). Propagating them lets
            // AppKit play the system alert beep on every audience press
            // during a video — wrong for a stage rig where the laptop
            // speakers are wired to FOH. Per-key handlers are still in
            // charge of *what* happens; the wrapper just makes sure
            // *nothing else* does.
            let chars = event.charactersIgnoringModifiers?.lowercased() ?? ""
            if chars == "1" || chars == "2" {
                return nil
            }
            return handled ? nil : event
        }
        // Seed any per-item state for whatever lineup item the cursor
        // happens to be on at app launch (typically index 0). Covers
        // the rare case where the very first item is a transmission
        // or lottery.
        transmission.startIfNeeded()
        lottery.startIfNeeded()
    }

    deinit {
        if let monitor = monitor { NSEvent.removeMonitor(monitor) }
    }

    private func handle(_ event: NSEvent) -> Bool {
        let chars = event.charactersIgnoringModifiers?.lowercased() ?? ""

        if event.modifierFlags.contains(.command) { return false }

        // OS key-repeat fires keyDown over and over while a physical
        // key is held. The audience button cluster shouldn't generate
        // these (it pulses on press), but stage rigs sometimes share
        // keyboards with operators — ignore repeats on "2" so a stuck
        // key can't toggle the panel on/off rapidly.
        if event.isARepeat && chars == "2" {
            return true
        }

        if state.tweakMode {
            return handleTweakMode(event: event, chars: chars)
        }

        // Belt-and-suspenders: tweak mode should already have routed
        // these via handleTweakMode above. The explicit guards here
        // are defense in depth — if anything ever causes the early
        // return at the top to be skipped, lineup nav still won't
        // fire while editing a song.
        switch event.keyCode {
        case 49: // Space
            toggleTransport()
            return true
        case 123: // Left — previous lineup item (stops playback)
            if state.tweakMode { return true }
            previousLineupItem()
            return true
        case 124: // Right — next lineup item
            if state.tweakMode { return true }
            nextLineupItem()
            return true
        case 125: // Down — previous part (only meaningful when current item is a song)
            if state.tweakMode { return true }
            if state.currentSong != nil { clock.previousPart() }
            return true
        case 126: // Up — next part (only meaningful when current item is a song)
            if state.tweakMode { return true }
            if state.currentSong != nil { clock.nextPart() }
            return true
        default:
            break
        }

        switch chars {
        case "l":
            state.loopCurrentPart.toggle()
            return true
        case "v":
            state.visualsOpen.toggle()
            return true
        case "f":
            toggleVisualsFullScreen()
            return true
        case "d":
            // Cycle the active setlist alphabetically. Stops any
            // in-flight transport, rebuilds the lineup against the
            // newly-active setlist, and resets the cursor to item 0.
            // No-op when fewer than 2 setlists exist.
            cycleSetlist()
            return true
        case "1":
            // Audience-facing green button. Behavior depends on what's
            // currently on stage:
            //   - song:                cycle a temporary post-effect
            //                          (auto-reverts after ~10s so
            //                          audience-triggered effects feel
            //                          like a moment, not a takeover)
            //   - countdown:           cycle the render style
            //                          indefinitely until the lineup
            //                          cursor moves
            //   - audience-interactive: kind-specific. start_button
            //                          advances the lineup to the
            //                          next item ("show is starting").
            //   - anything else:       no-op
            if state.currentSong != nil {
                // Suppress while a videoClip is taking over the visuals
                // window — the clip IS the song's intentional moment
                // (e.g. Core of the Onion's intro), so layering an
                // audience-triggered effect on top would step on the
                // joke. Same suppression while the telemetry panel is
                // up — that takeover owns the screen.
                if state.activeVideoClip != nil { return true }
                if state.telemetryVisible { return true }
                // Audience-drums mode: the part has handed the kick to
                // an audience member. Fire the sample directly instead
                // of cycling the post-effect.
                if state.effectiveVisualizer == .audienceDrums {
                    audio.trigger(NoteEvent(voice: .kick, velocity: 1.0))
                    return true
                }
                cycleSongEffect()
                return true
            }
            if state.currentCountdown != nil {
                cycleCountdownStyle()
                return true
            }
            if state.currentAudienceInteractive != nil {
                // The on-screen prompt asks the audience to press
                // green; the "1" key is wired to the green button on
                // this rig, so this is the "advance the show" path.
                // The naming of handleAudienceInteractive*Green/Red*
                // refers to the button color the audience sees, not
                // the underlying keycode.
                handleAudienceInteractiveGreen()
                return true
            }
            return false
        case "2":
            // Audience-facing red button. Behavior depends on what's
            // currently on stage:
            //   - song:                tap to toggle the telemetry
            //                          panel; if turning ON we arm a
            //                          5-second auto-hide so it
            //                          dismisses if no one taps again.
            //                          Suppressed during videoClips.
            //   - countdown:           tap to advance the rotating
            //                          message.
            //   - audience-interactive: kind-specific. start_button
            //                          flags this as the wrong button
            //                          (system beep + "WRONG BUTTON"
            //                          flash for ~1.5s)
            //   - anything else:       no-op.
            if state.currentSong != nil {
                if state.activeVideoClip != nil { return true }
                // Audience-drums mode: red button = snare. Fire the
                // sample directly instead of toggling telemetry.
                if state.effectiveVisualizer == .audienceDrums {
                    audio.trigger(NoteEvent(voice: .snare, velocity: 1.0))
                    return true
                }
                toggleTelemetry()
                return true
            }
            if state.currentCountdown != nil {
                advanceCountdownMessage()
                return true
            }
            if state.currentAudienceInteractive != nil {
                // "2" is wired to the red button on this rig — error
                // path for start_button. See note on the "1" branch
                // above: the handler names track audience-button
                // *colors*, not keycodes.
                handleAudienceInteractiveRed()
                return true
            }
            return false
        case "\\":
            toggleTweakMode()
            return true
        default:
            return false
        }
    }

    // Tweak mode key dispatch. Repurposes ←/→ and ↑/↓ from lineup /
    // part navigation to field cycling / cursor navigation. Space
    // and visuals controls (V, F, L) still pass through so the
    // performer can audition tweaks live. D (cycle setlist) and
    // lineup arrows are intentionally suppressed — exit tweak mode
    // first to navigate songs.
    private func handleTweakMode(event: NSEvent, chars: String) -> Bool {
        switch event.keyCode {
        case 49: // Space — still toggles transport for live preview
            toggleTransport()
            return true
        case 123: // Left — cycle focused field backwards
            cycleTweakField(forwards: false)
            return true
        case 124: // Right — cycle focused field forwards
            cycleTweakField(forwards: true)
            return true
        case 125: // Down — move cursor to next field
            moveTweakCursor(by: 1)
            return true
        case 126: // Up — move cursor to previous field
            moveTweakCursor(by: -1)
            return true
        default:
            break
        }
        switch chars {
        case "[":
            cycleTweakField(forwards: false)
            return true
        case "]":
            cycleTweakField(forwards: true)
            return true
        case "\\":
            toggleTweakMode()
            return true
        case "l":
            state.loopCurrentPart.toggle()
            return true
        case "v":
            state.visualsOpen.toggle()
            return true
        case "f":
            toggleVisualsFullScreen()
            return true
        default:
            return false
        }
    }

    // Tweak mode: structured field-list editor for the current song
    // (see ContentView's tweak column + AppState.tweakMode). Works
    // freely whether transport is playing or stopped — being able to
    // cycle values mid-playback and hear the result land is the core
    // workflow, so there's no entry guard.
    private func toggleTweakMode() {
        if state.tweakMode {
            state.tweakMode = false
            return
        }
        guard state.currentSong != nil else { return }
        state.tweakCursor = 0
        state.tweakMode = true
    }

    // MARK: - Tweak mode helpers

    private func moveTweakCursor(by delta: Int) {
        guard let song = state.currentSong else { return }
        let fields = TweakField.fields(for: song)
        guard !fields.isEmpty else { return }
        let n = fields.count
        // Clamp at both ends — wrapping the cursor would be disorienting
        // in a long field list (you'd suddenly jump from last to first).
        state.tweakCursor = max(0, min(n - 1, state.tweakCursor + delta))
    }

    private func cycleTweakField(forwards: Bool) {
        guard let song = state.currentSong else { return }
        let fields = TweakField.fields(for: song)
        guard !fields.isEmpty else { return }
        // Defensive: clamp the cursor in case an external JSON edit
        // shrunk the field count while we were on the last field.
        let cursor = max(0, min(fields.count - 1, state.tweakCursor))
        if cursor != state.tweakCursor { state.tweakCursor = cursor }
        let field = fields[cursor]
        let universe = TweakUniverse(
            kits: state.drumKitNames,
            padSounds: state.padSoundNames,
            bassSounds: state.bassSoundNames,
            visualsFiles: state.visualsLibrary,
            // Sorted so cycling order is stable + alphabetical
            // regardless of patterns.json's internal ordering.
            patternNames: Array(Generators.allPatternNames()).sorted(),
            videoClipsFiles: state.videoClipsLibrary
        )
        guard let updated = field.cycled(forwards: forwards, in: song, universe: universe) else { return }

        // Find the song in state.songs by source URL (a song's name
        // could in theory be ambiguous; the URL is unique).
        guard let idx = state.songs.firstIndex(where: { $0.sourceURL == song.sourceURL }) else { return }

        // Apply optimistically so the HUD reflects the change
        // immediately, then persist. Revert on save failure so the
        // disk and in-memory state stay in agreement.
        state.songs[idx] = updated
        // Rebuild the lineup right away so `state.currentSong`
        // (which reads via the lineup) returns the updated value
        // without waiting for the FileWatcher's ~1s poll cycle.
        state.rebuildLineup()
        // Swap the audio engine's loaded buffers for the field types
        // that affect playback right now (kit/pad/bass sounds). The
        // pad/bass complexity, visualizer, etc. don't need this —
        // they're read live from the song struct each tick.
        applyLiveAudioChange(field: field, song: updated)
        do {
            try SongLoader.save(updated)
            state.tweakLastSavedNote = "saved → \(field.label.lowercased()): \(field.displayValue(in: updated))"
            state.tweakLastSaved = Date()
        } catch {
            NSLog("BackTrack: tweak save failed for '\(updated.sourceURL.lastPathComponent)': \(error)")
            state.songs[idx] = song
            state.rebuildLineup()
            applyLiveAudioChange(field: field, song: song)
        }
    }

    // For sound-folder cycles (kit / padSound / bassSound), nudge
    // the audio engine to swap its loaded buffer immediately so the
    // performer hears the new sound on the very next trigger. Other
    // fields (levels, visuals, theme, etc.) don't need an explicit
    // notification — they're read off the song struct on each tick
    // (drums, pad, bass) or every render frame (visuals).
    //
    // Cycling a sound to nil ("(none)") doesn't unload the previously
    // loaded buffer; it just stops the engine from being told about a
    // new one. Matches Clock.start()'s "if let pad = song.padSound"
    // guard. The intended way to silence pad/bass is `padLevel: 0` /
    // `bassLevel: 0` per part.
    private func applyLiveAudioChange(field: TweakField, song: Song) {
        switch field {
        case .kit:
            audio.selectDrumKit(named: song.kit)
        case .padSound, .partPadLevel:
            // Raising a level can also assign the song's first pad sound.
            if let pad = song.padSound { audio.selectPadSound(named: pad) }
        case .bassSound, .partBassLevel:
            if let bass = song.bassSound { audio.selectBassSound(named: bass) }
        default:
            break
        }
    }

    // MARK: - Lineup dispatch

    // Space — routes to whichever transport the current item uses.
    private func toggleTransport() {
        switch state.currentLineupItem {
        case .song?:
            clock.toggleTransport()
        case .countdown?:
            toggleCountdown()
        case .interstitial?:
            // Interstitials show their content the moment the cursor
            // lands on them — there's nothing for Space to start.
            // (Video pause/resume could go here later if useful.)
            break
        case .audienceInteractive(let a)?:
            // Space mirrors the "advance the show" action for this
            // kind so the operator can also drive forward from the
            // keyboard. For start_button this is green (next item);
            // for transmission this is the operator escape — Space
            // bails out of the bit at any phase, which is what you
            // want if it stalls live.
            switch a.kind {
            case .startButton:
                nextLineupItem()
            case .transmission:
                nextLineupItem()
            case .lottery:
                // Space is the operator's "bail" — kill any in-flight
                // lottery timers and move on. selectLineupItem will
                // clear the phase + cancel scheduled ticks for us.
                nextLineupItem()
            }
        case nil:
            break
        }
    }

    // ←/→ — navigate the unified lineup.
    private func previousLineupItem() {
        selectLineupItem(at: state.currentLineupIndex - 1)
    }

    private func nextLineupItem() {
        selectLineupItem(at: state.currentLineupIndex + 1)
    }

    // Move the lineup cursor and tear down per-item state. Stops any
    // in-flight playback (regardless of item kind) and resets song-side
    // position fields. Wraps modulo at both ends. Also (re)schedules
    // any auto-advance the new item needs.
    private func selectLineupItem(at index: Int) {
        guard !state.lineup.isEmpty else { return }
        leaveCurrentItem()
        let n = state.lineup.count
        enterItem(at: ((index % n) + n) % n)
    }

    // Stop everything the current item has running: transport, pending
    // timers, audience overrides. Must run before anything that changes
    // which item is current, or a leftover timer fires on the next one.
    private func leaveCurrentItem() {
        if state.isPlaying { clock.stop() }
        stopCountdown()
        cancelInterstitialAutoAdvance()
        // Audience-button overrides ("1" / "2") are scoped to the
        // active item — moving the cursor wipes them so the next
        // item starts at its JSON-defined defaults.
        state.countdownStyleOverride = nil
        state.countdownMessageOffset = 0
        clearTelemetry()
        state.wrongButtonAt = .distantPast
        clearSongEffectOverride()
        transmission.stop()
        lottery.stop()
    }

    // Put the cursor on an item and start whatever it runs on arrival.
    private func enterItem(at index: Int) {
        state.currentLineupIndex = index
        state.currentPartIndex = 0
        state.currentBar = 0
        state.pendingPartIndex = nil

        scheduleInterstitialAutoAdvanceIfNeeded()
        transmission.startIfNeeded()
        lottery.startIfNeeded()
    }

    // Text/image interstitials with a `duration` field auto-advance
    // to the next lineup item after that many seconds. Video kind
    // doesn't use this path — its auto-advance fires off the
    // AVPlayer's didPlayToEndTime in VisualsView.
    private func scheduleInterstitialAutoAdvanceIfNeeded() {
        guard let inter = state.currentInterstitial,
              let duration = inter.duration else { return }
        let work = DispatchWorkItem { [weak self] in
            self?.nextLineupItem()
        }
        interstitialAutoAdvance = work
        DispatchQueue.main.asyncAfter(deadline: .now() + duration, execute: work)
    }

    private func cancelInterstitialAutoAdvance() {
        interstitialAutoAdvance?.cancel()
        interstitialAutoAdvance = nil
    }

    // D — cycle to the next setlist alphabetically. Rebuilds the
    // lineup against the new setlist's refs and resets the cursor to
    // item 0. No-op with 0 or 1 setlist files.
    private func cycleSetlist() {
        guard state.setlists.count > 1 else { return }
        leaveCurrentItem()

        let n = state.setlists.count
        state.currentSetlistIndex = (state.currentSetlistIndex + 1) % n
        state.rebuildLineup()
        enterItem(at: 0)
    }

    // MARK: - Countdown transport

    // Space cycles stopped → running → paused → running → ... so the
    // performer can pause if something pops up mid-countdown without
    // losing their place. Hitting an arrow key resets to .stopped via
    // selectLineupItem.
    private func toggleCountdown() {
        guard let countdown = state.currentCountdown else { return }
        switch state.countdownTransport {
        case .stopped:
            state.countdownTransport = .running(startedAt: Date(), accumulated: 0)
            startCountdownMotif(countdown)
        case .running(let startedAt, let accumulated):
            let elapsed = accumulated + Date().timeIntervalSince(startedAt)
            state.countdownTransport = .paused(elapsed: elapsed)
            clock.stopMotif()
        case .paused(let elapsed):
            state.countdownTransport = .running(startedAt: Date(), accumulated: elapsed)
            startCountdownMotif(countdown)
        }
    }

    // Kick off the countdown's looping musical bed, if it has one.
    // Silent countdowns (no motif) just run the visual timer as before.
    private func startCountdownMotif(_ countdown: Countdown) {
        guard let motif = countdown.motif else { return }
        clock.startMotif(motif)
    }

    private func stopCountdown() {
        state.countdownTransport = .stopped
        clock.stopMotif()
    }

    // "1" key — cycle the active countdown's style through
    // CountdownStyle.allCases. Sets an in-memory override on AppState
    // (the JSON `style` is left alone); the override gets cleared the
    // moment the lineup cursor moves so each countdown starts fresh.
    private func cycleCountdownStyle() {
        let current = state.effectiveCountdownStyle
        let cases = CountdownStyle.allCases
        guard let idx = cases.firstIndex(of: current) else {
            state.countdownStyleOverride = cases.first
            return
        }
        state.countdownStyleOverride = cases[(idx + 1) % cases.count]
    }

    // "2" key — bump the message-rotation offset by 1, which makes
    // CountdownView immediately render the next entry in the
    // countdown's `messages` array. No-op when there are no messages
    // (the offset would have nowhere to point).
    private func advanceCountdownMessage() {
        guard let countdown = state.currentCountdown,
              !countdown.messages.isEmpty else { return }
        state.countdownMessageOffset += 1
    }

    // "1" key during a song — cycle to the next post-effect from the
    // currently-effective one and arm a 10s revert. Skips .none so
    // every press shows something visibly different from the part's
    // resting state; .none would just return to "no effect" which the
    // auto-revert already handles for free. Each press cancels the
    // previous revert and arms a fresh one, so rapid presses cycle
    // through forever without ever timing out mid-cycle.
    private func cycleSongEffect() {
        let cycle: [PostEffect] = [.glitch, .tracking, .chroma]
        let current = state.effectiveVisualEffect
        let next: PostEffect
        if let idx = cycle.firstIndex(of: current) {
            next = cycle[(idx + 1) % cycle.count]
        } else {
            // Current is .none (or something not in the audience cycle)
            // — start from the first option.
            next = cycle.first ?? .glitch
        }
        state.songEffectOverride = next
        // Stamp the flash timestamp so VisualsView's overlay reads
        // "press confirmed" — this is the only visual feedback for an
        // audience press that happens to land on the same effect as
        // the part's JSON default (which would otherwise look like a
        // no-op even though the override is now active).
        state.audienceFlashTriggeredAt = Date()
        // Stamp the wall-clock deadline so the telemetry panel can
        // show a live "Xs remaining" countdown alongside the override.
        state.songEffectExpiresAt = Date().addingTimeInterval(Self.songEffectHoldSeconds)

        // Cancel-and-rearm the auto-revert. A pending work item from
        // the previous press would otherwise fire mid-cycle and snap
        // us back to JSON default before the audience saw the new
        // effect they just triggered.
        songEffectAutoRevert?.cancel()
        let work = DispatchWorkItem { [weak self] in
            self?.state.songEffectOverride = nil
            self?.state.songEffectExpiresAt = .distantPast
            self?.songEffectAutoRevert = nil
        }
        songEffectAutoRevert = work
        DispatchQueue.main.asyncAfter(
            deadline: .now() + Self.songEffectHoldSeconds,
            execute: work
        )
    }

    // Tear down any in-flight song-effect override. Used when the
    // lineup cursor moves; an unrelated work item firing on a new
    // song would briefly clear *its* JSON-default visualEffect, which
    // would look like a glitch on stage.
    private func clearSongEffectOverride() {
        songEffectAutoRevert?.cancel()
        songEffectAutoRevert = nil
        state.songEffectOverride = nil
        state.songEffectExpiresAt = .distantPast
    }

    // Tap-toggle for the telemetry panel during a song. First tap
    // shows the panel + arms an auto-hide work item; second tap
    // (within the auto-hide window) cancels and hides immediately.
    // Replaces the previous keyDown/keyUp hold-to-show model so the
    // press-only audience hardware can drive it.
    private func toggleTelemetry() {
        if state.telemetryVisible {
            // Already showing — tap again means dismiss now.
            clearTelemetry()
            return
        }
        state.telemetryVisible = true
        // Arm the auto-hide so the panel can't get stuck on screen
        // if no one taps a second time. The work item also nils
        // itself out so toggling again later starts from a clean
        // slate.
        telemetryAutoHide?.cancel()
        let work = DispatchWorkItem { [weak self] in
            self?.state.telemetryVisible = false
            self?.telemetryAutoHide = nil
        }
        telemetryAutoHide = work
        DispatchQueue.main.asyncAfter(
            deadline: .now() + Self.telemetryHoldSeconds,
            execute: work
        )
    }

    // Hide the telemetry panel and cancel any pending auto-hide.
    // Used by manual tap-to-dismiss and by lineup-cursor moves so a
    // pending timer doesn't fire on a different item.
    private func clearTelemetry() {
        telemetryAutoHide?.cancel()
        telemetryAutoHide = nil
        state.telemetryVisible = false
    }

    // MARK: - Audience interactive routing

    // Green button on an audience-interactive item. Behavior depends
    // on the kind — for start_button green = "advance the show". For
    // transmission, green is the left choice in the current exchange.
    private func handleAudienceInteractiveGreen() {
        guard let a = state.currentAudienceInteractive else { return }
        switch a.kind {
        case .startButton:
            // The show is starting — green advances the lineup to
            // whatever comes next. Same code path as the right-arrow
            // key, so the behavior is identical operator-side.
            nextLineupItem()
        case .transmission:
            transmission.press(button: .green)
        case .lottery:
            lottery.pressGreen()
        }
    }

    // Red button on an audience-interactive item. start_button treats
    // red as the wrong choice (error beep + overlay); transmission
    // treats red as the right choice in the current exchange.
    private func handleAudienceInteractiveRed() {
        guard let a = state.currentAudienceInteractive else { return }
        switch a.kind {
        case .startButton:
            // Routed through AudioEngineController so the beep comes
            // out the same output device the music goes to (FOH at a
            // live rig, not the laptop speakers — NSSound.beep would
            // do the wrong thing here).
            audio.playWrongButtonBeep()
            state.wrongButtonAt = Date()
        case .lottery:
            // The Lottery's button vocabulary is green-only by spec
            // ("Audience presses 🟢 to spin"). Red presses are silent
            // no-ops — neither a wrong-button error nor an advance.
            break
        case .transmission:
            transmission.press(button: .red)
        }
    }

    // Put the visuals window into (or out of) macOS native full-screen.
    // The title bar auto-hides in full-screen and the window covers the
    // entire display, which is the cleanest answer for projector use.
    // Open the window first if it was closed; the small delay lets
    // SwiftUI actually materialize the NSWindow before we look it up.
    private func toggleVisualsFullScreen() {
        let wasClosed = !state.visualsOpen
        if wasClosed { state.visualsOpen = true }
        let delay: TimeInterval = wasClosed ? 0.15 : 0
        DispatchQueue.main.asyncAfter(deadline: .now() + delay) {
            guard let window = VisualsWindow.find() else { return }
            // Belt-and-suspenders: SwiftUI's `Window` scene doesn't
            // always set the collectionBehavior + styleMask that
            // toggleFullScreen requires. WindowConfigurator inside
            // VisualsView sets these on appearance, but in case that
            // path missed (window already up before view materialized),
            // ensure they're set here too. Idempotent.
            window.collectionBehavior.insert(.fullScreenPrimary)
            window.styleMask.insert(.resizable)
            window.toggleFullScreen(nil)
        }
    }
}

// SwiftUI's `Window` scene on macOS doesn't reliably populate
// `NSWindow.identifier` from the scene id, so identifier-based
// lookup misses the window. The title is set verbatim from the
// `Window("BackTrack Visuals", ...)` initializer and is unique in
// our app, so match on that. Identifier kept as a fallback.
enum VisualsWindow {
    static let title = "BackTrack Visuals"

    static func find() -> NSWindow? {
        NSApp.windows.first { window in
            window.title == title
                || window.identifier?.rawValue == "visuals"
        }
    }
}
