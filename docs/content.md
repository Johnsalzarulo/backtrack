# Content reference

Everything BackTrack plays is a file under `~/BackTrack/`. This covers the sample folders and the JSON schema for each kind of content.

[Back to the README](../README.md)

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
| `visualizer` | song | Synth-layer motif. One of `"constellation"` (default), `"orbit"`, `"ink"`, `"squares"`, `"dots"`, `"lines"`, `"ripple"`, `"oscilloscope"`, `"lyrics-block"`, `"lyrics-line"`, `"audience-drums"`. The last is a behavioral mode, not just a renderer — see [Audience-drumming mode](visuals.md#audience-drumming-mode). See [Synth layer](visuals.md#synth-layer) for the rest. |
| `countIn` | song | Optional integer. When > 0, pressing Space plays N bars of metronome clicks (4 hi-hat hits per bar at the song's BPM, beat 1 accented) before the song actually starts. The HUD shows `● COUNT-IN n/N` and the visuals window shows the current beat-in-bar number large. Default 0 = no count-in. |
| `visualEffect` | part | Optional. Post-processing layer wrapping the entire visuals window for this part. One of `"none"` (default), `"glitch"` (beat-synced digital-corruption jitter + slice flashes; every 4th bar's downbeat fires a major tear with longer decay and ~3× slice count), `"tracking"` (continuous VCR distortion band + slight VHS desaturation; every ~6 s the picture rolls vertically with a sync seam at the wrap point), `"chroma"` (RGB channel separation; per-beat random angle, downbeat boost, part-start blowout — Spider-Verse / vintage 3D feel). Different parts can have different effects. The audience-facing green button (`1`) can temporarily override this with a 10-second auto-reverting effect — see [Audience interaction](audience.md). |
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
offset. See [Audience interaction](audience.md) for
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

## Drum patterns (`patterns.json`)

`~/BackTrack/Samples/patterns.json` defines every drum pattern by name.
Each pattern is an object with `name`, `kick`, `snare`, `hh` — grids
are 16-character strings where `X` is a full hit, `x` is a ghost, `.`
is a rest, and spaces are ignored. Songs reference patterns by the
`name` string. Pattern names are unique; redefining a name overrides
the built-in default.

The library in [`examples/`](../examples/BackTrack/Samples/patterns.json)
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
