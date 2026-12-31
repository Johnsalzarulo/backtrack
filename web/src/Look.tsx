// Choosing what the audience sees, with a moving preview.
import { useEffect, useRef, useState } from 'react';
import { compile, songLength } from './engine.ts';
import { fetchMedia, getMedia, isVideo, keyOf, songMedia, useMedia, useSharing } from './media.ts';
import { chosen, songWords } from './model.ts';
import type { Section, Song, Visuals } from './model.ts';
import { Choice, Levels, Rule } from './parts.tsx';
import { PartMedia, setLook } from './Picker.tsx';
import { Stage } from './stage.ts';
import { getLibrary } from './store.ts';
import { tvPicture, tvShape } from './tvWindow.ts';
import { EFFECTS, SCENES } from './visuals.ts';
import { BACKGROUNDS, WORDS, backgroundOf } from './words.ts';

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
    stage.fit({ ...tvPicture(), edges: 0 });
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

// The scene and the words. A part can also leave any of it the same as the song.
export function SceneWords({ visuals, song, onChange }: { visuals: Visuals; song?: Visuals; onChange: (visuals: Visuals) => void }) {
  const mine = chosen(visuals);
  const names = Object.fromEntries(Object.entries(WORDS).map(([k, { name }]) => [k, name]));
  const words = mine.words ?? songWords(song ?? {}, visuals);
  const same = (name: string): Record<string, string> => (song ? { '': `Same as song (${name})` } : {});
  return (
    <>
      <Choice label="Scene" value={mine.scene ?? (song ? '' : 'constellation')} options={{ ...same(SCENES[chosen(song ?? {}).scene ?? 'constellation']), ...SCENES }} onChange={(s) => onChange({ visualizer: s || undefined, words: mine.words })} />
      <Choice label="Words" value={mine.words ?? (song ? '' : 'none')} options={{ ...same(names[songWords(song ?? {}, visuals)]), ...names }} onChange={(s) => onChange({ visualizer: mine.scene, words: s || undefined })} />
      {words !== 'none' && <Choice label="Background" value={visuals.outline ?? (song ? '' : backgroundOf(words))} options={{ ...same(BACKGROUNDS[backgroundOf(words, song?.outline)]), ...BACKGROUNDS }} onChange={(s) => onChange({ outline: s || undefined })} />}
    </>
  );
}

export function SectionLook({ song, section }: { song: Song; section: Section }) {
  const [adding, setAdding] = useState(false);
  const v = section.visuals;
  const set = (tag: string, values: Visuals) => setLook(song, section, tag, values);
  return (
    <section className="card">
      <Rule>Visuals</Rule>
      <PartMedia song={song} section={section} open={adding} onOpen={setAdding} />
      {v.videoClip && <Volume value={v.videoClipVolume ?? 100} onChange={(volume) => set('volume', { videoClipVolume: volume })} />}
      {(v.visuals?.length ?? 0) > 1 && <Choice label="Change" value={v.visualMode ?? 'bar'} options={{ bar: 'Every bar', beat: 'Every beat' }} onChange={(visualMode) => set('every', { visualMode })} />}
      <SceneWords visuals={v} song={song.visuals} onChange={(values) => set('style', values)} />
      {(v.visuals?.length ?? 0) > 0 && <p className="dim">Images cover the scene. Words go on top.</p>}
      <Choice label="Effect" value={v.visualEffect ?? 'none'} options={EFFECTS} onChange={(e) => set('effect', { visualEffect: e === 'none' ? undefined : e })} />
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
