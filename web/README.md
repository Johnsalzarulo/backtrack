# BackTrack Web

One library of songs, sets, and visuals: rehearse and edit from a phone,
perform from a laptop, never touch JSON.

**Status: Phase 2.** Songs can be played, edited, and pasted in from Notes, sets
can be built and performed with a TV window, and everything works
offline. Songs, sets, images, and videos sync between devices. Next is a full
rehearsal on the real rig. Read [the plan](docs/plan.md).

| Task | Command (in `web/`) |
|---|---|
| Run it | `npm install`, then `npm run dev` |
| Run the tests | `npm test` |
| Build it | `npm run build` |
| Import a Mac app library | `npm run import -- /path/to/BackTrack` (needs ffmpeg) |

Vercel publishes `main`. The [Phase 0 test](phase0/README.md) is still at
`/phase0/`, because it has the Mac and TV windows.

## Playing

One screen plays everything, from one song on a phone to a whole show. Everything
has a button, and a phone leaves out the TV's picture and the meters. Tap a part to
start there, or to go there at the next bar while playing. Stopping keeps your place,
with a link to edit the part you stopped in.

For a show, open a set on the laptop and choose **Play this set**. Open the TV window, drag it to the TV,
and click it to go full screen. If it gets closed, press T to bring it back
and T again to fill the screen. **TV settings** appear under
the small picture while the TV window is open, and work while playing: old 4:3 TV or flat,
how much of the edges the TV cuts off, whether videos fill the screen, and a test card. The
laptop remembers them. `Space` starts and stops, `←` `→` move
through the set, and `↑` `↓` move to the next or previous part of a song, at the
next bar if it's playing. The keys work from either window.

### Phone remote

A phone can run the show from across the stage, and show the lyrics, chords, and time left.
The laptop still plays everything, so if the phone or the wifi dies, the show carries on.

1. On the laptop, once: `curl -fo ~/backtrack-remote.mjs https://backtrack-alpha.vercel.app/remote.mjs` (needs Node)
2. Before each show: `node ~/backtrack-remote.mjs`, and leave it open
3. Put both on the same network: a router, or the laptop on the phone's hotspot. No internet needed
4. In Chrome on the laptop, play the set, choose **Phone remote**, allow the connection when Chrome asks, and scan the code

Stopping or changing songs while one is playing takes two taps. The phone can't keep its own screen
on here, so set its Auto-Lock to Never. Anyone with the link can control the show, so don't share it.
To change the link, delete `~/.backtrack-remote` and start the helper again.

The **Media** tab lists every image and video, and adds new ones. Wherever you add
files, you're asked for their tags, for all of them at once or a few at a time. Files are shared with
your other devices once you log in, and a set downloads what it needs when it opens.

## Login and sync

`api/` runs on Vercel. Songs are kept in one private Vercel Blob file, with a
copy for each day under `backups/`. Only one Vercel account can log in. Until
all of these are set, syncing is off and edits stay on the device:

| Setting | What it is |
|---|---|
| A private Blob store connected to the project | Adds its own settings |
| `OWNER_ID` | The Vercel user id that may log in |
| `VERCEL_APP_CLIENT_ID`, `VERCEL_APP_CLIENT_SECRET` | From a Sign in with Vercel app whose callback is `/api/auth/callback` on the site |

Preview deployments keep their songs in a separate file.

## Where things live

- `src/model.ts`: how songs and sets are stored
- `src/patterns.ts`: the drum, bass, and pad steps, and the ready-made ones
- `src/engine.ts`: turns a song into notes, plays them, and works out what to show
- `src/paste.ts`: reads a song pasted from Notes. `src/newSong.ts`: the sound, beats, and
  visuals chosen for it before it's saved
- `src/importMac.ts`: converts Mac app songs and setlists
- `src/show.ts`, `src/PlayScreen.tsx`, `src/Playing.tsx`, `src/TvScreen.tsx`: playing a
  song or a set. The performer's window is in charge and the TV window draws what it's told
- `src/tvWindow.ts`: opening the TV window, and fitting the picture to the TV's shape and edges
- `public/remote.mjs`: the phone remote's helper, which passes messages between the laptop and phones.
  `src/remote.ts` is the show's end, and `src/RemoteScreen.tsx` is the phone's page, built from `remote.html`.
  The show hands the phone its page, so the helper hardly ever needs updating
- `src/stage.ts`: everything the audience sees, also used for previews
- `src/visuals.ts`: the drawn scenes, the effects, and the colors. Everything is drawn in
  white on black and colored last, so any effect works with any color
- `src/instruments.ts`: the scenes that look like lab equipment. Some are smooth lines, not pixels
- `src/fluid.ts`: the ferrofluid scenes. `src/games.ts`: the ones that look like old games
- `src/tear.ts`: the effect that rips the picture in time with the song
- `src/hits.ts`: when each instrument plays, for the drawings
- `src/words.ts`: the lyric styles in chunky pixels, and their font
- `src/bigType.ts`: the lyric styles in ordinary letters, snapped to the same pixels
- `src/hello.ts`: the cursive lyric style and its font, which has credits that must stay with it
- `src/SongScreen.tsx`, `src/SectionScreen.tsx`, `src/Band.tsx`, `src/Look.tsx`: editing
  a song, a part, what the band plays in it, and what the audience sees
- `src/media.ts`: images and videos on the device, and sharing them. `api/media.ts`
  hands out permission, and files go straight to and from Vercel Blob
- `src/Picker.tsx`, `src/thumbs.tsx`: finding a file by picture, name, or tag
- `src/AddMedia.tsx`, `src/Tagger.tsx`: adding files, and asking for their tags
- `src/SetScreen.tsx`: builds a set
- `src/store.ts`: saves songs and sets on the device, with undo and history, and syncs them
- `src/sync.ts`: the rules for combining edits from different devices
- `api/`: login, and the shared copy of the songs
- `src/sw.js`: keeps the app and sounds on the device. The build fills in its file list.
  Updates wait to be let in, so the TV window never runs newer code than the performer's
- `public/library.json` and `public/sounds`: made by the import. Don't edit by hand.

This will replace the macOS app in [the rest of this repo](../README.md), which stays the show rig until this has survived full rehearsals.
