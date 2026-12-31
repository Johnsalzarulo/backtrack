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

// What ChordChart's "Copy for BackTrack" button writes.
test('reads the tempo, exact repeats, and any bracketed name', () => {
  const { song: s, notes: n } = readPasted('Paper Boats\n84 BPM\n\n[Verse 1]\nG C Em C x3\nOne line\n\n[Verse 1 B]\nD Bm x1\nTwo\nThree\nFour\nFive\n\n[Middle 8]\nEm x8\nSix\n\n[Chorus]\nG D (x2)\nSeven');
  const read = s.sections.map((x) => [x.name, barsOf(progressionOf(s, x)).join(' '), x.repeats, x.lyrics.split('\n').length]);
  expect(s.bpm).toBe(84);
  expect(s.title).toBe('Paper Boats');
  expect(read).toEqual([['Verse 1', 'G C Em C', 3, 1], ['Verse 1b', 'D Bm', 1, 4], ['Middle 8', 'Em Em Em Em Em Em Em Em', 1, 1], ['Chorus', 'G D', 2, 1]]);
  expect(n).toEqual(['Read "[Middle 8]" as the start of a section.']);
});

test('leaves lyrics with numbers and an x alone', () => {
  const { song: s } = readPasted('Song\n[Verse 1]\nC G\nDoing 84 on the highway\nLove you x 3\n[A long lyric in brackets]');
  expect(s.bpm).toBe(0);
  expect(s.sections[0].lyrics).toBe('Doing 84 on the highway\nLove you x 3\n[A long lyric in brackets]');
});

test('reads a long bracketed name only when counted chords follow it', () => {
  const { song: s } = readPasted('Song\n[Verse 1]\nC G x2\nOne\n\n[The quiet part after that]\nEm D x4\nTwo\n[A long lyric in brackets]\nG C\nThree');
  expect(s.sections.map((x) => [x.name, x.lyrics])).toEqual([['Verse 1', 'One'], ['The quiet part after that', 'Two\n[A long lyric in brackets]\nThree']]);
  expect(barsOf(progressionOf(s, s.sections[0]))).toEqual(['C', 'G']);
});

test('says whether any repeats were guessed', () => {
  expect(readPasted('Song\n[Verse]\nC G x2\nOne\n[Chorus]\nG D x1\nTwo').guessedRepeats).toBe(false);
  expect(readPasted('Song\n[Verse]\nC G x2\nOne\n[Chorus]\nG D\nTwo').guessedRepeats).toBe(true);
});
