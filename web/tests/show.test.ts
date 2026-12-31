import { readFileSync } from 'node:fs';
import { expect, test, vi } from 'vitest';
import { Player, compileCountdown, lookOf, momentAt } from '../src/engine.ts';
import { chosen, linesOf } from '../src/model.ts';
import type { Library, Visuals } from '../src/model.ts';
import { Show, lineUp } from '../src/show.ts';
import { clipAt, steer } from '../src/stage.ts';
import { LETTERS, written } from '../src/hello.ts';
import { FLUID, bodies, outlines } from '../src/fluid.ts';
import { GAMES, cactusTimes, jumpHeight } from '../src/games.ts';
import { hitBetween, hitsBetween, sinceHit } from '../src/hits.ts';
import { PIXELS, SMOOTH } from '../src/instruments.ts';
import { EFFECTS, SCENES, jolt } from '../src/visuals.ts';
import { layOut } from '../src/bigType.ts';
import { ripAt } from '../src/tear.ts';
import { SMALL, WORDS, balance, linesIn, plain, typed, wordTimes } from '../src/words.ts';

const library: Library = JSON.parse(readFileSync(new URL('../public/library.json', import.meta.url), 'utf8'));
const items = lineUp(library.sets[0], library.songs, library);

test('everything in the show can be played', () => {
  expect(items).toHaveLength(15);
  expect(items.filter((i) => !i.stage)).toEqual([]);
});

test('a missing song is kept in the list but has nothing to play', () => {
  const without = lineUp(library.sets[0], library.songs.slice(1), library);
  expect(without).toHaveLength(15);
  expect(without.filter((i) => !i.stage)).toHaveLength(1);
});

test('countdown music loops until the time is up, and no longer', () => {
  const [countdown] = library.countdowns;
  const track = compileCountdown(countdown, library.patterns);
  expect(track.duration).toBe(600);
  expect(track.events.every((e) => e.time < 600 && (e.end ?? 0) <= 600)).toBe(true);
  expect(track.events.at(-1)!.time).toBeGreaterThan(590);
});

test('a clip starts with its section', () => {
  const { track } = items.find((i) => i.title === 'Carol')!;
  const bridge = track!.sections.find((s) => s.look.clip)!;
  expect(clipAt(track!, bridge.start + 2)).toMatchObject({ file: 'ross my marriage is over.mp4', at: 2 });
  expect(clipAt(track!, bridge.start - 1)).toBeNull();
});

test('every style and effect in the library can be drawn', () => {
  for (const { visuals, sections } of library.songs) for (const v of [visuals, ...sections.map((s) => s.visuals)]) {
    const { scene, words } = chosen(v);
    if (scene) expect(SCENES).toHaveProperty(scene);
    if (words) expect(WORDS).toHaveProperty(words);
    if (v.visualEffect) expect(EFFECTS).toHaveProperty(v.visualEffect);
  }
});

test('finds the last hit, and ignores the count-in', () => {
  const { track } = items.find((i) => i.title === 'Carol')!;
  expect(sinceHit(track!, 'hh', track!.beat)).toBe(Infinity);
  const kick = track!.events.find((e) => e.voice === 'kick')!;
  expect(sinceHit(track!, 'kick', kick.time + 0.05)).toBeCloseTo(0.05);
});

test('videos catch up smoothly, and only skip when far behind', () => {
  expect(steer(0.01, true, 99)).toBe(1);
  expect(steer(0.1, true, 99)).toBeCloseTo(1.1);
  expect(steer(-0.3, true, 99)).toBeCloseTo(0.7);
  expect(steer(2, true, 99)).toBe('skip');
  expect(steer(-1, true, 99)).toBe(0.5); // ahead: slow down
  expect(steer(2, true, 0.5)).toBe(1.25); // a skip just happened
});

test('songs set to an old lyric style look the same as before', () => {
  const song = structuredClone(library.songs[0]);
  const [part] = song.sections;
  const look = (all: Visuals, mine: Visuals) => { const { scene, words } = lookOf({ ...song, visuals: all }, { ...part, visuals: mine }); return [scene, words]; };
  expect(look({ visualizer: 'ripple' }, { visualizer: 'lyrics-line' })).toEqual(['none', 'lyrics-line']);
  expect(look({ visualizer: 'lyrics-block' }, {})).toEqual(['none', 'lyrics-block']);
  expect(look({ visualizer: 'lyrics-block' }, { visualizer: 'squares' })).toEqual(['squares', 'none']);
  expect(look({}, {})).toEqual(['constellation', 'none']);
});

test('songs using a word style that is gone get the closest one left', () => {
  const song = library.songs[0];
  for (const words of ['sign', 'terminal', 'departures']) {
    expect(WORDS).not.toHaveProperty(words);
    expect(WORDS).toHaveProperty([lookOf({ ...song, visuals: { words } }, { ...song.sections[0], visuals: {} }).words]);
    expect(WORDS).toHaveProperty([lookOf(song, { ...song.sections[0], visuals: { words } }).words]);
  }
});

test('no two scenes, word styles, or effects share a name', () => {
  const names = [...Object.values(SCENES), ...Object.values(WORDS).map((w) => w.name), ...Object.values(EFFECTS)].filter((n) => n !== 'None').map((n) => n.toLowerCase().replace(/[^a-z0-9]/g, ''));
  expect(new Set(names).size).toBe(names.length);
});

test('a part takes the scene and the words from its song separately', () => {
  const song = { ...library.songs[0], visuals: { visualizer: 'road', words: 'dialogue' } };
  const look = (visuals: Visuals) => { const { scene, words } = lookOf(song, { ...song.sections[0], visuals }); return [scene, words]; };
  expect(look({})).toEqual(['road', 'dialogue']);
  expect(look({ visualizer: 'haze' })).toEqual(['haze', 'dialogue']);
  expect(look({ words: 'none' })).toEqual(['road', 'none']);
});

test('words appear in order, on half beats, and before their line is over', () => {
  for (const song of library.songs) for (const line of song.sections.flatMap((s) => linesOf(s.lyrics))) for (const beats of [2, 4, 8, 16]) {
    const times = wordTimes(plain(line).split(' '), beats);
    expect(times[0]).toBe(0);
    expect(times).toEqual(times.toSorted((a, b) => a - b));
    expect(times.at(-1)!).toBeLessThan(beats);
    expect(times.every((t) => Number.isInteger(t * 2))).toBe(true);
  }
});

test('the pixel font copes with typed punctuation and accents', () => {
  expect(plain('Don’t   go, café… “now”')).toBe('DON\'T GO, CAFE... "NOW"');
});

test('the 8-bit lowercase has every letter, with room for tails', () => {
  for (const c of 'abcdefghijklmnopqrstuvwxyz') { expect(SMALL[c]?.length, c).toBeGreaterThanOrEqual(7); expect(SMALL[c].length, c).toBeLessThanOrEqual(9); }
  expect(Object.keys(SMALL)).toHaveLength(26);
});

test('big lyrics fit, keep every word, and break into even rows', () => {
  const measure = (s: string) => s.length * 0.5;
  const lines = items.flatMap(({ track }) => track?.sections.flatMap((s) => [...s.lines, s.lines.join('\n')]) ?? []).filter(Boolean);
  for (const text of lines) for (const w of [186, 258, 354]) {
    const { size, rows } = layOut(text, w, 186, 1.1, 88, measure);
    expect(rows.join(' ')).toBe(text.split(/\s+/).join(' '));
    if (size > 8) expect(rows.length * size * 1.1).toBeLessThanOrEqual(186);
    expect(Math.max(...rows.map(measure)) * size).toBeLessThanOrEqual(w);
  }
  expect(layOut('one two three four five\nsix', 100, 40, 1, 10, measure).rows).toEqual(['one two three', 'four five', 'six']);
  expect(balance("GET YOURSELF TOGETHER OR I'M LEAVING".split(' '), 29).map((r) => r.join(' '))).toEqual(['GET YOURSELF TOGETHER', "OR I'M LEAVING"]);
});

test('a tear is hard on beat 1, half on beat 3, and closed before the next one', () => {
  for (const beat of [0.3, 0.5, 1]) for (let bar = 0; bar < 4; bar++) {
    const [one, three] = [ripAt(bar * 4, beat), ripAt(bar * 4 + 2, beat)];
    expect([one.strength, one.open, one.lines.length]).toEqual([1, 1, 2]);
    expect([three.strength, three.open, three.lines.length]).toEqual([0.5, 1, 1]);
    for (const beats of [1.9, 3.9]) expect(ripAt(bar * 4 + beats, beat).open).toBe(0);
  }
});

test('a degauss is hard, then half, every other bar', () => {
  expect([0, 1, 2, 3].map(jolt)).toEqual([1, 0.5, 1, 0.5]);
});

test('parts set to the old melt tear instead', () => {
  const song = library.songs[0];
  const effect = (visualEffect?: string) => lookOf(song, { ...song.sections[0], visuals: { visualEffect } }).effect;
  expect([effect('melt'), effect('degauss'), effect()]).toEqual(['tear', 'degauss', 'none']);
});

test('every instrument scene can be chosen', () => {
  for (const scene of [...Object.keys(PIXELS), ...Object.keys(SMOOTH), ...Object.keys(FLUID), ...Object.keys(GAMES)]) expect(SCENES).toHaveProperty(scene);
});

test('a hit belongs to only one line of the ridges', () => {
  const { track } = items.find((i) => i.title === 'Carol')!;
  const half = track!.beat / 2;
  const kick = track!.events.find((e) => e.voice === 'kick')!.time;
  expect([-1, 0, 1].map((n) => hitBetween(track!, 'kick', kick + n * half, kick + (n + 1) * half))[1]).toBe(true);
  expect(hitBetween(track!, 'kick', kick - half, kick)).toBe(false);
});

test('the cursive font has every letter the songs use, and finishes each line in time', () => {
  for (const c of typed('Don’t go, café… “now”') + "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789") if (c !== ' ') expect(LETTERS).toHaveProperty([c]);
  for (const { track } of items) for (const [i, section] of (track?.sections ?? []).entries()) if (section.lines.length) {
    for (const line of linesIn(momentAt(track!, track!.sections[i].start + 0.01), track!.beat)) {
      for (const c of line.typed) if (c !== ' ') expect(LETTERS).toHaveProperty([c]);
      expect(line.typed.split(' ')).toHaveLength(line.words.length);
      expect(Math.min(...written(line, line.beats))).toBe(1);
    }
  }
});

test('the runner is at the top of its jump for every cactus', () => {
  for (const { track } of items) if (track) for (const time of cactusTimes(track, 0, track.duration)) expect(jumpHeight(track, time)).toBeCloseTo(1);
});

test('every part of every song has something for the runner to jump', () => {
  for (const { track } of items) for (const s of track?.sections ?? []) expect(cactusTimes(track!, s.start, s.end - 0.001).length).toBeGreaterThan(0);
});

test('the ferrofluid never runs together into one big blob', () => {
  for (const { track } of items) if (track) for (let position = 0; position < track.duration; position += track.duration / 40) {
    const view = { w: 288, h: 216, room: 216, track, position, beats: position / track.beat, through: 0.5, pulse: () => 0 };
    const kicks = hitsBetween(track, 'kick', position - 7, position).map(({ time, id }) => ({ ago: position - time, id }));
    const { loops } = outlines(bodies(view, kicks), 288, 216);
    const area = (loop: [number, number][]) => Math.abs(loop.reduce((sum, [x, y], i) => { const [a, b] = loop[(i + 1) % loop.length]; return sum + x * b - a * y; }, 0)) / 2;
    expect(loops.filter((loop) => area(loop) > 1000).length).toBeGreaterThan(1);
  }
});

test("a part's background wins over the song's, and each word style starts with its own", () => {
  const song = library.songs[0];
  const background = (all: Visuals, mine: Visuals) => lookOf({ ...song, visuals: all }, { ...song.sections[0], visuals: mine }).background;
  expect(background({ words: 'sans' }, {})).toBe('thick');
  for (const words of ['subtitle', 'shout', 'dialogue']) expect(background({}, { words })).toBe('box');
  expect(background({ words: 'shout', outline: 'none' }, {})).toBe('none');
  expect(background({ words: 'shout', outline: 'none' }, { outline: 'thin' })).toBe('thin');
  expect(background({ words: 'sans' }, { outline: 'box' })).toBe('box');
});

// Going back with the TV open: its settings turn the test card off after the show has closed.
test('a closed show can still be told to hide the test card', () => {
  const element = () => ({ append() {}, pause() {}, querySelectorAll: () => [] });
  vi.stubGlobal('document', { createElement: element });
  vi.stubGlobal('window', globalThis);
  try {
    const show = new Show([], library, new Player());
    show.close();
    expect(() => show.showCard(false)).not.toThrow();
  } finally { vi.unstubAllGlobals(); }
});
