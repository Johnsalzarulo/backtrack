import BackTrackCore
import Foundation

// Runs the "transmission" audience interactive: a scripted text-message
// exchange. Owns the timers and sounds that move `state.transmissionPhase`
// along; AudienceInteractiveView renders whatever phase is current.
// KeyboardHandler starts it, stops it, and forwards button presses.
final class TransmissionController {
    private let state: AppState
    private let audio: AudioEngineController
    private let advanceLineup: () -> Void

    init(state: AppState, audio: AudioEngineController, advanceLineup: @escaping () -> Void) {
        self.state = state
        self.audio = audio
        self.advanceLineup = advanceLineup
    }

    // Pending transition for the active "transmission" audience-
    // interactive (e.g. The Breakup). The transmission walks through
    // a sequence of phases — incoming → replyEcho → preIncomingBlank
    // → next incoming, or → deletedFlash → lineup advance. Each
    // transition fires from the previous one's work item; this field
    // holds the currently-pending one so we can cancel cleanly when
    // the lineup cursor moves.
    private var transmissionTimer: DispatchWorkItem?

    // Minimum time "YOU SENT: <reply>" stays on screen after an
    // audience press. Short replies hit this floor; longer replies
    // grow the echo phase to match the estimated TTS speaking
    // duration so Tom's voice isn't cut mid-sentence — see
    // `estimatedReplyEchoDuration(for:)`.
    private static let transmissionEchoSeconds: TimeInterval = 1.5

    // Estimated seconds-per-character for the male reply voice at
    // its current rate (0.9 × default). Tuned empirically against
    // the shipped scripts — short replies finish comfortably, long
    // replies have room to land before the phase advances. Bump if
    // a slower system voice gets cut, drop if pacing drags.
    private static let transmissionTtsPerChar: TimeInterval = 0.085

    // Pre-delay built into speakReply (matches AudioEngine's value)
    // — the speech doesn't actually start until this fraction of a
    // second after the press, so we add it to the echo duration.
    private static let transmissionReplyPreDelay: TimeInterval = 0.2

    // Echo-phase duration for a given reply text. Returns the max of
    // the floor and the estimated speech duration plus trailing
    // padding, so the audience sees the YOU SENT card stay up while
    // Tom is reading it.
    private static func estimatedReplyEchoDuration(for text: String) -> TimeInterval {
        let speaking = TimeInterval(text.count) * transmissionTtsPerChar
        let estimated = transmissionReplyPreDelay + speaking + 0.4  // 0.4s trailing buffer
        return max(transmissionEchoSeconds, estimated)
    }
    // How long the screen sits blank between the reply echo and the
    // next incoming — sells the "they're typing on the other end"
    // pause without dragging.
    private static let transmissionPreIncomingSeconds: TimeInterval = 0.7
    // How long "DELETED" flashes before the lineup auto-advances on
    // an "abort" path (e.g. DELETE on the opening gate).
    private static let transmissionDeletedFlashSeconds: TimeInterval = 0.8

    // Used to dispatch button presses on a transmission item without
    // the call-site needing to know the "1=green, 2=red" mapping.
    enum Button {
        case green, red
    }

    // If the new current item is a transmission audience-interactive,
    // initialize its phase to the first exchange so the audience sees
    // an INCOMING message the moment the cursor lands. No-op on every
    // other item kind (and on transmissions whose script is empty,
    // which the loader rejects anyway).
    func startIfNeeded() {
        guard let interactive = state.currentAudienceInteractive,
              case .transmission = interactive.kind,
              let script = interactive.transmission,
              let firstId = script.firstExchangeId else { return }
        enterTransmissionIncoming(exchangeId: firstId)
    }

    // Single entry point for putting the phase into .incoming. Sets
    // the start time and — if the new exchange has an autoAdvance
    // block — schedules the timer that fires after typing + hold.
    // Used by initial seeding, the post-blank transition, and the
    // gate-skip path. Never call `state.transmissionPhase = .incoming`
    // directly outside this function.
    private func enterTransmissionIncoming(exchangeId: String) {
        let now = Date()
        state.transmissionPhase = .incoming(exchangeId: exchangeId, startedAt: now)
        // Look up the exchange so we can both play the arrival sound
        // and schedule any auto-advance.
        guard let interactive = state.currentAudienceInteractive,
              let script = interactive.transmission,
              let exchange = script.exchange(id: exchangeId) else { return }
        // Arrival SFX — "doot doot" for incoming messages, the
        // death arpeggio for GAME OVER beats, nothing for OUTGOING
        // or gates. See TransmissionExchange.effectiveArrivalSound
        // for the default rules + per-exchange override.
        switch exchange.effectiveArrivalSound {
        case .doot:
            audio.playMessageReceivedDoot()
        case .death:
            audio.playTransmissionEndSound()
        case .none:
            break
        }
        // TTS reads the message body in parallel with the typing
        // animation — female voice for INCOMING, male for OUTGOING.
        // Gate / GAME OVER / custom-header exchanges skip TTS (the
        // SFX carries them dramatically; the words would just feel
        // redundant).
        if !exchange.incoming.isEmpty {
            switch exchange.header.uppercased() {
            case "INCOMING":
                audio.speakIncoming(exchange.incoming)
            case "OUTGOING":
                audio.speakOutgoing(exchange.incoming)
            default:
                break
            }
        }
        guard let auto = exchange.autoAdvance else { return }
        // Timer = typing duration + hold seconds. The audience never
        // sees the message snap to a still state before the hold —
        // typing finishes, the message holds, then we transition.
        let typingDuration = TimeInterval(exchange.incoming.count) * TransmissionPacing.charDuration
        let totalDelay = typingDuration + auto.holdSeconds
        transmissionTimer?.cancel()
        let work = DispatchWorkItem { [weak self] in
            self?.performTransmissionAutoAdvance(to: auto.next)
        }
        transmissionTimer = work
        DispatchQueue.main.asyncAfter(
            deadline: .now() + totalDelay,
            execute: work
        )
    }

    // Auto-advance is structurally similar to a normal press
    // transition but skips the reply echo (there's no reply to
    // echo) and uses a silent abort path (no DELETED flash —
    // auto-advancing to abort means the bit ended naturally, not
    // that anyone deleted anything).
    private func performTransmissionAutoAdvance(to next: TransmissionNext) {
        transmissionTimer?.cancel()
        transmissionTimer = nil
        // Silence any in-flight speech before the next phase begins,
        // so the previous message's voice doesn't trail into the
        // next exchange or out into the next setlist item.
        audio.stopSpeaking()
        switch next {
        case .abort:
            state.transmissionPhase = .idle
            advanceLineup()
        case .exchange(let nextId):
            advanceToNextIncoming(nextId: nextId)
        }
    }

    // Audience press during a transmission. Only the .incoming phase
    // is interactive — every other phase is mid-transition, playing
    // out on a timer, and presses during it are no-ops. Terminal
    // exchanges (no choices) also no-op so a tap on the final
    // "mommy issues" message doesn't accidentally do anything. And
    // presses during the typing reveal are also dropped — the
    // audience shouldn't be able to skip past a message they haven't
    // had a chance to read.
    func press(button: Button) {
        guard case .incoming(let exchangeId, let startedAt) = state.transmissionPhase,
              let interactive = state.currentAudienceInteractive,
              let script = interactive.transmission,
              let exchange = script.exchange(id: exchangeId) else { return }
        if exchange.isTerminal { return }
        // Lockout while the message is still typing in. Empty-body
        // exchanges (the opening gate) clear this immediately because
        // there's nothing to type.
        let elapsed = Date().timeIntervalSince(startedAt)
        let charsRevealed = Int(elapsed / TransmissionPacing.charDuration)
        if charsRevealed < exchange.incoming.count { return }
        let choice: TransmissionChoice?
        switch button {
        case .green: choice = exchange.green
        case .red:   choice = exchange.red
        }
        if let choice = choice {
            // Normal press path — play the doot, transition phases.
            audio.playMessageReceivedDoot()
            applyTransmissionChoice(choice, fromExchange: exchange)
        } else if exchange.bottomPrompt != nil {
            // "Begging" press — exchange has a bottom prompt but no
            // reply choices (e.g. "Mash 🔴 and 🟢 to beg" during the
            // pre-GAME-OVER beat). Play the doot for feedback so the
            // audience hears something happening, but don't advance.
            // The exchange's own autoAdvance timer ends the moment.
            audio.playMessageReceivedDoot()
        }
        // Other case: no choices and no bottomPrompt — silently drop
        // (true terminal sit-forever exchanges).
    }

    // Drives the multi-step transition that follows an audience press:
    //   - On "abort": brief DELETED flash → lineup advance.
    //   - On a real exchange target: "YOU SENT: <text>" echo (1.0 s)
    //     → blank (0.7 s) → next .incoming. Each step's work item is
    //     cancelled if the lineup cursor moves before it fires.
    //
    // The echo is suppressed when the press happens on an exchange
    // with no incoming body (the opening "NEW MESSAGE RECEIVED" gate)
    // — there's nothing semantically to "reply" to, so showing
    // "YOU SENT: READ" reads as a bug. Skip straight to the blank
    // beat → next incoming.
    private func applyTransmissionChoice(_ choice: TransmissionChoice, fromExchange: TransmissionExchange) {
        transmissionTimer?.cancel()
        // Audience interrupted the voice — silence the TTS so it
        // doesn't continue talking past the moment they've moved on.
        audio.stopSpeaking()
        switch choice.next {
        case .abort:
            // No reply echo for the DELETE path — semantically it's a
            // dismissal, not a sent message.
            state.transmissionPhase = .deletedFlash
            let advance = DispatchWorkItem { [weak self] in
                guard let self = self else { return }
                self.state.transmissionPhase = .idle
                self.transmissionTimer = nil
                self.advanceLineup()
            }
            transmissionTimer = advance
            DispatchQueue.main.asyncAfter(
                deadline: .now() + Self.transmissionDeletedFlashSeconds,
                execute: advance
            )
        case .exchange(let nextId):
            if fromExchange.incoming.isEmpty || choice.isSilent {
                // Two cases skip the reply echo:
                //   - Gate-style exchange (no body to reply to, e.g.
                //     the opening "NEW MESSAGE RECEIVED" + READ/DELETE).
                //   - Silent stage-direction choice ("(say nothing)")
                //     — the audience didn't actually send anything.
                advanceToNextIncoming(nextId: nextId)
            } else {
                // Normal exchange: echo → blank → next incoming.
                state.transmissionPhase = .replyEcho(text: choice.label, nextExchangeId: nextId)
                // Speak the reply in the male voice (the player's
                // voice). speakReply has a small preUtteranceDelay
                // so it doesn't get smeared by the press-time doot.
                audio.speakReply(choice.label)
                let toBlank = DispatchWorkItem { [weak self] in
                    self?.advanceToNextIncoming(nextId: nextId)
                }
                transmissionTimer = toBlank
                // Echo duration scales with reply length so Tom's
                // voice has time to finish reading even on the
                // long replies ("we have so much life ahead",
                // "i'm sorry you feel that way", etc.) without
                // dragging on the short ones.
                let echoDuration = Self.estimatedReplyEchoDuration(for: choice.label)
                DispatchQueue.main.asyncAfter(
                    deadline: .now() + echoDuration,
                    execute: toBlank
                )
            }
        }
    }

    // Pushes the phase from wherever-it-is into the
    // .preIncomingBlank → .incoming(nextId) sequence. Shared between
    // the normal echo path, the gate-skip path, the silent-choice
    // path, and post-autoAdvance transitions.
    private func advanceToNextIncoming(nextId: String) {
        state.transmissionPhase = .preIncomingBlank(nextExchangeId: nextId)
        let toIncoming = DispatchWorkItem { [weak self] in
            self?.enterTransmissionIncoming(exchangeId: nextId)
        }
        transmissionTimer = toIncoming
        DispatchQueue.main.asyncAfter(
            deadline: .now() + Self.transmissionPreIncomingSeconds,
            execute: toIncoming
        )
    }

    // Cancels any pending transmission transition and resets the
    // phase to idle. Called from selectLineupItem so a transmission
    // that was mid-bit gets fully torn down before the next item
    // starts. Also stops any in-flight TTS so the voice doesn't
    // keep reading after the cursor has moved on. Idempotent.
    func stop() {
        transmissionTimer?.cancel()
        transmissionTimer = nil
        state.transmissionPhase = .idle
        audio.stopSpeaking()
    }
}
