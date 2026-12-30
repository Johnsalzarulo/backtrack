# Phase 0 tech test

Throwaway pages that test the risky parts of [the plan](../docs/plan.md), with
one real song and its real sounds. No build step: these are plain files.

| Page | Use it on |
|---|---|
| `index.html` | The phone |
| `stage.html` | The Mac. It opens `audience.html` for the TV |

To run it locally: `python3 -m http.server --directory web 8000`, then open
<http://localhost:8000/phase0/>.

`engine.js` plays the same notes as `Generators.swift`. If you change any file,
raise the version in `sw.js`, or devices keep the old copy.

## On the phone

1. Open the page in Safari and wait for "works in airplane mode". Add it to the
   home screen, then open it from there.
2. Play the whole song with a guitar.
   - [ ] The band stays tight to the end. The report says 0 late notes.
   - [ ] The screen stays awake.
   - [ ] Lyrics and chords are readable at guitar distance.
3. Turn on airplane mode, close the app, open it again, and play.
   - [ ] It works.
4. Play through a Bluetooth speaker.
   - [ ] Lyrics stay close to the music. Adjust the lyric delay if not, and note
     the number.
5. Lock the phone mid-song, then unlock it.
   - [ ] Note what happens. It doesn't have to keep playing.
6. Flip the silent switch.
   - [ ] It still plays.

## On the Mac with the TV

1. Open `stage.html` in Chrome, click **Open the TV window**, drag that window to
   the TV, and click it to fill the screen.
2. Press `Space` and play the whole song. The red circles spread on the kick
   and the white lines jump on the snare.
   - [ ] They hit with the sound, and the lyrics match the Mac.
   - [ ] The video starts by itself, fills the TV, and plays through the speaker.
   - [ ] The next song waits for `Space`.
   - [ ] `←` and `→` move through the set, from either window.
3. Close the TV window mid-song and open it again.
   - [ ] The music never stops, and the TV picks up at the right spot.
4. Turn wifi off, reload the page, and repeat step 2.
   - [ ] Nothing changes.
