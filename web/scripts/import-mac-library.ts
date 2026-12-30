// Turns a Mac app library folder into public/library.json and public/sounds.
// Usage: npm run import -- /path/to/BackTrack   (needs ffmpeg)
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, parse } from 'node:path';
import { importMacCountdown, importMacSet, importMacSong, importMacVideo } from '../src/importMac.ts';
import { pitchClass } from '../src/model.ts';
import type { Library } from '../src/model.ts';

const from = process.argv[2];
if (!from) throw new Error('Say which library folder to import');
const out = join(import.meta.dirname, '../public');
const json = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const folders = (path: string) => readdirSync(path, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();
const audio = (dir: string) => readdirSync(dir).filter((f) => /\.(wav|aiff?|mp3)$/i.test(f));

// Every browser plays 16-bit WAV. Chrome can't read AIFF.
function convert(source: string, file: string) {
  mkdirSync(dirname(join(out, file)), { recursive: true });
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', source, '-map_metadata', '-1', '-c:a', 'pcm_s16le', join(out, file)]);
  return `/${file}`;
}

rmSync(join(out, 'sounds'), { recursive: true, force: true });
// The Mac app plays these pads an octave down (AudioEngine.padOctaveDefaults).
const OCTAVES: Record<string, number> = { hollow: -1, piano: -1 };

const samples = join(from, 'Samples');
const files = (folder: string) => readdirSync(join(from, folder)).filter((f) => f.endsWith('.json')).sort().map((f) => json(join(from, folder, f)));
const sets = files('Setlists').map(importMacSet);
const library: Library = {
  songs: files('Songs').map(importMacSong),
  sets: sets.map((s) => s.set),
  videos: files('Interstitials').filter((v) => v.kind === 'video').map(importMacVideo),
  countdowns: files('Countdowns').map((c) => importMacCountdown(c, folders(join(samples, 'drums'))[0])),
  patterns: json(join(samples, 'patterns.json')),
  sounds: { kits: {}, pads: {}, basses: {} },
};
for (const kit of folders(join(samples, 'drums'))) {
  const files = Object.fromEntries(audio(join(samples, 'drums', kit)).map((f) => [parse(f).name, convert(join(samples, 'drums', kit, f), `sounds/drums/${kit}/${parse(f).name}.wav`)]));
  library.sounds.kits[kit] = { kick: files.kick, snare: files.snare, hh: files.hh };
}
for (const [folder, target] of [['pads', library.sounds.pads], ['bass', library.sounds.basses]] as const) {
  for (const name of folders(join(samples, folder))) {
    const [file] = audio(join(samples, folder, name));
    const note = /_([a-g][#b]?)/i.exec(basename(file))![1];
    target[name] = { file: convert(join(samples, folder, name, file), `sounds/${folder}/${name}.wav`), note: pitchClass(note[0].toUpperCase() + note.slice(1)), octave: folder === 'pads' ? OCTAVES[name] ?? 0 : 0 };
  }
}
const problems = library.songs.flatMap((s) => [
  ...[...s.sections, ...s.unused].filter((x) => !library.patterns.some((p) => p.name === x.pattern)).map((x) => `${s.title}, ${x.name}: no drum pattern called ${x.pattern}`),
  ...(library.sounds.kits[s.kit] ? [] : [`${s.title}: no kit called ${s.kit}`]),
  ...(library.sounds.pads[s.pad] ? [] : [`${s.title}: no pad called ${s.pad}`]),
  ...(library.sounds.basses[s.bass] ? [] : [`${s.title}: no bass called ${s.bass}`]),
]);
writeFileSync(join(out, 'library.json'), `${JSON.stringify(library, null, 1)}\n`);
console.log(`${library.songs.length} songs, ${library.songs.reduce((n, s) => n + s.sections.length, 0)} sections, ${library.patterns.length} patterns`);
for (const s of library.songs) if (s.unused.length) console.log(`${s.title}: not in the play order: ${s.unused.map((x) => x.name).join(', ')}`);
for (const { set, dropped } of sets) if (dropped.length) console.log(`${set.title}: left out ${dropped.join(', ')}`);
console.log(problems.length ? problems.join('\n') : 'No problems');
