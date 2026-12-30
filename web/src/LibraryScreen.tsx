import { useRef, useState } from 'react';
import { songLength } from './engine.ts';
import { lyricDelay } from './Playing.tsx';
import { Rule, clock } from './parts.tsx';
import { addSong, deletedSongs, makeBackup, restoreBackup, useStore } from './store.ts';
import type { Song } from './model.ts';

export function LibraryScreen({ offline }: { offline: string }) {
  const { songs } = useStore();
  const [delay, setDelay] = useState(lyricDelay.get());
  const [message, setMessage] = useState('');
  const [deleted, setDeleted] = useState<Song[] | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const nudge = (by: number) => { const ms = Math.min(1000, Math.max(0, delay + by)); lyricDelay.set(ms); setDelay(ms); };
  const backup = async () => {
    const name = `backtrack-${new Date().toISOString().slice(0, 10)}.json`;
    const saved = new File([makeBackup()], name, { type: 'application/json' });
    if (navigator.canShare?.({ files: [saved] })) { await navigator.share({ files: [saved] }).catch(() => {}); return; }
    const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(saved), download: name });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  const restore = async (chosen?: File) => {
    if (!chosen) return;
    try { setMessage(`Put back ${await restoreBackup(await chosen.text())} songs.`); } catch (e) { setMessage((e as Error).message); }
  };
  return (
    <main className="home">
      <div className="rule">BackTrack</div>
      <svg className="art" viewBox="0 0 340 70" aria-hidden="true">
        <g stroke="#6f8cff"><circle cx="35" cy="35" r="28" /><circle cx="46" cy="35" r="28" /><circle cx="57" cy="35" r="28" /><circle cx="68" cy="35" r="28" /></g>
        <path stroke="#2fe08a" d="M112 60Q118 8 132 8T152 40H196L206 60" />
        <path stroke="#ff4b55" d="M218 35h12l4-14 5 26 6-34 6 40 5-24 4 6h12" />
        <g stroke="#fff"><circle cx="308" cy="35" r="28" /><path d="M308 35 324 16" /></g>
      </svg>
      <ol className="list">
        {songs.map((s) => (
          <li key={s.id}><a href={`#/song/${s.id}`}><b>{s.title}</b><span>{clock(songLength(s))}</span><span className="wide dim">{s.bpm} BPM{s.key && `, ${s.key}`}</span></a></li>
        ))}
      </ol>
      <a className="button primary" href="#/new">Add a song from Notes</a>

      <section className="card">
        <Rule>This device</Rule>
        <dl className="rows"><dt>Offline</dt><dd>{offline}</dd></dl>
        <p className="dim">Edits stay on this device for now. Save a backup now and then until syncing is built.</p>
        <div className="pair">
          <button onClick={backup}>Save a backup</button>
          <button onClick={() => file.current?.click()}>Use a backup</button>
        </div>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => { restore(e.target.files?.[0]); e.target.value = ''; }} />
        {message && <p>{message}</p>}
        <button onClick={async () => setDeleted(deleted ? null : await deletedSongs())}>{deleted ? 'Hide' : 'Show'} deleted songs</button>
        {deleted && (deleted.length
          ? <div className="grid">{deleted.map((s) => <button key={s.id} onClick={() => { addSong(s); setDeleted(deleted.filter((d) => d !== s)); }}>Bring back {s.title}</button>)}</div>
          : <p className="dim">None.</p>)}
      </section>
      <section className="card">
        <Rule>Lyric delay</Rule>
        <p className="dim">If the words change before you hear them on a Bluetooth speaker, turn this up.</p>
        <div className="row"><button aria-label="Less delay" onClick={() => nudge(-50)}>−</button><output>{delay} ms</output><button aria-label="More delay" onClick={() => nudge(50)}>+</button></div>
      </section>
    </main>
  );
}
