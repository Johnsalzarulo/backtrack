import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { barCount, compilePart, lineEnds, loadBand } from './engine.ts';
import type { Player } from './engine.ts';
import { Drums } from './Drums.tsx';
import { ROOTS, linesOf, newId, pitchClass, progressionOf, realign } from './model.ts';
import type { Chord, Level, Section, Song } from './model.ts';
import { Confirm, Levels, Number, Rule, Tabs, Text } from './parts.tsx';
import { SectionLook } from './Look.tsx';
import { useKeepAwake } from './Playing.tsx';
import { UndoButton } from './SongScreen.tsx';
import { edit, getLibrary } from './store.ts';

const KeepAwake = () => { useKeepAwake(); return null; };
const TABS = { '': 'Chords', band: 'Band', visuals: 'Visuals', part: 'Part' };

// Words and chords first. Everything else has its own tab.
export function SectionScreen({ song, section, tab, player, onPlay }: { song: Song; section: Section; tab: string; player: Player; onPlay: (from: number) => void }) {
  const { patterns, sounds } = getLibrary();
  const [looping, setLooping] = useState(false);
  const [started, setStarted] = useState(0);
  const [problem, setProblem] = useState('');
  const track = () => compilePart(song, section, patterns);
  const loop = async () => {
    if (looping) { player.stop(); setLooping(false); return; }
    setProblem('');
    setLooping(true);
    player.onInterrupt = () => { player.stop(); setLooping(false); };
    try { await player.loop(track(), loadBand(song, sounds)); setStarted((n) => n + 1); } catch (e) { player.stop(); setLooping(false); setProblem((e as Error).message); }
  };
  useEffect(() => { player.swap(track()); }, [song, section, started]); // hear each edit as it's made
  useEffect(() => () => { if (player.looping) player.stop(); }, []);
  const now = tab in TABS ? tab : '';
  // Grow to show every line, including wrapped ones.
  const fit = (box: HTMLTextAreaElement | null) => { if (box) { box.style.height = 'auto'; box.style.height = `${box.scrollHeight + 2}px`; } };
  const index = song.sections.findIndex((s) => s.id === section.id);
  const set = (tag: string, values: Partial<Section>) =>
    edit(song.id, `${section.id} ${tag}`, (s) => ({ ...s, sections: s.sections.map((x) => (x.id === section.id ? { ...x, ...values } : x)) }));
  // The same tab of the part before or after. Going back still leads to the song.
  const step = (by: number) => location.replace(`#/song/${song.id}/${song.sections[index + by].id}${now && `/${now}`}`);
  const move = (by: number) => edit(song.id, 'move', (s) => {
    const sections = [...s.sections];
    [sections[index], sections[index + by]] = [sections[index + by], sections[index]];
    return { ...s, sections };
  });
  const copy = () => {
    const id = newId();
    edit(song.id, 'copy', (s) => ({ ...s, sections: s.sections.toSpliced(index + 1, 0, { ...section, id, name: `${section.name} copy` }) }));
    location.hash = `#/song/${song.id}/${id}`;
  };
  // Removed sections stay with the song as unused, so nothing written is lost.
  const remove = () => {
    edit(song.id, 'remove', (s) => ({ ...s, sections: s.sections.filter((x) => x.id !== section.id), unused: [...s.unused, section] }));
    location.hash = `#/song/${song.id}`;
  };
  return (
    <main className="home">
      <nav className="top"><a href={`#/song/${song.id}`}>← {song.title}</a><UndoButton id={song.id} /></nav>
      <div className="part-name">
        <h1>{section.name}</h1>
        <button aria-label="Previous part" disabled={index === 0} onClick={() => step(-1)}>‹</button>
        <button aria-label="Next part" disabled={index === song.sections.length - 1} onClick={() => step(1)}>›</button>
      </div>
      <div className="play-row">
        <button className="primary big-button" onClick={() => onPlay(index)}><span>Play from here</span><span aria-hidden="true">»</span></button>
        <button className="big-button" aria-pressed={looping} onClick={loop}><span>{looping ? 'Stop' : 'Loop'}</span><span aria-hidden="true">{looping ? '■' : '↻'}</span></button>
      </div>
      {looping && <KeepAwake />}
      {problem && <p className="banner" role="alert">{problem}</p>}

      <Tabs label="Part" base={`#/song/${song.id}/${section.id}`} now={now} names={TABS} />

      {now === '' && <>
        <Chords key={section.id} song={song} section={section}>
          <Number label="Repeats" value={section.repeats} min={1} max={32} unit={`= ${barCount(song, section)} bars`} onChange={(repeats) => set('repeats', { repeats })} />
        </Chords>

        <section className="card">
          <Rule>Lyrics</Rule>
          <textarea aria-label="Lyrics" ref={fit} value={section.lyrics} rows={4} onChange={(e) => set('lyrics', { lyrics: e.target.value, lineWeights: realign(linesOf(section.lyrics), section.lineWeights, linesOf(e.target.value)) })} placeholder="No lyrics in this part" />
          {linesOf(section.lyrics).length > 1 && <LineTiming song={song} section={section} onChange={(lineWeights) => set('timing', { lineWeights })} />}
        </section>
      </>}

      {now === 'band' && <section className="card">
        <Rule>Band</Rule>
        <Drums song={song} section={section} player={player} looping={looping} onChange={(values) => set('drums', values)} />
        <Levels label="Pad" value={section.pad} names={['Off', 'Hold', 'Pulse', 'Arp']} onChange={(v) => set('pad', { pad: v as Level })} />
        <Levels label="Bass" value={section.bass} names={['Off', '1', '1+3', 'All 4']} onChange={(v) => set('bass', { bass: v as Level })} />
      </section>}

      {now === 'visuals' && <SectionLook song={song} section={section} onChange={(tag, visuals) => set(`look ${tag}`, { visuals })} />}

      {now === 'part' && <section className="card">
        <Rule>Part</Rule>
        <Text label="Name" value={section.name} onChange={(name) => set('name', { name })} />
        <div className="pair">
          <button disabled={index === 0} onClick={() => move(-1)}>Move earlier</button>
          <button disabled={index === song.sections.length - 1} onClick={() => move(1)}>Move later</button>
          <button onClick={copy}>Duplicate</button>
          <Confirm ask="Tap again to remove" onConfirm={remove}>Remove</Confirm>
        </div>
      </section>}
    </main>
  );
}

const WEIGHTS = [0.5, 0.75, 1, 1.5, 2, 3, 4];

// The section stays the same length, so a longer line makes the others shorter.
function LineTiming({ song, section, onChange }: { song: Song; section: Section; onChange: (weights?: number[]) => void }) {
  const [open, setOpen] = useState(false);
  if (!open) return <button onClick={() => setOpen(true)}>Adjust line timing</button>;
  const lines = linesOf(section.lyrics);
  const weights = lines.map((_, i) => section.lineWeights?.[i] ?? 1);
  const ends = lineEnds(section, lines.length);
  const bars = barCount(song, section);
  const nudge = (i: number, by: number) => {
    const next = weights.with(i, WEIGHTS[WEIGHTS.indexOf(weights[i]) + by]);
    onChange(next.every((w) => w === 1) ? undefined : next);
  };
  return (
    <>
      <p className="dim">Make a line longer if the words move on too soon, or shorter if they lag.</p>
      <ol className="list">
        {lines.map((l, i) => (
          <li key={i}>
            <div><b>{l}</b><span className="dim">{+((ends[i] - (ends[i - 1] ?? 0)) * bars).toFixed(1)} bars</span></div>
            <button aria-label={`Shorter: ${l}`} disabled={weights[i] === WEIGHTS[0]} onClick={() => nudge(i, -1)}>−</button>
            <button aria-label={`Longer: ${l}`} disabled={weights[i] === WEIGHTS.at(-1)} onClick={() => nudge(i, 1)}>+</button>
          </li>
        ))}
      </ol>
      <div className="pair">
        <button disabled={!section.lineWeights} onClick={() => onChange(undefined)}>Make them even</button>
        <button onClick={() => setOpen(false)}>Done</button>
      </div>
    </>
  );
}

function Chords({ song, section, children }: { song: Song; section: Section; children: ReactNode }) {
  const progression = progressionOf(song, section);
  const [picked, setPicked] = useState<number | null>(null);
  const { chords } = progression;
  const at = picked !== null && picked < chords.length ? picked : null;
  const users = song.sections.filter((s) => s.progression === progression.id);
  const others = song.progressions.filter((p) => p.id !== progression.id);
  const set = (tag: string, next: Chord[]) =>
    edit(song.id, `${progression.id} ${tag}`, (s) => ({ ...s, progressions: s.progressions.map((p) => (p.id === progression.id ? { ...p, chords: next } : p)) }));
  const use = (id: string) => edit(song.id, 'use chords', (s) => ({ ...s, sections: s.sections.map((x) => (x.id === section.id ? { ...x, progression: id } : x)) }));
  const separate = () => edit(song.id, 'separate', (s) => {
    const id = newId();
    return { ...s, progressions: [...s.progressions, { id, name: section.name, chords }], sections: s.sections.map((x) => (x.id === section.id ? { ...x, progression: id } : x)) };
  });
  const chord = at === null ? null : chords[at];
  const minor = chord?.symbol.endsWith('m') ?? false;
  const change = (values: Partial<Chord>) => set(`chord ${at}`, chords.map((c, i) => (i === at ? { ...c, ...values } : c)));
  return (
    <section className="card">
      <Rule>Chords</Rule>
      <div className="slots">
        {chords.map((c, i) => (
          <button key={i} aria-pressed={i === at} onClick={() => setPicked(i === at ? null : i)}>{c.symbol}{c.bars > 1 && <small>{c.bars} bars</small>}</button>
        ))}
        <button aria-label="Add a chord" onClick={() => { set('add', [...chords, { symbol: chords.at(-1)!.symbol, bars: 1 }]); setPicked(chords.length); }}>+</button>
      </div>
      {chord && (
        <div className="picker">
          <div className="roots">
            {ROOTS.map((r) => (
              <button key={r} aria-pressed={pitchClass(chord.symbol) === pitchClass(r)} onClick={() => change({ symbol: r + (minor ? 'm' : '') })}>{r}</button>
            ))}
          </div>
          <span className="levels">
            <button aria-pressed={!minor} onClick={() => change({ symbol: chord.symbol.replace(/m$/, '') })}>Major</button>
            <button aria-pressed={minor} onClick={() => change({ symbol: chord.symbol.replace(/m?$/, 'm') })}>Minor</button>
          </span>
          <Number label="Lasts" value={chord.bars} min={1} max={16} unit={chord.bars === 1 ? 'bar' : 'bars'} onChange={(bars) => change({ bars })} />
          <div className="pair">
            <button disabled={chords.length === 1} onClick={() => { set('remove', chords.filter((_, i) => i !== at)); setPicked(null); }}>Remove chord</button>
            <button onClick={() => setPicked(null)}>Done</button>
          </div>
        </div>
      )}
      {children}
      {users.length > 1 && (
        <>
          <p className="dim">Shared by {users.map((u) => u.name).join(', ')}. Changing a chord changes all of them.</p>
          <button onClick={separate}>Only change {section.name}</button>
        </>
      )}
      {others.length > 0 && (
        <label className="field"><span className="dim">Switch to</span>
          <select value="" onChange={(e) => { use(e.target.value); setPicked(null); }}>
            <option value="" disabled>Other chords</option>
            {others.map((p) => <option key={p.id} value={p.id}>{p.name}: {p.chords.map((c) => c.symbol).join(' ')}</option>)}
          </select>
        </label>
      )}
    </section>
  );
}
