import { expect, test } from 'vitest';
import { PLAIN, freshScene, withBasics } from '../src/newSong.ts';
import { readPasted } from '../src/paste.ts';

const { song } = readPasted('Paper Boats\nIntro C\nVerse 1 C G\nPrechorus F\nChorus C F\nRefrain G');

test('gives a new song its sound, beats, and visuals', () => {
  const made = withBasics(song, { kit: 'Vinyl', pad: 'piano', bass: '80s', beat: 'Half-time', chorusBeat: 'Driving 8ths', visuals: { visualizer: 'road', ink: 'green' } });
  expect(made).toMatchObject({ kit: 'Vinyl', pad: 'piano', bass: '80s', visuals: { visualizer: 'road', ink: 'green' } });
  expect(made.sections.map((s) => [s.name, s.pattern])).toEqual([
    ['Intro', 'Half-time'], ['Verse 1', 'Half-time'], ['Prechorus', 'Half-time'], ['Chorus', 'Driving 8ths'], ['Refrain', 'Driving 8ths'],
  ]);
});

test('changes nothing when nothing is chosen', () => {
  expect(withBasics(song, PLAIN)).toEqual(song);
});

test('starts with a scene the other songs use least', () => {
  const using = (visualizer?: string) => ({ ...song, visuals: { visualizer } });
  const scenes = ['none', 'road', 'constellation', 'orbit'];
  expect(freshScene([], scenes)).toBe('road');
  expect(freshScene([using('road'), using()], scenes)).toBe('orbit'); // no scene means constellation
  expect(freshScene([using('road'), using('road'), using(), using('orbit')], scenes)).toBe('constellation');
});
