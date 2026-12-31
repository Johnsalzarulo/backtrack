// How a song is stored. See "How a song is stored" in docs/plan.md.

export interface Chord { symbol: string; bars: number }

export interface Progression { id: string; name: string; chords: Chord[] }

export type Level = 0 | 1 | 2 | 3;

// What the audience sees. A section's settings win over the song's.
export interface Visuals {
  theme?: string; // light = dark shapes on a lit screen
  ink?: string; // a key of INKS. Amber if missing.
  tint?: 'color'; // images are in the ink's color unless this is set
  visualizer?: string; // the scene. Songs from before `words` existed can have a lyric style here.
  words?: string; // a key of WORDS
  outline?: string; // what's behind words, a key of BACKGROUNDS. Each style has its own if missing.
  visuals?: string[];
  visualMode?: string;
  visualEffect?: string;
  videoClip?: string;
  videoClipVolume?: number;
}

// Word styles that are gone, and the closest one left.
const RETIRED: Record<string, string> = { sign: 'subtitle', terminal: 'shout', departures: 'shout' };

// What a song or part itself chooses, with old lyric styles moved to where they belong.
export const chosen = ({ visualizer, words: saved }: Visuals): { scene?: string; words?: string } => {
  const words = saved && (RETIRED[saved] ?? saved);
  return visualizer?.startsWith('lyrics') ? { scene: 'none', words: words ?? visualizer } : { scene: visualizer, words };
};

// The effect a part shows. Tear took the place of Melt.
export const effectOf = ({ visualEffect }: Visuals) => (visualEffect === 'melt' ? 'tear' : visualEffect ?? 'none');

// The words a part gets from its song when it doesn't choose. With an old lyric style on
// the song, a part that has its own scene never showed them, and still doesn't.
export const songWords = (song: Visuals, part: Visuals) => (part.visualizer && !song.words ? undefined : chosen(song).words) ?? 'none';

// The colors a screen can be lit in, after old monitors and displays. Unlit is black unless there's a `paper`.
export const INKS: Record<string, { name: string; color: string; paper?: string }> = {
  amber: { name: 'Amber', color: '#f7b93e' }, white: { name: 'White', color: '#f4f4ee' }, green: { name: 'Green', color: '#4dff88' },
  blue: { name: 'Blue', color: '#6fd6ff' }, red: { name: 'Red', color: '#ff5340' },
  rose: { name: 'Rose', color: '#ffb3c1', paper: '#3a0d22' }, pocket: { name: 'Pocket', color: '#a9b665', paper: '#26361a' },
};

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
  padLine?: Line; // used instead of the level
  bassLine?: Line;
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

// Tags for images and videos, by file name in lowercase. There's one of these, and
// it syncs like a song. Its empty items list makes older versions of the app take it for a set.
export interface TagList { id: string; title: string; items: []; tags: Record<string, string[]> }
export const TAGS = 'media-tags';
// Tags as typed, with commas between them. A # in front is optional.
export const tagsIn = (typed: string) => typed.toLowerCase().split(',').map((t) => t.trim().replace(/^#/, '')).filter(Boolean);

export type Doc = Song | SetList | TagList;
export const isTags = (doc: Doc): doc is TagList => 'tags' in doc;
export const isSet = (doc: Doc): doc is SetList => 'items' in doc && !isTags(doc);
export const isSong = (doc: Doc): doc is Song => !('items' in doc);

// One bar for each drum, in 16 steps: X is a hit, x a soft one, and . a rest.
export interface Beat { kick: string; snare: string; hh: string }
// One bar for the bass or pad: 16 steps, or a word. See patterns.ts.
export interface Line { steps: string; short?: boolean; wide?: boolean }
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
