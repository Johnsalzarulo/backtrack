import { useEffect, useState } from 'react';
import { barCount, songLength } from './engine.ts';
import { INKS, barsOf, isSong, newId, progressionOf } from './model.ts';
import type { Section, Song, Visuals } from './model.ts';
import { Choice, Confirm, Number, Row, Rule, Tabs, Text, clock } from './parts.tsx';
import { canUndo, edit, getLibrary, removeDoc, undoEdit, versionsOf } from './store.ts';
import type { Version } from './store.ts';
import { Preview, SceneWords } from './Look.tsx';
import { SongLooks } from './Picker.tsx';

export function UndoButton({ id }: { id: string }) {
  return <button disabled={!canUndo(id)} onClick={() => undoEdit(id)}>Undo</button>;
}

export const chordLine = (song: Song, section: Section) => progressionOf(song, section).chords.map((c) => c.symbol + (c.bars > 1 ? `×${c.bars}` : '')).join(' ');

const TABS = { '': 'Parts', sound: 'Sound', visuals: 'Visuals', details: 'Details' };

export function SongScreen({ song, tab, onPlay }: { song: Song; tab: string; onPlay: (from: number) => void }) {
  const now = tab in TABS ? tab : '';
  const [details, setDetails] = useState(false);
  const set = (tag: string, values: Partial<Song>) => edit(song.id, tag, (s) => ({ ...s, ...values }));
  const look = (values: Visuals) => edit(song.id, 'visuals', (s) => ({ ...s, visuals: { ...s.visuals, ...values } }));
  const addSection = () => edit(song.id, 'add', (s) => {
    const last = s.sections.at(-1);
    const added: Section = last
      ? { ...last, id: newId(), name: 'New part', lyrics: '', visuals: {} }
      : { id: newId(), name: 'Verse 1', progression: 'new', repeats: 1, lyrics: '', pattern: 'Backbeat 8ths', pad: 1, bass: 1, visuals: {} };
    return { ...s, progressions: last ? s.progressions : [{ id: 'new', name: 'Verse', chords: [{ symbol: 'C', bars: 4 }] }], sections: [...s.sections, added] };
  });
  return (
    <main className="home">
      <nav className="top"><a href="#/">← Songs</a><UndoButton id={song.id} /></nav>
      <h1>{song.title}</h1>
      <dl className="rows">
        <dt>Key</dt><dd>{song.key || '--'}</dd>
        <dt>BPM</dt><dd>{song.bpm}</dd>
        <dt>Length</dt><dd>{clock(songLength(song))}</dd>
      </dl>
      <button className="primary big-button" disabled={!song.sections.length} onClick={() => onPlay(0)}><span>Play from the top</span><span aria-hidden="true">»</span></button>

      <Tabs label="Song" base={`#/song/${song.id}`} now={now} names={TABS} />

      {now === '' && <section className="card">
        <Rule>Parts</Rule>
        <ol className="list">
          {song.sections.map((s, i) => (
            <li key={s.id}>
              <a href={`#/song/${song.id}/${s.id}`}>
                <b>{s.name}</b><span className="dim">{barCount(song, s)} bars</span>
                <span className="wide">{chordLine(song, s)}{s.repeats > 1 && <span className="dim">, {s.repeats} times</span>}</span>
              </a>
              <button aria-label={`Play from ${s.name}`} onClick={() => onPlay(i)}>▶</button>
            </li>
          ))}
        </ol>
        <button onClick={addSection}>Add a part</button>
        {song.unused.length > 0 && (
          <>
            <p className="dim">Written but not in the play order. Tap to add to the end.</p>
            <div className="grid">{song.unused.map((s) => (
              <button key={s.id} onClick={() => edit(song.id, 'use', (x) => ({ ...x, unused: x.unused.filter((u) => u.id !== s.id), sections: [...x.sections, s] }))}>{s.name}</button>
            ))}</div>
          </>
        )}
      </section>}

      {now === 'sound' && <section className="card">
        <Rule>Sound</Rule>
        <Number label="BPM" value={song.bpm} min={40} max={240} onChange={(bpm) => set('bpm', { bpm })} />
        <Number label="Count-in" value={song.countIn} min={1} max={4} unit={song.countIn === 1 ? 'bar' : 'bars'} onChange={(countIn) => set('countIn', { countIn })} />
        <Instruments song={song} onChange={(values) => set(Object.keys(values)[0], values)} />
      </section>}

      {now === 'visuals' && <><section className="card">
        <Rule>Style</Rule>
        <p className="dim">What the audience sees. Each part can change it.</p>
        <Style visuals={song.visuals} onChange={look} />
        <Choice label="Images" value={song.visuals.tint ?? 'ink'} options={{ ink: 'Same color as the screen', color: 'Original colors' }} onChange={(tint) => look({ tint: tint === 'color' ? 'color' : undefined })} />
        {song.sections.length > 0 && <Preview song={song} />}
      </section>
      <section className="card">
        <Rule>Images and videos</Rule>
        <SongLooks song={song} />
      </section></>}

      {now === 'details' && <>
      <section className="card">
        <Rule>Song</Rule>
        <Text label="Title" value={song.title} onChange={(title) => set('title', { title })} />
        <Text label="Key" value={song.key} onChange={(key) => set('key', { key })} />
      </section>

      <section className="card">
        <Rule>History</Rule>
        <button onClick={() => setDetails(!details)}>{details ? 'Hide' : 'Show'} earlier versions</button>
        {details && <History song={song} />}
        <Confirm ask="Tap again to delete" onConfirm={async () => { await removeDoc(song); location.hash = '#/'; }}>Delete song</Confirm>
      </section>
      </>}
    </main>
  );
}

type Sound = Pick<Song, 'kit' | 'pad' | 'bass'>;
export function Instruments({ song, onChange }: { song: Sound; onChange: (values: Partial<Sound>) => void }) {
  const { sounds } = getLibrary();
  return (
    <>
      <Choice label="Drums" value={song.kit} options={Object.keys(sounds.kits)} onChange={(kit) => onChange({ kit })} />
      <Choice label="Pad" value={song.pad} options={Object.keys(sounds.pads)} onChange={(pad) => onChange({ pad })} />
      <Choice label="Bass" value={song.bass} options={Object.keys(sounds.basses)} onChange={(bass) => onChange({ bass })} />
    </>
  );
}

export const Style = (props: { visuals: Visuals; onChange: (visuals: Visuals) => void }) => <><SceneWords {...props} /><Inks {...props} /></>;

// Every color, lit on unlit and the other way round.
const Inks = ({ visuals, onChange }: { visuals: Visuals; onChange: (visuals: Visuals) => void }) => (
  <div className="inks" role="group" aria-label="Colors">
    {Object.entries(INKS).flatMap(([ink, { name, color, paper = '#000' }]) => (['dark', 'light'] as const).map((theme) => {
      const on = (visuals.ink ?? 'amber') === ink && (visuals.theme === 'light') === (theme === 'light');
      return (
        <button key={theme + ink} aria-pressed={on} aria-label={theme === 'dark' ? `${name} on dark` : `Dark on ${name.toLowerCase()}`}
          style={theme === 'dark' ? { color, background: paper } : { color: paper, background: color }} onClick={() => onChange({ theme, ink: ink === 'amber' ? undefined : ink })}>{name}</button>
      );
    }))}
  </div>
);

type SongVersion = Version & { song: Song };
function History({ song }: { song: Song }) {
  const [versions, setVersions] = useState<SongVersion[] | null>(null);
  useEffect(() => { versionsOf(song.id).then((all) => setVersions(all.filter((v): v is SongVersion => isSong(v.song)))); }, [song]);
  if (!versions) return null;
  if (!versions.length) return <p className="dim">None yet. A copy is kept each time you start editing.</p>;
  return (
    <ol className="list">
      {versions.map((v) => (
        <li key={v.n}>
          <Row label={new Date(v.savedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}>
            <span>{v.song.bpm} BPM, {v.song.sections.reduce((n, s) => n + barsOf(progressionOf(v.song, s)).length * s.repeats, 0)} bars</span>
          </Row>
          <button onClick={() => edit(song.id, `restore ${v.n}`, () => v.song)}>Use</button>
        </li>
      ))}
    </ol>
  );
}
