# BackTrack Web

One library of songs, sets, and visuals: rehearse and edit from a phone,
perform from a laptop, never touch JSON.

**Status: Phase 1.** Songs can be played, edited, and pasted in from Notes, and
everything works offline. Edits stay on one device until login and syncing are
built. Read [the plan](docs/plan.md).

| Task | Command (in `web/`) |
|---|---|
| Run it | `npm install`, then `npm run dev` |
| Run the tests | `npm test` |
| Build it | `npm run build` |
| Import a Mac app library | `npm run import -- /path/to/BackTrack` (needs ffmpeg) |

Vercel publishes `main`. The [Phase 0 test](phase0/README.md) is still at
`/phase0/`, because it has the Mac and TV windows.

## Where things live

- `src/model.ts`: how a song is stored
- `src/engine.ts`: turns a song into notes, plays them, and works out what to show
- `src/paste.ts`: reads a song pasted from Notes
- `src/importMac.ts`: converts Mac app songs
- `src/store.ts`: saves songs on the device, with undo and history
- `src/sw.js`: keeps the app and sounds on the device. The build fills in its file list.
- `public/library.json` and `public/sounds`: made by the import. Don't edit by hand.

This will replace the macOS app in [the rest of this repo](../README.md), which stays the show rig until this has survived full rehearsals.
