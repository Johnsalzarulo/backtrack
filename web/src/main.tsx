import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Player, compile, loadBand } from './engine.ts';
import type { Track } from './engine.ts';
import { LibraryScreen } from './LibraryScreen.tsx';
import type { Song } from './model.ts';
import { PasteScreen } from './PasteScreen.tsx';
import { Playing } from './Playing.tsx';
import { SectionScreen } from './SectionScreen.tsx';
import { SongScreen } from './SongScreen.tsx';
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

function App() {
  const { songs, saveError } = useStore();
  const [page, id, sectionId] = useRoute();
  const offline = useOffline();
  const [track, setTrack] = useState<Track | null>(null);
  const [stopped, setStopped] = useState<{ song: string; section: string } | null>(null);
  const [problem, setProblem] = useState('');
  const scroll = useRef(0);
  const song = page === 'song' ? songs.find((s) => s.id === id) : undefined;
  const section = song?.sections.find((s) => s.id === sectionId);

  // Get the sounds ready before play is tapped.
  useEffect(() => { if (song) loadBand(song, getLibrary().sounds).catch(() => {}); }, [song]);
  useEffect(() => setProblem(''), [page, id, sectionId]);

  const finish = () => { player.stop(); setTrack(null); requestAnimationFrame(() => scrollTo(0, scroll.current)); };
  const play = (s: Song, from: number) => {
    scroll.current = scrollY;
    setProblem('');
    const next = compile(s, getLibrary().patterns, from);
    setTrack(next);
    player.onEnd = () => { setStopped(null); finish(); };
    player.play(next, loadBand(s, getLibrary().sounds)).catch((e) => { finish(); setProblem(e.message); });
  };

  if (track && song) return <Playing track={track} player={player} onStop={(at) => { setStopped({ song: song.id, section: at }); finish(); scroll.current = 0; }} />;
  return (
    <>
      {offline.update && <button className="banner" onClick={() => location.reload()}>New version ready. Tap to update.</button>}
      {(problem || saveError) && <p className="banner" role="alert">{problem || saveError}</p>}
      {page === 'new' ? <PasteScreen />
        : song && section ? <SectionScreen key={section.id} song={song} section={section} onPlay={(from) => play(song, from)} />
        : song ? <SongScreen song={song} stoppedAt={stopped?.song === song.id ? stopped.section : null} onPlay={(from) => play(song, from)} />
        : <LibraryScreen offline={offline.state} />}
    </>
  );
}

document.addEventListener('gesturestart', (e) => e.preventDefault()); // iPhone pinch zoom
const root = createRoot(document.getElementById('root')!);
open().then(() => root.render(<App />), (e) => root.render(<p className="banner" role="alert">Couldn't open your songs: {e.message}</p>));
