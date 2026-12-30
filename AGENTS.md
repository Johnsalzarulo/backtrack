# Working on BackTrack

Orientation for coding agents and new contributors. The [README](README.md)
covers setup and controls, and `docs/` has the JSON schemas; this file covers how
the code is organized and what is easy to get wrong.

## Commands

| Task | Command |
|---|---|
| Run the Mac app | `swift run BackTrack` |
| Run all tests | `./scripts/run-tests.sh` (needs full Xcode) |
| Run one test class | `./scripts/run-tests.sh --filter SongLoaderTests` |
| Run on an iPad simulator | `./scripts/run-ipad-simulator.sh` |
| Run or test the web app | `npm run dev` or `npm test`, in `web/` |
| Regenerate the demo samples | `python3 scripts/make-demo-samples.py` |

There are no third-party dependencies.

## Where things live

- `Sources/BackTrackCore`: models, JSON loaders, audio engine, clock, and
  show logic. Shared by both apps, so keep AppKit out of it.
- `Sources/BackTrackMac`: Mac app. `App.swift` wires everything together,
  `KeyboardHandler.swift` owns every hotkey, `ContentView.swift` is the HUD,
  `VisualsView.swift` is the audience window.
- `Sources/BackTrackPadKit`: iPad UI. `BackTrackPad/` is only its entry point.
- `web/`: the web rebuild, planned in `web/docs/plan.md` and laid out in
  `web/README.md`. Merging to `main` publishes it. `web/phase0/` is a throwaway
  tech test, kept because a test compares its notes with the Mac app's.
- `examples/BackTrack`: the demo show. `ExampleLibraryTests` fails if it stops
  loading cleanly.

Data flow: loaders read JSON into `AppState`, `LineupBuilder` resolves the
active setlist into a lineup, `Clock` ticks 16th notes and triggers
`AudioEngine`, and the views render from `AppState`.

## Things that are easy to get wrong

- **Content is not in this repo.** The Mac app reads `~/BackTrack/`, which on
  the owner's machine is the real show. Don't edit it while testing, and don't
  commit songs, samples, or media from it. Tweak mode writes to those files.
  To run against a throwaway library, set `CFFIXED_USER_HOME` to a folder that
  contains a `BackTrack/` directory.
- **Key `1` is the green button and key `2` is the red one.** That matches the
  physical rig. Don't swap them.
- **Core uses `package` access.** Anything in `BackTrackCore` that an app target
  needs must be marked `package`.
- **iPad is perform-only.** It skips every lineup item that isn't a song. See
  `PlatformCapabilities`.
- **Countdown fields mirror song fields on purpose** (`bpm`, `kit`, `pattern`,
  `chords`). Keep names and keybindings consistent between the two.
- **Setlist items use `ref`, not `name`,** and it must match the target's `name`.

## When you change something

- New song, countdown, or interactive field: update the model, its loader, and
  the matching schema table in `docs/content.md` or `docs/audience.md`. Songs also
  need `SongLoader.toJSON`, or tweak mode will drop the field on save.
- New hotkey: update `KeyboardHandler`, the HUD's keybinding grid in
  `ContentView`, and the README table.
- New audience interactive: follow
  [Adding a new kind](docs/audience.md#adding-a-new-kind).
