import { expect, test } from 'vitest';
import { barsOf, progressionOf } from '../src/model.ts';
import { readPasted } from '../src/paste.ts';

// Made-up words, in the shapes the real notes use.
const NOTE = `Paper Boats
G Sharp minor
B Major

(Intro)
G#min  E B B
First line of the intro

(verse 1)  G#min  E B B
A boat went out to sea
,  that never did come back

(Pre chorus)
D#min D#min  E E
Rowing, I'm rowing

(Chorus)
B
Paper boats are sinking,
*rest*
Somebody let go
G#min Paper boats are sinking,
E
Out to sea

Verse two
She waved from the shore

Verse 1 B
E. D. B
Another tide`;

const { song, notes } = readPasted(NOTE);
const section = (name: string) => song.sections.find((s) => s.name === name)!;
const bars = (name: string) => barsOf(progressionOf(song, section(name)));

test('reads the title, key, and headings', () => {
  expect(song.title).toBe('Paper Boats');
  expect(song.key).toBe('G# minor');
  expect(song.sections.map((s) => s.name)).toEqual(['Intro', 'Verse 1', 'Prechorus', 'Chorus', 'Verse 2', 'Verse 1b']);
});

test('reads chords on the heading, above lyrics, and in front of them', () => {
  expect(bars('Verse 1')).toEqual(['G#m', 'E', 'B', 'B']);
  expect(section('Verse 1').progression).toBe(section('Intro').progression); // shared
  expect(bars('Prechorus')).toEqual(['D#m', 'D#m', 'E', 'E']);
  expect(bars('Chorus')).toEqual(['B', 'G#m', 'E']);
  expect(bars('Verse 1b')).toEqual(['E', 'D', 'B']);
});

test('keeps lyrics clean', () => {
  expect(section('Verse 1').lyrics).toBe('A boat went out to sea\nthat never did come back');
  expect(section('Chorus').lyrics).toBe('Paper boats are sinking,\nSomebody let go\nPaper boats are sinking,\nOut to sea');
});

test('says what it guessed', () => {
  expect(section('Verse 2').progression).toBe(section('Verse 1').progression);
  expect(notes.join('\n')).toContain('Verse 2 has no chords, so it uses the ones from Verse 1.');
  expect(notes.join('\n')).toContain('read "A" as a word');
});

test('copes with nothing useful', () => {
  expect(readPasted('hello').song.sections).toEqual([]);
  expect(readPasted('').notes).toHaveLength(1);
});
