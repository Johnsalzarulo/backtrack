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
  [Audience interaction](docs/audience.md).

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
| Writing songs | [Songs](docs/content.md#songs), [Drum patterns](docs/content.md#drum-patterns-patternsjson), [Samples](docs/content.md#samples) |
| Building a show | [Setlists](docs/content.md#setlists), [Countdowns](docs/content.md#countdowns), [Interstitials](docs/content.md#interstitials), [Audience interactives](docs/audience.md#audience-interactives) |
| Performing | [Keybindings](#keybindings), [HUD](#hud), [Tweak mode](#tweak-mode), [Visuals window](docs/visuals.md) |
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
├── web/                       # Web rebuild (planning only, see web/docs/plan.md)
├── docs/                      # Content schemas, audience buttons, visuals, iPad deploy, screenshots
└── AGENTS.md                  # Orientation for coding agents and contributors
```

Mac runs via SwiftPM. iPad runs via the Xcode project (or `./scripts/run-ipad-simulator.sh`).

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
| `1` | **Audience green button.** During a song: cycle a 10-second post-effect (`glitch` → `tracking` → `chroma`) over the part's JSON `visualEffect`, with a half-second white-flash for feedback — *unless* the part is in [audience-drumming mode](docs/visuals.md#audience-drumming-mode), in which case it fires the `kick` sample. During a countdown: cycle render style (digital / pie / hourglass). On a `start_button` audience-interactive: advance the show. Suppressed during videoClips. See [Audience interaction](docs/audience.md). |
| `2` | **Audience red button.** During a song: tap to toggle a full-screen amber-on-black `TELEMETRY` panel that takes over the visuals window; auto-hides after 5 s, or tap again to dismiss early — *unless* the part is in [audience-drumming mode](docs/visuals.md#audience-drumming-mode), in which case it fires the `snare` sample. During a countdown: tap to advance the rotating message. On a `start_button` audience-interactive: error beep + "WRONG BUTTON" flash. Suppressed during videoClips. See [Audience interaction](docs/audience.md). |

Songs, countdowns, setlists, and `patterns.json` auto-reload within
~1 s of being saved. Sample folders only load at launch — restart
the app to pick up new kits.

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
