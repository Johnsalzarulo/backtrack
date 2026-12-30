// Scenes like the screens of old lab equipment. They're drawn in units of 1/216 of the
// screen's shorter side. The smooth ones are real curves, because chunky lines lost too
// much. A line of 1 unit is about two lines on an old TV, and thinner ones flicker.
import { momentAt } from './engine.ts';
import type { Track } from './engine.ts';
import { hitBetween, pulseAt } from './hits.ts';
import type { Voice } from './hits.ts';
import { parseChord } from './model.ts';
import { INSET, random } from './words.ts';

type Pen = CanvasRenderingContext2D;
// room is the height left above words along the bottom.
export interface View { w: number; h: number; room: number; track: Track; position: number; beats: number; through: number; pulse: (v: Voice) => number }
export type Instrument = (pen: Pen, view: View) => void;

const TAU = Math.PI * 2;
export const ease = (k: number) => { const t = Math.max(0, Math.min(1, k)); return t * t * (3 - 2 * t); };
const wobble = (x: number, seed: number) => Math.sin(x * 0.21 + seed * 2.4) * 0.5 + Math.sin(x * 0.47 + seed * 5.1) * 0.3 + Math.sin(x * 0.93 + seed * 8.7) * 0.2;

// Shades made only of lit and unlit dots.
export const DOTS = Uint8Array.from({ length: 64 }, (_, i) => {
  let [x, y, n] = [(i & 7) ^ (i >> 3), i >> 3, 0];
  for (let bit = 0; bit < 3; bit++) { n = (n << 2) | ((x & 1) << 1) | (y & 1); x >>= 1; y >>= 1; }
  return n;
});
// Lights the dots a test says yes to. Each is `dot` units wide.
export function field(pen: Pen, w: number, h: number, dot: number, lit: (x: number, y: number) => boolean) {
  const image = pen.createImageData(w, h);
  const cells = new Uint32Array(image.data.buffer);
  for (let y = 0; y < h; y += dot) for (let x = 0; x < w; x += dot) {
    if (!lit(x / dot, y / dot)) continue;
    for (let j = y; j < Math.min(h, y + dot); j++) cells.fill(0xffffffff, j * w + x, j * w + Math.min(w, x + dot));
  }
  pen.putImageData(image, 0, 0);
}
function curve(pen: Pen, points: [number, number][], width: number) {
  pen.lineWidth = width;
  pen.beginPath();
  for (const p of points) pen.lineTo(...p);
  pen.stroke();
}

// The chord at a time in the song, and its place among its part's chords.
function chordAt(track: Track, time: number) {
  const { section, bar } = momentAt(track, Math.max(track.sections[0].start, time));
  const symbol = section.cells[bar % section.cells.length];
  return { root: parseChord(symbol).root, order: [...new Set(section.cells)].indexOf(symbol) };
}

export const PIXELS: Record<string, Instrument> = {
  // A frequency plot that scrolls left, with the newest sound on the right.
  waterfall(pen, { w, room, track, beats }) {
    const [across, down] = [Math.ceil((w - INSET - 6) / 2), Math.ceil(room / 2)];
    const newest = Math.floor(beats * 9);
    const roots = new Map<number, number>();
    const columns = Array.from({ length: across }, (_, x) => {
      const c = newest - across + 1 + x;
      const time = (c / 9) * track.beat;
      const bar = Math.floor(c / 36);
      if (!roots.has(bar)) roots.set(bar, chordAt(track, bar * 4 * track.beat + 0.01).root);
      return { c, root: roots.get(bar)!, kick: pulseAt(track, 'kick', time), snare: pulseAt(track, 'snare', time), hh: pulseAt(track, 'hh', time), bass: pulseAt(track, 'bass', time), pad: pulseAt(track, 'pad', time) };
    });
    const near = (y: number, center: number, wide: number) => { const d = (y - center) / wide; return d * d > 9 ? 0 : Math.exp(-d * d); };
    field(pen, w, room, 2, (x, row) => {
      const y = (row / down) * 108;
      if (x >= across || y < 6 || y > 101) return false;
      const { c, root, kick, snare, hh, bass, pad } = columns[x];
      const noise = random(c * 113 + row, 2);
      let v = kick * near(y, 96, 4 + kick * 7) * 1.2 + bass * near(y, 86 - root * 0.5, 2.2) + 0.035 * noise;
      if (y > 28 && y < 74) v += snare * 0.75 * noise * (1 - Math.abs(y - 50) / 34);
      if (y < 26) v += hh * 0.9 * noise * (1 - Math.abs(y - 15) / 13);
      if (pad) for (const up of [0, 7, 13]) v += pad * near(y, 66 - root * 0.8 - up, 1.1) * 0.9;
      return v * 64 > DOTS[(row & 7) * 8 + (c & 7)] + 0.5;
    });
    const edge = w - INSET;
    pen.fillRect(edge - 4, 12, 1, room - 24);
    for (let i = 0; i <= 20; i++) pen.fillRect(edge - 4, 12 + Math.round((i * (room - 25)) / 20), i % 5 ? 3 : 6, 1);
    for (const [x, { c }] of columns.entries()) if (c % 9 === 0) pen.fillRect(x * 2, room - 8, c % 36 ? 1 : 2, c % 36 ? 2 : 5);
  },

  // Spots and mazes, like coral. It spreads from the middle as the part goes on, and swells on the kick.
  culture(pen, { w, h, beats, through, pulse }) {
    const snare = pulse('snare');
    const edge = 26 + through * Math.hypot(w, h) * 0.49;
    const level = 1.5 - through * 1.5 - pulse('kick');
    const sum = new Float32Array(w * h);
    for (const { a, b, phase, speed } of WAVES) {
      const shift = phase + speed * beats + snare * 0.5 * Math.sin(phase);
      const [cos, sin] = [Math.cos, Math.sin].map((f) => Float32Array.from({ length: w }, (_, x) => f(a * x + shift)));
      for (let y = 0; y < h; y++) {
        const [cy, sy, row] = [Math.cos(b * y), Math.sin(b * y), y * w];
        for (let x = 0; x < w; x++) sum[row + x] += cos[x] * cy - sin[x] * sy;
      }
    }
    field(pen, w, h, 1, (x, y) => {
      const from = Math.hypot(x - w / 2, y - h / 2);
      if (from > edge + 22) return false;
      const v = sum[y * w + x] - level - Math.max(0, (from - edge) * 0.14);
      return v > 0 && (v < 1.15 || v > 2.5);
    });
  },
};
const WAVES = Array.from({ length: 9 }, (_, i) => {
  const angle = (i / 9) * Math.PI + random(i, 4) * 0.2;
  return { a: Math.cos(angle) * 0.2, b: Math.sin(angle) * 0.2, phase: random(i, 6) * TAU, speed: (random(i, 7) - 0.5) * 0.32 };
});

const PAPER = '#000';
const RATIOS = [[1, 2], [2, 3], [3, 4], [3, 5], [4, 5]];
const SAMPLES = 528; // points along one bar of the recorder
const traces = new WeakMap<Track, Map<number, Float32Array>>();
// A number for each song, to tell their pictures apart.
const ids = new WeakMap<Track, number>();
let lastId = 0;
function idOf(track: Track) { if (!ids.has(track)) ids.set(track, ++lastId); return ids.get(track)!; }
function traceOf(track: Track, bar: number) {
  if (!traces.has(track)) traces.set(track, new Map());
  const kept = traces.get(track)!;
  if (!kept.has(bar)) kept.set(bar, Float32Array.from({ length: SAMPLES + 1 }, (_, i) => {
    const time = (bar + i / SAMPLES) * 4 * track.beat;
    const p = (v: Voice) => pulseAt(track, v, time);
    return wobble(i * 1.3, bar) * 0.7 + p('kick') ** 1.6 * 11 * Math.sin(i * 0.55) + p('snare') ** 2 * 10 * (random(i, bar + 5) * 2 - 1)
      + p('hh') ** 2 * 2.6 * (random(i, bar + 9) * 2 - 1) + p('bass') * 2.4 * Math.sin(i * 0.21);
  }));
  return kept.get(bar)!;
}

// Finished lines never change, so they're drawn once and kept as a picture until the next bar.
const finished = new WeakMap<Pen, { key: string; canvas: HTMLCanvasElement }>();
function keep(pen: Pen, w: number, h: number, key: string, draw: (to: Pen) => void) {
  const scale = pen.getTransform().a;
  const [wide, tall] = [Math.round(w * scale), Math.round(h * scale)];
  const full = `${key} ${wide} ${tall} ${pen.strokeStyle}`;
  const kept = finished.get(pen) ?? { key: '', canvas: document.createElement('canvas') };
  if (kept.key !== full) {
    kept.canvas.width = wide; kept.canvas.height = tall; // also clears it
    const to = kept.canvas.getContext('2d')!;
    to.scale(wide / w, tall / h);
    to.fillStyle = pen.fillStyle; to.strokeStyle = pen.strokeStyle; to.lineJoin = 'round';
    draw(to);
    kept.key = full;
    finished.set(pen, kept);
  }
  pen.drawImage(kept.canvas, 0, 0, w, h);
}

export const SMOOTH: Record<string, Instrument> = {
  // A map where each instrument is a hill that rises when it plays.
  contours(pen, { w, h, beats, pulse }) {
    const hills = ([['kick', 0.5, 0.52, 50, 1.1], ['bass', 0.24, 0.69, 54, 0.9], ['snare', 0.76, 0.31, 36, 0.8], ['pad', 0.29, 0.24, 62, 0.7], ['hh', 0.8, 0.76, 28, 0.5]] as const).map(([v, x, y, wide, tall], i) => ({
      x: x * w + Math.sin(beats * 0.11 + i * 2) * w * 0.09, y: y * h + Math.cos(beats * 0.13 + i * 1.7) * h * 0.08, wide: wide * wide, tall: tall * (0.45 + 0.75 * pulse(v) ** 0.7),
    }));
    const S = 3;
    const [columns, rows] = [Math.ceil(w / S) + 1, Math.ceil(h / S) + 1];
    const height = new Float32Array(columns * rows);
    for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) {
      const [x, y] = [i * S, j * S];
      let v = 0.12 * Math.sin(x * 0.03 + beats * 0.1) + 0.1 * Math.cos(y * 0.04 - beats * 0.07);
      for (const hill of hills) v += hill.tall * Math.exp(-((x - hill.x) ** 2 + (y - hill.y) ** 2) / hill.wide);
      height[j * columns + i] = v * 9;
    }
    // Every fourth line is heavier, as on a paper map.
    for (const heavy of [false, true]) {
      pen.lineWidth = heavy ? 1.9 : 1;
      pen.beginPath();
      for (let j = 0; j < rows - 1; j++) for (let i = 0; i < columns - 1; i++) {
        const at = j * columns + i;
        const [a, b, c, d] = [height[at], height[at + 1], height[at + columns + 1], height[at + columns]];
        const [x, y] = [i * S, j * S];
        for (let level = Math.ceil(Math.min(a, b, c, d)); level < Math.max(a, b, c, d); level++) {
          if ((level % 4 === 0) !== heavy) continue;
          const ends: [number, number][] = [];
          if (a < level !== b < level) ends.push([x + (S * (level - a)) / (b - a), y]);
          if (b < level !== c < level) ends.push([x + S, y + (S * (level - b)) / (c - b)]);
          if (c < level !== d < level) ends.push([x + (S * (level - d)) / (c - d), y + S]);
          if (d < level !== a < level) ends.push([x, y + (S * (level - a)) / (d - a)]);
          for (let n = 0; n + 1 < ends.length; n += 2) { pen.moveTo(...ends[n]); pen.lineTo(...ends[n + 1]); }
        }
      }
      pen.stroke();
    }
  },

  // One line every half beat, sliding back. Each instrument pushes up its own part of it.
  ridge(pen, { w, room, track, beats }) {
    const ink = pen.fillStyle;
    const newest = Math.floor(beats * 2 + 1e-6);
    const slide = beats * 2 - newest;
    const [left, wide] = [20, w - 40];
    const count = Math.min(26, Math.floor((room - 55) / 6.1));
    const peaks = [['bass', 0.34, 0.055, 20], ['kick', 0.47, 0.045, 44], ['snare', 0.61, 0.036, 35], ['hh', 0.72, 0.02, 13], ['pad', 0.42, 0.1, 13]] as const;
    for (let i = count; i >= 0; i--) {
      const n = newest - i;
      const y = room - 11 - (i + slide) * 6.1;
      const rise = (i ? 1 : ease(slide * 3)) * (1 - i * 0.014);
      const from = (n / 2) * track.beat;
      const up = peaks.map(([v, at, width, tall], k) => ({ at: at + (random(n + 99, k) - 0.5) * 0.05, width, tall: hitBetween(track, v, from, from + track.beat / 2) ? tall : 0 })).filter((p) => p.tall);
      const points: [number, number][] = [];
      for (let x = 0; x <= wide; x += 1.2) {
        const u = x / wide;
        const hill = up.reduce((sum, p) => sum + p.tall * Math.exp(-(((u - p.at) / p.width) ** 2)), 0);
        const tall = 0.7 + wobble(x * 1.6, n) * 0.7 + hill * (1 + 0.2 * wobble(x * 2.6, n + 7));
        points.push([left + x, y - tall * rise * Math.sin(Math.PI * u) ** 0.6]);
      }
      // Each line hides the ones behind it.
      pen.fillStyle = PAPER;
      pen.beginPath(); pen.moveTo(left, y + 4);
      for (const p of points) pen.lineTo(...p);
      pen.lineTo(left + wide, y + 4); pen.fill();
      curve(pen, points, 1.15);
    }
    pen.fillStyle = ink;
  },

  // One closed curve. Each chord in a part has its own shape, the kick swells it, and the snare makes it ring.
  lissajous(pen, { w, room, track, beats, pulse }) {
    const ink = pen.fillStyle;
    const bar = Math.floor(beats / 4 + 1e-6) * 4 * track.beat;
    const shape = (time: number) => RATIOS[chordAt(track, time).order % RATIOS.length];
    const [to, from] = [shape(bar + 0.01), shape(bar - 0.01)];
    const turn = ease((beats * track.beat - bar) / 0.22);
    const [across, down] = [0, 1].map((i) => from[i] + (to[i] - from[i]) * turn);
    const size = 0.8 + pulse('kick') * 0.16;
    const ring = pulse('snare') * 0.09;
    const spot = (u: number, phase: number, r: number): [number, number] => {
      const far = r + ring * Math.sin(u * 31 + beats * 9);
      return [w / 2 + Math.sin(u * across + phase) * far * w * 0.424, room / 2 + Math.sin(u * down) * far * room * 0.444];
    };
    for (let echo = 3; echo >= 0; echo--) {
      pen.setLineDash(echo ? [1.2, 5] : []);
      curve(pen, Array.from({ length: 901 }, (_, i) => spot((i / 900) * TAU, beats * 0.22 - echo * 0.13, size - echo * 0.02)), echo ? 1.1 : 2);
    }
    const dot = spot(((beats % 2) / 2) * TAU, beats * 0.22, size);
    for (const [color, r] of [[PAPER, 7], [ink, 4.5]] as const) { pen.fillStyle = color; pen.beginPath(); pen.arc(...dot, r, 0, TAU); pen.fill(); }
  },

  // Short strokes drifting along unseen currents. The kick and the snare each spin up a whirlpool.
  current(pen, { w, h, beats, pulse }) {
    const t = beats * 0.09;
    const pools = [
      { x: w * 0.35 + Math.sin(t) * w * 0.12, y: h * 0.51 + Math.cos(t * 1.3) * h * 0.14, spin: (pulse('kick') * 1.5 + 0.5) * 3 },
      { x: w * 0.69 + Math.cos(t * 0.8) * w * 0.1, y: h * 0.44 + Math.sin(t * 1.1) * h * 0.16, spin: (pulse('snare') * 1.5 + 0.35) * -3 },
    ];
    const step = 1.6;
    const [columns, rows] = [Math.ceil(w / 11) + 1, Math.ceil(h / 11.4) + 1];
    pen.lineCap = 'round';
    for (const heavy of [false, true]) {
      pen.lineWidth = heavy ? 1.7 : 1;
      pen.beginPath();
      for (let n = 0; n < columns * rows; n++) {
        if ((n % 3 === 0) !== heavy) continue;
        let [x, y] = [((n % columns) + random(n, 1)) * 11 - 4, (Math.floor(n / columns) + random(n, 2)) * 11.4 - 6];
        const life = (beats * 0.28 + random(n, 3)) % 1;
        const [start, end] = [life * 22, life * 22 + 10 * Math.sin(life * Math.PI)];
        let down = false;
        for (let along = 0; along < end; along += step) {
          let u = 1 + 0.7 * Math.sin(y * 0.035 + t * 3);
          let v = 0.8 * Math.sin(x * 0.024 - t * 2) + 0.3 * Math.cos(y * 0.05);
          for (const pool of pools) {
            const [dx, dy] = [x - pool.x, y - pool.y];
            const pull = (pool.spin / 20) * Math.exp(-(dx * dx + dy * dy) / 2300);
            u -= dy * pull; v += dx * pull;
          }
          const speed = Math.hypot(u, v) + 0.001;
          x += (u / speed) * step; y += (v / speed) * step;
          if (along < start) continue;
          if (down) pen.lineTo(x, y); else pen.moveTo(x, y);
          down = true;
        }
      }
      pen.stroke();
    }
  },

  // An earthquake recorder. One line a bar, and a full page starts again from the top, over the old one.
  helicorder(pen, { w, room, track, beats }) {
    const [left, wide] = [INSET, w - INSET * 2];
    const rows = Math.max(1, Math.min(16, Math.floor((room - 24) / 12)));
    const gap = (room - 24) / rows;
    const first = track.countInBeats / 4;
    const bar = Math.floor(beats / 4 + 1e-6);
    const tip = Math.max(0, Math.min(SAMPLES, Math.floor((beats / 4 - bar) * SAMPLES)));
    const now = (bar - first) % rows;
    const y = (row: number) => 14 + (row + 0.5) * gap;
    const draw = (on: Pen, row: number, of: number, from: number, to: number, width: number) => {
      if (of < first || to - from < 1) return;
      const trace = traceOf(track, of);
      curve(on, Array.from({ length: to - from + 1 }, (_, i) => [left + ((from + i) / SAMPLES) * wide, y(row) + trace[from + i]]), width);
    };
    keep(pen, w, room, `${idOf(track)} ${bar}`, (to) => {
      for (let i = 1; i < 4; i++) for (let row = 0; row < rows; row++) to.fillRect(left + (i * wide) / 4 - 0.6, y(row) - 1, 1.2, 2);
      for (let row = 0; row < rows; row++) if (row !== now) draw(to, row, bar - ((now - row + rows) % rows), 0, SAMPLES, 1);
    });
    draw(pen, now, bar - rows, Math.min(SAMPLES, tip + 24), SAMPLES, 1);
    draw(pen, now, bar, 0, tip, 1.6);
    pen.beginPath(); pen.arc(left + (tip / SAMPLES) * wide, y(now) + traceOf(track, bar)[tip], 3.2, 0, TAU); pen.fill();
  },
};
