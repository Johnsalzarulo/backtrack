// How a song is stored. See "How a song is stored" in docs/plan.md.

export interface Chord { symbol: string; bars: number }

export interface Progression { id: string; name: string; chords: Chord[] }

export type Level = 0 | 1 | 2 | 3;

// What the audience sees. A section's settings win over the song's.
export interface Visuals {
  theme?: string; // light = dark shapes on a lit screen
  tint?: 'color'; // images are amber unless this is set
  visualizer?: string;
  visuals?: string[];
  visualMode?: string;
  visualEffect?: string;
  videoClip?: string;
  videoClipVolume?: number;
}

export interface Section {
  id: string;
  name: string;
  progression: string; // Progression id
  repeats: number;
  lyrics: string;
  lineWeights?: number[]; // how long each lyric line lasts against the others. All 1 if missing.
  pattern: string;
  drums?: Beat; // a beat made for this part, used instead of the pattern
  pad: Level;
  bass: Level;
  visuals: Visuals;
}

export interface Song {
  id: string;
  title: string;
  key: string;
  bpm: number;
  countIn: number; // bars
  kit: string;
  pad: string;
  bass: string;
  visuals: Visuals;
  progressions: Progression[];
  sections: Section[];
  unused: Section[]; // written but not in the play order
}

export interface SetItem { id: string; kind: 'song' | 'video' | 'countdown'; ref: string; then?: 'continue'; video?: Pick<Video, 'loop' | 'notes'> & { volume?: number } } // ref = song id, a title, or a video's file name. video = changes for this set
export interface SetList { id: string; title: string; items: SetItem[] }

export type Doc = Song | SetList;
export const isSet = (doc: Doc): doc is SetList => 'items' in doc;

// One bar for each drum, in 16 steps: X is a hit, x a soft one, and . a rest.
export interface Beat { kick: string; snare: string; hh: string }
export interface Pattern extends Beat { name: string }

// note = the pitch class it was recorded at. octave = how far to shift it.
export interface Pitched { file: string; note: number; octave: number }

export interface Sounds {
  kits: Record<string, { kick: string; snare: string; hh: string }>; // file paths
  pads: Record<string, Pitched>;
  basses: Record<string, Pitched>;
}

export interface Video { title: string; file: string; volume: number; loop?: boolean; notes?: string } // notes: what to say over it
export interface Countdown { title: string; seconds: number; label: string; messages: string[]; messageSeconds: number; music?: Song }

export interface Library { videos: Video[]; countdowns: Countdown[]; songs: Song[]; sets: SetList[]; patterns: Pattern[]; sounds: Sounds }

export const newId = () => crypto.randomUUID().slice(0, 8);

const LETTERS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

export function pitchClass(note: string): number {
  const shift = note[1] === '#' ? 1 : note[1] === 'b' ? 11 : 0;
  return (LETTERS[note[0]] + shift) % 12;
}

export function parseChord(symbol: string): { root: number; minor: boolean } {
  const m = /^([A-G][#b]?)(m?)$/.exec(symbol);
  if (!m) throw new Error(`Can't read the chord "${symbol}"`);
  return { root: pitchClass(m[1]), minor: m[2] === 'm' };
}

// One entry per bar, with the same chord repeated while it holds.
export const barsOf = (p: Progression) => p.chords.flatMap((c) => Array<string>(c.bars).fill(c.symbol));

// The reverse: a chord written on several bars in a row becomes one long chord.
export function chordsFromBars(bars: string[]): Chord[] {
  const chords: Chord[] = [];
  for (const symbol of bars) {
    const last = chords.at(-1);
    if (last?.symbol === symbol) last.bars++;
    else chords.push({ symbol, bars: 1 });
  }
  return chords;
}

export const progressionOf = (song: Song, section: Section) => song.progressions.find((p) => p.id === section.progression)!;
export const DRUMS = ['kick', 'snare', 'hh'] as const;
const SILENT: Beat = { kick: '.'.repeat(16), snare: '.'.repeat(16), hh: '.'.repeat(16) };
export const beatOf = (section: Section, patterns: Pattern[]): Beat => section.drums ?? patterns.find((p) => p.name === section.pattern) ?? SILENT;
export const stepsOf = (grid: string) => [...grid.replace(/\s/g, '')].slice(0, 16).map((c) => (/[XO]/.test(c) ? 'X' : /[xo]/.test(c) ? 'x' : '.'));

// Each tap on a step goes from rest to hit to soft hit. A beat that ends up the
// same as a ready-made one goes back to using that one.
export function tapStep(section: Section, patterns: Pattern[], drum: keyof Beat, step: number): Pick<Section, 'pattern' | 'drums'> {
  const beat = beatOf(section, patterns);
  const all = Object.fromEntries(DRUMS.map((d) => [d, stepsOf(beat[d])])) as Record<keyof Beat, string[]>;
  all[drum][step] = { '.': 'X', X: 'x', x: '.' }[all[drum][step]]!;
  const same = (p: Pattern) => DRUMS.every((d) => stepsOf(p[d]).join() === all[d].join());
  const ready = patterns.find((p) => p.name === section.pattern && same(p)) ?? patterns.find(same);
  if (ready) return { pattern: ready.name, drums: undefined };
  return { pattern: section.pattern, drums: { kick: all.kick.join(' '), snare: all.snare.join(' '), hh: all.hh.join(' ') } };
}

export const linesOf = (lyrics: string) => lyrics.split('\n').map((l) => l.trim()).filter(Boolean);

// After the words change, lines that are still there keep their length.
export function realign(before: string[], weights: number[] | undefined, after: string[]): number[] | undefined {
  if (!weights) return undefined;
  if (before.length === after.length) return weights;
  let start = 0;
  while (start < before.length && before[start] === after[start]) start++;
  let end = 0;
  while (end < before.length - start && end < after.length - start && before.at(-1 - end) === after.at(-1 - end)) end++;
  return after.map((_, i) => (i < start ? weights[i] : i >= after.length - end ? weights[i - after.length + before.length] : 1) ?? 1);
}

// Finds a progression with these chords, or adds one named after the section.
export function shareProgression(progressions: Progression[], chords: Chord[], sectionName: string): string {
  const same = progressions.find((p) => JSON.stringify(p.chords) === JSON.stringify(chords));
  if (same) return same.id;
  const base = sectionName.replace(/\s+\d+\s*\w?$/, '');
  let name = base;
  for (let n = 2; progressions.some((p) => p.name === name); n++) name = `${base} (${n})`;
  const added = { id: newId(), name, chords };
  progressions.push(added);
  return added.id;
}

// Progressions nothing uses any more are dropped.
export const tidy = (song: Song): Song => ({
  ...song,
  progressions: song.progressions.filter((p) => [...song.sections, ...song.unused].some((s) => s.progression === p.id)),
});
