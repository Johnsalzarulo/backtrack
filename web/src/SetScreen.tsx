// Builds a set and rehearses it. A finished song lines up the next one.
import { useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { songLength } from './engine.ts';
import { newId } from './model.ts';
import type { SetItem, SetList, Song } from './model.ts';
import { AddMedia } from './AddMedia.tsx';
import { FileView, Volume } from './Look.tsx';
import { isVideo, keyOf, plainName, useMedia, useSharing } from './media.ts';
import { Confirm, Rule, Text, clock } from './parts.tsx';
import { useKeepAwake } from './Playing.tsx';
import { videoOf } from './show.ts';
import { UndoButton } from './SongScreen.tsx';
import { editSet, getLibrary, removeDoc } from './store.ts';

const songOf = (item: SetItem, songs: Song[]) => (item.kind === 'song' ? songs.find((s) => s.id === item.ref) : undefined);

// The first song after an item, or the first in the set. Videos and countdowns are skipped for now.
export function nextSong(set: SetList, songs: Song[], after?: string): SetItem | null {
  const from = after === undefined ? 0 : set.items.findIndex((i) => i.id === after) + 1;
  return set.items.slice(from).find((i) => songOf(i, songs)?.sections.length) ?? null;
}

export function setSummary(set: SetList, songs: Song[]) {
  const inSet = set.items.map((i) => songOf(i, songs)).filter((s) => s !== undefined);
  return `${inSet.length} ${inSet.length === 1 ? 'song' : 'songs'}, ${clock(inSet.reduce((n, s) => n + songLength(s), 0))}`;
}

interface Props { set: SetList; songs: Song[]; cue: string | null; stopped: { song: string; section: string } | null; onPlay: (item: SetItem) => void }

export function SetScreen({ set, songs, cue, stopped, onPlay }: Props) {
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState(''); // the video being changed
  const have = useMedia();
  const { files } = useSharing();
  const { videos, countdowns } = getLibrary();
  const newVideos = [...new Set([...have.keys(), ...files?.keys() ?? []])].filter((n) => isVideo(n) && !videos.some((v) => keyOf(v.file) === n)).sort();
  useKeepAwake(); // so the screen is still on when the next song is due
  const cued = set.items.find((i) => i.id === cue && songOf(i, songs)) ?? nextSong(set, songs);
  const cuedSong = cued && songOf(cued, songs);
  const started = cued && cued.id !== nextSong(set, songs)?.id;
  const fix = cuedSong && stopped?.song === cuedSong.id ? cuedSong.sections.find((s) => s.id === stopped.section) : undefined;
  const items = (tag: string, change: (items: SetItem[]) => SetItem[]) => editSet(set.id, tag, (s) => ({ ...s, items: change(s.items) }));
  const move = (from: number, to: number) => items('move', (all) => all.toSpliced(from, 1).toSpliced(to, 0, all[from]));
  const { row, grip } = useDrag(set.items.length, move);
  return (
    <main className="home">
      <nav className="top"><a href="#/sets">← Sets</a><UndoButton id={set.id} /></nav>
      <h1>{set.title}</h1>
      <p className="dim">{setSummary(set, songs)}{set.items.some((i) => i.kind !== 'song') && ', plus videos and countdowns, which play in the show but are skipped here.'}</p>
      {cued && cuedSong && (
        <button className="primary big-button" onClick={() => onPlay(cued)}><span>{started ? 'Next: ' : 'Start: '}{cuedSong.title}</span><span aria-hidden="true">»</span></button>
      )}
      <a className="button" href={`#/show/${set.id}`}>Perform this set</a>
      {fix && <a className="button" href={`#/song/${cuedSong!.id}/${fix.id}`}>Fix {fix.name}</a>}

      <section className="card">
        <Rule>Order</Rule>
        {!set.items.length && <p className="dim">Nothing here yet.</p>}
        <ol className="list">
          {set.items.map((item, i) => {
            const song = songOf(item, songs);
            const video = item.kind === 'video' ? videoOf(item, videos) : undefined;
            const name = song?.title ?? video?.title ?? (item.kind === 'song' ? 'Deleted song' : item.ref);
            const change = (tag: string, values: SetItem['video']) => items(tag, (all) => all.map((x) => (x.id === item.id ? { ...x, video: { ...x.video, ...values } } : x)));
            return (
              <li key={item.id} {...row(i, `${item.id === cued?.id ? 'here ' : ''}${song ? '' : 'other-kind'}${open === item.id ? ' file-open' : ''}`)}>
                <button className="grip" aria-label={`Move ${name}`} {...grip(i)}>≡</button>
                {song
                  ? <a href={`#/song/${song.id}`}><b>{name}</b><span className="dim">{clock(songLength(song))}</span>{item.then && <span className="wide dim">runs into the next song</span>}</a>
                  : <div><b>{name}</b><span className="dim">{item.kind === 'song' ? '' : item.kind}</span></div>}
                {song && !adding && <button aria-label={`Play ${name}`} onClick={() => onPlay(item)}>▶</button>}
                {video && !adding && <button aria-label={`Change ${name}`} aria-expanded={open === item.id} onClick={() => setOpen(open === item.id ? '' : item.id)}>…</button>}
                {adding && <button aria-label={`Remove ${name}`} onClick={() => items('remove', (all) => all.filter((x) => x.id !== item.id))}>×</button>}
                {video && !adding && open === item.id && (
                  <div className="panel">
                    <FileView name={video.file} />
                    <Volume value={video.volume} onChange={(volume) => change('volume', { volume })} />
                    <label className="check"><input type="checkbox" checked={Boolean(video.loop)} onChange={(e) => change('loop', { loop: e.target.checked })} />Repeat until I move on</label>
                    <label className="dim">What to say over it<textarea rows={4} value={video.notes ?? ''} onChange={(e) => change('notes', { notes: e.target.value })} /></label>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
        <button onClick={() => setAdding(!adding)}>{adding ? 'Done' : 'Change songs'}</button>
        {adding && (
          <>
            <p className="dim">Tap to add to the end.</p>
            <div className="grid">{songs.map((s) => (
              <button key={s.id} onClick={() => items(`add ${s.id}`, (all) => [...all, { id: newId(), kind: 'song', ref: s.id }])}>{s.title}</button>
            ))}</div>
            <p className="dim">Videos and countdowns</p>
            <div className="grid">{[...videos.map((v) => ['video', v.title] as const), ...newVideos.map((n) => ['video', n] as const), ...countdowns.map((c) => ['countdown', c.title] as const)].map(([kind, ref]) => (
              <button key={kind + ref} onClick={() => items(`add ${ref}`, (all) => [...all, { id: newId(), kind, ref }])}>{isVideo(ref) ? plainName(ref) : ref}</button>
            ))}</div>
            <p className="dim">Or add a new video.</p>
            <AddMedia accept="video/*" onAdded={(names) => items('add videos', (all) => [...all, ...names.filter(isVideo).map((n) => ({ id: newId(), kind: 'video' as const, ref: keyOf(n) }))])} />
            <p className="dim">The set waits for you after each song. Tick any that should run straight into the next.</p>
            <div>{set.items.map((item) => songOf(item, songs) && (
              <label className="check" key={item.id}>
                <input type="checkbox" checked={item.then === 'continue'} onChange={(e) => items('then', (all) => all.map((x) => {
                  if (x.id !== item.id) return x;
                  const { then: _, ...rest } = x;
                  return e.target.checked ? { ...rest, then: 'continue' } : rest;
                }))} />{songOf(item, songs)!.title}
              </label>
            ))}</div>
          </>
        )}
      </section>

      <section className="card">
        <Rule>Set</Rule>
        <Text label="Name" value={set.title} onChange={(title) => editSet(set.id, 'title', (s) => ({ ...s, title }))} />
        <Confirm ask="Tap again to delete" onConfirm={async () => { await removeDoc(set); location.hash = '#/sets'; }}>Delete set</Confirm>
      </section>
    </main>
  );
}

// Drag a row by its handle, or use the arrow keys on it.
function useDrag(count: number, onMove: (from: number, to: number) => void) {
  const rows = useRef<(HTMLLIElement | null)[]>([]);
  const start = useRef({ y: 0, middles: [] as number[], pointer: 0, grabbed: 0, frame: 0 });
  const [held, setHeld] = useState<{ from: number; to: number; by: number } | null>(null);
  const update = (from: number) => {
    const { y, middles, pointer } = start.current;
    const by = pointer + scrollY - y;
    const at = middles[from] + by;
    const to = middles.filter((m, i) => i !== from && m < at).length;
    setHeld({ from, to, by });
  };
  // Keep scrolling while the row is dragged towards the top or bottom of the screen.
  const follow = (from: number) => {
    const { pointer, grabbed } = start.current;
    const speed = pointer < Math.min(90, grabbed - 10) ? -8 : pointer > Math.max(innerHeight - 90, grabbed + 10) ? 8 : 0;
    if (speed) { scrollBy(0, speed); update(from); }
    start.current.frame = requestAnimationFrame(() => follow(from));
  };
  const drop = (save: boolean) => {
    cancelAnimationFrame(start.current.frame);
    if (save && held && held.from !== held.to) onMove(held.from, held.to);
    setHeld(null);
  };
  return {
    row: (i: number, className: string) => {
      const height = held ? rows.current[held.from]!.offsetHeight : 0;
      const shift = !held ? 0 : i === held.from ? held.by : i > held.from && i <= held.to ? -height : i < held.from && i >= held.to ? height : 0;
      return {
        ref: (e: HTMLLIElement | null) => { rows.current[i] = e; },
        className: `${className}${held?.from === i ? ' held' : ''}`,
        style: held ? { transform: `translateY(${shift}px)` } : undefined,
      };
    },
    grip: (i: number) => ({
      onPointerDown: (e: PointerEvent) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = { y: e.clientY + scrollY, pointer: e.clientY, grabbed: e.clientY, frame: 0, middles: rows.current.slice(0, count).map((r) => { const b = r!.getBoundingClientRect(); return b.top + b.height / 2 + scrollY; }) };
        setHeld({ from: i, to: i, by: 0 });
        follow(i);
      },
      onPointerMove: (e: PointerEvent) => { if (held) { start.current.pointer = e.clientY; update(i); } },
      onPointerUp: () => drop(true),
      onPointerCancel: () => drop(false),
      onKeyDown: (e: KeyboardEvent) => {
        const to = i + (e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0);
        if (to !== i && to >= 0 && to < count) { e.preventDefault(); onMove(i, to); }
      },
    }),
  };
}
