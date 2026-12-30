// Choosing what the audience sees, with a moving preview.
import { useEffect, useRef, useState } from 'react';
import { compile, songLength } from './engine.ts';
import { addMedia, isMedia, keyOf, songMedia, useMedia } from './media.ts';
import type { Section, Song, Visuals } from './model.ts';
import { Choice, Rule } from './parts.tsx';
import { Stage } from './stage.ts';
import { getLibrary, useStore } from './store.ts';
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
  useEffect(() => {
    const stage = new Stage(root.current!);
    const shown = { ...song, countIn: 0, sections: section ? [section] : song.sections };
    const length = songLength(shown);
    stage.set({ kind: 'song', track: compile(shown, getLibrary().patterns) });
    let frame = 0;
    const draw = () => { stage.draw(true, ((performance.now() - began.current) / 1000) % length); frame = requestAnimationFrame(draw); };
    draw();
    return () => { cancelAnimationFrame(frame); stage.close(); };
  }, [song, section]);
  return <div className="preview" ref={root} />;
}

export function SectionLook({ song, section, onChange }: { song: Song; section: Section; onChange: (tag: string, visuals: Visuals) => void }) {
  const { songs } = useStore();
  const have = useMedia();
  const [adding, setAdding] = useState(false);
  const v = section.visuals;
  const images = v.visuals ?? [];
  // Leaves out settings that match the default, so the song's own choice applies.
  const set = (tag: string, values: Visuals) => onChange(tag, Object.fromEntries(Object.entries({ ...v, ...values }).filter(([, x]) => x !== undefined && !(Array.isArray(x) && !x.length))));
  const missing = (name: string) => !have.has(keyOf(name)) && <span className="wide dim">not on this device</span>;
  const known = [...new Map([...songs.flatMap(songMedia), ...have].map((n) => [keyOf(n), n])).values()].filter((n) => !images.includes(n) && isMedia(n) && !/\.(mp4|mov|m4v|webm)$/i.test(n)).sort();
  return (
    <section className="card">
      <Rule>Visuals</Rule>
      <Choice label="Style" value={v.visualizer ?? ''} options={{ '': `Same as song (${STYLES[song.visuals.visualizer ?? 'constellation']})`, ...STYLES }} onChange={(s) => set('style', { visualizer: s || undefined })} />
      <Choice label="Effect" value={v.visualEffect ?? 'none'} options={EFFECTS} onChange={(e) => set('effect', { visualEffect: e === 'none' ? undefined : e })} />
      {v.videoClip && (
        <ol className="list"><li><div><b>{v.videoClip}</b><span className="dim">video</span>{missing(v.videoClip)}</div><button aria-label="Remove video" onClick={() => set('clip', { videoClip: undefined, videoClipVolume: undefined })}>×</button></li></ol>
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
      <button onClick={() => setAdding(!adding)}>{adding ? 'Done' : 'Add an image or GIF'}</button>
      {adding && (
        <>
          <AddMedia onAdded={(names) => set('images', { visuals: [...images, ...names.filter((n) => !/\.(mp4|mov|m4v|webm)$/i.test(n))] })} />
          <div className="grid">{known.map((n) => <button key={n} onClick={() => set('images', { visuals: [...images, n] })}>{n.replace(/\.\w+$/, '')}</button>)}</div>
        </>
      )}
      <Preview song={song} section={section} />
    </section>
  );
}

// Copies files onto this device. With a folder, takes only the wanted ones.
export function AddMedia({ folder, wanted, onAdded }: { folder?: boolean; wanted?: string[]; onAdded?: (names: string[]) => void }) {
  const [message, setMessage] = useState('');
  const pick = async (list: FileList | null) => {
    const keys = wanted && new Set(wanted.map(keyOf));
    const files = [...list ?? []].filter((f) => isMedia(f.name) && (!keys || keys.has(keyOf(f.name))));
    if (!files.length) { setMessage(list?.length ? 'None of those files are needed here.' : ''); return; }
    setMessage(`Copying ${files.length} files…`);
    try {
      await addMedia(files);
      setMessage(`Added ${files.length}.`);
      onAdded?.(files.map((f) => f.name));
    } catch (e) { setMessage(`Couldn't save them: ${(e as Error).message}`); }
  };
  return (
    <>
      <label className="button">{folder ? 'Pick your BackTrack folder' : 'From this device'}
        <input type="file" hidden multiple accept={folder ? undefined : 'image/*'} {...(folder ? { webkitdirectory: '' } : {})} onChange={(e) => { pick(e.target.files); e.target.value = ''; }} />
      </label>
      {message && <p className="dim" role="status">{message}</p>}
    </>
  );
}
