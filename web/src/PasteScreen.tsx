import { useState } from 'react';
import { barCount } from './engine.ts';
import { linesOf } from './model.ts';
import { readPasted } from './paste.ts';
import type { Pasted } from './paste.ts';
import { Rule, Text } from './parts.tsx';
import { chordLine } from './SongScreen.tsx';
import { addSong } from './store.ts';

export function PasteScreen() {
  const [text, setText] = useState('');
  const [read, setRead] = useState<Pasted | null>(null);
  const [title, setTitle] = useState('');
  const [bpm, setBpm] = useState('');
  const check = () => { const r = readPasted(text); setRead(r); setTitle(r.song.title); scrollTo(0, 0); };
  if (!read) {
    return (
      <main className="home">
        <nav className="top"><a href="#/">← Songs</a></nav>
        <h1>New song</h1>
        <p className="dim">Paste a song from Notes, with headings such as Verse 1 and Chorus, and chords as letters.</p>
        <textarea aria-label="Song from Notes" rows={14} style={{ overflow: 'auto' }} value={text} onChange={(e) => setText(e.target.value)} />
        <button className="primary" disabled={!text.trim()} onClick={check}>Read it</button>
      </main>
    );
  }
  const tempo = parseInt(bpm, 10);
  const ready = title.trim() && tempo >= 40 && tempo <= 240 && read.song.sections.length;
  const save = () => { addSong({ ...read.song, title: title.trim(), bpm: tempo }); location.hash = `#/song/${read.song.id}`; };
  return (
    <main className="home">
      <nav className="top"><button onClick={() => setRead(null)}>← Back to the text</button></nav>
      <h1>Check it</h1>
      <Text label="Title" value={title} onChange={setTitle} />
      <label className="field"><span className="dim">BPM</span><input inputMode="numeric" value={bpm} onChange={(e) => setBpm(e.target.value)} placeholder="40 to 240" /></label>
      {read.notes.length > 0 && <section className="card"><Rule>Guesses</Rule><ul className="notes">{read.notes.map((n) => <li key={n}>{n}</li>)}</ul></section>}
      <section className="card">
        <Rule>Sections</Rule>
        <ol className="list">
          {read.song.sections.map((s) => (
            <li key={s.id}><div>
              <b>{s.name}</b><span className="dim">{barCount(read.song, s)} bars</span>
              <span className="wide">{chordLine(read.song, s)}{s.repeats > 1 && `, ${s.repeats} times`}</span>
              <span className="wide dim">{linesOf(s.lyrics).join(' / ') || 'No lyrics'}</span>
            </div></li>
          ))}
        </ol>
        <p className="dim">The number of times chords repeat is a guess. You can change anything after saving.</p>
      </section>
      <button className="primary" disabled={!ready} onClick={save}>{ready ? 'Save song' : 'Add a title and BPM to save'}</button>
    </main>
  );
}
