# Audience interaction

What the red and green audience buttons do, and the schema for screens the audience drives directly.

[Back to the README](../README.md)

## Audience interaction

Two keys are intended to be triggered by audience members rather than
the performer: `1` (green button) and `2` (red button), wired to
physical buttons in front of the audience. Both are no-ops while a
`videoClip` is playing — the clip owns the screen and an
audience-triggered effect would step on a deliberate musical /
comedic moment. Most overrides also reset when the lineup cursor
moves to a new item.

> **Wiring note.** On this rig, the **green** physical button is
> wired to send key `1`, and the **red** physical button sends key
> `2`. The handlers are named after the *button color the audience
> sees*, so `handleAudienceInteractiveGreen` runs from key `1` —
> not key `2` — by design. Don't "fix" this without checking the
> hardware first.

### During a song

- **`1` — temporary post-effect.** Each press cycles to the next of
  `glitch` / `tracking` / `chroma` (skipping `none` so every press
  is visibly *something*). The override sits on top of the part's
  JSON `visualEffect` for ~10 seconds, then auto-reverts to whatever
  the JSON says — audience-triggered effects always feel like a
  "moment", not a takeover. Rapid presses cancel-and-rearm the timer
  so a tap-tap-tap walks through the cycle without timing out
  mid-walk. Each press also fires a half-second white flash over the
  entire visuals window (rendered above the post-effect layer so the
  flash itself isn't glitched) as unambiguous "your press
  registered" feedback.
- **`2` — telemetry toggle.** Each tap flips the visuals window
  between the song's normal output and a full-bleed 1:1 amber-on-
  black `TELEMETRY` panel that ignores the song's theme. The panel
  renders ~20 lines of live data: set / song / bar progress bars
  (three time scales), 4-dot beat indicator, current and next chord,
  kit + pattern, decaying level meters with firing dots for kick /
  snare / hh / pad / bass, and the active visualizer / theme / FX
  (with an "Xs remaining" countdown when an FX override is in
  flight). The panel auto-hides after 5 seconds, or a second tap
  dismisses it early. Tap-toggle (rather than press-hold) because
  the audience hardware buttons only signal on press. See
  [Telemetry panel](visuals.md#telemetry-panel-audience-toggle) in the Visuals
  window section for the full layout.

**Exception — audience-drumming mode.** Parts whose effective
`visualizer` is `audience-drums` reroute both keys: `1` fires the
`kick` sample, `2` fires the `snare` sample. The FX cycle and the
telemetry toggle are suppressed for those parts — the audience IS
the drummer, and stepping on that with a glitch effect or a
telemetry takeover would break the bit. See [Audience-drumming
mode](visuals.md#audience-drumming-mode).

### During a countdown

- **`1` — render-style cycle.** Cycles through `digital` / `pie` /
  `hourglass` indefinitely; the override persists until the lineup
  cursor moves.
- **`2` — message advance.** Bumps a manual offset on top of the
  time-based message index, so each tap immediately reveals the next
  entry in the countdown's `messages` array without waiting for the
  interval boundary.

### During an audience-interactive item

[Audience interactives](#audience-interactives) are the fourth
lineup-item kind, designed entirely around these two buttons. Each
audience-interactive `kind` defines its own per-button semantics,
documented in that section. For the currently shipped `start_button`
kind:

- **`1` — advance** (the green button on this rig). Moves to the
  next lineup item.
- **`2` — wrong choice** (the red button). Plays an 8-bit two-tone
  error beep through the audio engine and shows "WRONG BUTTON" in
  red for ~1.5 s.
- **`Space`** — mirrors the advance action (key `1`) so the operator
  can drive the show from the keyboard if the audience freezes up.

### Suppression rules

- Both keys are silently consumed when they have no work to do (on
  interstitials, when no item is current, in tweak mode, mid-
  videoClip). They never propagate to AppKit, so a press that does
  nothing also does nothing — no macOS alert beep on stage.
- Both are suppressed during a `videoClip` on a song.
- The `1` key during a song (effect cycle) is also suppressed while
  the telemetry panel is up — the takeover owns the screen.
- All overrides reset when `←` / `→` moves the lineup cursor — the
  telemetry panel hides, any pending auto-hide is cancelled, and the
  audience-effect override is cleared.
- OS key-repeat is ignored on `2` so a stuck key can't toggle the
  telemetry panel on/off rapidly.

## Audience interactives

The fourth lineup-item kind. Where Songs play backing tracks,
Countdowns run timers, and Interstitials show static content,
audience interactives are screens **the audience drives** — using the
red and green hardware buttons in front of them. Designed as a
"mini-app" framework: each kind owns its own screen and its own
per-button semantics over the same two-button vocabulary, so we can
keep adding new audience moments (votes, branches, reactions, etc.)
without inventing a new top-level lineup type each time.

Stored as JSON files under `~/BackTrack/AudienceInteractives/`,
referenced from setlists with `kind: "audience-interactive"`. Same
~1 s hot-reload behavior as the other inventories.

```
~/BackTrack/AudienceInteractives/start_show.json
```

### Schema

```json
{
  "name": "Start Show",
  "kind": "start_button"
}
```

| Field | Meaning |
|-------|---------|
| `name` | Display name in the HUD's audience-interactive list and the string setlists reference. |
| `kind` | Discriminator that picks the screen + behavior. Currently `"start_button"`, `"transmission"`, and `"lottery"`; future kinds add to this list. The loader is lenient on punctuation (`start_button` / `start-button` / `startbutton` all resolve to the same kind). |

### Kinds

#### `start_button`

A "PRESS 🟢 TO START THE SHOW" gate, intended to live right after
the pre-show countdown. The audience advances the show themselves,
so the run-of-show feels collaborative from the very first moment.

- 🟢 (`1`) — advances the lineup to the next item.
- 🔴 (`2`) — plays a synthesized 8-bit two-tone error beep
  (880 Hz → 440 Hz square wave, 240 ms total) routed through the
  master mixer (so it tracks the music's bed level and never
  dominates the room), and flashes "WRONG BUTTON" in red for
  ~1.5 s before returning to the prompt.
- `Space` — mirrors the green button so the operator can advance
  from the keyboard if the audience freezes up.
- The screen is full-bleed with the same monospace + theme-aware
  styling the countdown uses; the green dot and the red "WRONG
  BUTTON" tint are the only deviations.

#### `transmission`

A multi-step text-message exchange between an unnamed sender and
the audience. The screen shifts to a phosphor-green-on-black CRT
terminal aesthetic (independent of the song theme); messages
arrive one at a time, typing themselves in character-by-character;
the audience picks replies from two button labels at the bottom.
The flow plays out for ~2-5 minutes while the performer pretends
to tune their guitar.

The same `kind: "transmission"` framework hosts any number of
narrative scripts — different files, different stories, same
runtime. Currently shipped:

- `the_breakup.json` — mid-set, between *I Don't Want To Take
  Pills* and *Sleeping Cold*. Audience plays the side that's
  pursuing; the other party has clearly already left. Ends on
  a GAME OVER beat that auto-advances back into the setlist
  after the final beat holds.

**Per-exchange flow** (audience-driven exchange):

1. Brief blank pause (~700 ms — "they're typing on the other end").
2. `INCOMING` header (small, dim, top) appears.
3. The body types itself in at ~25 chars/sec. While typing, no
   reply prompts are visible and audience presses are ignored —
   the audience can't skip past a message they haven't seen.
4. Once typing finishes, two reply prompts appear stacked at the
   bottom: 🟢 above, 🔴 below.
5. Audience presses one. Screen briefly shows `YOU SENT: <reply>`
   (~1 s, suppressed for silent / gate / opening choices — see
   below), then back to step 1 with the next exchange.

**Three exchange flavors** the same schema supports:

- **Audience-driven** — has `green` and `red` choices. Audience
  must press to advance. The everyday case.
- **Self-driving (`autoAdvance`)** — declares an `autoAdvance`
  block instead of choices. The exchange types in, holds for
  `holdSeconds` after typing finishes, then auto-transitions to
  its `next`. Used for `OUTGOING` messages (you're sending,
  there's nothing to reply to) and for terminal beats that should
  end the bit on a clock rather than waiting on the operator.
  Mutually exclusive with `green`/`red` — the loader rejects an
  exchange that has both.
- **Terminal-by-operator** — has neither choices nor
  `autoAdvance`. The body sits on screen indefinitely until the
  operator advances with `→` / `Space`. Used by The Breakup's
  closing "mommy issues" beat, where the silence is the point.

**Special exchange shapes**

- **Gate** — `header: "NEW MESSAGE RECEIVED"`, empty `incoming`,
  one button's `next` is `"abort"`. Renders as a large centered
  header with the two choices stacked beneath. Pressing the abort
  side ends the bit before it starts (the audience refused the
  invitation — perfectly valid ending). Both currently shipped
  scripts open with one.
- **`OUTGOING` exchange** — set `header: "OUTGOING"` to flip the
  fiction. The body reads as a message *you* are sending in the
  conversation. Same phosphor monochrome (no separate styling),
  but the header word does the differentiation. Pairs naturally
  with `autoAdvance` since "you" are sending the message; there's
  nothing for the audience to reply to.
- **Silent choice** — wrap a reply label in parens, e.g.
  `"(say nothing)"`. The system detects parens-wrapped labels and
  suppresses the `YOU SENT: …` echo for them — semantically the
  audience didn't send anything, just declined to respond. Author
  doesn't need a schema flag; the parens are the signal.
- **GAME OVER beat** — set `header: "GAME OVER"` (or whatever
  closing label you want), wrap the dramatic copy in the `incoming`
  body, and add `arrivalSound: "death"` + `autoAdvance` with a
  longish hold + `next: "abort"`. The phosphor screen plays the
  pac-man-style descending arpeggio when the exchange begins, the
  body types in, the screen holds for the lineup-advance timer,
  then the bit ends. Used as The Breakup's closer — "YOUR
  RELATIONSHIP IS OVER / You cannot replay."

**Sound effects** — short synthesized 8-bit SFX, all routed
through the master mixer (so they track the music's bed level
instead of overpowering it):

| Sound | When it fires | Description |
|---|---|---|
| `doot` (arrival) | Default for gate exchanges (empty body) | Two ascending square-wave tones (A5 → E6, ~190 ms) — announces the opening message |
| `doot` (press) | Every audience button press during a transmission, including silent choices and DELETE | Same sound — interaction acknowledgment |
| `death` | Any exchange that declares `arrivalSound: "death"` | Seven-note descending arpeggio (G5 down to A3, ~600 ms) — pac-man closure |
| Wrong-button beep | Audience hits the abort side of a `start_button` audience-interactive | Two-tone descending square wave (A5 → A4) |

The press-time doot is the audience-interaction sound — it fires
on every valid press during a transmission (after the typing
lockout clears). It's distinct from the arrival doot, which only
plays on gate-style exchanges where there's no body / no TTS to
carry the audio.

The default arrival-sound rules are:

- Body empty (gate) → `doot` (the arrival chirp announces the
  opening message)
- Anything with a non-empty body (INCOMING, OUTGOING, GAME OVER,
  custom) → silence by default. The TTS reading the body is the
  audio signal; an arrival chirp would step on its first words.
  Override with `arrivalSound` if you want a specific sound — e.g.
  GAME OVER beats set `"death"`.

Override per-exchange with the optional `arrivalSound` field
(`"doot"` / `"death"` / `"none"`).

**Text-to-speech** — transmission bodies and reply echoes are
spoken aloud through `AVSpeechSynthesizer`:

| When | Voice | What it speaks |
|---|---|---|
| INCOMING exchange arrives | Female | The body (in parallel with the typing animation) |
| OUTGOING exchange arrives | Male | The body (in parallel with the typing animation) |
| Audience press lands on a non-silent reply | Male | The reply label — the `YOU SENT: <text>` echo, voiced as "you" speaking |
| Silent choices (parens-wrapped), DELETE, gate, GAME OVER, custom headers | none | — |

Voice resolution is two-stage. First try a curated list of known
Apple voice identifiers — Ava / Allison / Susan are prioritized
for the female slot specifically to avoid Samantha (the Siri
voice, too recognizable in a narrative context). Male slot
prioritizes Aaron / Tom / Alex / Fred. If none of the preferred
identifiers resolve, enumerate `AVSpeechSynthesisVoice.speechVoices()`
and pick the first installed voice matching the desired gender +
en-US. Last resort: the language-default voice. If even that
fails the TTS path silently no-ops rather than substituting the
wrong character voice.

Apple's premium / enhanced voices (Ava, enhanced Allison, etc.)
require a download via **System Settings → Accessibility →
Spoken Content → System Voice → Manage Voices**. If only the
default voices are installed the lookup falls through to whatever
female voice is present, which on most modern macOS installs is
Samantha — install Ava if you want Samantha avoided.

For the reply echo specifically, the male voice gets a 200 ms
`preUtteranceDelay` so the press-time doot finishes before
speech starts — otherwise the doot smears the first syllable.

**Voice volume balance.** The female voice is attenuated to 0.7
(vs. the male voice's 1.0) because Apple's female voices ride
hotter than the male voices at the same `utterance.volume`. Tune
via `speakIncoming` in `AudioEngine.swift` if the balance reads
different live.

**Echo duration scales with reply length.** The `YOU SENT: <reply>`
phase used to be a fixed 1.0 s; it's now `max(1.5 s, estimated
TTS speaking time + 0.6 s padding)` so short replies hit the
floor and long replies stay on screen until Tom finishes reading
them. Three constants in `KeyboardHandler.swift` govern this:
`transmissionEchoSeconds` (the floor),
`transmissionTtsPerChar` (estimated seconds-per-character at the
current speech rate), and the trailing buffer hard-coded as 0.4 s.

Speech is interrupted (`stopSpeaking(at: .immediate)`) on three
events:

- Audience press — they've moved past the message, voice goes
  with them
- Auto-advance fires — the next exchange's voice is about to
  start
- Lineup cursor moves — the bit is over

TTS routes through the system default audio output (not the
master mixer), so on a typical stage rig it travels the same
FOH path as the music — but the bed-level attenuation doesn't
apply. Tune via system volume or `AVSpeechUtterance.volume`.

**Schema**

```json
{
  "name": "Moving On",
  "kind": "transmission",
  "exchanges": [
    {
      "id": "open",
      "header": "NEW MESSAGE RECEIVED",
      "green": { "label": "READ", "next": "e1" },
      "red":   { "label": "DELETE", "next": "abort" }
    },
    {
      "id": "e1",
      "incoming": "how could you move on\nso fast",
      "green": { "label": "i had to", "next": "e2" },
      "red":   { "label": "(say nothing)", "next": "e2" }
    },
    {
      "id": "e3",
      "header": "OUTGOING",
      "incoming": "i'm finally finding happiness\n\ni hope you can too",
      "autoAdvance": { "holdSeconds": 7, "next": "e4" }
    },
    {
      "id": "e5",
      "incoming": "how can you do this to me",
      "autoAdvance": { "holdSeconds": 9, "next": "abort" }
    },
    {
      "id": "gameover",
      "header": "GAME OVER",
      "incoming": "YOUR RELATIONSHIP IS OVER\n\nYou cannot replay",
      "arrivalSound": "death",
      "autoAdvance": { "holdSeconds": 9, "next": "abort" }
    }
  ]
}
```

| Field | Meaning |
|-------|---------|
| `id` | Required. Unique within the script, ignoring case. Referenced by other exchanges' `next` fields. |
| `header` | Optional. Small dim text above the message body — `"INCOMING"` (default), `"OUTGOING"`, `"NEW MESSAGE RECEIVED"`. On gate-style exchanges (empty `incoming`) the header is rendered as a large centerpiece instead of a top label. |
| `incoming` | Optional. Body text. `\n` line breaks render as visible breaks; blank lines between thought-fragments stay visible. Default empty (signals a gate). |
| `green` / `red` | Optional. Reply choices on each button. Both must be present together, **or both absent**. Mutually exclusive with `autoAdvance`. Each has `label` (the visible reply text — wrap in parens for silent stage-direction style) and `next`. |
| `autoAdvance` | Optional. `{ "holdSeconds": <number>, "next": <id-or-abort> }`. After typing finishes, the body holds for `holdSeconds`, then transitions to `next`. No audience interaction. Mutually exclusive with `green`/`red`. |
| `arrivalSound` | Optional. `"doot"` / `"death"` / `"none"`. Overrides the default arrival SFX for this exchange. Default: `doot` when `incoming` is empty (a gate), otherwise `none`. |
| `bottomPrompt` | Optional. Small text at the bottom of the exchange — renders where reply choices normally sit. Useful for non-interactive exchanges that still want audience presses to do something visible (the press fires the doot for feedback but doesn't advance — perfect for "Mash 🔴 and 🟢 to beg" hold beats). `🔴` / `🟢` emoji in the string automatically render as colored ⬤ dots. |
| `next` | Either an exchange `id` (continues the script) or the literal `"abort"` (ends the bit). On a choice's `next: "abort"` the screen briefly shows `DELETED` before the lineup advances; on an `autoAdvance.next: "abort"` the lineup advances silently (the bit is ending on its own clock, not being deleted). |

**Pacing constants** (in `Sources/BackTrackCore/AudienceInteractive.swift`):

- `TransmissionPacing.charDuration` — typing reveal speed,
  default 0.04 s per character.
- `TransmissionController.transmissionEchoSeconds` — `YOU SENT: …`
  minimum duration, default 1.5 s.
- `TransmissionController.transmissionPreIncomingSeconds` — blank
  between echo and next incoming, default 0.7 s.
- `TransmissionController.transmissionDeletedFlashSeconds` — DELETED
  flash on a manual abort press, default 0.8 s.

**Operator escape hatch**: `←` / `→` / `Space` all advance the
lineup mid-transmission, regardless of phase. Useful if it stalls
live or the audience freezes up.

**Self-care**: there's no runtime "skip tonight" toggle — if a
transmission doesn't fit a particular show, just remove it from
that night's setlist. The pieces are opt-in per show.

#### `lottery`

An 8-bit "spin the prize wheel" game. The audience presses green
to spin; the wheel ratchets through several full rotations on an
accel-sustain-decel profile, lands on one slice picked uniformly
at random, plays a triumphant chiptune fanfare, and reveals the
"won" prize in big screen-filling text. The comedy is the form /
content collision — game-show language wrapping a piece of modern
psychological baggage.

Currently shipped:

- `the_lottery.json` — nine slices of attachment-style / mental-
  health labels (SOCIAL ANXIETY, IMPOSTER SYNDROME, AVOIDANT
  ATTACHMENT, …). Pick your fighter.

**Phase flow:**

1. `setup` — "CONGRATULATIONS! YOU HAVE A CHANCE TO SPIN THE WHEEL"
   centerpiece + ascending C-major chime. Auto-advances to `wheel`
   after `setupHoldSeconds`, or earlier on a green press.
2. `wheel` — wheel of colored, unlabeled slices (the prize stays a
   surprise until the reveal) plus a "🟢 PRESS TO SPIN" prompt. Holds indefinitely until the
   audience presses green.
3. `spinning` — wheel rotates per the accel-sustain-decel profile
   (default 1 s + 2 s + 4 s = 7 s total). Each slice crossing under
   the top indicator fires a tick SFX, so the click rate naturally
   tracks the velocity curve (slow → blur → slow). No interruption.
4. `resultPending` — wheel at rest on the landed slice, slice
   pulsing/highlighted for a beat; lower-pitched final "clunk" tick
   plays as it settles.
5. `revealIntro` — text-only "CONGRATULATIONS! / YOU HAVE WON…";
   ~2 s triumphant fanfare plays underneath.
6. `prizeDisplay` — the prize fills the screen in big yellow text,
   held for `prizeDisplaySeconds`; short ascending "ta-da!" jingle
   plays as it drops in. Do not rush this phase — the audience
   needs time to read it, recognize it, sit with it.
7. `fading` — black overlay fades in over the prize, then the
   lineup advances.

**Button vocabulary:**

- 🟢 (`1`) — skips the setup hold (`setup` → `wheel`) and starts
  the spin from `wheel`. Ignored once `spinning` begins; the rest
  of the sequence is timer-driven.
- 🔴 (`2`) — no-op. The Lottery is green-only by spec — the
  audience can't bail mid-spin.
- `Space` / `←` / `→` — operator escape hatch. Mid-lottery
  advances cancel every pending lottery timer cleanly and move
  the lineup on.

**Spin profile** (math in `LotteryPacing.spinAngle` in
`Sources/BackTrackCore/AudienceInteractive.swift`):

The wheel uses a piecewise angular-velocity profile so it reads
as "starts slow, blurs out, decelerates with audible slowing
ticks" rather than a single ease curve:

- **accel** — `ω(t) = ω_max · t / Ta` (linear ramp from rest)
- **sustain** — `ω(t) = ω_max` (full-speed blur)
- **decel** — `ω(t) = ω_max · (1 − (t − Td0)/Td)²` (quadratic falloff to rest)

`ω_max` is solved analytically so the integrated rotation over
the full spin equals exactly `spinFullRotations × 2π + landing ×
2π/slices` — i.e. the wheel comes to rest with the chosen slice
centered under the top indicator, every time, independent of
slice count. The handler pre-schedules each slice-boundary tick
SFX at spin-start by sampling this curve, so the click rate stays
locked to the visual rotation through the whole accel / blur /
decel arc.

**Sound effects** — all synthesized chiptune buffers, generated
once at engine startup, routed through the master mixer (same bed
treatment as the music):

| Sound | When it fires | Description |
|---|---|---|
| Setup chime | `setup` begins | Short ascending C-major arpeggio (C5 → E5 → G5 → C6, ~0.7 s) |
| Tick | Every slice crossing during accel + sustain + decel | 25 ms 880 Hz square click; rate matches the wheel's velocity curve |
| Final tick | Wheel settles on the landed slice | Slightly lower / longer click (440 Hz, 70 ms) — satisfying "clunk" |
| Reveal fanfare | `revealIntro` begins | ~2 s ascending triumphant arpeggio + held high notes |
| Prize jingle | `prizeDisplay` begins | Short ascending "ta-da!" (~0.5 s) — clean punctuation as the prize drops in |

Amplitudes are tuned roughly half of the original prototype
values (~-6 dB) so the square waves don't overpower the room —
chip SFX contain a lot of odd-harmonic energy and read
perceptually louder than equivalent-peak transient samples. Tune
amplitudes per buffer in `setupGraph()` in `AudioEngine.swift`.

**Schema**

```json
{
  "name": "The Lottery",
  "kind": "lottery",
  "prizes": [
    "SOCIAL ANXIETY",
    "EXISTENTIAL DREAD",
    "IMPOSTER SYNDROME",
    "MILD DEPRESSION",
    "HYPERVIGILANCE",
    "DADDY ISSUES",
    "CODEPENDENCY",
    "TRUST ISSUES",
    "AVOIDANT ATTACHMENT"
  ]
}
```

| Field | Meaning |
|-------|---------|
| `prizes` | Required. Ordered array of slice labels — each entry one wheel slice, equal weight at the RNG. The loader requires at least 2 (rejects an empty or single-slice array). No hard upper limit, though more than ~12 starts to crowd the wheel visually; keep labels short (1–3 words) so the reveal fills the screen in big text. |

**Pacing constants** (in `LotteryPacing` in
`Sources/BackTrackCore/AudienceInteractive.swift`):

- `setupHoldSeconds` — setup-screen auto-advance, default `5`.
- `spinAccelDuration` / `spinSustainDuration` / `spinDecelDuration` —
  spin profile pieces, default `1` / `2` / `4` s.
- `spinFullRotations` — full revolutions before landing, default
  `6`. Combined with the durations, sets peak angular velocity
  (and therefore peak tick rate at full blur).
- `resultPendingSeconds` — wheel-at-rest pulse beat, default `0.5`.
- `revealIntroSeconds` — text-only "you have won…" beat, default `1.5`.
- `prizeDisplaySeconds` — prize on screen, default `6`. Do not
  rush this.
- `fadingSeconds` — fade-to-black before lineup advance, default `1.5`.

### Adding a new kind

The point of having a separate top-level lineup type for this is
that a new audience moment is a localized change. To add one:

1. Add a case to `AudienceInteractiveKind` (`Sources/BackTrackCore/AudienceInteractive.swift`).
2. Add a render branch in `AudienceInteractiveView.body` for the
   on-screen content (some kinds will have multiple phases — see
   `transmissionView` for an example).
3. Add cases in `KeyboardHandler.handleAudienceInteractiveGreen`
   and `handleAudienceInteractiveRed` for the per-button behavior.
4. Optional: extend `KeyboardHandler.toggleTransport`'s
   `.audienceInteractive` branch if `Space` should mirror a
   different button than green for that kind.
5. Any per-kind fields go on `AudienceInteractiveJSON` (the raw
   schema) and `AudienceInteractive` (the compiled struct), and
   the loader's `compile` switch should produce them.
6. For multi-step kinds: add a phase enum + `@Published`
   field on `AppState`, and reset it in
   `KeyboardHandler.selectLineupItem`'s teardown block.

The `AudienceInteractiveKind(rawValue:)` parser auto-picks up new
cases — no separate switch list to keep in sync.
