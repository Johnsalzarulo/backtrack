// Converts a song from the Mac app's JSON.
import { chordsFromBars, newId, parseChord, shareProgression } from './model.ts';
import type { Level, Progression, Section, Song, Visuals } from './model.ts';

interface MacPart {
  chords: string[]; pattern: string; repeats?: number; lyrics?: string; pad?: Level; bass?: Level;
  visuals?: string | string[]; visualMode?: string; visualizer?: string; visualEffect?: string;
  videoClip?: string; videoClipVolume?: number;
}
export interface MacSong {
  name: string; key: string; bpm: number; countIn?: number; kit: string; pad?: string; bass?: string;
  theme?: string; visualizer?: string; parts: Record<string, MacPart>; structure: string[];
}

export const slug = (name: string) => name.toLowerCase().replace(/'/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// "prechorus2a" -> "Prechorus 2a"
const nameOf = (part: string) => {
  const spaced = part.replace(/_/g, ' ').replace(/([a-z])(\d)/, '$1 $2');
  return spaced[0].toUpperCase() + spaced.slice(1);
};

export function importMacSong(mac: MacSong): Song {
  const progressions: Progression[] = [];
  const section = (partName: string): Section => {
    const part = mac.parts[partName];
    if (!part) throw new Error(`${mac.name}: no part called "${partName}"`);
    part.chords.forEach(parseChord);
    const name = nameOf(partName);
    const visuals: Visuals = {};
    if (part.visuals) visuals.visuals = [part.visuals].flat();
    for (const k of ['visualMode', 'visualizer', 'visualEffect', 'videoClip'] as const) if (part[k]) visuals[k] = part[k];
    if (part.videoClipVolume !== undefined) visuals.videoClipVolume = part.videoClipVolume;
    return {
      id: newId(), name, progression: shareProgression(progressions, chordsFromBars(part.chords), name),
      repeats: part.repeats ?? 1, lyrics: part.lyrics ?? '', pattern: part.pattern, pad: part.pad ?? 0, bass: part.bass ?? 0, visuals,
    };
  };
  const sections = mac.structure.map(section);
  const unused = Object.keys(mac.parts).filter((p) => !mac.structure.includes(p)).map(section);
  const visuals: Visuals = {};
  if (mac.theme) visuals.theme = mac.theme;
  if (mac.visualizer) visuals.visualizer = mac.visualizer;
  return {
    id: slug(mac.name), title: mac.name, key: mac.key, bpm: mac.bpm,
    // Rehearsal is hands-free, so every song gets at least one bar to get ready.
    countIn: Math.max(1, mac.countIn ?? 0),
    kit: mac.kit, pad: mac.pad ?? 'soft', bass: mac.bass ?? 'soft', visuals, progressions, sections, unused,
  };
}
