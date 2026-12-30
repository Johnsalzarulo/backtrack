// What the band plays in a part: one bar of 16 steps each for drums, bass, and pad.
import type { Beat, Level, Line, Pattern, Section } from './model.ts';

const REST = '.'.repeat(16);

// Drums: X is a hit, x a soft one, and . a rest.
export const DRUMS = ['kick', 'snare', 'hh'] as const;
const SILENT: Beat = { kick: REST, snare: REST, hh: REST };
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

// Bass and pad. R, 3, 5, and 8 are one note of the chord: its root, third,
// fifth, or the root an octave up. X is the whole chord, and x a soft one.
// 'kick' copies the kick drum, and 'hold' plays only when the chord changes.
export type Part = 'bass' | 'pad';
export const READY: Record<Part, Record<string, Line>> = {
  bass: {
    Off: { steps: REST },
    'On the 1': { steps: 'R...............' },
    '1 and 3': { steps: 'R.......R.......' },
    'All 4': { steps: 'R...R...R...R...' },
    'With the kick': { steps: 'kick' },
    Eighths: { steps: 'R.R.R.R.R.R.R.R.', short: true },
    'Root and fifth': { steps: 'R.......5.......' },
    'Octave bounce': { steps: 'R.8.R.8.R.8.R.8.', short: true },
    Climb: { steps: 'R...R.5.8...5...' },
    Syncopated: { steps: 'R..R..5...R.8.5.' },
    Gallop: { steps: 'R.RRR.RRR.RRR.RR', short: true },
  },
  pad: {
    Off: { steps: REST },
    Hold: { steps: 'hold' },
    Pulse: { steps: 'X...X...X...X...' },
    Arp: { steps: 'R.3.5.R.3.5.R.3.' },
    'Wide hold': { steps: 'hold', wide: true },
    'Half notes': { steps: 'X.......X.......', wide: true },
    Push: { steps: 'X.....X.........' },
    Offbeats: { steps: '..X...X...X...X.', short: true },
    Stabs: { steps: 'X..X..X...x.....', short: true },
    'Strummed eighths': { steps: 'X.x.X.x.X.x.X.x.', short: true },
    'Rolling arp': { steps: 'R.5.8.5.3.5.8.5.' },
    'Fast arp': { steps: 'R358R358R358R358', short: true },
  },
};
// The first four are the Mac app's levels, 0 to 3, and are stored as that number.
const LEVELS = { bass: Object.values(READY.bass).slice(0, 4), pad: Object.values(READY.pad).slice(0, 4) };
const KEY = { bass: 'bassLine', pad: 'padLine' } as const;

const same = (a: Line, b: Line) => a.steps === b.steps && !a.short === !b.short && !a.wide === !b.wide;
export const lineOf = (section: Section, part: Part): Line => section[KEY[part]] ?? LEVELS[part][section[part]];
export const readyName = (part: Part, line: Line) => Object.entries(READY[part]).find(([, l]) => same(l, line))?.[0];

export function setLine(part: Part, line: Line): Partial<Section> {
  const level = LEVELS[part].findIndex((l) => same(l, line));
  const clean: Line = { steps: line.steps, ...(line.short && { short: true }), ...(line.wide && { wide: true }) };
  return level >= 0 ? { [part]: level as Level, [KEY[part]]: undefined } : { [KEY[part]]: clean };
}

// The 16 steps a line works out to. 'hold' shows as one chord at the start.
export function stepsOfLine(line: Line, kick: string): string[] {
  if (line.steps === 'kick') return stepsOf(kick).map((c) => (c === '.' ? '.' : 'R'));
  return [...(line.steps === 'hold' ? `X${REST.slice(1)}` : line.steps)];
}

const NEXT: Record<Part, Record<string, string>> = { bass: { '.': 'R', R: '5', 5: '8' }, pad: { '.': 'X', X: 'x' } };
export function tapLine(section: Section, patterns: Pattern[], part: Part, step: number): Partial<Section> {
  const line = lineOf(section, part);
  const steps = stepsOfLine(line, beatOf(section, patterns).kick);
  steps[step] = NEXT[part][steps[step]] ?? '.';
  return setLine(part, { ...line, steps: steps.join('') });
}
