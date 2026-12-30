# BackTrack

A song-based backing-track player for solo live performance, built in
Swift for macOS with a companion iPad app. Songs are JSON files that
define parts, chords, drum patterns, and lyrics; BackTrack plays them
with sample-based drums, pitch-shifted pads, and bass, and drives a
second window of visuals for the audience.

![Mac HUD during a song: chord, beat, lyrics, next part, and a live preview of the visuals window](docs/screenshots/mac-hud.png)

- **Mac** is the full show: a keyboard-driven HUD for the performer,
  a visuals window for the projector, plus countdowns, interstitials,
  and audience interactives.
- **iPad** is a read-only performer app: backing tracks, lyrics,
  chords, and setlist navigation by touch, using the same song and
  setlist JSON.
- **The audience plays too.** Keys `1` and `2` are wired to physical
  green and red buttons in front of the crowd. See
  [Audience interaction](#audience-interaction).

## Quick start

Needs a Mac on macOS 13+ with Swift 5.9+.

```bash
git clone https://github.com/Johnsalzarulo/backtrack.git
cd backtrack
mkdir -p ~/BackTrack && cp -Rn examples/BackTrack/ ~/BackTrack/
swift run BackTrack
```

The app reads everything from `~/BackTrack/`. The copy step installs a
small demo show (two songs, a countdown, audience interactives, and
synthesized samples) and never overwrites files you already have.
Skip it and the app opens with nothing to play.

Then: `Space` starts and stops, `↑` / `↓` change part, `←` / `→` move
through the setlist, `1` / `2` are the audience buttons, `F` makes the
visuals window full-screen. Full list in [Keybindings](#keybindings).

## Screenshots

All of these are the demo show from [`examples/`](examples/BackTrack).

| | |
|---|---|
| ![White dots on black, one per instrument voice](docs/screenshots/visuals-constellation.png)<br>**Synth visuals**: shapes pop on each drum, bass, and pad hit | ![Chorus lyrics filling the screen](docs/screenshots/visuals-lyrics.png)<br>**Lyrics visuals**: the current part, full-screen |
| ![Two lanes of falling kick and snare notes](docs/screenshots/visuals-audience-drums.png)<br>**Audience drums**: the crowd plays kick and snare | ![Amber monospaced panel of live playback data](docs/screenshots/visuals-telemetry.png)<br>**Telemetry**: toggled by the red button |
| ![Pre-show countdown timer with a rotating message](docs/screenshots/visuals-countdown.png)<br>**Countdown**: pre-show timer with a looping motif | ![Colored prize wheel with a press-to-spin prompt](docs/screenshots/visuals-prize-wheel.png)<br>**Prize wheel**: an audience interactive |
| ![Tweak mode listing editable song fields in red](docs/screenshots/mac-tweak-mode.png)<br>**Tweak mode**: adjust a song live, saved to its JSON | ![iPad app showing chord, lyrics, and transport buttons](docs/screenshots/ipad-perform.png)<br>**iPad**: the touch performer view |

## Where to find things

| Looking for | Go to |
|---|---|
| Writing songs | [Songs](#songs), [Drum patterns](#drum-patterns-patternsjson), [Samples](#samples) |
| Building a show | [Setlists](#setlists), [Countdowns](#countdowns), [Interstitials](#interstitials), [Audience interactives](#audience-interactives) |
| Performing | [Keybindings](#keybindings), [HUD](#hud), [Tweak mode](#tweak-mode), [Visuals window](#visuals-window) |
| iPad setup | [iPad run instructions](#ipad-performer), [TestFlight guide](docs/ipad-testflight.md) |
| Working on the code | [AGENTS.md](AGENTS.md), [Files](#files) |

## Requirements

### Mac

- macOS 13+
- Swift 5.9+ (Xcode or Command Line Tools)
- Headphones / routed monitor (no live-input processing; output is the
  backing track)

### iPad (performer app)

- iPadOS 16+
- Xcode 15+ and an Apple Developer account (simulator, USB deploy, or TestFlight)
- Same `~/BackTrack/` content as Mac — `Songs/`, `Setlists/`, `Samples/` only

## Project layout

```
├── Package.swift              # SwiftPM: BackTrackCore, BackTrackMac, BackTrackPadKit, tests
├── BackTrack.xcodeproj        # iPad app target (signing, simulator, TestFlight)
├── BackTrackPad/              # iPad app entry + Info.plist
├── Sources/
│   ├── BackTrackCore/         # Shared models, audio engine, loaders, show logic
│   ├── BackTrackMac/          # Mac app shell, HUD, visuals, keyboard input
│   └── BackTrackPadKit/       # iPad perform UI + library import
├── Tests/BackTrackTests/      # Golden-path unit tests
├── examples/BackTrack/        # Demo show: copy to ~/BackTrack
├── scripts/                   # Tests, iPad simulator, demo sample generator
├── docs/                      # iPad deploy guide, screenshots
└── AGENTS.md                  # Orientation for coding agents and contributors
```

Mac runs via SwiftPM. iPad runs via the Xcode project (or `./scripts/run-ipad-simulator.sh`).

## Samples

Each instrument's sounds live in a named subdirectory under
`~/BackTrack/Samples/`:

```
~/BackTrack/Samples/
├── drums/
│   ├── default/{kick,snare,hh}.{wav|aif|aiff|mp3}
│   ├── 808/{kick,snare,hh}.wav
│   └── vintage/...
├── pads/
│   ├── strings/pad_C.wav       (pitch class in the filename)
│   ├── soft/pad_A.aif
│   └── hard/pad_E.wav
├── bass/
│   ├── 80s/bass_E.wav
│   ├── soft/bass_C.aif
│   └── hard/bass_A.wav
└── patterns.json               (drum pattern definitions, optional)
```

- **Drum kit** = folder under `drums/` with `kick`, `snare`, `hh`.
- **Pad / bass sound** = folder under `pads/` or `bass/` containing one
  pitched sample named `pad_<NOTE>.<ext>` / `bass_<NOTE>.<ext>`. The note
  letter (with optional sharp/flat) is parsed from the filename; any
  octave digit is tolerated but ignored — pitch-shifting is relative to
  the pitch class you recorded at.
- Files load into a canonical 44.1kHz/stereo format at load time, so
  switching sounds/kits is a zero-glitch buffer swap.

Songs reference kit/sound folder names by string.

## Songs

Each song is a JSON file under `~/BackTrack/Songs/`. At launch, BackTrack
scans the directory; any malformed songs surface in the HUD's
`SONG ISSUES` block with a pointer to the line of trouble.

### Schema

```json
{
  "name": "Song Title",
  "key": "D major",
  "bpm": 90,
  "kit": "Vinyl",
  "pad": "soft",
  "bass": "soft",
  "parts": {
    "verse": {
      "pattern": "Rock basic",
      "chords": ["Bm", "G", "D", "D"],
      "repeats": 2,
      "pad": 2,
      "bass": 1,
      "lyrics": "line one\nline two",
      "visuals": "chaplinstill.gif"
    },
    "chorus": {
      "pattern": "Chorus lift",
      "chords": ["Bm", "G", "D", "D"],
      "repeats": 2,
      "pad": 3,
      "bass": 2,
      "lyrics": "chorus line",
      "visuals": ["hands.gif", "bigbird.gif", "napoleon.gif"],
      "visualMode": "beat"
    }
  },
  "structure": ["intro", "verse", "chorus", "verse", "chorus", "outro"],
  "theme": "dark",
  "visualizer": "constellation"
}
```

| Field | Where | Meaning |
|-------|-------|---------|
| `name`, `key`, `bpm` | song | Display + tempo. `key` is informational. |
| `kit` | song | Drum kit folder name under `drums/`. |
| `pad`, `bass` | song | Pad/bass *sound* folder name. Required only if any part uses them. |
| `parts` | song | Dictionary of part definitions, referenced by name. |
| `structure` | song | Array of part names, in play order. The same name can appear multiple times. |
| `theme` | song | `"dark"` (default — black paper, white ink) or `"light"` (inverted). Only affects the synth layer of the visuals window; parts with a `visuals` file aren't themed. |
| `visualizer` | song | Synth-layer motif. One of `"constellation"` (default), `"orbit"`, `"ink"`, `"squares"`, `"dots"`, `"lines"`, `"ripple"`, `"oscilloscope"`, `"lyrics-block"`, `"lyrics-line"`, `"audience-drums"`. The last is a behavioral mode, not just a renderer — see [Audience-drumming mode](#audience-drumming-mode) below. See the Visuals window section for the rest. |
| `countIn` | song | Optional integer. When > 0, pressing Space plays N bars of metronome clicks (4 hi-hat hits per bar at the song's BPM, beat 1 accented) before the song actually starts. The HUD shows `● COUNT-IN n/N` and the visuals window shows the current beat-in-bar number large. Default 0 = no count-in. |
| `visualEffect` | part | Optional. Post-processing layer wrapping the entire visuals window for this part. One of `"none"` (default), `"glitch"` (beat-synced digital-corruption jitter + slice flashes; every 4th bar's downbeat fires a major tear with longer decay and ~3× slice count), `"tracking"` (continuous VCR distortion band + slight VHS desaturation; every ~6 s the picture rolls vertically with a sync seam at the wrap point), `"chroma"` (RGB channel separation; per-beat random angle, downbeat boost, part-start blowout — Spider-Verse / vintage 3D feel). Different parts can have different effects. The audience-facing green button (`1`) can temporarily override this with a 10-second auto-reverting effect — see [Audience interaction](#audience-interaction). |
| `videoClip` | part | Optional filename in `~/BackTrack/VideoClips/` (mp4, mov, m4v, mpg, mpeg, m2v, webm, avi). When set, plays once with audio when the part starts, taking over the visuals window. The backing track keeps playing alongside. When the clip ends mid-part, the visuals window falls back to the part's normal `visuals` / `visualizer`. While a `videoClip` is playing, both audience-facing buttons (`1` and `2`) are suppressed — the clip owns the screen. |
| `videoClipVolume` | part | Optional integer 0–200, default 100. Audio gain for `videoClip`. Ignored when `videoClip` is unset. |
| `pattern` | part | Drum pattern name from `patterns.json` (e.g. `"Rock basic"`, `"Four on the floor"`). |
| `chords` | part | The chord progression of the part — one symbol per bar of the progression. |
| `repeats` | part | How many times the chord progression cycles. Optional, default 1. Total bars = `chords.length × repeats`. |
| `pad`, `bass` | part | Complexity 0–3 (0 = silent). Default 0. |
| `lyrics` | part | Optional multi-line string. |
| `visuals` | part | Optional filename (string) **or** array of filenames under `~/BackTrack/Visuals/`. Still images (PNG/JPEG/…), animated GIFs, and videos (mp4, mov, m4v, mpg, mpeg, webm, avi) are all supported. Displayed CSS-cover and takes over the visuals window (the synth layer is suppressed while a visual is on screen). |
| `visualMode` | part | Only meaningful when `visuals` is an array. `"bar"` (default) advances to the next visual at each bar boundary; `"beat"` advances on every quarter-note beat. Arrays cycle — shorter than the part length wraps; longer gets truncated at whatever index you land on when the part ends. |
| `visualizer` | part | Optional per-part override of the song-level `visualizer`. Same vocabulary. Useful for e.g. a chorus in `"lyrics-block"` while the rest of the song stays geometric. A part with a `visuals` GIF still shows the GIF — the per-part visualizer only renders when that part has no `visuals`. |

**Thinking in progressions**: `chords` defines one cycle of harmonic
movement; `repeats` says how many cycles that part plays through. A
verse that says "Bm G D D, repeated twice" is `chords: ["Bm","G","D","D"]`
and `repeats: 2` — eight bars total. For a part with an asymmetric
progression that shouldn't loop, set `repeats: 1` and list every bar's
chord in `chords`.

### Chord notation

Keep it simple: `D`, `Dm`, `D7`, `Dmaj7`, `Dm7`. Accepted variants:
`Dmin` = `Dm`, `Dmaj` = `D`, case-insensitive. Flats with `b`
(`Bb` = `A#`). Anything else (sus, dim, aug, slash, 9ths, 11ths, etc.)
is a parse error.

### Pad complexity

| Level | Behavior |
|-------|----------|
| 0 | Silent |
| 1 | Drone — root + 5th, one trigger per chord change, sustained |
| 2 | Stabs — full triad retriggered on quarter notes |
| 3 | Arpeggio — cycle the chord's own tones on 8th notes (triad = root / 3rd / 5th; explicit 7th chords add the 7th). Never synthesizes extensions, so it stays diatonic. |

On chord changes within a part (and on part transitions), the previous
chord's pad and bass voices are faded out so long sustained samples
don't bleed across the transition. Same-chord bars keep the drone
ringing.

### Bass complexity

| Level | Behavior |
|-------|----------|
| 0 | Silent |
| 1 | Whole — root on beat 1 of each bar |
| 2 | Half — root on beats 1 and 3 |
| 3 | Pump — root on every quarter note |

## Countdowns

Countdowns are pre-show / interval timers that share the lineup with
songs and interstitials (see [Setlists](#setlists)). They render
full-screen as a label up top, a timer visualization in the middle
(digital, pie, or hourglass — see `style` below), a rotating block of
one-liner messages beneath, and a small static `press 🔴 or 🟢` line
at the very bottom that trains the audience to use the red/green
buttons in front of them.

A countdown can optionally carry a **looping musical motif** — a chord
progression plus drum / pad / bass voices that play on a loop while the
timer is running (see [Motif](#motif) below). Countdowns without motif
fields stay silent, exactly as before.

```
~/BackTrack/Countdowns/preshow.json
```

### Schema

```json
{
  "name": "Pre-show",
  "duration": 600,
  "label": "Show begins in",
  "messageInterval": 6,
  "messages": [
    "You still have time to go to the bathroom",
    "Stop watering dead plants",
    "Brought to you by Lexapro"
  ]
}
```

| Field | Meaning |
|-------|---------|
| `name` | Display name in the HUD's countdowns list. |
| `duration` | Required. Total length of the countdown, in seconds. |
| `label` | Optional. Header text above the timer. Default `"Show begins in"`. |
| `messageInterval` | Optional. Seconds per rotating message. Default `6`. |
| `messages` | Optional. List of one-liners that cycle below the timer. Index advances by 1 every `messageInterval` seconds. Empty list = no rotating message. |
| `style` | Optional. How the timer renders. One of `"digital"` (default — giant `M:SS:cc` digits + thin progress bar), `"pie"` (clock-face wedge that shrinks clockwise from 12 with smaller `M:SS` digits below), `"hourglass"` (sand draining from top to bottom triangle, `M:SS` below). Label and rotating message look the same across all three. The audience-facing green button (`1`) cycles this at runtime (digital → pie → hourglass) without modifying the JSON; the override is wiped when the lineup cursor moves. |
| `visualEffect` | Optional. Post-processing layer wrapping the entire countdown. One of `"none"` (default), `"glitch"`, `"tracking"`, `"chroma"`. Same options exist as part-level fields on songs. Beat-synced behaviors idle gracefully when nothing's playing (and lock to the motif's tempo when one is). Audience buttons don't touch this on countdowns — `1` cycles `style` and `2` advances the rotating message. |

### Motif

A countdown can play a looping musical bed while its timer runs. The
field names deliberately mirror the [song schema](#songs) so the two
decks share authoring muscle memory: `bpm`, `kit`, `pattern`, and
`chords` mean exactly what they do on a song, and `pad` / `bass` are
sound-folder names like a song's top-level `pad` / `bass`.

```json
{
  "name": "Pre-show",
  "duration": 600,
  "label": "Show begins in",
  "bpm": 84,
  "chords": ["Am", "F", "C", "G"],
  "pattern": "Boom-bap minimal",
  "kit": "Vinyl",
  "pad": "strings",
  "padLevel": 1,
  "bass": "soft",
  "bassLevel": 1
}
```

| Field | Meaning |
|-------|---------|
| `chords` | The progression, as chord symbols (`Am`, `F`, `Cmaj7`, `G7`, …) — same notation songs use. Loops bar-for-bar for the whole countdown. Required for `pad` / `bass` to sound. |
| `pattern` | Drum pattern name from `patterns.json` (e.g. `"Boom-bap minimal"`). Requires `kit`. Omit for no drums. |
| `kit` | Drum kit folder under `Samples/drums/`. Required when `pattern` is set. |
| `bpm` | Loop tempo. Optional; defaults to `90`. |
| `pad` | Pad sound folder under `Samples/pads/`. |
| `padLevel` | Pad intensity, `0`–`3` (same scale as a song part's `pad`: 0 off, 1 drone, 2 stabs, 3 arpeggio). Defaults to `1` when `pad` is named. |
| `bass` | Bass sound folder under `Samples/bass/`. |
| `bassLevel` | Bass intensity, `0`–`3` (0 off, 1 whole, 2 half, 3 pump). Defaults to `1` when `bass` is named. |
| `sections` | Optional. An ordered list of sections that play in sequence and then loop (see below). Omit it and the top-level `chords` / `padLevel` / `bassLevel` act as one implicit section — the flat form above. |

A countdown is treated as having a motif when it declares `chords`,
`pattern`, or `sections`. The motif starts on `Space` (start / resume)
and stops on pause and whenever the lineup cursor leaves the item — so
it's bound to the same transport as the visible timer. Authoring
mistakes (unknown pattern, unparseable chord, a bad repeat count, a
level without its sound name) show up in the HUD's countdown-issues
block, just like song validation.

#### Sections

To move between feels within one loop — say, sustained chords for a
while, then an arpeggio — give the motif a `sections` array. Sections
play top-to-bottom and then loop. `bpm`, `kit`, `pattern`, `pad`, and
`bass` (the sounds) stay shared at the top level; each section overrides
only what it needs and inherits the motif-level `chords` / `padLevel` /
`bassLevel` for the rest.

```json
{
  "name": "Pre-show",
  "duration": 600,
  "bpm": 77,
  "chords": ["D", "Bm", "D", "F#m"],
  "pad": "piano",
  "bass": "soft",
  "bassLevel": 1,
  "sections": [
    { "padLevel": 1, "repeats": 8 },
    { "padLevel": 3, "repeats": 4 }
  ]
}
```

That plays the progression eight times as sustained chords (pad level 1),
then four times arpeggiated (pad level 3), then loops back to the top —
the bass holds one root per bar throughout. Per-section fields: `chords`
(defaults to the motif's), `padLevel`, `bassLevel`, and `repeats` (how
many times that section's progression plays before the next; default 1,
same `repeats` meaning as a song part).

### Audience interaction

Every countdown shows a small `press 🔴 or 🟢` line at the bottom of
the screen, beneath the rotating message, identical across all three
styles. The two audience-facing buttons are wired to:

- `🟢` (key `1`) — cycle the render `style` (digital / pie /
  hourglass). Persists until the lineup cursor moves.
- `🔴` (key `2`) — advance the rotating message immediately. Each tap
  adds 1 to a manual offset that's layered on top of the time-based
  message index, so a press always reveals the next entry without
  waiting for the next interval boundary.

Both overrides are scoped to the active item — moving to the next or
previous lineup item resets the style override and the message
offset. See [Audience interaction](#audience-interaction) below for
the full picture (including what these keys do during songs).

### Transport

Countdowns are part of the unified lineup (see Setlists below). When
the cursor lands on a countdown:

- `Space` — start → pause → resume → pause → ... (timer keeps its place)
- `←` / `→` — leave for the previous / next lineup item (resets the timer)

## Interstitials

The third lineup-item kind, alongside songs and countdowns. An
interstitial shows a single thing on screen while the performer is
between songs — tuning, taking a beat, introducing what's next.

Three flavors: a **text** card, a **still image**, or a **video clip**
with audio. One file per interstitial, under
`~/BackTrack/Interstitials/`.

```
~/BackTrack/Interstitials/welcome.json
```

### Schema

```json
{
  "name": "Welcome",
  "kind": "text",
  "text": "Welcome to the show",
  "notes": "Hi everyone — quick housekeeping then into the first one.",
  "duration": 30,
  "theme": "dark"
}
```

| Field | Meaning |
|-------|---------|
| `name` | Display name; matched by setlist refs. |
| `kind` | One of `"text"` / `"image"` / `"video"`. The required content field below depends on this. |
| `text` | Required for `kind: "text"`. Multi-line via `\n`. Rendered big, centered, theme-tinted (lyrics-block style). |
| `image` | Required for `kind: "image"`. Filename in `~/BackTrack/Visuals/`. CSS-cover full-bleed. |
| `video` | Required for `kind: "video"`. Filename in `~/BackTrack/VideoClips/`. Plays unmuted, full-bleed. |
| `volume` | Video only. Integer 0–200, default 100. |
| `loop` | Video only. Default `false`. When `false`, the video plays once and the lineup auto-advances to the next item when it ends. When `true`, the video keeps replaying until you `←/→` away. |
| `duration` | Optional integer seconds. Auto-advance to the next lineup item after this many seconds. **Text/image only** — for video, the clip's actual length determines auto-advance. |
| `notes` | Optional. Talking points shown in the HUD's right column where song lyrics normally appear — a place for what to say while the visual is on screen. |
| `theme` | `"dark"` (default) / `"light"`. Affects text/background colors for `text` kind. |

### Transport

When the cursor lands on an interstitial, its content shows in the
visuals window immediately — no `Space` needed. The HUD's right
column shows the notes; left column shows an INTERSTITIAL block with
the name + kind.

`←` / `→` navigates away (tears down the video / clears the screen).
`Space` is a no-op for interstitials.

When the auto-advance trigger fires (duration expired for text/image,
non-looping video reached its end), the lineup moves to the next item
on its own.

### Sound during a video interstitial

Only the video's own audio plays — there's no song clock running on a
non-song lineup item, so no drums / pad / bass. Use `volume` (or
edit it in the JSON) to set the level.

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
| `id` | Required. Unique within the script. Referenced by other exchanges' `next` fields. |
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

## Setlists

Songs, countdowns, interstitials, and audience interactives are
arranged into ordered setlists for live use. The "lineup" — what
`←` and `→` actually navigate — is whichever setlist is currently
active. With no setlist active, the lineup falls back to all songs,
then all countdowns, then all interstitials, then all audience
interactives.

```
~/BackTrack/Setlists/01_full_show.json
```

### Schema

```json
{
  "name": "Full Show",
  "items": [
    { "kind": "countdown",            "ref": "Pre-show" },
    { "kind": "audience-interactive", "ref": "Start Show" },
    { "kind": "interstitial",         "ref": "Welcome" },
    { "kind": "song",                 "ref": "Get Yourself Together" },
    { "kind": "countdown",            "ref": "Intermission" },
    { "kind": "song",                 "ref": "Listen to the Dead" }
  ]
}
```

Valid `kind` values: `"song"`, `"countdown"`, `"interstitial"`,
`"audience-interactive"`. `ref` matches the `name` field on the
corresponding JSON file. References that don't resolve surface in
the HUD's issues block — the setlist still loads and plays
everything that does resolve.

### Switching setlists

`D` cycles through setlist files alphabetically. The HUD shows the
active setlist's name + your position (e.g. `SET   Full Show   3 / 12   →  GET YOURSELF TOGETHER`).
Cycling stops any in-flight playback and resets the cursor to item 0
of the new setlist.

To order setlists at the venue, prefix them numerically:
`01_saturday.json`, `02_acoustic.json`, etc. Then `D` lands on the
right one with one or two presses.

### Transport between items

On the Mac, a song **stops** at its last bar and the cursor stays on
it; press `→` to move on, then Space to start the next item. A
countdown stays on screen at 0:00, with its motif still looping, until
you move on. On iPad, the cursor moves to the next song when a song
ends, but does not auto-start it.

Some items do move on by themselves: videos that don't loop,
text/image interstitials with a `duration`, and lotteries and
transmissions when they finish.

## Run

### Mac

```
swift run BackTrack
```

Or:

```
swift build -c release --product BackTrack
./.build/release/BackTrack
```

Content lives under `~/BackTrack/` (created on first launch for countdown /
interstitial / audience-interactive folders). Songs, setlists, samples, and
patterns hot-reload while the app runs.

### iPad (performer)

Import a **parent folder** that contains `Songs/`, `Setlists/`, and
`Samples/` (e.g. your Mac `~/BackTrack/` folder). Countdowns, visuals, and
other Mac-only items in setlists are skipped silently on iPad.

**Simulator** (defaults to iPad mini):

```bash
./scripts/run-ipad-simulator.sh
```

**Xcode:** open `BackTrack.xcodeproj`, scheme **BackTrackPad**, destination
**iPad mini (A17 Pro)**, then **⌘R** (Run — not Build only).

See [docs/ipad-testflight.md](docs/ipad-testflight.md) for signing, device
deploy, and TestFlight.

### Tests

```bash
./scripts/run-tests.sh
```

Requires full Xcode (not Command Line Tools alone) for XCTest.

## Keybindings

The runtime surface is intentionally small — songs, countdowns, and
setlists are configured in JSON, not at the venue. Every key here is
about navigating that pre-built structure.

| Key | Action |
|-----|--------|
| `Space` | Start / stop |
| `←` / `→` | Previous / next lineup item (stops playback) |
| `↑` / `↓` | Next / previous part. Wraps around (up from last part → first). While stopped: immediate; Space starts from the selected part. While playing: queued to next bar; repeated presses accumulate. |
| `L` | Toggle loop-current-part — disables auto-advance so the part repeats indefinitely. |
| `D` | Cycle the active setlist alphabetically (no-op with 0 or 1 setlists). Stops in-flight playback, rebuilds the lineup, and resets to item 0 of the new setlist. |
| `V` | Show / hide the visuals window. |
| `F` | Toggle the visuals window into macOS native full-screen (title bar auto-hides, window covers the display). Opens the window first if it was closed. |
| `\` | Toggle **tweak mode** — see below. |
| `1` | **Audience green button.** During a song: cycle a 10-second post-effect (`glitch` → `tracking` → `chroma`) over the part's JSON `visualEffect`, with a half-second white-flash for feedback — *unless* the part is in [audience-drumming mode](#audience-drumming-mode), in which case it fires the `kick` sample. During a countdown: cycle render style (digital / pie / hourglass). On a `start_button` audience-interactive: advance the show. Suppressed during videoClips. See [Audience interaction](#audience-interaction). |
| `2` | **Audience red button.** During a song: tap to toggle a full-screen amber-on-black `TELEMETRY` panel that takes over the visuals window; auto-hides after 5 s, or tap again to dismiss early — *unless* the part is in [audience-drumming mode](#audience-drumming-mode), in which case it fires the `snare` sample. During a countdown: tap to advance the rotating message. On a `start_button` audience-interactive: error beep + "WRONG BUTTON" flash. Suppressed during videoClips. See [Audience interaction](#audience-interaction). |

Songs, countdowns, setlists, and `patterns.json` auto-reload within
~1 s of being saved. Sample folders only load at launch — restart
the app to pick up new kits.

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
  [Telemetry panel](#telemetry-panel-audience-toggle) in the Visuals
  window section for the full layout.

**Exception — audience-drumming mode.** Parts whose effective
`visualizer` is `audience-drums` reroute both keys: `1` fires the
`kick` sample, `2` fires the `snare` sample. The FX cycle and the
telemetry toggle are suppressed for those parts — the audience IS
the drummer, and stepping on that with a glitch effect or a
telemetry takeover would break the bit. See [Audience-drumming
mode](#audience-drumming-mode).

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

## Tweak mode

A structured, in-app editor for the parameters you'd most often want
to adjust on an existing song — kit, sounds, theme, visualizer,
count-in, plus per-part pad/bass complexity and visual settings.
Everything writes back to the song's JSON file on every change, so
the JSON stays the source of truth.

Tweak mode is **not** a song authoring tool. Chord progressions,
lyrics, drum patterns, repeats, and the parts/structure remain
JSON-edited — the editor is for "tweak and finalize," not "make
something from scratch."

Press `\` to toggle. Works whether transport is stopped or playing —
cycling values mid-playback so you can hear them land is the intended
workflow.

### Editable fields

| Scope | Field | Cycles through |
|-------|-------|----------------|
| Song | `kit` | folder names under `~/BackTrack/Samples/drums/` |
| Song | `padSound` | folder names under `pads/` (plus `(none)` only if no part uses pad) |
| Song | `bassSound` | folder names under `bass/` (plus `(none)` only if no part uses bass) |
| Song | `theme` | `dark` / `light` |
| Song | `visualizer` | all eleven visualizer styles |
| Song | `countIn` | 0–4 bars |
| Part | `pattern` | every drum pattern in `patterns.json` (alphabetical) |
| Part | `padLevel` | 0–3 |
| Part | `bassLevel` | 0–3 |
| Part | `visuals` | every file in `~/BackTrack/Visuals/`, plus `(none)` |
| Part | `visualMode` | `bar` / `beat` |
| Part | `visualizer` | the same eleven styles, plus `(use song default)` |
| Part | `visualEffect` | `none` / `glitch` / `tracking` / `chroma` |
| Part | `videoClip` | every file in `~/BackTrack/VideoClips/`, plus `(none)` |
| Part | `videoClipVolume` | `0%` / `25%` / `50%` / `75%` / `100%` / `110%` / `120%` |

Cycling is bounded — you can never land on an invalid value. The
`(none)` stop on `padSound` / `bassSound` is suppressed when any
part of the song has a non-zero `padLevel` / `bassLevel`, since
saving with no song-level sound name in that case would cause the
song to fail to reload.

### Keybindings (in tweak mode)

| Key | Action |
|-----|--------|
| `↑` / `↓` | Move the cursor between fields |
| `←` / `→` | Cycle the focused field's value backward / forward |
| `[` / `]` | Same as `←` / `→` |
| `Space` | Toggle transport (live preview) |
| `L` / `V` / `F` | Loop / visuals window / full-screen — same as performance mode |
| `\` | Exit tweak mode |

`D` (cycle setlist) and lineup navigation are intentionally
suppressed in tweak mode — exit first to navigate songs.

### Save behavior

Every cycle is auto-saved to disk via `SongLoader.save()` (sorted
keys, default-fields-omitted, deterministic diff). A toast at the
bottom of the field list confirms the write, e.g. `saved → kit: 808`.

`kit`, `padSound`, and `bassSound` cycles also tell the audio engine
to swap its loaded buffers immediately, so the next drum / pad / bass
trigger uses the new sound — no need to stop and restart playback.
Other fields (levels, visuals, theme, etc.) are read live from the
song struct on every tick / render frame, so they're already live.

## HUD

Two-column layout, 1000×560 minimum. The left column holds the stable
song and mix info; the right column holds what changes moment to moment.

**Left column:**

- **Song header**: name, key, tempo.
- **Structure**: all parts in play order, current one wrapped in `▸ ◂`. Wraps to multiple lines for long structures. A bright `LOOP` badge appears here when loop-current-part is on (`L`).
- **Mix**: three rows, one per role. `DRUMS` shows the current pattern + kit; `PAD` / `BASS` show the active sound. Each row has its own activity light (drums light fires on any kick / snare / hh hit).
- **Transport**: `● PLAYING` / `○ STOPPED`.
- **Issues**: blocks listing missing samples and any file that fails to load or resolve. Empty when all is well.
- **Keybindings**: a five-row grid covering every shortcut, including the audience buttons (`1` / `2`).

**Right column:**

- **Set position**: active setlist, position, and the next item.
- **Chord line**: current chord large, next chord dim beside it, and four beat dots so you can come in on the one.
- **Bar counter**: `bar N / M` plus a one-cell-per-bar progress bar, so remaining bars in instrumental sections are glanceable.
- **Lyrics**: full text of the active part, sized for arm's length.
- **Next part peek**: a `NEXT — PARTNAME` line shows the first line of the upcoming part (or the queued part if `↑ ↓` is pending), so the first lyric of a chorus isn't a surprise.
- **Visuals preview**: a live thumbnail of what the audience sees.
- **OUT**: system default output device.

On countdowns, interstitials, and audience interactives, the song blocks
are replaced by that item's details. In tweak mode the right column
becomes the field editor.

## Drum patterns (`patterns.json`)

`~/BackTrack/Samples/patterns.json` defines every drum pattern by name.
Each pattern is an object with `name`, `kick`, `snare`, `hh` — grids
are 16-character strings where `X` is a full hit, `x` is a ghost, `.`
is a rest, and spaces are ignored. Songs reference patterns by the
`name` string. Pattern names are unique; redefining a name overrides
the built-in default.

The library in [`examples/`](examples/BackTrack/Samples/patterns.json)
has the 36 patterns below, indie-rock-leaning. Without a
`patterns.json`, only a smaller built-in set is available (see
`defaultDefinitions` in `Generators.swift`).

| Name | Feel |
|------|------|
| Minimal pulse | Kick 1 only, hi-hat quarters |
| 4/4 | Classic kick 1&3 / snare 2&4 / quarter hats |
| 4/4 Drive | Four-on-floor kick, snare 2&4, ghosted 8th hats |
| Rock minimal | Kick 1, snare 3, 8th hats |
| Rock basic | Kick 1 + 1+, snare 3, 8th hats |
| Rock 16th | Kick 1, 2+, 4+, snare 3, 8th hats |
| Boom-bap min | Kick 1, snare 3, hats on 2 & 4 |
| Boom-bap | Kick 1&3, snare 3 + ghost 4e, 8th hats |
| Boom-bap max | Same backbone, more driving feel |
| Kicks | Kick 1&3, quarter hats, no snare |
| Backbeat 8ths | Kick 1&3, snare 2&4, 8th hats |
| Backbeat ghosts | Backbeat + ghost snare on 4e |
| Four on the floor | Kick every quarter, snare 2&4, 8th hats |
| Motorik | Four-on-floor, ghost snares, 16th hats (kraut rock) |
| Driving 8ths | Kick 1, 2+, 3, 4+, snare 2&4, 8th hats |
| Half-time | Kick 1, snare 3, quarter hats — slow indie |
| Stop-time | Kick 1&3, snare 2&4, no hats — dramatic drops |
| Offbeat hats | Kick 1&3, snare 2&4, hats only on offbeats |
| Chorus lift | Kick 1, 2+, 3, 4, snare 2&4, 16th hats — big chorus |
| Snare build | Kick 1, snare roll on beat 4 — fill into chorus |
| Verse hush | Kick 1&3, no snare, ghost hats 2&4 — whispered verse |
| Outro wind-down | Kick 1, snare 4, quarter hats — tapered exit |
| Hats only | Quarter-note hats, no kick or snare — ambient pulse |
| Hats 8ths | 8th-note hats, no kick or snare — driving texture |
| Hats 16ths | 16th-note hats, no kick or snare — shimmer |
| Hats poly | Dotted 3-3-3-3-2-2 hat polyrhythm, no kick or snare |
| Pure kick | Four-on-floor kick, no hats or snare — primal pulse |
| Heartbeat | Paired kick hits on 1 & 1+, then 3 & 3+ — organic |
| Snare march | Quarter-note snare, no kick or hats — military |
| Hats + backbeat | Snare 2&4 + 8th hats, no kick — atmospheric verse |
| Old-school | Kick 1&3 + snare 2&4, no hats — 60s rock feel |
| One-drop | Kick & snare together on beat 3, offbeat hats — reggae |
| Punk drive | 8th-note kicks + snare 2&4 + 8th hats — fast & aggressive |
| Trip-hop | Half-time kick + ghost snare, ghosted 8th hats |
| Long build | Snare ramp 8th→16th with hat acceleration — extended fill |
| Silent | No drum hits at all — for parts that should be drum-free (pad / bass / vocals only) |

Edit the file to customize any of them or add your own. Auto-reloads
on save (within ~1 s).

## Visuals window

Second window with two modes per part: either a **visual** (image /
GIF / video) takes over the whole window, or the **synth layer**
(console-style geometric visualizers reactive to drum / pad / bass
triggers) runs. Drag it to a secondary monitor or a projector; press
`F` to toggle macOS native full-screen.

### Visual layer

Drop files into a single flat folder at `~/BackTrack/Visuals/`. No
subdirectories — parts reference files by filename only.

| Type | Extensions | Backend |
|------|------------|---------|
| Still image | `.png`, `.jpg` / `.jpeg`, `.tiff`, `.heic`, `.bmp` | `NSImageView` |
| Animated GIF | `.gif` | `NSImageView` (auto-animates) |
| Video | `.mp4`, `.mov`, `.m4v`, `.mpg` / `.mpeg`, `.m2v`, `.webm`, `.avi` | `AVPlayerLayer` (muted, looped seamlessly) |

All media is scaled CSS-cover style: fills both axes, preserves aspect
ratio, crops whatever overflows. Videos play muted — BackTrack is the
only audio source.

### Video clips (with audio)

A second media path on each part: drop files into `~/BackTrack/VideoClips/`
(directory is created on first launch), then reference them per part
via `videoClip` + optional `videoClipVolume` (see Songs schema above).

Differences vs. the visuals layer:

- Plays **once** with audio, start to finish
- Volume is per-part-configurable, defaults to 100%
- Overrides everything else in the visuals window for the duration
  of the clip
- When the clip finishes mid-part, the visuals window falls back to
  whatever the part normally would show (GIF / synth)
- The backing track keeps playing alongside the clip's audio — to
  silence the backing track during the clip, set the part's
  `padLevel: 0`, `bassLevel: 0`, and `pattern: "Silent"`

**Mix dynamic.** The whole backing track (drums + pad + bass) runs
through a master mixer pinned at `0.5` (-6dB). Video clips play
through their own `AVPlayer` at unity, so they sit naturally on top
of the bed without any auto-ducking. A constant bed (vs. ducking
during clips) means musical moments where the clip *is* the song's
accent — not a comedic break — keep their full intensity. If a clip
still feels buried, bump `videoClipVolume` per part; if it's
clipping over the bed, drop it.

Stop / part change / song change tears the clip down. Looping a part
with a videoClip plays the clip once on the first loop only.

Same supported extensions as the visuals layer's video files.
Restart the app to pick up new files in the directory.

Each part can specify either a single visual or an array that cycles
during playback, controlled by `visualMode`:

- `"bar"` (default) — advance to the next visual at each bar.
- `"beat"` — advance on every quarter-note beat (4× faster).

Arrays wrap around if the part is longer than the list. Common pattern:
keep verses / intros low-key with a single image, and give choruses an
array (sometimes in `"beat"` mode) to build visual energy.

### Synth layer

Only rendered when the current part has **no** visual — layering the
two was too busy on screen. The vocabulary is black-and-white linocut:
chunky shapes with slightly wobbly edges, 100% saturated ink on solid
paper, no greys, no fades.

**Binary on/off.** Every voice is either fully drawn or completely
absent. A hit pops the shape on for a short hold window (60 ms for HH
up to 450 ms for pad), then it's gone until the next trigger.
Responsiveness beats transition polish — shapes appearing / vanishing
in time with the audio is what sells the "this is reacting to the
music" feeling.

**Organic feel without flicker.** Comes from two permanent properties
of the shapes, not from animation:
- every vertex has a stable hash-based offset, smoothed across its
  4 nearest neighbors so edges read as carved rather than as teeth
- every vertex is also perturbed by a ~0.6 Hz sine wobble keyed to
  angular position (one or two gentle lobes around the perimeter,
  never an N-pointed star), so longer-held shapes breathe subtly

**Geometric motifs.** Each song picks a visualizer style via its
`visualizer` JSON field. The geometric motifs share the same
shape vocabulary — they differ in *what each voice becomes* and
*where it goes*.

| Motif | Kick | Snare | Bass | HH | Pad | Extras |
|-------|------|-------|------|-----|-----|--------|
| `constellation` *(default)* | Center star | Upper-right star | Lower-left star | Lower-right star | 4/6/8 stars on outer orbit | — |
| `orbit` | Small body orbiting at ≈14% r, 6 s | Body at ≈22% r, 9 s | Body at ≈40% r, 18 s | Body at ≈30% r, 12 s | 2/3/4 bodies at ≈48% r, 24 s | Bar-progress arc on outer ring at ≈56% r |
| `ink` | Uniform radial expansion | Sharp narrow spikes at ~5 seeded vertices (re-picked per beat) | Horizontal polarization (bi-lobed stretch) | High-freq ripples around the perimeter (shimmer) | Slow 2-lobe wobble drifting over time | Always-on resting wobble + 6 splatter drops (re-seeded per bar) |
| `squares` | Big filled square, center | Smaller filled square | Hollow square ≈36% r | Small hollow square | 4/6/8 tiles on an orbit | — |
| `dots` | Big filled dot, center | Smaller dot | Ring of 12 dots | Tight ring of 8 tiny dots | 4/6/8 scattered dots | — |
| `lines` | Thick wide horizontal bar, center | Thin bar below kick | Long bar above center | Short tick below snare | 4/6/8 dashes stacked above | — |
| `ripple` | Thick ring ≈42% r | Ring ≈26% r | Biggest ring ≈54% r | Tiny inner ring ≈11% r | 4/6/8 thin rings between | — |

`oscilloscope` is the odd one out: a full-bleed scope trace over a grid,
with each voice adding its own sine wave while it sounds.

Pad count (4 / 6 / 8) tracks the part's `pad` level (1 / 2 / 3).
`orbit` adds a bar-progress arc on its outer ring — non-voice
dynamic info the other motifs don't surface.

**`ink` breaks the binary on/off rule.** Every other motif either
draws a voice's shape at full size or not at all. Ink instead lets
each voice apply a *continuously decaying force* to the central
mass's perimeter over the hold window, so the ferrofluid flows
smoothly between shapes rather than teleporting. Ink color stays
100% saturated throughout — only the shape deforms — so the no-greys
rule is preserved.

**Lyric motifs.** Two additional styles render the current part's
`lyrics` field typographically — useful as a teleprompter or a visual
rhythm reinforcement for songs where the words carry the feel. Parts
with no lyrics (intros / instrumentals) show as blank paper.

| Motif | Behavior |
|-------|----------|
| `lyrics-block` | All lyrics of the part as a single justified paragraph, newlines → spaces. Font size binary-searches to fill the frame edge to edge. Doesn't animate during the part — one big paragraph, stable while that part plays. |
| `lyrics-line` | Current line, one at a time. Lines change at even time intervals within the part: `lineIndex = floor(playbackFraction × lineCount)`. Line changes are quantized to the beat. |

Lyric timing uses a beat-quantized playback fraction
(`(currentBar × 4 + currentBeat) / (part.bars × 4)`) — approximate but
feels in sync at normal tempos.

**Theme.** Set `"theme": "dark"` (default: black paper, white ink) or
`"light"` (white paper, black ink) on the song.

**Overscan safety.** Every motif except the part-level visual (GIF /
image / video) is inset by 7% of `min(width, height)` on each edge,
so CRT/projector overscan won't clip shapes or text. Part-level
visuals stay edge-to-edge since they're expected to fill the frame
and cropping would just show paper-colored bars.

**Idle state.** When transport is stopped and the current part
wouldn't be showing a GIF/image/video, the window fills with TV
static (theme-aware — white flecks on black in dark mode, black on
white in light). This is the "no signal" resting state at app
launch, between songs, and any time you hit Space to pause.
Regenerates at ~15 Hz to feel analog rather than digital.
Exception: parts using the `audience-drums` visualizer show the
empty chart even when stopped (see below).

### Audience-drumming mode

A behavioral mode on the visualizer slot, not just a renderer.
Setting `"visualizer": "audience-drums"` on a song or part flips
the visuals window into a two-lane Guitar-Hero-style scrolling
chart **and** rewires the audio + audience-button behavior so an
audience member becomes the band's drummer for the duration (Mac only;
on iPad, which has no audience buttons, the full pattern plays):

- **Visuals window** renders two lanes (🟢 kick, 🔴 snare). Notes
  derived live from the part's `pattern` fall toward a hit zone
  near the bottom over a ~2 s window. A note arrives at the hit
  zone exactly when the clock would have fired the kick/snare
  audio.
- **Clock-driven kick + snare are muted** for parts in this mode.
  Hi-hat keeps firing from the pattern so the player has a
  metronomic pulse to lock to. Pad + bass + chord harmony all
  continue normally.
- **Keys `1` and `2` reroute** — instead of cycling the post-effect
  (`1`) or toggling the telemetry panel (`2`), they fire the
  `kick` and `snare` samples directly via the audio engine.
  Velocity is hard-coded to `1.0` (full hit) — keyboard events
  carry no pressure data, so every press is an equally loud and
  confident drum hit. The samples ring through their natural
  decay on a 4-voice round-robin pool, so rapid hammering layers
  cleanly instead of clipping each successive hit.
- **Chart visible when stopped.** Audience-drums bypasses the
  TV-static idle state — the empty lanes + hit zone show as soon
  as the lineup cursor lands on the song, so the audience can
  mic-check the buttons before count-in. No "where are the
  buttons?" beat at the top.
- **No scoring, no grading, no miss state.** A note that scrolls
  past the hit zone with no press just disappears. The kindest
  version of the bit: sympathy stays with the audience member.

Press feedback: each press flashes the hit zone + tints the lane
for ~180 ms (driven by the same `kickLastTrigger` /
`snareLastTrigger` timestamps the other visualizers use for pulse
animation). The audio sample firing is the actual confirmation —
if it sounds like a drum, the press registered.

Per-part granularity is the natural unit: you can mix
audience-drumming parts with normal lyric/synth parts in the
same song so the bit lives as a *moment*, not a song-long
endurance test. Or set it song-level for an entire piece, as
*All The Love* does.

### Telemetry panel (audience toggle)

When the audience taps the red button (`2`) during a song, the
visuals window's normal output is replaced by a full-screen
amber-on-black `TELEMETRY` readout for ~5 seconds, after which it
auto-hides; tapping again before the timer dismisses early. The
panel ignores the song's theme — amber-on-black always — and
ignores the active post-effect, the audience flash, GIFs, and the
synth layer; it's a system overlay, not a song layer.

The panel is a single monospaced text block, rendered via
`TimelineView` so every field updates each animation frame in sync
with the audio. It's centered as a 1:1 square inside whatever aspect
ratio the visuals window is running at; the non-square bezels are
rendered black so the framing reads as CRT housing, not letterboxing.

Fields, top-to-bottom:

- `SET` — overall lineup progress as `[████░░░░] 33% (4/12)`.
- `SONG` / `KEY` / `BPM` / `STATE` — invariants of the current item
  plus playing/stopped.
- `PROG` — song progress, computed by summing the bar-counts of
  completed parts plus the current bar in the active part, divided
  by the song's total bars.
- `PART` — current part name and `(idx/total)`.
- `BAR` — `[████░░░░] N/M` for the current bar within the active
  part.
- `BEAT` — four `○ ○ ● ○`-style dots, one filled at the current
  beat (mirrors the HUD's beat dots).
- `CHORD` — `current → next` chord display.
- `PATTERN` / `KIT` — drum pattern + kit names.
- Five instrument rows — `KICK` / `SNARE` / `HH` / `PAD` / `BASS`.
  Each shows a 22-char level meter that decays linearly from full to
  empty over a per-instrument decay window after each trigger, plus
  a binary `◉` / `◯` "currently firing" dot. `PAD` and `BASS` rows
  append the part's `L0`–`L3` complexity.
- `VIZ` / `THEME` — active visualizer style and theme.
- `FX` — active post-effect; if a song-effect override is in flight,
  the line reads `FX glitch (override · 7s)` with the seconds
  counting down live.

The panel is suppressed during videoClips. It does not appear on
countdowns or interstitials — both audience keys do other things in
those contexts (see [Audience interaction](#audience-interaction)).

Everything else is sized proportionally to `min(width, height)` so
it holds up on any aspect ratio. Toggle the whole window with `V`;
full-screen with `F`.

## Files

Shared logic lives in **BackTrackCore**; platform shells are separate targets.

**BackTrackCore** (Mac + iPad)

- `AppState.swift` — observable state (transport, lineup, inventories)
- `JSONFolder.swift` — decode-every-file-in-a-folder step shared by the loaders
- `LineupBuilder.swift` — lineup build + perform-only filter (iPad skips non-songs)
- `ContentStore.swift` — content paths, library import, visuals/video scan helpers
- `PlatformCapabilities.swift` — `.full` (Mac) vs `.performOnly` (iPad)
- `AudioEngine.swift` — AVAudioEngine graph, samples, SFX, TTS
- `Clock.swift` — 16th-note timer, song playback + countdown motif loop
- `Generators.swift` — drum pattern loader, pad + bass generators
- `ChordParser.swift`, `Song.swift`, `SongLoader.swift`, `Setlist.swift`, `SetlistLoader.swift`
- `Countdown.swift`, `CountdownLoader.swift`, `Interstitial.swift`, `InterstitialLoader.swift`
- `AudienceInteractive.swift`, `AudienceInteractiveLoader.swift`, `PostEffect.swift`

**BackTrackMac** (Mac only)

- `App.swift` — entry point, coordinator wiring
- `ContentView.swift` — SwiftUI HUD
- `KeyboardHandler.swift` — NSEvent local monitor, lineup navigation
- `TransmissionController.swift`, `LotteryController.swift` — audience-interactive state machines
- `VisualsView.swift`, `VisualView.swift`, `CountdownView.swift`, `AudienceInteractiveView.swift`
- `PostEffectsView.swift`, `TelemetryView.swift`, `LyricsVisualizers.swift`, `VideoClipView.swift`
- `IdleStaticView.swift`, `FileWatcher.swift`, `AudioDevices.swift`, `Tweak.swift`

**BackTrackPadKit** (iPad only)

- `PadCoordinator.swift` — sandbox library, bootstrap, perform-only show wiring
- `ShowController.swift` — transport / setlist / part actions
- `PerformView.swift` — touch HUD (lyrics, chords, bar/beat, transport)
- `LibraryImportView.swift` — copy-on-import from Files / AirDrop

**BackTrackPad** — `BackTrackPadApp.swift`, `Info.plist` (landscape iPad app)

**Tests** — `Tests/BackTrackTests/` (ChordParser, loaders, lineup build, perform-only filter)

## License

[MIT](LICENSE)
