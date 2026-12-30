// Draws what the audience sees. The shapes and how they move come from the Mac
// app's VisualsView.swift and PostEffectsView.swift, redrawn as an old amber
// terminal: chunky pixels, afterglow, and scanlines.
import { momentAt } from './engine.ts';
import type { Track } from './engine.ts';

export const STYLES: Record<string, string> = {
  'lyrics-line': 'Lyrics, one line', 'lyrics-block': 'Lyrics, whole section', constellation: 'Constellation', orbit: 'Orbit', ink: 'Ink',
  squares: 'Squares', dots: 'Dots', lines: 'Lines', ripple: 'Ripple', oscilloscope: 'Oscilloscope', 'audience-drums': 'Drum chart',
};
export const EFFECTS: Record<string, string> = { none: 'None', glitch: 'Glitch', chroma: 'Color split', tracking: 'Worn tape' };

const AMBER = '#f7b93e';
const FONT = (size: number, weight = 300) => `${weight} ${size}px 'Roboto Mono', ui-monospace, Menlo, monospace`;
const TAU = Math.PI * 2;
const ROWS = 216; // how many pixels tall the shapes are drawn

type Pen = CanvasRenderingContext2D;
type Voice = 'kick' | 'snare' | 'hh' | 'pad' | 'bass';
const VOICES: Voice[] = ['kick', 'snare', 'hh', 'pad', 'bass'];
const HOLD: Record<Voice, number> = { kick: 0.13, snare: 0.1, hh: 0.06, bass: 0.2, pad: 0.45 };
const DECAY: Record<Voice, number> = { kick: 0.45, snare: 0.35, hh: 0.2, bass: 0.55, pad: 1 };

const times = new WeakMap<Track, Record<Voice, number[]>>();
// Seconds since an instrument last played.
export function sinceHit(track: Track, voice: Voice, position: number): number {
  if (!times.has(track)) {
    const all = Object.fromEntries(VOICES.map((v) => [v, [] as number[]])) as Record<Voice, number[]>;
    for (const e of track.events) if (!e.countIn) all[e.voice].push(e.time);
    times.set(track, all);
  }
  const list = times.get(track)![voice];
  let [low, high] = [0, list.length];
  while (low < high) { const mid = (low + high) >> 1; if (list[mid] <= position + 1e-4) low = mid + 1; else high = mid; }
  return low ? position - list[low - 1] : Infinity;
}

// The same number every time for the same input, from 0 to 1.
function random(index: number, seed: number) {
  let n = Math.imul(index + seed * 101 + 1, 2654435761);
  n = Math.imul(n ^ (n >>> 16), 2246822507);
  return ((n ^ (n >>> 13)) >>> 0) / 2 ** 32;
}

// Slightly uneven shapes, as if cut by hand.
function blob(pen: Pen, x: number, y: number, r: number, wobble: number, seed: number, time: number) {
  if (r <= 0) return;
  pen.beginPath();
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * TAU;
    const off = Math.sin(a + seed + time * 0.55) * 0.5 + Math.sin(a * 2 + seed * 1.3 + time * 0.38) * 0.35 + (random(i >> 1, seed) - 0.5) * 0.4;
    pen.lineTo(x + Math.cos(a) * (r + off * wobble), y + Math.sin(a) * (r + off * wobble));
  }
  pen.closePath();
}
function box(pen: Pen, x: number, y: number, halfW: number, halfH: number, wobble: number, seed: number, time: number) {
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  pen.beginPath();
  corners.forEach(([cx, cy], side) => {
    const [nx, ny] = corners[(side + 1) % 4];
    for (let j = 0; j < 14; j++) {
      const t = j / 14;
      const off = Math.sin((side * 14 + j) * 0.45 + seed + time * 0.45) * 0.6 * Math.sin(t * Math.PI) * wobble;
      pen.lineTo(x + (cx + (nx - cx) * t) * halfW + (cx === nx ? cx * off : 0), y + (cy + (ny - cy) * t) * halfH + (cy === ny ? cy * off : 0));
    }
  });
  pen.closePath();
}

interface Beat { x: number; y: number; w: number; h: number; m: number; time: number; bar: number; pads: number; through: number; on: (v: Voice) => boolean; pulse: (v: Voice) => number; since: (v: Voice) => number }

const SHAPES: Record<string, (pen: Pen, b: Beat, track: Track, position: number) => void> = {
  constellation(pen, { x, y, m, time, on, pads }) {
    const star = (v: Voice, dx: number, dy: number, r: number, seed: number) => { if (on(v)) { blob(pen, x + dx * m, y + dy * m, r * m, r * m * 0.12, seed, time); pen.fill(); } };
    star('kick', 0, 0, 0.09, 11); star('snare', 0.26, -0.18, 0.055, 23); star('bass', -0.34, 0.15, 0.065, 41); star('hh', 0.36, 0.28, 0.038, 61);
    for (let i = 0; i < pads; i++) star('pad', Math.cos(i * 2.39996 + 1.1) * 0.44, Math.sin(i * 2.39996 + 1.1) * 0.44, 0.03, 90 + i);
  },
  orbit(pen, { x, y, m, time, pulse, pads, through }) {
    pen.lineWidth = m * 0.006; pen.beginPath(); pen.arc(x, y, m * 0.5, 0, TAU); pen.stroke();
    pen.lineWidth = m * 0.022; pen.beginPath(); pen.arc(x, y, m * 0.5, -TAU / 4, -TAU / 4 + TAU * through); pen.stroke();
    const body = (v: Voice, orbit: number, r: number, period: number, phase: number, seed: number) => {
      const a = (time / period + phase) * TAU - TAU / 4;
      const p = pulse(v);
      const size = r * m * (1 + 1.8 * p);
      blob(pen, x + Math.cos(a) * m * (orbit - 0.045 * p), y + Math.sin(a) * m * (orbit - 0.045 * p), size, size * 0.1, seed, time); pen.fill();
    };
    body('kick', 0.13, 0.05, 4, 0.1, 11); body('snare', 0.2, 0.036, 6, 0.3, 23); body('hh', 0.27, 0.025, 8, 0.1, 61); body('bass', 0.36, 0.04, 12, 0.1, 41);
    for (let i = 0; i < pads / 2; i++) body('pad', 0.43, 0.03, 16, i / (pads / 2), 30 + i);
  },
  ink(pen, { x, y, m, time, bar, pulse }) {
    const [kick, snare, hh, bass, pad] = [pulse('kick'), pulse('snare'), pulse('hh'), pulse('bass'), pulse('pad')];
    pen.beginPath();
    for (let i = 0; i < 120; i++) {
      const a = (i / 120) * TAU;
      const r = 0.2 + (Math.sin(a + time * 0.3) * 0.5 + Math.sin(a * 3 + time * 0.5) * 0.3) * 0.012 + kick * 0.08 + bass * Math.abs(Math.cos(a)) * 0.12
        + (random(i, bar) > 0.93 ? snare * 0.12 : 0) + hh * Math.sin(a * 18 + time * 3) * 0.018 + pad * Math.sin(a * 2 + time * 0.7) * 0.03;
      pen.lineTo(x + Math.cos(a) * r * m, y + Math.sin(a) * r * m);
    }
    pen.fill();
    for (let i = 0; i < 6; i++) {
      const a = random(i, bar + 3) * TAU;
      const d = (0.34 + 0.12 * random(i, bar + 7)) * m;
      pen.beginPath(); pen.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, m * (0.008 + 0.014 * random(i, bar + 13)), 0, TAU); pen.fill();
    }
  },
  squares(pen, { x, y, m, time, on, pads }) {
    const square = (half: number, seed: number) => box(pen, x, y, half * m, half * m, m * 0.012, seed, time);
    if (on('pad')) for (let i = 0; i < pads; i++) { const a = (i / pads) * TAU; box(pen, x + Math.cos(a) * m * 0.42, y + Math.sin(a) * m * 0.42, m * 0.035, m * 0.035, m * 0.004, 30 + i, time); pen.fill(); }
    if (on('bass')) { pen.lineWidth = m * 0.018; square(0.32, 41); pen.stroke(); }
    if (on('hh')) { pen.lineWidth = m * 0.012; square(0.23, 61); pen.stroke(); }
    if (on('kick')) { square(0.19, 11); pen.fill(); }
    if (on('snare')) { square(0.075, 23); pen.globalCompositeOperation = on('kick') ? 'xor' : 'source-over'; pen.fill(); pen.globalCompositeOperation = 'source-over'; }
  },
  dots(pen, { x, y, m, time, pulse, pads }) {
    const ring = (v: Voice, radius: number, r: number, count: number) => { for (let i = 0; i < count; i++) { const a = (i / count) * TAU; blob(pen, x + Math.cos(a) * radius * m, y + Math.sin(a) * radius * m, r * m * pulse(v), 0, i, time); pen.fill(); } };
    for (let i = 0; i < pads; i++) { const a = i * 2.39996 + 0.3; blob(pen, x + Math.cos(a) * m * 0.46, y + Math.sin(a) * m * 0.46, m * 0.032 * pulse('pad'), 0, i, time); pen.fill(); }
    ring('bass', 0.36, 0.022, 12); ring('hh', 0.27, 0.014, 8);
    blob(pen, x, y, m * 0.22 * pulse('kick'), m * 0.01, 11, time); pen.fill();
    blob(pen, x, y, m * 0.09 * pulse('snare'), m * 0.005, 23, time); pen.fill();
  },
  lines(pen, { x, y, w, m, time, on, pads }) {
    const bar = (v: Voice, dy: number, halfW: number, halfH: number, seed: number) => { if (on(v)) { box(pen, x, y + dy * m, halfW, halfH * m, halfH * m * 0.2, seed, time); pen.fill(); } };
    for (let i = 0; i < pads; i++) bar('pad', -0.2 - i * 0.04, w * 0.1, 0.01, 30 + i);
    bar('bass', -0.11, w * 0.4, 0.016, 41); bar('kick', 0, w * 0.47, 0.045, 11); bar('snare', 0.11, w * 0.22, 0.014, 23); bar('hh', 0.22, w * 0.06, 0.012, 61);
  },
  ripple(pen, { x, y, m, time, on, pads }) {
    const ring = (v: Voice, r: number, width: number, seed: number) => { if (on(v)) { pen.lineWidth = width * m; blob(pen, x, y, r * m, m * 0.006, seed, time); pen.stroke(); } };
    for (let i = 0; i < pads; i++) ring('pad', 0.16 + (0.32 * i) / (pads - 1), 0.007, 30 + i);
    ring('bass', 0.49, 0.022, 41); ring('kick', 0.38, 0.032, 11); ring('snare', 0.24, 0.022, 23); ring('hh', 0.1, 0.014, 61);
  },
  oscilloscope(pen, { x, y, w, h, m, time, pulse }) {
    pen.globalAlpha = 0.25; pen.lineWidth = 1;
    pen.beginPath();
    for (let i = 0; i <= 8; i++) { const gx = Math.round(x - w / 2 + (w * i) / 8) + 0.5; pen.moveTo(gx, y - h / 2); pen.lineTo(gx, y + h / 2); }
    for (let i = 0; i <= 6; i++) { const gy = Math.round(y - h / 2 + (h * i) / 6) + 0.5; pen.moveTo(x - w / 2, gy); pen.lineTo(x + w / 2, gy); }
    pen.stroke();
    pen.globalAlpha = 1; pen.lineWidth = m * 0.014;
    pen.beginPath();
    for (let i = 0; i <= 320; i++) {
      const p = (i / 320) * TAU * 6 + time * 0.8;
      const v = pulse('kick') * Math.sin(p) * 0.6 + pulse('bass') * Math.sin(p * 2) * 0.5 + pulse('pad') * Math.sin(p * 0.5 + time * 0.4) * 0.35
        + pulse('snare') * Math.sin(p * 5) * 0.4 + pulse('hh') * Math.sin(p * 22) * 0.25 + Math.sin(p * 47 + time * 13) * 0.02;
      pen.lineTo(x - w / 2 + (w * i) / 320, y + Math.max(-1, Math.min(1, v)) * h * 0.42);
    }
    pen.stroke();
  },
  // Kick, snare, and hats fall towards a line and land on the beat.
  'audience-drums'(pen, { x, y, w, h, m, since }, track, position) {
    const FALL = 2;
    const lane = w / 3.4;
    const line = y + h * 0.36;
    (['kick', 'snare', 'hh'] as const).forEach((voice, i) => {
      const cx = x + (i - 1) * lane * 1.1;
      pen.lineWidth = 1; pen.globalAlpha = 0.45;
      pen.strokeRect(Math.round(cx - lane / 2) + 0.5, Math.round(y - h / 2) + 0.5, Math.round(lane), Math.round(h * 0.86));
      pen.globalAlpha = 1;
      const hit = since(voice) < 0.14;
      pen.fillRect(cx - lane / 2, line - (hit ? m * 0.03 : m * 0.006), lane, hit ? m * 0.06 : m * 0.012);
      for (const at of times.get(track)![voice]) {
        if (at < position) continue;
        if (at > position + FALL) break;
        pen.fillRect(cx - lane * 0.36, line - ((at - position) / FALL) * h * 0.86 - m * 0.02, lane * 0.72, m * 0.04);
      }
      pen.font = FONT(Math.round(m * 0.07), 500); pen.textAlign = 'center'; pen.textBaseline = 'middle';
      pen.fillText({ kick: 'KICK', snare: 'SNARE', hh: 'HATS' }[voice], cx, y + h * 0.45);
    });
  },
};

// The biggest text that fits, spread to both edges like a printed block.
const fits = new Map<string, { size: number; rows: string[][] }>();
function fit(text: string, w: number, h: number) {
  const key = `${w} ${h} ${text}`;
  if (!fits.has(key)) {
    if (fits.size > 200) fits.clear();
    const wrap = (columns: number) => text.split('\n').flatMap((line) => {
      const rows: string[][] = [[]];
      let used = 0;
      for (const word of line.split(/\s+/).filter(Boolean)) {
        if (used && used + 1 + word.length > columns) { rows.push([]); used = 0; }
        rows.at(-1)!.push(word);
        used += (used ? 1 : 0) + word.length;
      }
      return rows;
    });
    const longest = Math.max(1, ...text.split(/\s+/).map((s) => s.length));
    let [low, high] = [8, Math.min(h * 0.8, w / longest / 0.6)];
    for (let i = 0; i < 16; i++) { const mid = (low + high) / 2; if (wrap(Math.floor(w / (mid * 0.6) + 1e-6)).length * mid * 1.15 <= h) low = mid; else high = mid; }
    fits.set(key, { size: low, rows: wrap(Math.floor(w / (low * 0.6) + 1e-6)) });
  }
  return fits.get(key)!;
}
function paragraph(pen: Pen, text: string, x: number, y: number, w: number, h: number, center = false) {
  const { size, rows } = fit(text, w, h);
  pen.font = FONT(size); pen.textBaseline = 'middle'; pen.textAlign = 'left';
  const top = y + h / 2 - ((rows.length - 1) * size * 1.15) / 2;
  rows.forEach((words, r) => {
    const length = words.join(' ').length * size * 0.6;
    const spread = !center && r < rows.length - 1 && words.length > 1 && length > w * 0.6 ? (w - length) / (words.length - 1) : 0;
    let at = center ? x + (w - length) / 2 : x;
    for (const word of words) { pen.fillText(word, at, top + r * size * 1.15); at += (word.length + 1) * size * 0.6 + spread; }
  });
}

export type Scene =
  | { kind: 'idle' }
  | { kind: 'song'; track: Track; position: number; image?: CanvasImageSource & { width?: number; height?: number; displayWidth?: number; displayHeight?: number } | null }
  | { kind: 'countdown'; label: string; left: number; total: number; message: string };

const surface = () => { const c = document.createElement('canvas'); return { c, pen: c.getContext('2d')! }; };
const size = ({ c }: { c: HTMLCanvasElement }, w: number, h: number) => { if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } };

// One of these per screen. It draws lit parts of the picture in amber on black.
export class Artist {
  private out: Pen;
  private canvas: HTMLCanvasElement;
  private picture = surface(); // before the effect
  private pixels = surface(); // the shapes, small
  private layer = surface();
  private last = { style: '', position: 0 };

  constructor(canvas: HTMLCanvasElement) { this.canvas = canvas; this.out = canvas.getContext('2d')!; }

  draw(scene: Scene) {
    const scale = Math.min(window.devicePixelRatio, 1080 / Math.max(1, this.canvas.clientHeight)); // sharp enough for a TV, and quick
    const w = Math.max(1, Math.round(this.canvas.clientWidth * Math.max(scale, 1)));
    const h = Math.max(1, Math.round(this.canvas.clientHeight * Math.max(scale, 1)));
    for (const s of [{ c: this.canvas }, this.picture, this.layer]) size(s, w, h);
    const { pen } = this.picture;
    const now = performance.now() / 1000;
    const inset = Math.min(w, h) * 0.07; // old TVs cut off the edges
    pen.setTransform(1, 0, 0, 1, 0, 0); pen.globalAlpha = 1; pen.globalCompositeOperation = 'source-over'; pen.filter = 'none';
    pen.fillStyle = '#000'; pen.fillRect(0, 0, w, h);
    pen.fillStyle = pen.strokeStyle = AMBER;

    let lit = false;
    let effect = 'none';
    let beat = { index: 0, age: Infinity, inBar: 0, bar: 0 };
    if (scene.kind === 'idle') this.snow(pen, w, h, now);
    if (scene.kind === 'countdown') this.countdown(pen, scene, inset, w, h);
    if (scene.kind === 'song') {
      const { track, position, image } = scene;
      const m = momentAt(track, position);
      const { look, lines } = m.section;
      lit = look.lit;
      effect = look.effect;
      const index = Math.floor(position / track.beat + 1e-6);
      beat = { index, age: position - index * track.beat, inBar: m.beat, bar: m.bar };
      let { style } = look;
      if (style.startsWith('lyrics') && !lines.length) style = 'oscilloscope';
      if (m.countIn) {
        effect = 'none';
        pen.font = FONT(h * 0.8); pen.textAlign = 'center'; pen.textBaseline = 'middle';
        pen.fillText(String(m.countIn), w / 2, h * 0.54);
      } else if (image) {
        lit = false;
        const [iw, ih] = [Number(image.displayWidth ?? image.width), Number(image.displayHeight ?? image.height)];
        const zoom = Math.max(w / iw, h / ih);
        if (!look.color) pen.filter = 'grayscale(1) contrast(1.2) brightness(1.1)';
        pen.drawImage(image, (w - iw * zoom) / 2, (h - ih * zoom) / 2, iw * zoom, ih * zoom);
        pen.filter = 'none';
        if (!look.color) { pen.globalCompositeOperation = 'multiply'; pen.fillRect(0, 0, w, h); pen.globalCompositeOperation = 'source-over'; }
      } else if (style === 'lyrics-line') paragraph(pen, lines[m.line], inset, inset, w - inset * 2, h - inset * 2);
      else if (style === 'lyrics-block') paragraph(pen, lines.join('\n'), inset, inset, w - inset * 2, h - inset * 2);
      else this.shapes(pen, style, track, position, w, h, m.bar);
    }

    this.finish(effect, beat, w, h, now, lit);
  }

  // Drawn small, then blown up. Each frame fades the one before, like phosphor.
  private shapes(target: Pen, style: string, track: Track, position: number, w: number, h: number, bar: number) {
    const { pen, c } = this.pixels;
    const sw = Math.round((ROWS * w) / h);
    size(this.pixels, sw, ROWS);
    const jumped = style !== this.last.style || Math.abs(position - this.last.position) > 0.5;
    pen.globalCompositeOperation = 'destination-out';
    pen.fillStyle = `rgba(0,0,0,${jumped ? 1 : Math.min(1, 0.02 + (position - this.last.position) * 9)})`;
    pen.fillRect(0, 0, sw, ROWS);
    pen.globalCompositeOperation = 'source-over';
    this.last = { style, position };
    pen.fillStyle = pen.strokeStyle = AMBER;
    pen.lineJoin = 'round';
    const since = (v: Voice) => sinceHit(track, v, position);
    const section = momentAt(track, position).section;
    (SHAPES[style] ?? SHAPES.constellation)(pen, {
      x: sw / 2, y: ROWS / 2, w: sw * 0.9, h: ROWS * 0.86, m: ROWS * 0.86, time: position, bar, pads: [6, 4, 6, 8][section.pad],
      through: (position - section.start) / (section.end - section.start), since,
      on: (v) => since(v) < HOLD[v], pulse: (v) => Math.max(0, 1 - since(v) / DECAY[v]),
    }, track, position);
    target.imageSmoothingEnabled = false;
    target.drawImage(c, 0, 0, w, h);
    target.imageSmoothingEnabled = true;
  }

  private snow(pen: Pen, w: number, h: number, now: number) {
    const { pen: small, c } = this.pixels;
    const [sw, sh] = [Math.round((ROWS * w) / h), ROWS];
    size(this.pixels, sw, sh);
    this.last.style = '';
    const data = small.createImageData(sw, sh);
    let n = (Math.imul(Math.floor(now * 15) + 1, 2654435761) | 1) >>> 0;
    for (let i = 0; i < sw * sh; i++) {
      n ^= n << 13; n ^= n >>> 17; n ^= n << 5;
      const v = ((n >>> 0) / 2 ** 32) ** 3;
      data.data.set([247 * v, 185 * v, 62 * v, 255], i * 4);
    }
    small.putImageData(data, 0, 0);
    pen.imageSmoothingEnabled = false;
    pen.globalAlpha = 0.6;
    pen.drawImage(c, 0, 0, w, h);
    pen.globalAlpha = 1;
    pen.imageSmoothingEnabled = true;
  }

  private countdown(pen: Pen, { label, left, total, message }: Extract<Scene, { kind: 'countdown' }>, inset: number, w: number, h: number) {
    const width = w - inset * 2;
    const center = (text: string, y: number, px: number) => { pen.font = FONT(Math.min(px, width / text.length / 0.6)); pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.fillText(text, w / 2, y); };
    center(label.toUpperCase(), h * 0.14, h * 0.055);
    const whole = Math.ceil(left - 1e-6);
    center(`${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`, h * 0.41, h * 0.42);
    pen.lineWidth = h * 0.004;
    const [y, tall] = [h * 0.65, h * 0.035];
    pen.strokeRect(inset, y, width, tall);
    const blocks = 40;
    const gap = width / blocks;
    for (let i = 0; i < Math.round((1 - left / total) * blocks); i++) pen.fillRect(inset + i * gap + gap * 0.15, y + tall * 0.2, gap * 0.7, tall * 0.6);
    if (message) paragraph(pen, message, inset, h * 0.75, width, h * 0.17, true);
  }

  private finish(effect: string, beat: { index: number; age: number; inBar: number; bar: number }, w: number, h: number, now: number, lit: boolean) {
    const { out, layer } = this;
    const source = this.picture.c;
    out.setTransform(1, 0, 0, 1, 0, 0); out.globalAlpha = 1; out.globalCompositeOperation = 'source-over';
    out.fillStyle = '#000'; out.fillRect(0, 0, w, h);
    const u = h / 540; // the Mac app's sizes were for a window about this tall

    if (effect === 'glitch') {
      const major = beat.bar % 4 === 0 && beat.inBar === 0;
      const burst = Math.max(0, 1 - beat.age / (major ? 0.45 : 0.18)) * (major ? 2 : 1);
      const r = (salt: number) => random(salt, beat.index);
      out.drawImage(source, (r(1) - 0.5) * burst * 24 * u, (r(2) - 0.5) * burst * 8 * u);
      for (let i = 0; i < Math.round(burst * 6) + 1; i++) {
        const y = Math.floor(r(i * 7 + 3) * h);
        const tall = Math.max(2, Math.floor(r(i * 7 + 4) ** 2 * h * 0.07 * (major ? 2 : 1)));
        out.drawImage(source, 0, y, w, tall, (r(i * 7 + 5) - 0.5) * w * 0.12 * burst, y, w, tall);
        if (i % 2) { out.globalCompositeOperation = 'difference'; out.fillStyle = AMBER; out.globalAlpha = 0.7 * Math.min(1, burst); out.fillRect(0, y, w, tall); out.globalAlpha = 1; out.globalCompositeOperation = 'source-over'; }
      }
    } else if (effect === 'chroma') {
      const boost = beat.inBar === 0 ? (beat.bar === 0 ? 2.6 : 1.6) : 1;
      const far = (2.5 + 14 * boost * Math.max(0, 1 - beat.age / 0.3)) * u;
      const angle = random(11, beat.index) * TAU;
      ['#f00', '#0f0', '#00f'].forEach((color, i) => {
        const { pen, c } = layer;
        pen.globalCompositeOperation = 'source-over'; pen.drawImage(source, 0, 0);
        pen.globalCompositeOperation = 'multiply'; pen.fillStyle = color; pen.fillRect(0, 0, w, h);
        out.globalCompositeOperation = i ? 'lighter' : 'source-over';
        out.drawImage(c, Math.cos(angle) * far * (i - 1), Math.sin(angle) * far * (i - 1));
      });
      out.globalCompositeOperation = 'source-over';
    } else if (effect === 'tracking') {
      const roll = now % 6 < 0.7 ? ((now % 6) / 0.7) * h : 0;
      const sway = (Math.sin(now * 11) * 0.9 + Math.sin(now * 27) * 0.4) * u;
      out.drawImage(source, sway, -roll);
      if (roll) out.drawImage(source, sway, h - roll);
      const tall = h * (0.15 + 0.05 * Math.max(0, 1 - beat.age / 0.25));
      const top = ((now % 3.5) / 3.5) * (h + tall) - tall;
      const seed = Math.floor(now * 30);
      for (let i = 0; i < 22; i++) {
        const y = Math.floor(top + random(i, seed) * tall);
        const thick = 1 + random(i + 50, seed) ** 2 * 6 * u;
        if (y < 0 || y >= h) continue;
        out.drawImage(source, 0, y, w, thick, (random(i + 90, seed) - 0.5) * w * 0.15, y, w, thick);
        out.fillStyle = AMBER; out.globalAlpha = 0.35; out.fillRect(random(i + 130, seed) * w, y, w * 0.3, thick); out.globalAlpha = 1;
      }
    } else out.drawImage(source, 0, 0);

    if (lit) {
      // Swap lit and unlit: dark shapes on a glowing screen.
      out.globalCompositeOperation = 'difference'; out.fillStyle = AMBER; out.fillRect(0, 0, w, h);
      out.globalCompositeOperation = 'source-over';
    }
    this.glass(w, h);
  }

  // A soft glow and scanlines over everything.
  private glass(w: number, h: number) {
    const { out, layer } = this;
    layer.pen.globalCompositeOperation = 'copy';
    layer.pen.drawImage(this.canvas, 0, 0, w / 8, h / 8);
    layer.pen.globalCompositeOperation = 'multiply'; layer.pen.fillStyle = '#ff7a30'; layer.pen.fillRect(0, 0, w / 8, h / 8); // glows orange, so amber doesn't turn green
    layer.pen.globalCompositeOperation = 'source-over';
    out.globalCompositeOperation = 'lighter'; out.globalAlpha = 0.3;
    out.drawImage(layer.c, 0, 0, w / 8, h / 8, 0, 0, w, h);
    out.globalCompositeOperation = 'source-over'; out.globalAlpha = 1;
    out.fillStyle = 'rgba(0,0,0,0.22)';
    const row = h / ROWS;
    for (let i = 0; i < ROWS; i++) out.fillRect(0, Math.round(i * row + row * 0.62), w, Math.max(1, Math.round(row * 0.36)));
  }
}
