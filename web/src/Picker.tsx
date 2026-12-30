// Finding an image or video by eye, name, or tag, and giving it to a part.
import { useState } from 'react';
import { AddMedia } from './AddMedia.tsx';
import { isMedia, isVideo, keyOf, plainName, songMedia, useMedia, useSharing } from './media.ts';
import type { Section, SetList, Song, Visuals } from './model.ts';
import { Search, hasWords } from './parts.tsx';
import { videoOf } from './show.ts';
import { edit, getLibrary, useStore } from './store.ts';
import { Thumb } from './thumbs.tsx';

// The songs and sets that use a file.
export const usersOf = (name: string, songs: Song[], sets: SetList[]) => [
  ...songs.filter((s) => songMedia(s).some((n) => keyOf(n) === keyOf(name))),
  ...sets.filter((s) => s.items.some((i) => i.kind === 'video' && keyOf(videoOf(i, getLibrary().videos)?.file ?? '') === keyOf(name))),
];

// Search, tags, and "unused only". Used by the picker and the Media tab.
export function useFinder(names: string[], isUsed: (name: string) => boolean, tagging = false) { // tagging: can show only the untagged
  const { tags } = useStore();
  const [typed, setTyped] = useState('');
  const [tag, setTag] = useState('');
  const [unused, setUnused] = useState(false);
  const [bare, setBare] = useState(false);
  const untagged = names.filter((n) => !tags[keyOf(n)]).length;
  const every = [...new Set(names.flatMap((n) => tags[keyOf(n)] ?? []))].sort();
  const chosen = every.includes(tag) ? tag : '';
  const shown = names.filter((n) => {
    const own = tags[keyOf(n)] ?? [];
    return hasWords(`${n} ${own.join(' ')}`, typed) && !(bare && own.length) && (!chosen || own.includes(chosen)) && !(unused && isUsed(n));
  });
  const controls = (
    <div className="finder">
      <Search label="Search" placeholder="Search names and tags" value={typed} onChange={setTyped} />
      <div className="tags">
        <button aria-pressed={unused} onClick={() => setUnused(!unused)}>Unused only</button>
        {tagging && <button aria-pressed={bare} onClick={() => { setBare(!bare); setTag(''); }}>No tags ({untagged})</button>}
        {every.map((t) => <button key={t} aria-pressed={t === chosen} onClick={() => { setTag(t === chosen ? '' : t); setBare(false); }}>{t}</button>)}
      </div>
      {!shown.length && names.length > 0 && <p className="dim">{bare && !untagged ? 'Everything has a tag.' : 'Nothing matches.'}</p>}
    </div>
  );
  return { shown, controls };
}

// Leaves out settings that match the default, so the song's own choice applies.
export function setLook(song: Song, section: Section, tag: string, values: Visuals) {
  edit(song.id, `${section.id} look ${tag}`, (s) => ({ ...s, sections: s.sections.map((x) => (x.id !== section.id ? x : {
    ...x, visuals: Object.fromEntries(Object.entries({ ...x.visuals, ...values }).filter(([, v]) => v !== undefined && !(Array.isArray(v) && !v.length))),
  })) }));
}

// What a part shows now, with a way to add and remove.
export function PartMedia({ song, section, open, short, onOpen }: { song: Song; section: Section; open: boolean; short?: boolean; onOpen: (open: boolean) => void }) {
  const have = useMedia();
  const { files } = useSharing();
  const { visuals: images = [], videoClip } = section.visuals;
  const missing = (name: string) => !have.has(keyOf(name)) && !files?.has(keyOf(name));
  // An image joins the list. A part has one video, so a new one takes its place.
  const add = (names: string[]) => {
    const video = names.findLast(isVideo);
    const more = names.filter((n) => !isVideo(n));
    setLook(song, section, 'media', { ...(video && { videoClip: video }), ...(more.length && { visuals: [...images, ...more] }) });
  };
  const tile = (name: string, label: string, remove: () => void, key: string) => (
    <li key={key}><Thumb name={name} /><span className="name">{plainName(name)}{missing(name) && <span className="dim"> (missing)</span>}</span><button aria-label={label} onClick={remove}>×</button></li>
  );
  return (
    <>
      {(videoClip || images.length > 0) && (
        <ul className="tiles chosen">
          {videoClip && tile(videoClip, 'Remove video', () => setLook(song, section, 'clip', { videoClip: undefined, videoClipVolume: undefined }), 'video')}
          {images.map((name, i) => tile(name, `Remove ${name}`, () => setLook(song, section, 'images', { visuals: images.toSpliced(i, 1) }), name + i))}
        </ul>
      )}
      <button className="add" aria-expanded={open} aria-label={short && !open ? `Add an image, GIF, or video to ${section.name}` : undefined} onClick={() => onOpen(!open)}>{open ? 'Done' : short ? '+ Add' : 'Add an image, GIF, or video'}</button>
      {open && <Picker song={song} section={section} onPick={add} />}
    </>
  );
}

function Picker({ song, section, onPick }: { song: Song; section: Section; onPick: (names: string[]) => void }) {
  const { songs, sets } = useStore();
  const have = useMedia();
  const { files } = useSharing();
  const chosen = new Set(songMedia({ ...song, sections: [section] }).map(keyOf));
  const known = [...new Map([...songs.flatMap(songMedia), ...files?.keys() ?? [], ...have.keys()].reverse().map((n) => [keyOf(n), n])).values()]
    .filter((n) => isMedia(n) && !chosen.has(keyOf(n))).sort((x, y) => keyOf(x).localeCompare(keyOf(y)));
  const taken = new Set(known.filter((n) => usersOf(n, songs, sets).some((u) => u.id !== song.id)));
  const inSong = new Set(songMedia(song).map(keyOf));
  const { shown, controls } = useFinder(known, (n) => taken.has(n) || inSong.has(keyOf(n)));
  return (
    <>
      <AddMedia onAdded={onPick} />
      {controls}
      {taken.size > 0 && <p className="dim"><span className="dot" aria-hidden="true" /> Already used in another song or set</p>}
      <div className="tiles">
        {[...shown.filter((n) => !taken.has(n)), ...shown.filter((n) => taken.has(n))].map((n) => (
          <button key={n} className={taken.has(n) ? 'taken' : ''} onClick={() => onPick([n])}><Thumb name={n} /><span className="name">{plainName(n)}</span>{taken.has(n) && <span className="dot" role="img" aria-label="already used" />}</button>
        ))}
      </div>
    </>
  );
}

// Every part of a song at once, so the gaps are easy to see and fill.
export function SongLooks({ song }: { song: Song }) {
  const [open, setOpen] = useState('');
  const filled = song.sections.filter((s) => s.visuals.videoClip || s.visuals.visuals?.length).length;
  return (
    <>
      <p className="dim">{filled} of {song.sections.length} parts have an image or video. The rest show the song's style.</p>
      <ol className="looks">
        {song.sections.map((s) => (
          <li key={s.id}>
            <a href={`#/song/${song.id}/${s.id}/visuals`}><b>{s.name}</b><span className="dim">{s.lyrics.split('\n').find((l) => l.trim()) ?? 'No lyrics'}</span></a>
            <PartMedia song={song} section={s} short open={open === s.id} onOpen={(o) => setOpen(o ? s.id : '')} />
          </li>
        ))}
      </ol>
    </>
  );
}
