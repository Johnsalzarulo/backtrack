// When each instrument plays, for the drawings.
import type { Track } from './engine.ts';

export type Voice = 'kick' | 'snare' | 'hh' | 'pad' | 'bass';
const VOICES: Voice[] = ['kick', 'snare', 'hh', 'pad', 'bass'];
const DECAY: Record<Voice, number> = { kick: 0.45, snare: 0.35, hh: 0.2, bass: 0.55, pad: 1 };

const times = new WeakMap<Track, Record<Voice, number[]>>();
export function hitTimes(track: Track, voice: Voice): number[] {
  if (!times.has(track)) {
    const all = Object.fromEntries(VOICES.map((v) => [v, [] as number[]])) as Record<Voice, number[]>;
    for (const e of track.events) if (!e.countIn) all[e.voice].push(e.time);
    times.set(track, all);
  }
  return times.get(track)![voice];
}

// Seconds since an instrument last played.
export function sinceHit(track: Track, voice: Voice, position: number): number {
  const list = hitTimes(track, voice);
  let [low, high] = [0, list.length];
  while (low < high) { const mid = (low + high) >> 1; if (list[mid] <= position + 1e-4) low = mid + 1; else high = mid; }
  return low ? position - list[low - 1] : Infinity;
}

// Its hits between two times, each with a number that stays the same, for random choices.
export function hitsBetween(track: Track, voice: Voice, from: number, to: number): { time: number; id: number }[] {
  const list = hitTimes(track, voice);
  let [low, high] = [0, list.length];
  while (low < high) { const mid = (low + high) >> 1; if (list[mid] < from) low = mid + 1; else high = mid; }
  const found = [];
  for (let i = low; i < list.length && list[i] <= to + 1e-4; i++) if (i === low || list[i] > list[i - 1] + 1e-4) found.push({ time: list[i], id: Math.round((list[i] / track.beat) * 4) });
  return found;
}

// Whether it plays from one time up to, but not at, another.
export const hitBetween = (track: Track, voice: Voice, from: number, to: number) => sinceHit(track, voice, to - 2e-4) <= to - from - 1e-4;

// 1 when it plays, falling to 0.
export const pulseAt = (track: Track, voice: Voice, position: number) => Math.max(0, 1 - sinceHit(track, voice, position) / DECAY[voice]);
