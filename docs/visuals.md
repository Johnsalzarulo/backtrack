# Visuals window

The audience-facing window: visual layers, video clips, visualizers, audience drumming, and telemetry.

[Back to the README](../README.md)

Second window with two modes per part: either a **visual** (image /
GIF / video) takes over the whole window, or the **synth layer**
(console-style geometric visualizers reactive to drum / pad / bass
triggers) runs. Drag it to a secondary monitor or a projector; press
`F` to toggle macOS native full-screen.

## Visual layer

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

## Video clips (with audio)

A second media path on each part: drop files into `~/BackTrack/VideoClips/`
(directory is created on first launch), then reference them per part
via `videoClip` + optional `videoClipVolume` (see the [song schema](content.md#schema)).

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

## Synth layer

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

## Audience-drumming mode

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

## Telemetry panel (audience toggle)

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
those contexts (see [Audience interaction](audience.md)).

Everything else is sized proportionally to `min(width, height)` so
it holds up on any aspect ratio. Toggle the whole window with `V`;
full-screen with `F`.
