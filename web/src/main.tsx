import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Player, compile, loadBand } from './engine.ts';
import type { Track } from './engine.ts';
import { shareMedia } from './media.ts';
import { LibraryScreen } from './LibraryScreen.tsx';
import type { SetItem, SetList, Song } from './model.ts';
import { PasteScreen } from './PasteScreen.tsx';
import { Playing } from './Playing.tsx';
import { SectionScreen } from './SectionScreen.tsx';
import { SetScreen, nextSong } from './SetScreen.tsx';
import { ShowScreen } from './ShowScreen.tsx';
import { SongScreen } from './SongScreen.tsx';
import { keepThumbsShared } from './thumbs.tsx';
import { TvScreen } from './TvScreen.tsx';
import { getLibrary, open, useStore } from './store.ts';
import './style.css';

const player = new Player();

function useRoute() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const change = () => { setHash(location.hash); scrollTo(0, 0); };
    addEventListener('hashchange', change);
    return () => removeEventListener('hashchange', change);
  }, []);
  return hash.replace(/^#\/?/, '').split('/');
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
      document.addEventListener('visibilitychange', () => { if (!document.hidden) registration.update().catch(() => {}); });
    }).catch((e) => setState(had ? 'saved, works with no signal' : `NOT saved: ${e.message}`));
  }, []);
  return { state, update };
}

interface Now { track: Track; song: Song; set?: { id: string; item: SetItem } }

function App() {
  const { songs, sets, saveError, syncState } = useStore();
  const [page, id, sectionId = '', tab = ''] = useRoute(); // a song's own tabs sit where a section id would
  const offline = useOffline();
  const [now, setNow] = useState<Now | null>(null);
  const [cue, setCue] = useState<{ set: string; item: string } | null>(null); // where a set is up to
  const [stopped, setStopped] = useState<{ song: string; section: string } | null>(null);
  const [problem, setProblem] = useState('');
  const scroll = useRef(0);
  const song = page === 'song' ? songs.find((s) => s.id === id) : undefined;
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
  useEffect(() => setProblem(''), [page, id, sectionId]);

  const finish = () => { player.stop(); setNow(null); requestAnimationFrame(() => scrollTo(0, scroll.current)); };
  const play = (s: Song, from: number, inSet?: Now['set']) => {
    scroll.current = inSet ? 0 : scrollY;
    setProblem('');
    const track = compile(s, getLibrary().patterns, from);
    setNow({ track, song: s, set: inSet });
    player.onEnd = () => { setStopped(null); if (inSet) songEnded(inSet); else finish(); };
    player.play(track, loadBand(s, getLibrary().sounds)).catch((e) => { finish(); setProblem(e.message); });
  };

  const playItem = (list: SetList, item: SetItem) => {
    const s = songs.find((x) => x.id === item.ref);
    if (!s) return;
    setCue({ set: list.id, item: item.id });
    play(s, 0, { id: list.id, item });
  };
  // The next song is lined up and waits for a tap, unless this one runs on.
  const songEnded = ({ id: setId, item }: NonNullable<Now['set']>) => {
    const list = sets.find((s) => s.id === setId)!;
    const next = nextSong(list, songs, item.id);
    setCue(next && { set: setId, item: next.id });
    if (next && item.then === 'continue') playItem(list, next); else finish();
  };

  if (now) {
    const list = now.set && sets.find((s) => s.id === now.set!.id);
    const next = list && nextSong(list, songs, now.set!.item.id);
    return (
      <Playing key={now.set?.item.id} track={now.track} player={player} upNext={songs.find((s) => s.id === next?.ref)?.title ?? 'end'}
        onStop={(at) => { setStopped({ song: now.song.id, section: at }); finish(); scroll.current = 0; }} />
    );
  }
  if (page === 'tv') return <TvScreen />;
  if (show) return <ShowScreen key={show.id} set={show} songs={songs} offline={offline.state} />;
  return (
    <>
      {offline.update && <button className="banner" onClick={() => location.reload()}>New version ready. Tap to update.</button>}
      {(problem || saveError) && <p className="banner" role="alert">{problem || saveError}</p>}
      {page === 'new' ? <PasteScreen />
        : set ? <SetScreen key={set.id} set={set} songs={songs} cue={cue?.set === set.id ? cue.item : null} stopped={stopped} onPlay={(item) => playItem(set, item)} />
        : song && section ? <SectionScreen key={song.id} song={song} section={section} tab={tab} player={player} onPlay={(from) => play(song, from)} />
        : song ? <SongScreen key={song.id} song={song} tab={sectionId} stoppedAt={stopped?.song === song.id ? stopped.section : null} onPlay={(from) => play(song, from)} />
        : <LibraryScreen offline={offline.state} tab={page === 'media' ? 'media' : page === 'sets' || page === 'set' || page === 'show' ? 'sets' : 'songs'} />}
    </>
  );
}

document.addEventListener('gesturestart', (e) => e.preventDefault()); // iPhone pinch zoom
const root = createRoot(document.getElementById('root')!);
const isTv = location.hash.startsWith('#/tv');
if (!isTv) keepThumbsShared();
open(!isTv).then(() => root.render(<App />), (e) => root.render(<p className="banner" role="alert">Couldn't open your songs: {e.message}</p>));
