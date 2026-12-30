import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { compileCountdown } from '../src/engine.ts';
import type { Library } from '../src/model.ts';
import { lineUp } from '../src/show.ts';
import { tvFeatures } from '../src/tvWindow.ts';
import { clipAt, steer } from '../src/stage.ts';
import { STYLES, EFFECTS, sinceHit } from '../src/visuals.ts';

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
    if (v.visualizer) expect(STYLES).toHaveProperty(v.visualizer);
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

test('the TV window comes back the way it was', () => {
  const laptop = { left: 0, top: 0, width: 1440, height: 900 };
  const tv = { left: 1440, top: 0, width: 1024, height: 768 };
  const both = { screens: [laptop, tv], currentScreen: laptop };
  expect(tvFeatures(null, 4 / 3, both)).toBe('popup,width=800,height=600');
  expect(tvFeatures({ ...tv, full: true }, 4 / 3, both)).toBe('popup,left=1440,top=0,width=1024,height=768');
  expect(tvFeatures({ left: 1500, top: 50, width: 640, height: 480, full: false }, 4 / 3, both)).toBe('popup,left=1500,top=50,width=640,height=480');
  expect(tvFeatures({ ...tv, full: true }, 4 / 3, { screens: [laptop], currentScreen: laptop })).toBe('popup,width=800,height=600'); // TV unplugged
  expect(tvFeatures({ ...laptop, full: true }, 4 / 3, both)).toBe('popup,width=800,height=600'); // never covers the performer's screen
});
