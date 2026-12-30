# BackTrack Web plan

## Goal

One library of songs, sets, and visuals to rehearse and edit from a phone,
then perform from, without touching JSON or copying files between
devices.

Writing stays in Apple Notes. This starts where a song is ready to rehearse:
play it, hear something wrong, fix it, play it again.

## Rules

1. **Shows never depend on the internet.** Everything a set needs is on the
   device before it starts.
2. **Edits are never silently overwritten.** If a song changed on two devices
   while offline, keep both versions and ask which one wins.
3. **Songs are edited in the web app only.** The Mac plays them.
4. **Each phase proves itself before the next one starts.**

## How a song is stored

Music and lyrics are separate. In BackTrack today, each part holds both, so
changing a chorus chord means editing every chorus.

- **Song:** title, key, BPM, count-in, kit, pad and bass sounds, default visuals
- **Music** (such as Verse or Chorus): chords with their own lengths, drum
  pattern, pad and bass levels
- **Sections**, in play order: which music to use, repeat count, lyrics, visuals

Changing a chord updates every section that uses that music, unless "only
change this one" is chosen, which gives that section its own copy.

Visuals belong to the section, so three choruses can share chords and look
different.

## Importing

**Existing songs** come in from BackTrack's JSON, visual settings included.

**New songs** are pasted from Notes, once per song. After that the app holds the
real version. The importer reads:

- Section headings, with or without parentheses, numbered in digits or words
- Chords above lyrics, on their own line, in front of a lyric, on the heading
  line, or as one progression under the heading
- Sections with no chords: suggest those of the matching earlier section

Rules:

- A plain letter is a **major** chord.
- Each chord defaults to one bar. Its length can be changed.
- `*rest*` and similar notes are ignored.
- The notes don't contain BPM or repeat counts, so the app asks for them.
- Possible typos are flagged, never fixed silently.
- Nothing is saved until the sections, chords, and BPM are confirmed.

## Rehearsing

The performer has a guitar in their hands, so playback is hands-free.

- Tap play once, get a count-in, and the song runs top to bottom, then stops.
- Lyrics and chords are large, follow along, and the screen stays awake.
- Editing happens when stopped: lyrics, chords, chord lengths, repeats, section
  order, sounds. Then play from the top or from any section.
- Undo, plus a history of earlier versions.

## Visuals

Edited in the same app, on phone or laptop, from a Visuals tab on each song.

- A song default, with changes per section: image, GIF, video, or animated
  style, plus effects and clip volume
- A media library: upload once, use in any song
- A preview that plays the song and shows what the audience will see

## Performing

**One window is in charge and the other only displays.** The performer window
runs the audio, the clock, and the place in the set. The audience window is told
what is happening and draws it.

- Phase 2 uses the Mac app, where both windows already share the same state.
- Phase 3 uses two browser windows on one laptop, talking directly to each other
  with no internet.
  - If the audience window closes, the music continues. Reopened, it picks up at
    the current spot.
  - The green and red buttons act as keyboard keys, so they must work whichever
    window is active.

A **ready for show** check downloads the set, confirms every file is on the
device, and locks those versions so later edits can't change the set by surprise.

## Phases

### 0. Phone test

One hardcoded song, playing in the phone's browser. Done when:

- [ ] The band stays tight for a full song
- [ ] It works in airplane mode
- [ ] The screen stays awake and is readable at guitar distance

Also note Bluetooth speaker delay and what happens when the screen locks.

If this fails, consider wrapping the web app in a thin native shell.

### 1. Rehearse and edit

Import, rehearsal, editing, history, and sync. Done when a song can be
pasted from Notes, run, stopped, fixed, and run again with the fix on every other
device, and the performer has rehearsed for a full week without opening JSON.

### 2. Sets, visuals, and shows

Set builder, visuals editor, media library, and running a whole set back to back.
The Mac app pulls from the library, and tweak mode is turned off for synced
songs. Done when a show has been played from it without copying a file by hand.

### 3. Web stage

Performer and audience windows in the browser, with the audience buttons. Done
when it has survived full rehearsals. The Mac app then retires.

### Later

Exporting a song's tempo, structure, and MIDI for recording.

## Technical choices

- TypeScript web app in this repo's `web/` folder, installable to the home screen
- Hosted database and file storage, with a copy of the library on each device
- One private login
- This repo is public, so real songs, media, and credentials never go in it
- Automatic JSON backups, so songs are never trapped in the app

## Not included

Idea capture, voice memos, bandmates or sharing, app stores, AI songwriting,
changing a song while it plays, looping, foot pedals, and a separate audience
screen from an iPad.

## Still open

- Which hosting and database services to use. Decide at the start of Phase 1.
- Which audience interactives to rebuild in Phase 3, based on what gets used live.
- How the Mac app plays shared music and per-chord lengths. Its songs store
  chords inside each part, so the library probably needs to export that format.
