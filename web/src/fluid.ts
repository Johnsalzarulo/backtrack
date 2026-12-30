// Ferrofluid from above: inky blobs that a magnet, never seen, pulls around.
// A field is made by adding the blobs up, and it's over 1 inside them. Where two come
// close their fields add, which is what joins them with a neck.
import { hitsBetween } from './hits.ts';
import type { Track } from './engine.ts';
import { ease } from './instruments.ts';
import type { Instrument, View } from './instruments.ts';
import { random } from './words.ts';

type Point = [number, number];
interface Blob { x: number; y: number; r: number; skin?: Float32Array; reach?: number } // skin: its radius in every direction
interface Hit { ago: number; id: number } // ago is in seconds

const TAU = Math.PI * 2;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const throwOut = (k: number) => 1 - (1 - Math.max(0, Math.min(1, k))) ** 4;

const recent = (track: Track, voice: 'kick' | 'snare', position: number, seconds: number): Hit[] =>
  hitsBetween(track, voice, position - seconds, position).map(({ time, id }) => ({ ago: Math.max(0, position - time), id }));
// At most one hit a beat, so a busy part doesn't flood the screen.
const oneEachBeat = (hits: Hit[]) => hits.filter((h, i) => !i || Math.floor(h.id / 4) !== Math.floor(hits[i - 1].id / 4));

// How hard something is pulled up: a quick rise and a slow fall after each kick. Everything
// answers each kick differently, and a new kick never snaps it back down.
function pull(kicks: Hit[], id: number, rise: number, fall: number, late = 0) {
  let most = 0;
  for (const kick of kicks) {
    const t = kick.ago - late;
    if (t > 0) most = Math.max(most, (0.2 + 0.8 * random(id, kick.id + 3) ** 1.3) * ease(t / rise) * Math.exp(-Math.max(0, t - rise) / fall));
  }
  return most;
}
const magnetAt = ({ w, h, beats }: View) => ({ x: w / 2 + Math.sin(beats * 0.19) * w * 0.41, y: h / 2 + Math.cos(beats * 0.137 + 1) * h * 0.41 });

// Three bodies that circle the middle and keep apart, and everything they spit at each other.
// Without the spacing they all pile up into one.
export function bodies(view: View, kicks: Hit[]): Blob[] {
  const { w, h, track, position, beats: t, pulse } = view;
  const magnet = magnetAt(view);
  const all: Blob[] = [];
  const spits = oneEachBeat(kicks);
  // A kick sets each body wobbling like jelly.
  const wobble = kicks.reduce((sum, { ago }) => sum + (ago < 1.6 ? Math.sin(ago * 12) * Math.exp(-ago * 2.8) * Math.min(1, ago * 20) : 0), 0);
  const main = [0, 1, 2].map((i) => {
    const a = t * 0.043 + Math.sin(t * 0.05) * 0.5 + (i * TAU) / 3 + Math.sin(t * 0.11 + i * 2.2) * 0.3;
    const out = 1 + 0.13 * Math.sin(t * 0.085 + i * 1.9);
    const b = { x: w / 2 + Math.cos(a) * w * 0.305 * out, y: h / 2 + Math.sin(a) * h * 0.26 * out, r: 30 * (1 + 0.24 * Math.sin(t * 0.07 + (i * TAU) / 3)) + pulse('bass') * 1.5 };
    const towards = Math.atan2(magnet.y - b.y, magnet.x - b.x);
    const surge = pull(kicks, 900 + i, 0.14, 0.6) * 4;
    b.x += Math.cos(towards) * surge; b.y += Math.sin(towards) * surge;
    return b;
  });
  const pick = (id: number) => Math.floor(random(id, 31) * 3);
  for (const { ago, id } of spits) { const life = ago / track.beat / 3; if (life < 1) main[pick(id)].r *= 1 - 0.1 * Math.sin(Math.PI * life); } // it lost some
  for (const b of main) all.push({ ...b, r: b.r * 0.93 });
  main.forEach((b, i) => { // lumps that move around inside
    for (let n = 0; n < 4; n++) {
      const a = (n * TAU) / 4 + t * (0.1 + 0.03 * i) * (i % 2 ? 1 : -1) + Math.sin(t * 0.23 + n * 2 + i) * 0.6;
      const out = b.r * (0.56 + 0.13 * Math.sin(t * 0.31 + n * 1.7 + i * 3) + wobble * 0.2 * (n % 2 ? 1 : -1));
      all.push({ x: b.x + Math.cos(a) * out, y: b.y + Math.sin(a) * out, r: b.r * (0.42 + 0.1 * Math.sin(t * 0.27 + n * 2.6 + i)) });
    }
  });

  // Small ones bud off one body, cross over, and are swallowed by another.
  for (let n = 0; n < 7; n++) {
    const trips = t / (7 + random(n, 81) * 6) + random(n, 82);
    const u = trips - Math.floor(trips);
    const id = n * 97 + Math.floor(trips) * 13;
    const from = Math.floor(random(id, 83) * 3);
    const [a, b] = [main[from], main[(from + 1 + Math.floor(random(id, 84) * 2)) % 3]];
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const far = Math.hypot(dx, dy) || 1;
    const arc = (random(id, 85) - 0.5) * 76 * Math.sin(Math.PI * u);
    const r = (4.5 + random(id, 86) * 6) * (1 + 0.12 * Math.sin(t * 2.1 + n)) * Math.min(1, u * 8, (1 - u) * 8);
    if (r > 0.5) all.push({ x: a.x + dx * ease(u) - (dy / far) * arc, y: a.y + dy * ease(u) + (dx / far) * arc, r });
  }

  // Thrown out, hangs a moment, and crawls home. A neck stretches behind it and then snaps.
  const spit = (id: number, life: number, b: Blob, angle: number, r: number, far: number, neck: boolean) => {
    if (life < 0 || life >= 1) return;
    const go = life < 0.42 ? throwOut(life / 0.2) : 1 - ease((life - 0.42) / 0.58);
    const a = angle + (random(id, 38) - 0.5) * 0.5 * life;
    const at = (k: number) => { const d = mix(b.r * 0.5, far, k); return { x: b.x + Math.cos(a) * d, y: b.y + Math.sin(a) * d }; };
    const size = r * (1 - 0.25 * Math.max(0, life - 0.5));
    all.push({ ...at(go), r: size });
    const thick = !neck ? 0 : life < 0.24 ? 1 - (life / 0.24) ** 2 : life > 0.8 ? (life - 0.8) * 2.5 : 0;
    if (thick > 0.05) for (const k of [0.45, 0.62, 0.8]) all.push({ ...at(go * k), r: size * thick * (1.05 - k * 0.35) });
  };
  // One fat drop on the kick.
  for (const { ago, id } of spits) {
    const b = main[pick(id)];
    spit(id * 7, ago / track.beat / 3, b, Math.atan2(magnet.y - b.y, magnet.x - b.x) + (random(id, 33) - 0.5) * 2.2, 8 + random(id * 7, 37) * 4.5, b.r * 1.15 + 20 + random(id * 7, 36) * 24, true);
  }
  // A few small ones on the snare, from anywhere, each in its own time.
  for (const hit of oneEachBeat(recent(track, 'snare', position, track.beat * 4.5))) {
    const id = hit.id + 900;
    const many = 3 + Math.floor(random(id, 39) * 3);
    for (let n = 0; n < many; n++) {
      const own = id * 7 + n;
      const b = main[(pick(id) + (random(own, 40) > 0.55 ? 1 + Math.floor(random(own, 41) * 2) : 0)) % 3];
      const late = n ? random(own, 42) ** 1.5 * 0.55 : 0;
      spit(own, (hit.ago / track.beat - late) / (1.5 + random(own, 43) * 2.3), b, (n + random(own, 35) * 0.9) * 2.39996 + random(id, 34) * TAU, 2.6 + random(own, 37) ** 2 * 6.5, b.r * 1.1 + 8 + random(own, 36) ** 1.4 * 52, false);
    }
  }
  return all;
}

// The outline of the blobs, as closed loops of points 1 unit apart.
const S = 2;
const EDGE = 36; // the grid reaches past the screen, so the loops always close
export function outlines(blobs: Blob[], w: number, h: number) {
  const [columns, rows] = [Math.ceil((w + EDGE * 2) / S) + 1, Math.ceil((h + EDGE * 2) / S) + 1];
  const sum = new Float32Array(columns * rows);
  for (const b of blobs) {
    const clamp = (v: number, most: number) => Math.max(1, Math.min(most - 2, v));
    const [x0, x1] = [clamp(Math.floor((b.x - b.r * 2 + EDGE) / S), columns), clamp(Math.ceil((b.x + b.r * 2 + EDGE) / S), columns)];
    const [y0, y1] = [clamp(Math.floor((b.y - b.r * 2 + EDGE) / S), rows), clamp(Math.ceil((b.y + b.r * 2 + EDGE) / S), rows)];
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      const d = ((i * S - EDGE - b.x) ** 2 + (j * S - EDGE - b.y) ** 2) / (b.r * b.r);
      if (d < 4) sum[j * columns + i] += (1 - d / 4) ** 3 * 2.37;
    }
  }
  const at = (x: number, y: number) => {
    const [a, b] = [(x + EDGE) / S, (y + EDGE) / S];
    const [i, j] = [Math.floor(a), Math.floor(b)];
    if (i < 0 || j < 0 || i >= columns - 1 || j >= rows - 1) return 0;
    const k = j * columns + i;
    return mix(mix(sum[k], sum[k + 1], a - i), mix(sum[k + columns], sum[k + columns + 1], a - i), b - j);
  };

  // Each square the outline crosses joins the side it comes in by to the side it leaves by.
  const next = new Map<number, number>();
  const points = new Map<number, Point>();
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < columns - 1; i++) {
    const k = j * columns + i;
    const [a, b, c, d] = [sum[k], sum[k + 1], sum[k + columns + 1], sum[k + columns]];
    if (a > 1 === b > 1 && b > 1 === c > 1 && c > 1 === d > 1) continue;
    const [x, y] = [i * S - EDGE, j * S - EDGE];
    const ins: number[] = [];
    const outs: number[] = [];
    const side = (p: number, q: number, id: number, fx: number, fy: number, tx: number, ty: number) => {
      if (p > 1 === q > 1) return;
      const u = (1 - p) / (q - p);
      points.set(id, [x + S * mix(fx, tx, u), y + S * mix(fy, ty, u)]);
      (p > 1 ? outs : ins).push(id);
    };
    side(a, b, k * 2, 0, 0, 1, 0); side(b, c, (k + 1) * 2 + 1, 1, 0, 1, 1); side(c, d, (k + columns) * 2, 1, 1, 0, 1); side(d, a, k * 2 + 1, 0, 1, 0, 0);
    outs.forEach((id, n) => next.set(id, ins[n]));
  }
  const loops: Point[][] = [];
  while (next.size) {
    const path: Point[] = [];
    let id = next.keys().next().value!;
    while (next.has(id)) { path.push(points.get(id)!); const to = next.get(id)!; next.delete(id); id = to; }
    if (path.length < 4) continue;
    const starts: number[] = [];
    let length = 0;
    path.forEach((p, i) => { starts.push(length); const q = path[(i + 1) % path.length]; length += Math.hypot(q[0] - p[0], q[1] - p[1]); });
    const count = Math.max(8, Math.round(length));
    const even: Point[] = [];
    let i = 0;
    for (let n = 0; n < count; n++) {
      const along = (n / count) * length;
      while (i < path.length - 1 && starts[i + 1] <= along) i++;
      const [p, q] = [path[i], path[(i + 1) % path.length]];
      const u = (along - starts[i]) / ((starts[i + 1] ?? length) - starts[i] || 1);
      even.push([mix(p[0], q[0], u), mix(p[1], q[1], u)]);
    }
    loops.push(even);
  }
  return { loops, at };
}

// Seven bodies for the map, which may run together, and drops the snare throws.
const MAP = [['kick', 0.5, 0.5, 33, 9], ['bass', 0.27, 0.6, 27, 8], ['pad', 0.7, 0.34, 25, 7], ['snare', 0.72, 0.7, 18, 7], ['hh', 0.3, 0.27, 14, 5], ['bass', 0.47, 0.24, 15, 5], ['kick', 0.5, 0.8, 16, 5]] as const;
function mapBlobs(view: View): Blob[] {
  const { w, h, track, position, beats, through, pulse } = view;
  const t = beats * 0.075;
  const all: Blob[] = MAP.map(([v, x, y, r, more], i) => ({
    x: x * w + (Math.sin(t * (1 + i * 0.13) + i * 2.1) * 48 + Math.sin(t * 2.7 + i) * 12) * (w / 288), y: y * h + Math.cos(t * (1.2 - i * 0.07) + i * 1.3) * h * 0.15, r: r * (0.8 + 0.32 * through) + more * pulse(v),
  }));
  for (const { ago, id } of oneEachBeat(recent(track, 'snare', position, track.beat * 2.1))) {
    const life = ago / track.beat / 2.1;
    if (life >= 1) continue;
    const from = all[Math.floor(random(id, 1) * 4)];
    for (let i = 0; i < 6; i++) {
      const a = random(id, 2) * TAU + (random(id + i, 3) - 0.5) * 1.5;
      const far = from.r + (20 + random(id + i, 4) * 52) * Math.sin(Math.PI * Math.min(1, life < 0.22 ? life / 0.44 : 0.5 + (life - 0.22) / 1.56));
      all.push({ x: from.x + Math.cos(a) * far, y: from.y + Math.sin(a) * far, r: (3.5 + random(id + i, 5) * 5.5) * (1 - life * 0.35) });
    }
  }
  return all;
}

// Pulls the skin of the bodies towards the magnet. They get thinner as it stretches.
const TURNS = 240;
function stretch(view: View, blobs: Blob[], kicks: Hit[]) {
  const magnet = magnetAt(view);
  const { beats, w, h } = view;
  blobs.slice(0, MAP.length).forEach((b, n) => {
    const towards = Math.atan2(magnet.y - b.y, magnet.x - b.x);
    const near = Math.max(0.45, 1.25 - (Math.hypot(magnet.x - b.x, magnet.y - b.y) / 230) * (504 / (w + h)));
    const skin = new Float32Array(TURNS);
    let used = 0;
    let taken = 0;
    for (let i = 0; used < TAU - 0.12; i++) {
      const id = n * 50 + i;
      const gap = (6 + random(id, 61) * 13) / b.r;
      const angle = random(n, 60) * TAU + used + beats * 0.012 * (n % 2 ? 1 : -1);
      used += gap;
      const up = pull(kicks, id, 0.07 + random(id, 62) * 0.1, 0.45 + random(id, 63) * 0.95, random(id, 64) * 0.09) * (0.22 + 0.95 * (0.5 + 0.5 * Math.cos(angle - towards)) ** 2) * near;
      const tall = (up * (16 + random(id, 65) * 30) + (0.05 + 0.05 * Math.sin(beats * 0.4 + id * 1.7)) * b.r * 0.5) / b.r;
      const wide = (gap * 0.32 + 0.03) * (1 + up * 0.35);
      const lean = Math.sin(towards - angle) * up * 0.16;
      taken += tall * wide;
      for (let j = 0; j < TURNS; j++) {
        let d = (j / TURNS) * TAU - angle;
        d -= Math.round(d / TAU) * TAU;
        if (Math.abs(d) > wide * 5) continue;
        const q = Math.abs(d - lean * Math.exp(-Math.abs(d) / wide)) / wide;
        skin[j] += tall * Math.exp(-q * 1.15) * (1 - 0.12 * Math.exp(-q * 8));
      }
    }
    const thin = Math.max(0.72, 1 - taken * 0.2);
    b.skin = skin.map((s) => b.r * (thin + s));
    b.reach = Math.max(...b.skin);
    const surge = pull(kicks, 900 + n, 0.12, 0.7) * 7 * near;
    b.x += Math.cos(towards) * surge; b.y += Math.sin(towards) * surge;
  });
}

const GRID = 3;
const HEAVY = 3.4; // the height of the outline
const LIGHT = [1.1, 2.1, 4.7, 5.9, 7.2, 8.7, 10.4];
const HEIGHTS = [...LIGHT, HEAVY].map((v) => v + 0.013).sort((a, b) => a - b);

// With words along the bottom, everything gets smaller and stays above them.
const above = (draw: (pen: CanvasRenderingContext2D, view: View, k: number) => void): Instrument => (pen, view) => {
  const k = view.room < view.h ? 0.75 : 1;
  pen.save();
  pen.beginPath(); pen.rect(0, 0, view.w, view.room); pen.clip();
  pen.scale(k, k);
  draw(pen, { ...view, w: view.w / k, h: view.room / k }, k);
  pen.restore();
};

export const FLUID: Record<string, Instrument> = {
  // Three inky bodies trading small ones. The kick makes them wobble, spike, and spit.
  ferrofluid: above((pen, view) => {
    const { w, h, track, position, beats } = view;
    const kicks = recent(track, 'kick', position, 7);
    const magnet = magnetAt(view);
    const blobs = bodies(view, kicks);
    const { loops, at } = outlines(blobs, w, h);
    // How far each point of the outline is pulled out. The spikes are the skin itself.
    const pulled = loops.map((loop) => new Float32Array(loop.length));
    blobs.slice(0, 3).forEach((b, n) => {
      const start = random(n, 60) * 2;
      for (let i = 0, used = start; used < start + TAU - 0.15; i++) {
        const id = n * 50 + i;
        const angle = used + beats * 0.014 * (n % 2 ? 1 : -1);
        used += (6.5 + random(id, 61) ** 1.3 * 14) / b.r;
        const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
        let out = b.r * 0.6;
        while (out < b.r * 1.7 && at(b.x + cos * out, b.y + sin * out) > 1) out++;
        const free = 1 - ease((out / b.r - 1.12) / 0.4); // none where another blob is joined on
        if (free <= 0) continue;
        const [x, y] = [b.x + cos * out, b.y + sin * out];
        const facing = 0.5 + (0.5 * ((magnet.x - x) * cos + (magnet.y - y) * sin)) / (Math.hypot(magnet.x - x, magnet.y - y) + 1);
        const up = pull(kicks, id, 0.06 + random(id, 62) * 0.12, 0.4 + random(id, 63) * 1.1, random(id, 64) * 0.1);
        const tall = free * (up * (0.35 + 0.8 * facing) * (11 + random(id, 65) ** 1.6 * 38) * (0.3 + 0.7 * facing) + 0.3);
        if (tall < 0.4) continue;
        let nearest = { d: 60, loop: -1, i: 0 };
        loops.forEach((loop, l) => { for (let k = 0; k < loop.length; k += 2) { const d = (loop[k][0] - x) ** 2 + (loop[k][1] - y) ** 2; if (d < nearest.d) nearest = { d, loop: l, i: k }; } });
        if (nearest.loop < 0) continue;
        const heights = pulled[nearest.loop];
        const wide = Math.min(heights.length / 3, 4.5 + random(id, 66) * 3.5 + tall * 0.27);
        for (let k = -Math.floor(wide); k <= wide; k++) {
          const p = (((nearest.i + k) % heights.length) + heights.length) % heights.length;
          const v = tall * (1 - Math.abs(k) / (wide + 0.01)) ** 2.3;
          heights[p] = Math.max(heights[p], v) + Math.min(heights[p], v) * 0.35;
        }
      }
    });
    pen.beginPath();
    loops.forEach((loop, l) => {
      const n = loop.length;
      const smooth = Math.min(5, Math.floor(n / 6));
      loop.forEach(([x, y], i) => {
        const [a, b] = [loop[(i + n - smooth) % n], loop[(i + smooth) % n]];
        const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
        const long = Math.hypot(dx, dy) || 1;
        const up = pulled[l][i];
        const lean = ((up * up) / (up + 22)) * 0.3 / (Math.hypot(magnet.x - x, magnet.y - y) + 1);
        const [px, py] = [x + (dy / long) * up + (magnet.x - x) * lean, y - (dx / long) * up + (magnet.y - y) * lean];
        if (i) pen.lineTo(px, py); else pen.moveTo(px, py);
      });
      pen.closePath();
    });
    pen.fill();
    pen.lineWidth = 0.8;
    pen.stroke();
  }),

  // Fluid drawn as a map. On the kick, peaks of all sizes rise out of it and run together.
  magnet: above((pen, view, k) => {
    const { w, h, track, position, beats } = view;
    const kicks = recent(track, 'kick', position, 6.5);
    const blobs = mapBlobs(view);
    stretch(view, blobs, kicks);
    const [columns, rows] = [Math.ceil(w / GRID) + 1, Math.ceil(h / GRID) + 1];
    const [sum, peaks] = [new Float32Array(columns * rows), new Float32Array(columns * rows)];
    // Every point of the grid within reach of a place.
    const around = (x: number, y: number, far: number, each: (dx: number, dy: number, k: number) => void) => {
      for (let j = Math.max(0, Math.floor((y - far) / GRID)); j <= Math.min(rows - 1, (y + far) / GRID); j++)
        for (let i = Math.max(0, Math.floor((x - far) / GRID)); i <= Math.min(columns - 1, (x + far) / GRID); i++) each(i * GRID - x, j * GRID - y, j * columns + i);
    };
    blobs.forEach((b, n) => {
      const most = b.reach ?? b.r;
      around(b.x, b.y, most * 2.45, (dx, dy, k) => {
        const q = dx * dx + dy * dy;
        if (q >= most * most * 6) return;
        let r = b.r;
        if (b.skin) { const a = ((Math.atan2(dy, dx) / TAU + 1) % 1) * TURNS; const i = Math.floor(a); r = mix(b.skin[i % TURNS], b.skin[(i + 1) % TURNS], a - i); }
        const d = q / (r * r);
        if (d < 6) sum[k] += (1 - d / 6) ** 3 * 1.728;
      });
      const count = Math.max(1, Math.round((b.r * b.r) / 95));
      for (let i = 0; i < count; i++) {
        const id = n * 70 + i;
        const out = Math.sqrt((i + 0.35) / count);
        const angle = i * 2.39996 + n + (random(id, 71) - 0.5) * 0.9 + beats * 0.015 * (n % 2 ? 1 : -1);
        const far = b.r * out * 1.02 + (random(id, 72) - 0.5) * 7;
        const size = (4.5 + random(id, 75) ** 1.7 * 11) * (1.1 - out * 0.35);
        const flat = size * (0.55 + random(id, 76) * 0.45);
        const [cos, sin] = [Math.cos(random(id, 77) * 3.14), Math.sin(random(id, 77) * 3.14)];
        const tall = (0.1 + pull(kicks, id + 500, 0.08 + random(id, 73) * 0.12, 0.5 + random(id, 74) * 0.9, out * 0.12) * 1.05) * (2.2 + size * 0.42);
        around(b.x + Math.cos(angle) * far, b.y + Math.sin(angle) * far, size * 2.3, (dx, dy, k) => { peaks[k] += tall * Math.exp(-Math.hypot((dx * cos + dy * sin) / size, (dy * cos - dx * sin) / flat) * 1.9); });
      }
    });
    const height = sum.map((v, k) => Math.min(v, 1.4 + (v - 1.4) * 0.4) * HEAVY + peaks[k] * 1.15 * ease((v - 0.5) * 1.4));

    const [light, heavy] = [new Path2D(), new Path2D()];
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < columns - 1; i++) {
      const k = j * columns + i;
      const [a, b, c, d] = [height[k], height[k + 1], height[k + columns + 1], height[k + columns]];
      const [low, high] = [Math.min(a, b, c, d), Math.max(a, b, c, d)];
      if (high <= HEIGHTS[0]) continue;
      const [x, y] = [i * GRID, j * GRID];
      for (const level of HEIGHTS) {
        if (level < low || level >= high) continue;
        const ends: Point[] = [];
        if (a > level !== b > level) ends.push([x + (GRID * (level - a)) / (b - a), y]);
        if (b > level !== c > level) ends.push([x + GRID, y + (GRID * (level - b)) / (c - b)]);
        if (c > level !== d > level) ends.push([x + (GRID * (level - d)) / (c - d), y + GRID]);
        if (d > level !== a > level) ends.push([x, y + (GRID * (level - a)) / (d - a)]);
        const path = Math.abs(level - HEAVY) < 0.1 ? heavy : light;
        for (let n = 0; n + 1 < ends.length; n += 2) { path.moveTo(...ends[n]); path.lineTo(...ends[n + 1]); }
      }
    }
    pen.lineWidth = 1.05 / k; pen.stroke(light);
    pen.lineWidth = 2.1 / k; pen.stroke(heavy);
  }),
};
