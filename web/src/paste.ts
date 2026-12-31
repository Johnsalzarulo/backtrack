// Reads a song pasted from Apple Notes. Nothing here is certain, so everything
// it had to guess is listed for the person to check.
import { chordsFromBars, linesOf, newId, shareProgression } from './model.ts';
import type { Progression, Section, Song } from './model.ts';
import { PLAIN, isLoud } from './newSong.ts';

export interface Pasted { song: Song; notes: string[]; guessedRepeats: boolean } // guessedRepeats = some part didn't say how often its chords play

const NUMBERS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const KINDS: [RegExp, string][] = [
  [/pre[\s-]?chorus/, 'Prechorus'], [/chorus/, 'Chorus'], [/verse/, 'Verse'], [/bridge/, 'Bridge'], [/intro/, 'Intro'], [/outro/, 'Outro'],
  [/instrumental/, 'Instrumental'], [/interlude/, 'Interlude'], [/transition/, 'Transition'], [/turnaround/, 'Turnaround'], [/refrain/, 'Refrain'],
  [/tag/, 'Tag'], [/hook/, 'Hook'], [/solo/, 'Solo'], [/break(?:down)?/, 'Break'], [/ending/, 'Ending'],
];
const HEADING = new RegExp(
  `^[\\[(]?\\s*(${KINDS.map(([k]) => k.source).join('|')})\\b\\s*(\\d+|${NUMBERS.join('|')})?\\s*([ab])?(?=[\\s\\])/:.,-]|$)\\s*[\\])]?\\s*[:.-]?\\s*(.*)$`, 'i');
const CHORD = /^([A-G])\s*(#|b|♯|♭)?(m(?:in(?:or)?)?|maj(?:or)?)?(6|7|9|maj7|sus[24]?|dim|aug|\/[A-G][#b]?)?$/;

// Returns the simple chord, and whether something had to be dropped (such as a 7).
function readChord(token: string): { symbol: string; simplified: boolean } | null {
  const m = CHORD.exec(token.replace(/^[(|]+|[.,;:)|]+$/g, ''));
  if (!m) return null;
  const accidental = m[2] === '♯' ? '#' : m[2] === '♭' ? 'b' : m[2] ?? '';
  return { symbol: m[1] + accidental + (m[3]?.startsWith('m') && !m[3].startsWith('maj') ? 'm' : ''), simplified: Boolean(m[4]) };
}

const tokens = (text: string) => text.split(/[\s|–—-]+/).filter((t) => t && !/^[.,/]+$/.test(t));
function readChords(text: string, notes: string[]): string[] | null {
  const found = tokens(text).map(readChord);
  if (!found.length || found.some((c) => !c)) return null;
  if (found.some((c) => c!.simplified)) notes.push(`Kept only the major or minor chord from "${text.trim()}".`);
  return found.map((c) => c!.symbol);
}

// "G C Em C x4" -> the chords, played 4 times. Without a count, it's 0.
function readChordLine(line: string, notes: string[]): { chords: string[]; count: number } | null {
  const times = /^(.*\S)\s*(?:[x×]\s*(\d{1,2})|\(\s*[x×]\s*(\d{1,2})\s*\))$/i.exec(line);
  const count = Number(times?.[2] ?? times?.[3] ?? 0);
  const chords = readChords(count ? times![1] : line, notes);
  return chords && { chords, count };
}

// "84 BPM" or "Tempo: 84"
function readTempo(line: string): number {
  const m = /^(?:(?:bpm|tempo)\s*[:=]?\s*(\d{2,3})(?:\s*bpm)?|(\d{2,3})\s*bpm)$/i.exec(line);
  const bpm = Number(m?.[1] ?? m?.[2]);
  return bpm >= 40 && bpm <= 240 ? bpm : 0;
}

function readKey(line: string): string | null {
  const m = /^(?:key(?: of)?:?\s*)?([A-G])\s*(sharp|flat|#|b)?\s*(major|minor|maj|min|m)$/i.exec(line);
  if (!m) return null;
  const accidental = !m[2] ? '' : /sharp|#/i.test(m[2]) ? '#' : 'b';
  return `${m[1].toUpperCase()}${accidental} ${/^maj/i.test(m[3]) ? 'major' : 'minor'}`;
}

// D Bm D Bm -> D Bm, played twice
function shortestLoop(bars: string[]): [string[], number] {
  for (let size = 1; size <= bars.length / 2; size++) {
    if (bars.length % size === 0 && bars.every((c, i) => c === bars[i % size])) return size === 1 ? [bars, 1] : [bars.slice(0, size), bars.length / size];
  }
  return [bars, 1];
}

interface Draft { name: string; kind: string; suffix: string; heading: string[]; above: string[]; exact: boolean; lines: string[] } // exact = the repeats were written down

export function readPasted(text: string): Pasted {
  const notes: string[] = [];
  const drafts: Draft[] = [];
  let title = '';
  let key = '';
  let bpm = 0;
  const lines = text.split(/\r?\n/).map((raw) => raw.replace(/\*[^*]*\*/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean); // *rest* and similar
  for (const [i, line] of lines.entries()) {
    const tempo = readTempo(line);
    if (tempo) { bpm ||= tempo; continue; }
    const heading = HEADING.exec(line);
    if (heading) {
      const after = heading[4];
      let letter = heading[3];
      let rest = letter && !heading[2] ? `${letter} ${after}` : after; // "Chorus B" is a chord, "Verse 1 B" is a name
      if (letter && !heading[2]) letter = '';
      const chords = rest ? readChords(rest, notes) : [];
      if (chords) {
        const kind = KINDS.find(([k]) => new RegExp(`^(?:${k.source})$`, 'i').test(heading[1]))![1];
        const number = heading[2] ? String(NUMBERS.indexOf(heading[2].toLowerCase()) >= 0 ? NUMBERS.indexOf(heading[2].toLowerCase()) : heading[2]) : '';
        const suffix = letter ? letter.toUpperCase() : '';
        drafts.push({ name: [kind, number + suffix.toLowerCase()].filter(Boolean).join(' '), kind, suffix, heading: chords, above: [], exact: false, lines: [] });
        continue;
      }
    }
    // Any other name in square brackets, such as [Middle 8]. A longer one could be
    // a lyric, so it needs chords with a repeat count right after it.
    const named = /^\[([^\]]+)\]$/.exec(line)?.[1].trim();
    if (named && !readChords(named, []) && (named.split(' ').length <= 3 || readChordLine(lines[i + 1] ?? '', [])?.count)) {
      notes.push(`Read "${line}" as the start of a section.`);
      drafts.push({ name: named, kind: named.replace(/\s*\d+$/, ''), suffix: '', heading: [], above: [], exact: false, lines: [] });
      continue;
    }
    const draft = drafts.at(-1);
    if (!draft) {
      const found = readKey(line);
      if (found) key ||= found;
      else title ||= line;
      continue;
    }
    const played = readChordLine(line, notes);
    if (played) {
      const { chords, count } = played;
      for (let n = 0; n < Math.max(1, count); n++) draft.above.push(...chords);
      draft.exact ||= count > 0;
      continue;
    }
    // A chord in front of a lyric. "A" and "Am" are also words, so leave those.
    const [first, ...words] = line.split(' ');
    const inline = readChord(first);
    if (inline && words.length) {
      if (/^(A|Am)$/.test(first)) notes.push(`${draft.name}: read "${first}" as a word in "${line}".`);
      else { draft.above.push(inline.symbol); draft.lines.push(words.join(' ')); continue; }
    }
    draft.lines.push(line.replace(/^[,.;\s]+/, ''));
  }

  if (!drafts.length) notes.push('No section headings found. Add lines such as Verse 1 or Chorus.');
  const progressions: Progression[] = [];
  const done: { draft: Draft; section: Section }[] = [];
  for (const draft of drafts) {
    const written = draft.above.length ? [...draft.heading, ...draft.above] : draft.heading;
    let progression: string;
    let repeats = 1;
    if (written.length) {
      const [bars, times] = shortestLoop(written);
      progression = shareProgression(progressions, chordsFromBars(bars), draft.name.replace(/[a-z]$/, ''));
      // Chords written once for a whole section usually go around more than once.
      repeats = draft.exact || draft.above.length > 4 ? times : Math.max(times, Math.round((draft.lines.length * 2) / bars.length), 1);
    } else {
      const same = done.filter((d) => d.draft.kind === draft.kind);
      const match = same.findLast((d) => d.draft.suffix === draft.suffix) ?? same.at(-1);
      if (match) {
        progression = match.section.progression;
        repeats = match.section.repeats;
        notes.push(`${draft.name} has no chords, so it uses the ones from ${match.section.name}.`);
      } else {
        progression = shareProgression(progressions, [{ symbol: 'C', bars: 4 }], draft.name);
        notes.push(`${draft.name} has no chords. It holds C until you change it.`);
      }
    }
    const loud = isLoud(draft.name);
    done.push({ draft, section: {
      id: newId(), name: draft.name, progression, repeats, lyrics: linesOf(draft.lines.join('\n')).join('\n'),
      pattern: PLAIN.beat, pad: loud ? 2 : 1, bass: loud ? 2 : 1, visuals: {},
    } });
  }
  return { notes, guessedRepeats: drafts.some((d) => !d.exact), song: {
    id: newId(), title, key, bpm, countIn: 1, kit: PLAIN.kit, pad: PLAIN.pad, bass: PLAIN.bass, visuals: {},
    progressions, sections: done.map((d) => d.section), unused: [],
  } };
}
