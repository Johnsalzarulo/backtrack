import { useRef, useState } from 'react';
import { songLength } from './engine.ts';
import { lyricDelay } from './Playing.tsx';
import { Rule, clock } from './parts.tsx';
import { addDoc, deletedDocs, makeBackup, restoreBackup, settle, sync, useStore } from './store.ts';
import type { SyncState } from './store.ts';
import { newId } from './model.ts';
import type { Doc } from './model.ts';
import { MediaScreen } from './MediaScreen.tsx';
import { setSummary } from './SetScreen.tsx';

const SYNC: Record<SyncState, string> = {
  off: "not set up yet, so edits stay on this device",
  login: 'log in to share songs between devices',
  waiting: 'edits waiting to be shared',
  syncing: 'sharing…',
  done: 'up to date on every device',
  offline: 'no internet, edits will be shared later',
  failed: "couldn't reach the server, will try again",
};
const when = (at: number) => (at ? new Date(at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'never');

export function LibraryScreen({ offline, tab }: { offline: string; tab: 'songs' | 'sets' | 'media' }) {
  const { songs, sets, clashes, syncState } = useStore();
  const [delay, setDelay] = useState(lyricDelay.get());
  const [message, setMessage] = useState('');
  const [deleted, setDeleted] = useState<Doc[] | null>(null);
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
    try { setMessage(`Put back ${await restoreBackup(await chosen.text())} songs, and any sets.`); } catch (e) { setMessage((e as Error).message); }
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
      {clashes.map((c) => (
        <section className="card clash" key={c.id}>
          <Rule>Pick one</Rule>
          <p>{c.song.title} was changed on two devices. The one you don't pick goes into its history.</p>
          <div className="pair">
            <button onClick={() => settle(c.id, 'mine')}>{c.deleted ? 'Delete it' : 'Keep this one'}<small>here, {when(c.updatedAt)}</small></button>
            <button onClick={() => settle(c.id, 'other')}>{c.other!.deleted ? 'Delete it' : 'Use the other'}<small>elsewhere, {when(c.other!.updatedAt)}</small></button>
          </div>
        </section>
      ))}
      <nav className="levels" aria-label="Library">
        <a className="button" aria-current={tab === 'songs' ? 'page' : undefined} href="#/">Songs</a>
        <a className="button" aria-current={tab === 'sets' ? 'page' : undefined} href="#/sets">Sets</a>
        <a className="button" aria-current={tab === 'media' ? 'page' : undefined} href="#/media">Media</a>
      </nav>
      {tab === 'media' && <MediaScreen />}
      {tab === 'sets' && (
        <>
          <ol className="list">
            {sets.map((s) => <li key={s.id}><a href={`#/set/${s.id}`}><b>{s.title}</b><span className="wide dim">{setSummary(s, songs)}</span></a></li>)}
          </ol>
          <button className="primary" onClick={() => { const id = newId(); addDoc({ id, title: 'New set', items: [] }); location.hash = `#/set/${id}`; }}>Make a set</button>
        </>
      )}
      {tab === 'songs' && <ol className="list">
        {songs.map((s) => (
          <li key={s.id}><a href={`#/song/${s.id}`}><b>{s.title}</b><span>{clock(songLength(s))}</span><span className="wide dim">{s.bpm} BPM{s.key && `, ${s.key}`}</span></a></li>
        ))}
      </ol>}
      {tab === 'songs' && <a className="button primary" href="#/new">Add a song from Notes</a>}

      {tab !== 'media' && <><section className="card">
        <Rule>This device</Rule>
        <dl className="rows"><dt>Offline</dt><dd>{offline}</dd><dt>Sync</dt><dd>{SYNC[syncState]}</dd></dl>
        {syncState === 'login' && <a className="button primary" href="/api/auth/login">Log in with Vercel</a>}
        {(syncState === 'failed' || syncState === 'offline' || syncState === 'waiting') && <button onClick={sync}>Try now</button>}
        {syncState === 'off' && <p className="dim">Save a backup now and then until it is.</p>}
        <div className="pair">
          <button onClick={backup}>Save a backup</button>
          <button onClick={() => file.current?.click()}>Use a backup</button>
        </div>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => { restore(e.target.files?.[0]); e.target.value = ''; }} />
        {message && <p>{message}</p>}
        <button onClick={() => setDeleted(deleted ? null : deletedDocs())}>{deleted ? 'Hide' : 'Show'} deleted songs and sets</button>
        {deleted && (deleted.length
          ? <div className="grid">{deleted.map((s) => <button key={s.id} onClick={() => { addDoc(s); setDeleted(deleted.filter((d) => d !== s)); }}>Bring back {s.title}</button>)}</div>
          : <p className="dim">None.</p>)}
      </section>
      <section className="card">
        <Rule>Lyric delay</Rule>
        <p className="dim">If the words change before you hear them on a Bluetooth speaker, turn this up.</p>
        <div className="row"><button aria-label="Less delay" onClick={() => nudge(-50)}>−</button><output>{delay} ms</output><button aria-label="More delay" onClick={() => nudge(50)}>+</button></div>
      </section></>}
    </main>
  );
}
