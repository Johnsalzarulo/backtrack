import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { compile, momentAt } from '../src/engine.ts';
import { realign } from '../src/model.ts';
import type { Library } from '../src/model.ts';
import { nextSong } from '../src/SetScreen.tsx';

const library: Library = JSON.parse(readFileSync(new URL('../public/library.json', import.meta.url), 'utf8'));
const [set] = library.sets;

test('the show has all nine songs, and skips past videos', () => {
  expect(set.items.filter((i) => i.kind === 'song')).toHaveLength(9);
  expect(set.items.every((i) => i.kind !== 'song' || library.songs.some((s) => s.id === i.ref))).toBe(true);
  const first = nextSong(set, library.songs)!;
  expect(first.ref).toBe('get-yourself-together');
  expect(nextSong(set, library.songs, first.id)!.ref).toBe('carol');
  expect(nextSong(set, library.songs, set.items.at(-1)!.id)).toBeNull();
});

test('skips a song that was deleted', () => {
  expect(nextSong(set, library.songs.filter((s) => s.id !== 'get-yourself-together'))!.ref).toBe('carol');
});

test('a longer line holds for longer', () => {
  const song = structuredClone(library.songs.find((s) => s.id === 'get-yourself-together')!);
  const lineAt = (bar: number) => { const t = compile(song, library.patterns, 1); return momentAt(t, t.sections[0].start + bar * t.sections[0].bar + 0.01).line; };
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
