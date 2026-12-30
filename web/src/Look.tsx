// Choosing what the audience sees, with a moving preview.
import { useEffect, useRef, useState } from 'react';
import { compile, songLength } from './engine.ts';
import { addMedia, fetchMedia, getMedia, isMedia, isVideo, keyOf, plainName, songMedia, useMedia, useSharing } from './media.ts';
import type { Section, SetList, Song, Visuals } from './model.ts';
import { Choice, Levels, Rule } from './parts.tsx';
import { videoOf } from './show.ts';
import { Stage } from './stage.ts';
import { getLibrary, useStore } from './store.ts';
import { tvShape } from './tvWindow.ts';
import { EFFECTS, STYLES } from './visuals.ts';

// Runs silently at the song's own speed, over and over.
export function Preview({ song, section }: { song: Song; section?: Section }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(!open)}>{open ? 'Hide preview' : 'Preview'}</button>
      {open && <Moving song={song} section={section} />}
    </>
  );
}

function Moving({ song, section }: { song: Song; section?: Section }) {
  const root = useRef<HTMLDivElement>(null);
  const began = useRef(performance.now());
  const have = useMedia();
  const names = [...new Set((section ? [section] : song.sections).flatMap((s) => songMedia({ ...song, sections: [s] })).map(keyOf))];
  const here = names.filter((n) => have.has(n)).join('/');
  useEffect(() => { fetchMedia(names); }, [names.join('/')]);
  useEffect(() => {
    const stage = new Stage(root.current!);
    const shown = { ...song, countIn: 0, sections: section ? [section] : song.sections };
    const length = songLength(shown);
    stage.set({ kind: 'song', track: compile(shown, getLibrary().patterns) });
    let frame = 0;
    const draw = () => { stage.draw(true, ((performance.now() - began.current) / 1000) % length); frame = requestAnimationFrame(draw); };
    draw();
    return () => { cancelAnimationFrame(frame); stage.close(); };
  }, [song, section, here]);
  return <div className="preview" style={{ aspectRatio: tvShape() }} ref={root} />;
}

// The songs and sets that use a file.
export const usersOf = (name: string, songs: Song[], sets: SetList[]) => [
  ...songs.filter((s) => songMedia(s).some((n) => keyOf(n) === keyOf(name))),
  ...sets.filter((s) => s.items.some((i) => i.kind === 'video' && keyOf(videoOf(i, getLibrary().videos)?.file ?? '') === keyOf(name))),
];

export function SectionLook({ song, section, onChange }: { song: Song; section: Section; onChange: (tag: string, visuals: Visuals) => void }) {
  const { songs, sets } = useStore();
  const have = useMedia();
  const { files } = useSharing();
  const [adding, setAdding] = useState(false);
  const v = section.visuals;
  const images = v.visuals ?? [];
  // Leaves out settings that match the default, so the song's own choice applies.
  const set = (tag: string, values: Visuals) => onChange(tag, Object.fromEntries(Object.entries({ ...v, ...values }).filter(([, x]) => x !== undefined && !(Array.isArray(x) && !x.length))));
  const missing = (name: string) => !have.has(keyOf(name)) && !files?.has(keyOf(name)) && <span className="wide dim">not on this device</span>;
  // An image joins the list. A section has one video, so a new one takes its place.
  const add = (names: string[]) => {
    const video = names.findLast(isVideo);
    const more = names.filter((n) => !isVideo(n));
    set('media', { ...(video && { videoClip: video }), ...(more.length && { visuals: [...images, ...more] }) });
  };
  const known = [...new Map([...songs.flatMap(songMedia), ...files?.keys() ?? [], ...have.keys()].reverse().map((n) => [keyOf(n), n])).values()].filter((n) => isMedia(n) && !images.some((i) => keyOf(i) === keyOf(n)) && keyOf(n) !== keyOf(v.videoClip ?? '')).sort((x, y) => keyOf(x).localeCompare(keyOf(y)));
  const taken = new Set(adding ? known.filter((n) => usersOf(n, songs, sets).some((u) => u.id !== song.id)) : []);
  const fresh = known.filter((n) => !taken.has(n));
  return (
    <section className="card">
      <Rule>Visuals</Rule>
      <Choice label="Style" value={v.visualizer ?? ''} options={{ '': `Same as song (${STYLES[song.visuals.visualizer ?? 'constellation']})`, ...STYLES }} onChange={(s) => set('style', { visualizer: s || undefined })} />
      <Choice label="Effect" value={v.visualEffect ?? 'none'} options={EFFECTS} onChange={(e) => set('effect', { visualEffect: e === 'none' ? undefined : e })} />
      {v.videoClip && (
        <><ol className="list"><li><div><b>{v.videoClip}</b><span className="dim">video</span>{missing(v.videoClip)}</div><button aria-label="Remove video" onClick={() => set('clip', { videoClip: undefined, videoClipVolume: undefined })}>×</button></li></ol>
          <Volume value={v.videoClipVolume ?? 100} onChange={(volume) => set('volume', { videoClipVolume: volume })} /></>
      )}
      {images.length > 0 && (
        <>
          <p className="dim">Images cover the drawn style.</p>
          <ol className="list">
            {images.map((name, i) => <li key={name + i}><div><b>{name}</b>{missing(name)}</div><button aria-label={`Remove ${name}`} onClick={() => set('images', { visuals: images.toSpliced(i, 1) })}>×</button></li>)}
          </ol>
          {images.length > 1 && <Choice label="Change" value={v.visualMode ?? 'bar'} options={{ bar: 'Every bar', beat: 'Every beat' }} onChange={(visualMode) => set('every', { visualMode })} />}
        </>
      )}
      <button onClick={() => setAdding(!adding)}>{adding ? 'Done' : 'Add an image, GIF, or video'}</button>
      {adding && (
        <>
          <AddMedia onAdded={add} />
          {taken.size > 0 && <p className="dim"><span className="dot" aria-hidden="true" /> Already used in another song or set</p>}
          <div className="grid">
            {[...fresh, ...taken].map((n) => <button key={n} className={taken.has(n) ? 'taken' : ''} onClick={() => add([n])}>{plainName(n)}{isVideo(n) && ' ▶'}{taken.has(n) && <span className="dot" role="img" aria-label="already used" />}</button>)}
          </div>
        </>
      )}
      <Preview song={song} section={section} />
    </section>
  );
}

export const Volume = ({ value, onChange }: { value: number; onChange: (v: number) => void }) =>
  <Levels label="Volume" value={Math.round(value / 25)} names={['Off', '25', '50', '75', '100']} onChange={(i) => onChange(i * 25)} />;

// Shows one file, downloading it first if needed.
export function FileView({ name }: { name: string }) {
  const here = useMedia().has(keyOf(name));
  const { getting, state } = useSharing();
  const [url, setUrl] = useState('');
  useEffect(() => { if (!here) fetchMedia([name]); }, [name, here]);
  useEffect(() => {
    if (!here) return;
    let made = '';
    let gone = false;
    getMedia(name).then((blob) => { if (blob && !gone) { made = URL.createObjectURL(blob); setUrl(made); } });
    return () => { gone = true; URL.revokeObjectURL(made); setUrl(''); };
  }, [name, here]);
  if (!url) return <p className="dim">{getting ? `Downloading, ${getting.percent}%` : here ? 'Opening…' : state === 'on' ? 'This file is missing.' : "This file isn't on this device."}</p>;
  return isVideo(name) ? <video className="file" src={url} controls playsInline /> : <img className="file" src={url} alt={name} />;
}

// Copies files onto this device, and shares them. With a folder, takes only the wanted ones.
export function AddMedia({ folder, wanted, accept = 'image/*,video/*', label = 'From this device', onAdded }: { folder?: boolean; label?: string; wanted?: string[]; accept?: string; onAdded?: (names: string[]) => void }) {
  const [message, setMessage] = useState('');
  const pick = async (list: FileList | null) => {
    const keys = wanted && new Set(wanted.map(keyOf));
    const files = [...list ?? []].filter((f) => isMedia(f.name) && (!keys || keys.has(keyOf(f.name))));
    if (!files.length) { setMessage(!list?.length ? '' : wanted ? 'None of the missing files are in there.' : "Those can't be used. Try GIF, PNG, JPG, WebP, MP4, or MOV."); return; }
    const count = `${files.length} ${files.length === 1 ? 'file' : 'files'}`;
    setMessage(`Copying ${count}…`);
    try {
      const names = await addMedia(files, folder);
      setMessage(`Added ${count}.`);
      onAdded?.(names);
    } catch (e) { setMessage(`Couldn't save them: ${(e as Error).message}`); }
  };
  return (
    <>
      <label className="button">{folder ? 'Pick your BackTrack folder' : label}
        <input type="file" hidden multiple accept={folder ? undefined : accept} {...(folder ? { webkitdirectory: '' } : {})} onChange={(e) => { pick(e.target.files); e.target.value = ''; }} />
      </label>
      {message && <p className="dim" role="status">{message}</p>}
    </>
  );
}
