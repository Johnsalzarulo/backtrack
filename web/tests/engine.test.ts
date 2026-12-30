import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { compile, compilePart, momentAt, rateFor } from '../src/engine.ts';
import { importMacSong } from '../src/importMac.ts';
import { READY, beatOf, lineOf, readyName, setLine, tapLine, tapStep } from '../src/patterns.ts';
import type { Library, Section } from '../src/model.ts';
// @ts-expect-error plain JavaScript, and already checked note by note against the Mac app
import { compile as compilePhase0 } from '../phase0/engine.js';

const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const library: Library = read('../public/library.json');
const phase0 = read('../phase0/song.json');

test('plays the same notes as the Mac app', () => {
  const old = compilePhase0(phase0);
  const now = compile(importMacSong(phase0.song), phase0.patterns);
  const strip = (e: { time: number; voice: string; velocity: number; end?: number }) => [e.time.toFixed(6), e.voice, e.velocity, e.end?.toFixed(6)];
  expect(now.events.map(strip)).toEqual(old.events.map(strip));
  expect(now.events.map((e) => e.pitch)).toEqual(old.events.map((e: { pitchClass?: number }) => e.pitchClass));
});

test('every song in the library compiles, and every chord is readable', () => {
  expect(library.songs).toHaveLength(11);
  for (const song of library.songs) expect(compile(song, library.patterns).events.length).toBeGreaterThan(100);
});

test('the count-in shows the part that follows it', () => {
  const song = library.songs.find((s) => s.title === 'Get Yourself Together')!;
  const track = compile(song, library.patterns);
  expect(track.sections[0].start).toBeCloseTo((60 / 90) * 4);
  expect(momentAt(track, 0, 2)).toMatchObject({ countIn: 1, sectionIndex: 2, section: { name: 'Chorus 1' } });
});

test('shows the next chord, across held chords, repeats, and sections', () => {
  const song = library.songs.find((s) => s.title === 'Get Yourself Together')!;
  const track = compile(song, library.patterns); // intro: Bm G D D, once
  const at = (section: number, bar: number) => momentAt(track, track.sections[section].start + bar * track.sections[section].bar + 0.01);
  expect(at(0, 0).nextChord).toBe('G');
  expect(at(0, 2).nextChord).toBe('Bm'); // D holds, then verse 1 starts
  expect(at(1, 3).nextChord).toBe('Bm'); // the verse goes round again
  expect(at(1, 15).nextChord).toBe('F#m'); // chorus
  expect(momentAt(track, track.duration - 0.01).nextChord).toBeNull();
});

test('pitch shifts the short way round', () => {
  expect(rateFor(11, 0, 0)).toBeCloseTo(2 ** (-1 / 12));
  expect(rateFor(0, 9, -1)).toBeCloseTo(2 ** (3 / 12 - 1));
});

test('a part can have its own beat', () => {
  const { patterns } = library;
  const song = library.songs.find((s) => s.title === 'Carol')!;
  const verse: Section = { ...song.sections[1], pattern: 'Stop-time', drums: undefined };
  const kicks = (s: Section) => compilePart(song, s, patterns).events.filter((e) => e.voice === 'kick' && e.time < 240 / song.bpm - 0.01).map((e) => e.velocity);
  expect(kicks(verse)).toEqual([1, 1]);
  const hit = { ...verse, ...tapStep(verse, patterns, 'kick', 3) };
  expect(hit.drums!.kick).toBe('X . . X . . . . X . . . . . . .');
  expect(beatOf(hit, patterns).snare).toBe(beatOf(verse, patterns).snare);
  expect(kicks(hit)).toEqual([1, 1, 1]);
  const soft = { ...hit, ...tapStep(hit, patterns, 'kick', 3) };
  expect(kicks(soft)).toEqual([1, 0.35, 1]);
  expect(tapStep(soft, patterns, 'kick', 3)).toEqual({ pattern: 'Stop-time', drums: undefined }); // back to the ready-made one
});

test('bass lines follow the chords and the kick', () => {
  const { patterns } = library;
  const song = library.songs.find((s) => s.title === 'Carol')!; // verse: G Am C C
  const verse: Section = { ...song.sections[1], pattern: 'Driving 8ths' };
  const bar = 240 / song.bpm;
  const bass = (s: Section, from = 0) => compilePart(song, s, patterns).events.filter((e) => e.voice === 'bass' && e.time > from * bar - 0.01 && e.time < (from + 1) * bar - 0.01);
  const step = (e: { time: number }) => Math.round(((e.time % bar) / bar) * 16) % 16;
  const kick: Section = { ...verse, ...setLine('bass', READY.bass['With the kick']) };
  expect(bass(kick).map(step)).toEqual([0, 6, 8, 14]);
  expect(bass({ ...kick, pattern: 'Four on the floor' }).map(step)).toEqual([0, 4, 8, 12]);
  const fifth: Section = { ...verse, ...setLine('bass', READY.bass['Root and fifth']) };
  expect(bass(fifth).map((e) => [e.pitch, e.up])).toEqual([[7, 0], [7, 7]]);
  expect(bass(fifth, 1).map((e) => e.pitch)).toEqual([9, 9]);
  for (const notes of [bass(kick), bass(fifth)]) notes.forEach((e, i) => expect(e.end!).toBeLessThanOrEqual((notes[i + 1]?.time ?? Infinity) + 1e-6)); // one at a time
});

test('tapping a line changes it, and goes back to a ready-made one', () => {
  const { patterns } = library;
  const part: Section = { ...library.songs[0].sections[0], bass: 1, bassLine: undefined, pad: 1, padLine: undefined };
  const tapped = { ...part, ...tapLine(part, patterns, 'bass', 8) };
  expect(tapped).toMatchObject({ bass: 2, bassLine: undefined }); // the same as 1 and 3
  const fifth = { ...tapped, ...tapLine(tapped, patterns, 'bass', 8) };
  expect(readyName('bass', lineOf(fifth, 'bass'))).toBe('Root and fifth');
  const wide = { ...part, ...setLine('pad', { ...lineOf(part, 'pad'), wide: true }) };
  expect(readyName('pad', lineOf(wide, 'pad'))).toBe('Wide hold');
  expect(setLine('pad', READY.pad.Hold)).toEqual({ pad: 1, padLine: undefined });
  for (const line of [...Object.values(READY.bass), ...Object.values(READY.pad)]) expect(line.steps).toMatch(/^([R358Xx.]{16}|kick|hold)$/);
});
