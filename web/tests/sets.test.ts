import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { compile, momentAt } from '../src/engine.ts';
import { INKS, realign } from '../src/model.ts';
import type { Library } from '../src/model.ts';
import { hasWords } from '../src/parts.tsx';
import { lineUp, setOfOne } from '../src/show.ts';

const library: Library = JSON.parse(readFileSync(new URL('../public/library.json', import.meta.url), 'utf8'));
const [set] = library.sets;

test('the show has all nine songs', () => {
  expect(set.items.filter((i) => i.kind === 'song')).toHaveLength(9);
  expect(set.items.every((i) => i.kind !== 'song' || library.songs.some((s) => s.id === i.ref))).toBe(true);
});

test('one song plays as a set of one', () => {
  const song = library.songs.find((s) => s.id === 'carol')!;
  const items = lineUp(setOfOne(song), library.songs, library);
  expect(items).toHaveLength(1);
  expect(items[0].track!.sections).toHaveLength(song.sections.length);
});

test('search finds words in any order, with either kind of apostrophe', () => {
  expect(hasWords("I Don't Want To Take Pills", 'pills don’t')).toBe(true);
  expect(hasWords('Carol', 'carol pills')).toBe(false);
  expect(hasWords('Carol', '  ')).toBe(true);
});

test('a song is amber until it picks another color', () => {
  const song = library.songs[0];
  const ink = (ink?: string) => compile({ ...song, visuals: { ...song.visuals, ink } }, library.patterns).sections[0].look.ink;
  expect([ink(), ink('green'), ink('plaid')]).toEqual([INKS.amber.color, INKS.green.color, INKS.amber.color]);
});

test('a longer line holds for longer', () => {
  const song = structuredClone(library.songs.find((s) => s.id === 'get-yourself-together')!);
  const lineAt = (bar: number) => { const t = compile(song, library.patterns); return momentAt(t, t.sections[1].start + bar * t.sections[1].bar + 0.01).line; };
  expect(lineAt(2)).toBe(1); // 8 lines over 16 bars
  song.sections[1].lineWeights = [2, 1, 1, 1, 1, 1, 0.5, 0.5];
  expect(lineAt(3)).toBe(0);
  expect(lineAt(4)).toBe(1);
  expect(lineAt(15)).toBe(7);
});

test('line lengths follow their lines when the words change', () => {
  expect(realign(['a', 'b', 'c'], [1, 2, 3], ['a', 'new', 'b', 'c'])).toEqual([1, 1, 2, 3]);
  expect(realign(['a', 'b', 'c'], [1, 2, 3], ['a', 'c'])).toEqual([1, 3]);
  expect(realign(['a', 'b'], [1, 2], ['a', 'b!'])).toEqual([1, 2]);
  expect(realign(['a'], undefined, ['a', 'b'])).toBeUndefined();
});
