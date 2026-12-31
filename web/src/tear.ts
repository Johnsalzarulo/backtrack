// The picture rips along jagged lines in time with the song, and closes up again.
import { random } from './words.ts';

export interface Rip { strength: number; open: number; lines: { at: number; slope: number; seed: number }[]; way: number }

// Hard on beat 1 of each bar, with two rips. Half as far on beat 3, with one.
// `beats` is how far into the part it is, and `beat` is how long one lasts in seconds.
export function ripAt(beats: number, beat: number): Rip {
  const hit = Math.floor(beats / 2 + 1e-6);
  const hard = hit % 2 === 0;
  const age = Math.max(0, beats - hit * 2) * beat;
  const long = Math.min(0.7, beat * 1.6); // closed again before the next one
  const r = (salt: number) => random(salt, hit);
  const line = (from: number, to: number, salt: number) => ({ at: from + r(salt) * (to - from), slope: (r(salt + 1) - 0.5) * 0.12, seed: hit * 2 + salt });
  return {
    strength: hard ? 1 : 0.5,
    open: age < long ? (1 + Math.cos((age / long) * Math.PI)) / 2 : 0, // stays wide for a moment, then eases shut
    lines: hard ? [line(0.24, 0.38, 1), line(0.62, 0.76, 5)] : [line(0.36, 0.64, 1)],
    way: r(9) < 0.5 ? -1 : 1,
  };
}

// `px` is the size of one chunky pixel, and `edge` is the color of the torn edges.
export function drawTear(pen: CanvasRenderingContext2D, picture: HTMLCanvasElement, { strength, open, lines, way }: Rip, w: number, h: number, px: number, edge: string) {
  if (!open) { pen.drawImage(picture, 0, 0); return; }
  const snap = (n: number) => Math.round(Math.round(n / px) * px);
  const step = px * 3;
  const count = Math.ceil(w / step);
  const jagged = lines.map(({ at, slope, seed }) => Array.from({ length: count }, (_, i) =>
    snap(h * (at + slope * (i / count - 0.5)) + (random(i, seed) - 0.5) * px * 5 + (random(Math.floor(i / 5), seed + 1) - 0.5) * px * 7)));
  const x = (i: number) => Math.round(i * step);
  for (let piece = 0; piece <= lines.length; piece++) {
    const [above, below] = [jagged[piece - 1], jagged[piece]];
    pen.save();
    // Neighbors slide opposite ways, and everything moves off from the middle.
    pen.translate(snap((piece % 2 ? 1 : -1) * way * w * 0.05 * strength * open), snap((piece - lines.length / 2) * h * 0.11 * strength * open));
    pen.beginPath();
    for (let i = 0; i < count; i++) { const top = above?.[i] ?? 0; pen.rect(x(i), top, x(i + 1) - x(i), (below?.[i] ?? h) - top); }
    pen.clip();
    pen.drawImage(picture, 0, 0);
    // A line along each torn edge, down the sides of its teeth too.
    pen.fillStyle = edge;
    const thin = Math.ceil(px);
    for (const [line, up] of [[above, 1], [below, -1]] as const) line?.forEach((y, i) => {
      pen.fillRect(x(i), up > 0 ? y : y - thin, x(i + 1) - x(i), thin);
      for (const [next, side] of [[line[i - 1], x(i)], [line[i + 1], x(i + 1) - thin]]) if ((next - y) * up > 0) pen.fillRect(side, Math.min(y, next), thin, Math.abs(next - y));
    });
    pen.restore();
  }
}
