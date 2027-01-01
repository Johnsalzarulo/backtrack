# BackTrack Web plan

## Goal

One library of songs, sets, and visuals to rehearse and edit from a phone, then
perform from a laptop, without touching JSON or copying files between devices.

Writing stays in Apple Notes. This starts where a song is ready to rehearse:
play it, hear something wrong, fix it, play it again.

## Rules

1. **Shows never depend on the internet.** Everything a set needs is on the
   laptop before it starts.
2. **Edits are never silently overwritten.** If a song changed on two devices
   while offline, keep both versions and ask which one wins.
3. **The web app is the only place songs are edited.**
4. **Each phase proves itself before the next one starts.**

## How a song is stored

Chords are shared and everything else belongs to the section. In the Mac app, each
part holds its own copy of the chords, so changing a chorus chord means editing
every chorus.

- **Song:** title, key, BPM, count-in, kit, pad and bass sounds, default visuals
- **Progressions** (such as Verse or Chorus): chords with their lengths
- **Sections**, in play order: which progression to use, repeat count, lyrics,
  drum pattern or its own beat, bass and pad lines (a ready-made one or 16 steps
  that follow the chords), visuals

Changing a chord updates every section that uses that progression, unless "only
change this one" is chosen, which gives that section its own copy.

Drums and levels stay with the section because that is how the real songs build:
the 99 parts use 34 progressions between them, but verses and choruses that share
chords often differ in drums or intensity.

Musical limits, on purpose:

- Always 4/4, at one BPM per song.
- Major and minor chords only.
- Chords last whole bars: one by default, longer when needed.
- The key is a label. No key changes or capo support.

## Importing

**Existing content** comes in from the Mac app's JSON: songs, setlists,
countdowns, video screens, drum patterns, sounds, and visuals. Anything that
can't be carried over, such as an audience game in a setlist, is listed rather
than dropped silently.

On import, files are converted to formats every browser plays: AIFF sounds (Chrome
can't decode them) and animated GIFs, which become short looping videos that are
smaller and smoother.

**New songs** are pasted from Notes, once per song. After that the app holds the
real version. The importer reads:

- Section headings, with or without parentheses, numbered in digits or words
- Chords above lyrics, on their own line, in front of a lyric, on the heading
  line, or as one progression under the heading
- Any other section name in square brackets, such as `[Middle 8]`. Past three words,
  only when the next line is chords with a repeat count, since it could be a lyric
- Sections with no chords: suggest those of the matching earlier section

Rules:

- A plain letter is a **major** chord.
- `*rest*` and similar notes are ignored.
- A BPM line (`84 BPM`) and repeats after the chords (`G C Em C x4`) are used when
  they're there. ChordChart, on the owner's site, writes both. Notes usually don't,
  so the app asks.
- Possible typos are flagged, never fixed silently.
- Nothing is saved until the sections, chords, and BPM are confirmed.
- The instruments, beats, and visuals are chosen on the same screen, so new songs
  don't all start out the same.

## Rehearsing

The performer has a guitar in their hands, so playback is hands-free. Rehearsing and
performing use the same screen, so a rehearsal is as close to the show as it can be.
Keys are always an extra: everything also has a button.

- Tap play once, get a count-in, and the song runs top to bottom, then stops.
- The current lyric line or two is large, with the next ones below, changing about
  every four bars. Lines spread evenly across a section's bars. A line that lands
  wrong can be made longer or shorter.
- The current chord is highlighted, and the next one is always shown beside the
  progression, including the first chord of the next section.
- The screen stays awake and can't be zoomed by accident.
- Editing happens when stopped: lyrics, chords, chord lengths, repeats, section
  order, sounds. Then play from the top or from any section.
- Undo, plus a history of earlier versions.
- No click beyond the count-in. A section with no drums gets a gentle warning,
  since the drums are what keeps time on stage.

Listening is on the phone's speaker for acoustic guitar and a Bluetooth speaker
for electric.

## Sets

A set is an ordered list of songs, countdowns, and video screens. Build it by
dragging, and see the total running time.

What happens when an item ends:

- **By default, a song that ends queues the next item and waits.** If the next
  item is a video, it starts right away.
- When a video ends, the next song is queued and waits.
- Each item can override this with **stop** or **continue**.

Rehearsing a set works the same way, on the same screen.

## Visuals

Edited in the same app, on phone or laptop, from a Visuals tab on each song.

- A song default, with changes per section: image, GIF, video, or animated
  style, plus effects and clip volume
- The drawn style is two separate choices, a scene and words:
  - Scenes: `haze`, `road`, `contours`, `waterfall`, `ridge`, `lissajous`, `current`,
    `helicorder`, `culture`, `ferrofluid`, `magnet`, `dungeon`, `runner`, `lines`, `orbit`, `ripple`, `squares`, `dots`, `ink`,
    `oscilloscope`, `constellation`, and a drum chart that replaces the audience
    drumming game
  - Words, which go on top of any scene, image, or GIF. `subtitle` and
    `dialogue` sit along the bottom. `shout`, `center`, `lyrics-line` (8-bit lowercase), `sans`,
    `italic`, `lyrics-block`, `cipher`, and `hello` take the middle.
    `center` is `cipher` without the movement: each line is just there until the next
  - Any of them can have a `box` behind the words, a `thick` or `thin` dark edge,
    or `none`, for the song or for one part. `subtitle`, `shout`, and `dialogue` start
    with the box and the rest with the thick edge. It's saved as `outline`
- When each word is sung isn't stored, so styles that show words one at a time
  spread them over their line, a little early
- Effects: `glitch`, `chroma`, `tracking`, `degauss` every bar, with every other one
  at half strength, and `tear`, which rips the picture on beat 1 and half as far on
  beat 3. `tear` replaced `melt`, which only showed at the end of a part
- A media library: upload once, use in any song. Files have small pictures and tags
  that sync, and adding files asks for their tags. Each song has one page showing
  what every part uses
- A preview that plays the song and shows what the audience will see

## Countdowns

A digital timer with a label, rotating messages, and looping background music
that can move through sections, as in the Mac app.

## Performing

The rig is a Mac laptop, a hub, a TV, and a Bose speaker.

**One window is in charge and the other only displays.** The performer window
runs the audio, the clock, and the place in the set. The audience window, full
screen on the TV, is told what is happening and draws it. They talk directly to
each other on the laptop, with no internet. If the audience window closes, the
music continues. Reopened, it picks up at the current spot.

| Key | Action |
|---|---|
| `Space` | Start / stop |
| `←` / `→` | Previous / next item in the set |

Those keys work whichever window is active. Volume stays on the Mac's own keys.

Before a set, a **ready for show** check:

- downloads everything and confirms every file is on the laptop
- locks those versions, so later edits can't change the set by surprise
- plays a test sound, to catch audio going to the TV instead of the speaker

## Look

A vintage computer, based on the Mac app's telemetry panel and the OP-1's screen.
Phase 0 already uses it.

- Amber monospace (Roboto Mono) on black, with `LABEL value` rows, bracketed
  meters, beat dots, double rules, and thin ruled boxes. Square corners, no
  shadows or gradients.
- The current chord is a solid amber block, so it reads from across the room.
- Thin line drawings for decoration. Each instrument has one color, used for
  nothing else: kick red, snare white, hats blue, pads green, bass purple.
- The TV keeps the Mac app's solid, moving shapes, redrawn as an old amber
  terminal: chunky pixels, and no fake scanlines or glow, since the show plays on a
  real CRT. It fills a window of any shape, from 4:3 to a wide projector. The Mac
  app's light theme becomes dark shapes on a lit screen. A song can also be white, green, blue, or red, either way
  round, or in one of the two-color pairs, rose and pocket. Images and GIFs take the song's color unless it says otherwise. Videos keep their own colors.
- All type on the TV sits on the same chunky pixels, with nothing smooth or thin:
  blocky letters (capitals, and a lowercase for `lyrics-line`), IBM Plex Serif Italic
  for `italic`, IBM Plex Serif for `lyrics-block` and countdown messages, IBM
  Plex Sans for `sans`, and handwriting for `hello`. A bold sans was tried first and
  was too heavy. Roboto Mono stays on the performer's screens.
- Lyrics always win. Decoration never shrinks them.

## Phases

### 0. Tech test

Small throwaway tests of the risky parts, using one real song and a plain test
video. The pages and steps are in [`web/phase0`](../phase0/README.md).

On the phone, one hardcoded song:

- [x] The band stays tight for a full song
- [ ] It works in airplane mode. The first try opened but never started the sound; a
  fix is waiting for a retest.
- [x] The screen stays awake and is readable at guitar distance
- [ ] Lyrics stay close enough to the music over Bluetooth

On the Mac, the same song with an audience window on the TV:

- [x] The two windows stay in sync, with the band still tight
- [ ] A video plays full screen with sound and hands off to the next song
- [ ] Wifi off changes nothing

If the phone test fails, consider a thin native wrapper around the web app.

### 1. Rehearse and edit

- [x] The 11 songs, their sounds, and drum patterns, converted from the Mac app
- [x] Rehearsal, editing, undo, and history
- [x] Pasting songs from Notes
- [x] Offline use, with a manual backup file
- [x] Login and sync
- [ ] Sound uploads
- [x] Making one lyric line longer or shorter
- [x] A drum grid for each part, and looping a part while editing it
- [x] Sets, brought forward from Phase 2: build, reorder, and rehearse one on a phone.

Library and login, sound uploads, importing, rehearsal, editing, history, and
sync. Done when a song can be pasted from Notes, run, stopped, fixed, and run
again with the fix on every other device, and the performer has rehearsed for a
full week without opening JSON.

### 2. Sets and shows

Set builder, media library, visuals editor, countdown editor, video screens, the
two show windows, and the ready for show check. Done when a full set has been
rehearsed on the real rig, more than once, with wifi off and nothing breaking.

- [x] The performer and TV windows, with videos, countdowns, and section clips
- [x] The visual styles and effects, and choosing them per song and section
- [x] Images and videos added from the laptop's own disk
- [x] A phone as remote and lyric screen, over the local network
- [x] The ready for show check
- [ ] Rehearsed on the real rig
- [x] Images and videos shared between devices, and new videos in sets and sections
- [ ] Editing countdowns and video screens

Then the Mac app retires.

### Later

Exporting a song's tempo, structure, and MIDI for recording.

## The current apps

- **Mac app:** stays as it is until Phase 2 is done. It doesn't connect to the
  new library. If a show gets booked first, use it with its current songs.
- **iPad app:** retired. The web app covers rehearsal.

## Technical choices

- TypeScript web app in this repo's `web/` folder, installable to the home screen
- Everything is hosted on Vercel. Merging to `main` publishes the app.
- Everything shared is kept in Vercel Blob, using its private mode: videos, GIFs,
  and sounds as files, and songs and sets as one readable file with a daily
  backup. One person's library doesn't need a database.
- Each device keeps a copy of the library. Browsers can clear stored files, so
  the app always checks they are there instead of assuming.
- Budget: up to $20 a month in total
- One private login, described below
- This repo is public. The owner chose to publish the songs and sounds on its
  `library` branch and in the Phase 0 test. The app itself reads from private
  storage, and credentials never go in the repo.
- Automatic backups in a readable format, so songs are never trapped in the app

### Login

Sign in with Vercel, using the owner's existing Vercel account.

- **Only the owner gets in.** The server checks for that specific account on
  every request for songs or files. Having a Vercel account isn't enough.
- **An expired login never stops a show or a rehearsal.** Songs already on a
  device play without a login. It is needed only to sync or
  upload. Edits made in the meantime wait on the device.
- **Logins last for months**, so there is nothing to type at a gig.

## Not included

- **Audience interaction:** red and green buttons, start button, prize wheel,
  text-message story, audience drums, and the telemetry screen
- Text and still-image screens between songs
- The `ink` and `dots` styles, and the pie and hourglass timers: no current
  content uses them
- Idea capture, voice memos, private notes, bandmates or sharing, app stores, AI
  songwriting
- Changing a song while it plays in a show, foot pedals
- Separate click or monitor mixes

## What the current library holds

Counted from the real show in December 2026. This is the size to design for.

- 11 songs with 99 parts, and 1 set: 9 songs, 5 videos, 1 countdown, and 3
  audience games that won't carry over
- Only major and minor chords
- Lyric lines average 1 to 4 bars in nearly every section, so the screen should
  show enough lines to cover about four bars
- 3 drum kits, 3 pad sounds, 3 bass sounds, and 20 drum patterns in use
- About 305 MB in total: 172 MB of visuals (66 of 67 are GIFs), 122 MB of video
  clips, and 11 MB of sounds
- `lyrics-line` is by far the most used style, and `glitch` and `chroma` the most
  used effects
- 1 song uses the audience-drums style and needs a new look

## Still open

- Vercel's plan limits and prices for storage and login haven't been checked.
