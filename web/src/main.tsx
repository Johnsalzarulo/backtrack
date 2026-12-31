import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Player, loadBand } from './engine.ts';
import { shareMedia } from './media.ts';
import type { SetList, Song } from './model.ts';
import { LibraryScreen } from './LibraryScreen.tsx';
import { PasteScreen } from './PasteScreen.tsx';
import { PlayScreen, startPlaying } from './PlayScreen.tsx';
import { SectionScreen } from './SectionScreen.tsx';
import { SetScreen } from './SetScreen.tsx';
import { setOfOne } from './show.ts';
import { SongScreen } from './SongScreen.tsx';
import { keepThumbsShared } from './thumbs.tsx';
import { TvScreen } from './TvScreen.tsx';
import { getLibrary, open, useStore } from './store.ts';
import './style.css';

const player = new Player();

const isPlaying = (hash: string) => /^#\/(play|show)\//.test(hash);
let scrolled = 0;
addEventListener('scroll', () => { if (!isPlaying(location.hash)) scrolled = scrollY; }, { passive: true });

function useRoute() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    let left = { hash: '', y: 0 }; // where a page was before playing from it
    const change = (e: HashChangeEvent) => {
      const from = new URL(e.oldURL).hash;
      const { hash: to } = location;
      if (isPlaying(to) && !isPlaying(from)) left = { hash: from, y: scrolled };
      const y = isPlaying(from) && to === left.hash ? left.y : 0;
      setHash(to);
      requestAnimationFrame(() => scrollTo(0, y));
    };
    addEventListener('hashchange', change);
    return () => removeEventListener('hashchange', change);
  }, []);
  return hash.replace(/^#\/?/, '').split('/');
}

// A new version waits to be let in, so windows that are already open keep matching.
async function takeUpdate() {
  const waiting = (await navigator.serviceWorker.getRegistration())?.waiting;
  if (!waiting) { location.reload(); return; }
  navigator.serviceWorker.addEventListener('controllerchange', () => location.reload());
  waiting.postMessage('update');
}

// Saves the app and every sound on the device, and spots new versions.
function useOffline() {
  const [state, setState] = useState('saving…');
  const [update, setUpdate] = useState(false);
  useEffect(() => {
    if (!import.meta.env.PROD) { setState('off while developing'); return; }
    if (!navigator.serviceWorker) { setState('not supported by this browser'); return; }
    const had = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) setUpdate(true); });
    navigator.serviceWorker.register('/sw.js').then(async (registration) => {
      await navigator.serviceWorker.ready;
      setState('saved, works with no signal');
      const look = () => { if (registration.waiting) setUpdate(true); };
      registration.addEventListener('updatefound', () => registration.installing?.addEventListener('statechange', look));
      look();
      document.addEventListener('visibilitychange', () => { if (!document.hidden) registration.update().catch(() => {}); });
    }).catch((e) => setState(had ? 'saved, works with no signal' : `NOT saved: ${e.message}`));
  }, []);
  return { state, update };
}

function App() {
  const { songs, sets, saveError, syncState } = useStore();
  const [page, id, sectionId = '', tab = ''] = useRoute(); // a song's own tabs sit where a section id would
  const offline = useOffline();
  const song = page === 'song' || page === 'play' ? songs.find((s) => s.id === id) : undefined;
  const set = page === 'set' ? sets.find((s) => s.id === id) : undefined;
  const show = page === 'show' ? sets.find((s) => s.id === id) : undefined;
  const section = song?.sections.find((s) => s.id === sectionId);

  // Images and videos go after the songs. Opening the media list checks for new ones.
  const share = page === 'media' || (syncState === 'done' && page !== 'tv');
  useEffect(() => { if (share) shareMedia(); }, [share, syncState === 'done', page === 'media']);
  // Get the sounds ready before play is tapped.
  useEffect(() => { if (song) loadBand(song, getLibrary().sounds).catch(() => {}); }, [song]);
  useEffect(() => {
    for (const item of set?.items ?? []) {
      const wanted = item.kind === 'song' && songs.find((s) => s.id === item.ref);
      if (wanted) loadBand(wanted, getLibrary().sounds).catch(() => {});
    }
  }, [set, songs]);

  // Call straight from a tap.
  const play = (s: Song, part: number) => startPlaying(player, setOfOne(s), songs, `#/play/${s.id}/${part}`, { part });
  const playSet = (list: SetList, index: number) => startPlaying(player, list, songs, `#/show/${list.id}/${index}`, { index });

  if (page === 'tv') return <TvScreen />;
  const from = Math.max(0, parseInt(sectionId, 10) || 0);
  if (show) return <PlayScreen key={`${id}/${from}`} player={player} set={show} songs={songs} options={{ index: from < show.items.length ? from : 0 }} offline={offline.state} />;
  if (page === 'play' && song?.sections.length) return <PlayScreen key={`${id}/${from}`} player={player} set={setOfOne(song)} songs={songs} single options={{ part: from < song.sections.length ? from : 0 }} offline={offline.state} />;
  return (
    <>
      {offline.update && <button className="banner" onClick={takeUpdate}>New version ready. Tap to update.</button>}
      {saveError && <p className="banner" role="alert">{saveError}</p>}
      {page === 'new' ? <PasteScreen player={player} />
        : set ? <SetScreen key={set.id} set={set} songs={songs} onPlay={(index) => playSet(set, index)} />
        : song && section ? <SectionScreen key={song.id} song={song} section={section} tab={tab} player={player} onPlay={(from) => play(song, from)} />
        : song ? <SongScreen key={song.id} song={song} tab={sectionId} onPlay={(from) => play(song, from)} />
        : <LibraryScreen offline={offline.state} tab={page === 'media' ? 'media' : page === 'sets' || page === 'set' || page === 'show' ? 'sets' : 'songs'} />}
    </>
  );
}

document.addEventListener('gesturestart', (e) => e.preventDefault()); // iPhone pinch zoom
const root = createRoot(document.getElementById('root')!);
const isTv = location.hash.startsWith('#/tv');
if (!isTv) keepThumbsShared();
open(!isTv).then(() => root.render(<App />), (e) => root.render(<p className="banner" role="alert">Couldn't open your songs: {e.message}</p>));
