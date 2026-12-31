import { useEffect, useMemo, useRef, useState } from 'react';
import { barCount, compilePart, loadBand } from './engine.ts';
import type { Player } from './engine.ts';
import { Preview } from './Look.tsx';
import { linesOf } from './model.ts';
import type { Section, Song } from './model.ts';
import { PLAIN, freshScene, isLoud, withBasics } from './newSong.ts';
import type { Basics } from './newSong.ts';
import { readPasted } from './paste.ts';
import type { Pasted } from './paste.ts';
import { Choice, Rule, Text } from './parts.tsx';
import { Instruments, Style, chordLine } from './SongScreen.tsx';
import { addDoc, getLibrary, useStore } from './store.ts';
import { SCENES } from './visuals.ts';

export function PasteScreen({ player }: { player: Player }) {
  const { songs } = useStore();
  const [text, setText] = useState('');
  const [read, setRead] = useState<Pasted | null>(null);
  const [title, setTitle] = useState('');
  const [bpm, setBpm] = useState('');
  const [basics, setBasics] = useState<Basics>(() => ({ ...PLAIN, visuals: { visualizer: freshScene(songs, Object.keys(SCENES)) } }));
  const lastTitle = useRef('');
  const check = () => {
    const r = readPasted(text);
    setRead(r);
    setTitle(r.song.title);
    if (r.song.bpm) setBpm(String(r.song.bpm));
    else if (r.song.title !== lastTitle.current) setBpm(''); // a different song, so don't keep the last one's
    lastTitle.current = r.song.title;
    scrollTo(0, 0);
  };
  const typed = parseInt(bpm, 10);
  const tempo = typed >= 40 && typed <= 240 ? typed : 0;
  const song = useMemo(() => read && withBasics({ ...read.song, bpm: tempo || 120 }, basics), [read, tempo, basics]);
  if (!read || !song) {
    return (
      <main className="home">
        <nav className="top"><a href="#/">← Songs</a></nav>
        <h1>New song</h1>
        <p className="dim">Paste a song from Notes, with headings such as Verse 1 and Chorus, and chords as letters. Next, you'll choose its sound and visuals.</p>
        <textarea aria-label="Song from Notes" rows={14} style={{ overflow: 'auto' }} value={text} onChange={(e) => setText(e.target.value)} />
        <button className="primary" disabled={!text.trim()} onClick={check}>Read it</button>
      </main>
    );
  }
  const ready = title.trim() && tempo && song.sections.length;
  const save = () => { addDoc({ ...song, title: title.trim() }); location.hash = `#/song/${song.id}`; };
  return (
    <main className="home">
      <nav className="top"><button onClick={() => setRead(null)}>← Back to the text</button></nav>
      <h1>Check it</h1>
      <Text label="Title" value={title} onChange={setTitle} />
      <label className="field"><span className="dim">BPM</span><input inputMode="numeric" value={bpm} onChange={(e) => setBpm(e.target.value)} placeholder="40 to 240" /></label>
      {read.notes.length > 0 && <section className="card"><Rule>Guesses</Rule><ul className="notes">{read.notes.map((n) => <li key={n}>{n}</li>)}</ul></section>}
      <Sound song={song} basics={basics} player={player} onChange={(values) => setBasics({ ...basics, ...values })} />
      <section className="card">
        <Rule>Visuals</Rule>
        <Style visuals={basics.visuals} onChange={(values) => setBasics({ ...basics, visuals: { ...basics.visuals, ...values } })} />
        {song.sections.length > 0 && <Preview song={song} />}
      </section>
      <section className="card">
        <Rule>Parts</Rule>
        <ol className="list">
          {song.sections.map((s) => (
            <li key={s.id}><div>
              <b>{s.name}</b><span className="dim">{barCount(song, s)} bars</span>
              <span className="wide">{chordLine(song, s)}{s.repeats > 1 && `, ${s.repeats} times`}</span>
              <span className="wide dim">{linesOf(s.lyrics).join(' / ') || 'No lyrics'}</span>
            </div></li>
          ))}
        </ol>
        <p className="dim">{read.guessedRepeats && "Where the text doesn't say how many times chords repeat, it's a guess. "}You can change anything after saving.</p>
      </section>
      <button className="primary" disabled={!ready} onClick={save}>{ready ? 'Save song' : 'Add a title and BPM to save'}</button>
    </main>
  );
}

// The instruments and beats, with a verse and a chorus to hear them in.
function Sound({ song, basics, player, onChange }: { song: Song; basics: Basics; player: Player; onChange: (values: Partial<Basics>) => void }) {
  const { patterns, sounds } = getLibrary();
  const [looping, setLooping] = useState(''); // a part's id
  const [started, setStarted] = useState(0);
  const [problem, setProblem] = useState('');
  const quiet = song.sections.filter((s) => !isLoud(s.name));
  const chorus = song.sections.find((s) => isLoud(s.name));
  const heard = [quiet.find((s) => s.name.startsWith('Verse')) ?? quiet[0], chorus].filter((s): s is Section => Boolean(s));
  const part = song.sections.find((s) => s.id === looping);
  const stop = () => { player.stop(); setLooping(''); };
  const loop = async (id: string) => {
    if (id === looping) { stop(); return; }
    setProblem('');
    setLooping(id);
    if (looping) return; // already going, so the effect below moves it to this part
    player.onInterrupt = stop;
    start(song, id);
  };
  const start = async (from: Song, id: string) => {
    try { await player.loop(compilePart(from, from.sections.find((s) => s.id === id)!, patterns), loadBand(from, sounds)); setStarted((n) => n + 1); }
    catch (e) { stop(); setProblem((e as Error).message); }
  };
  useEffect(() => { if (part) player.swap(compilePart(song, part, patterns)); }, [song, part, started]); // hear each choice as it's made
  useEffect(() => () => { if (player.looping) player.stop(); }, []);
  const beats = patterns.map((p) => p.name);
  return (
    <section className="card">
      <Rule>Sound</Rule>
      <Instruments song={song} onChange={(values) => { onChange(values); if (looping) start({ ...song, ...values }, looping); }} />
      {quiet.length > 0 && <Choice label={chorus ? 'Main beat' : 'Beat'} value={basics.beat} options={beats} onChange={(beat) => onChange({ beat })} />}
      {chorus && <Choice label="Chorus beat" value={basics.chorusBeat} options={beats} onChange={(chorusBeat) => onChange({ chorusBeat })} />}
      {heard.length > 0 && <div className="pair">{heard.map((s) => <button key={s.id} aria-pressed={s.id === looping} onClick={() => loop(s.id)}>{s.id === looping ? 'Stop' : `Loop ${s.name}`}</button>)}</div>}
      {problem && <p className="banner" role="alert">{problem}</p>}
    </section>
  );
}
