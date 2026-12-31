// Draws what the audience sees. The shapes and how they move come from the Mac
// app's VisualsView.swift and PostEffectsView.swift, redrawn in chunky pixels
// of one color. No fake scanlines or glow, because the show plays on a real CRT.
import { FACES, drawBig } from './bigType.ts';
import { momentAt } from './engine.ts';
import type { Track } from './engine.ts';
import { FLUID } from './fluid.ts';
import { GAMES } from './games.ts';
import { hitTimes, pulseAt, sinceHit } from './hits.ts';
import type { Voice } from './hits.ts';
import { DOTS, PIXELS, SMOOTH, field } from './instruments.ts';
import { drawTear, ripAt } from './tear.ts';
import type { Rip } from './tear.ts';
import { INKS } from './model.ts';
import { INSET, WORDS, drawWords, plain, random, write } from './words.ts';

export const SCENES: Record<string, string> = {
  none: 'None', haze: 'Haze', road: 'Night road', contours: 'Contours', waterfall: 'Waterfall', ridge: 'Ridgeline', lissajous: 'Lissajous',
  current: 'Current', helicorder: 'Helicorder', culture: 'Culture', ferrofluid: 'Ferrofluid', magnet: 'Magnet map', dungeon: 'Dungeon', runner: 'Runner', constellation: 'Constellation', orbit: 'Orbit', ink: 'Ink',
  squares: 'Squares', dots: 'Dots', lines: 'Lines', ripple: 'Ripple', oscilloscope: 'Oscilloscope', 'audience-drums': 'Drum chart',
};
export const EFFECTS: Record<string, string> = { none: 'None', glitch: 'Glitch', chroma: 'Color split', tracking: 'Worn tape', degauss: 'Degauss', tear: 'Tear' };

const AMBER = INKS.amber.color;
const TAU = Math.PI * 2;
const ROWS = 216; // pixels along the shorter side of the shapes

type Pen = CanvasRenderingContext2D;
const HOLD: Record<Voice, number> = { kick: 0.13, snare: 0.1, hh: 0.06, bass: 0.2, pad: 0.45 };

function disc(pen: Pen, x: number, y: number, r: number) { pen.beginPath(); pen.arc(x, y, Math.max(0, r), 0, TAU); }
// Slightly uneven, as if cut by hand.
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

// m is the shorter side. sx and sy spread positions out to fill any shape of screen, for scenes that aren't round.
// full is the whole screen. The rest leaves room for words along the bottom.
interface Beat { full: { w: number; h: number }; low: boolean; beats: number; sx: number; sy: number; x: number; y: number; w: number; h: number; m: number; time: number; bar: number; pads: number; through: number; on: (v: Voice) => boolean; pulse: (v: Voice) => number; since: (v: Voice) => number }

const SMOOTH_SCENES = { ...SMOOTH, ...FLUID };
const PIXEL_SCENES = { ...PIXELS, ...GAMES };
const SHAPES: Record<string, (pen: Pen, b: Beat, track: Track, position: number) => void> = {
  none() {},
  // A soft pattern that drifts. The kick pushes it outward.
  haze(pen, { full, beats, pads, pulse }) {
    const [w, h] = [Math.ceil(full.w / 2), Math.ceil(full.h / 2)];
    const [t, kick] = [beats * 0.35, pulse('kick') * 0.5];
    field(pen, w * 2, h * 2, 2, (x, y) => {
      const from = Math.hypot(x - w / 2, y - h / 2);
      const v = (Math.sin(x * 0.045 + t) + Math.sin(y * 0.07 - t * 0.8 + Math.sin(x * 0.03)) + Math.sin(from * 0.09 - t * 1.3 - kick * 2)) * 0.24 + 0.1 + pads * 0.02 + kick * 0.18;
      return v * 64 > DOTS[(y & 7) * 8 + (x & 7)] + 0.5;
    });
  },
  // One center line a beat, a pole every two, and a bump on the kick.
  road(pen, { full: { w, h }, low, beats, on }) {
    const box = (x: number, y: number, wide: number, tall: number) => pen.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(wide)), Math.max(1, Math.round(tall)));
    const far = Math.round(h * (low ? 0.36 : 0.43)) + (on('kick') ? 2 : 0);
    const spread = w / 288;
    for (let i = 0; i < 50 * spread; i++) if (random(i, 5 + (Math.floor(beats + random(i, 9) * 8) % 8)) > 0.15) box(random(i, 3) * w, random(i, 4) * (far - 14), i % 7 ? 1 : 2, i % 7 ? 1 : 2);
    for (let x = 0; x < w; x += 2) {
      const a = (x / 288) * TAU + beats * 0.01;
      const tall = 10 + 9 * Math.sin(a * 1.3 + 2) + 6 * Math.sin(a * 3.1) + 3 * Math.sin(a * 9);
      for (let y = 2; y < tall; y += 2) if (((x + y) >> 1) % 2 || y + 2 >= tall) box(x, far - y, 2, 2);
    }
    box(0, far, w, 1);
    const middle = (d: number) => w / 2 + Math.sin((beats * TAU) / 32) * 30 * (1 - Math.min(1, d)) ** 2;
    for (let y = far + 2; y < h; y++) {
      const d = (y - far) / (h - far);
      const [x, side, line] = [middle(d), (8 + d * 150) * spread, 1 + d * 4];
      box(x - side, y, 1 + d * 5, 1); box(x + side, y, 1 + d * 5, 1);
      if ((1.6 / d + beats) % 1 < 0.5) { box(x - line * 1.6, y, line, 1); box(x + line * 0.6, y, line, 1); }
    }
    for (let i = 7; i >= 0; i--) {
      const away = i * 2 + 1.1 - (beats % 2);
      if (away < 0.35) continue;
      const d = 0.786 / away;
      const [x, top] = [middle(d) + (8 + d * 190) * spread, far + d * (h - far) - d * 170];
      box(x, top, 1 + d * 5, d * 170); box(x - d * 18, top + d * 8, d * 40, 1 + d * 3);
    }
  },
  constellation(pen, { x, y, m, on, pads }) {
    const star = (v: Voice, dx: number, dy: number, r: number) => { if (on(v)) { disc(pen, x + dx * m, y + dy * m, r * m); pen.fill(); } };
    star('kick', 0, 0, 0.09); star('snare', 0.26, -0.18, 0.055); star('bass', -0.34, 0.15, 0.065); star('hh', 0.36, 0.28, 0.038);
    for (let i = 0; i < pads; i++) star('pad', Math.cos(i * 2.39996 + 1.1) * 0.44, Math.sin(i * 2.39996 + 1.1) * 0.44, 0.03);
  },
  orbit(pen, { x, y, m, time, pulse, pads, through }) {
    pen.lineWidth = m * 0.006; pen.beginPath(); pen.arc(x, y, m * 0.5, 0, TAU); pen.stroke();
    pen.lineWidth = m * 0.022; pen.beginPath(); pen.arc(x, y, m * 0.5, -TAU / 4, -TAU / 4 + TAU * through); pen.stroke();
    const body = (v: Voice, orbit: number, r: number, period: number, phase: number) => {
      const a = (time / period + phase) * TAU - TAU / 4;
      const p = pulse(v);
      disc(pen, x + Math.cos(a) * m * (orbit - 0.045 * p), y + Math.sin(a) * m * (orbit - 0.045 * p), r * m * (1 + 1.8 * p)); pen.fill();
    };
    body('kick', 0.13, 0.05, 4, 0.1); body('snare', 0.2, 0.036, 6, 0.3); body('hh', 0.27, 0.025, 8, 0.1); body('bass', 0.36, 0.04, 12, 0.1);
    for (let i = 0; i < pads / 2; i++) body('pad', 0.43, 0.03, 16, i / (pads / 2));
  },
  ink(pen, { x, y, m, sx, sy, time, bar, pulse }) {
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
      pen.beginPath(); pen.arc(x + Math.cos(a) * d * sx, y + Math.sin(a) * d * sy, m * (0.008 + 0.014 * random(i, bar + 13)), 0, TAU); pen.fill();
    }
  },
  squares(pen, { x, y, m, sx, sy, time, on, pads }) {
    const square = (half: number, seed: number) => box(pen, x, y, half * m, half * m, m * 0.012, seed, time);
    if (on('pad')) for (let i = 0; i < pads; i++) { const a = (i / pads) * TAU; box(pen, x + Math.cos(a) * m * sx * 0.42, y + Math.sin(a) * m * sy * 0.42, m * 0.035, m * 0.035, m * 0.004, 30 + i, time); pen.fill(); }
    if (on('bass')) { pen.lineWidth = m * 0.018; square(0.32, 41); pen.stroke(); }
    if (on('hh')) { pen.lineWidth = m * 0.012; square(0.23, 61); pen.stroke(); }
    if (on('kick')) { square(0.19, 11); pen.fill(); }
    if (on('snare')) { square(0.075, 23); pen.globalCompositeOperation = on('kick') ? 'xor' : 'source-over'; pen.fill(); pen.globalCompositeOperation = 'source-over'; }
  },
  dots(pen, { x, y, m, pulse, pads }) {
    const dot = (v: Voice, angle: number, radius: number, r: number) => { disc(pen, x + Math.cos(angle) * radius * m, y + Math.sin(angle) * radius * m, r * m * pulse(v)); pen.fill(); };
    for (let i = 0; i < pads; i++) dot('pad', i * 2.39996 + 0.3, 0.46, 0.032);
    for (let i = 0; i < 12; i++) dot('bass', (i / 12) * TAU, 0.36, 0.022);
    for (let i = 0; i < 8; i++) dot('hh', (i / 8) * TAU, 0.27, 0.014);
    dot('kick', 0, 0, 0.22); dot('snare', 0, 0, 0.09);
  },
  lines(pen, { x, y, w, m, time, on, pads }) {
    const bar = (v: Voice, dy: number, halfW: number, halfH: number, seed: number) => { if (on(v)) { box(pen, x, y + dy * m, halfW, halfH * m, halfH * m * 0.2, seed, time); pen.fill(); } };
    for (let i = 0; i < pads; i++) bar('pad', -0.2 - i * 0.04, w * 0.1, 0.01, 30 + i);
    bar('bass', -0.11, w * 0.4, 0.016, 41); bar('kick', 0, w * 0.47, 0.045, 11); bar('snare', 0.11, w * 0.22, 0.014, 23); bar('hh', 0.22, w * 0.06, 0.012, 61);
  },
  ripple(pen, { x, y, m, on, pads }) {
    const ring = (v: Voice, r: number, width: number) => { if (on(v)) { pen.lineWidth = width * m; disc(pen, x, y, r * m); pen.stroke(); } };
    for (let i = 0; i < pads; i++) ring('pad', 0.16 + (0.32 * i) / (pads - 1), 0.007);
    ring('bass', 0.49, 0.022); ring('kick', 0.38, 0.032); ring('snare', 0.24, 0.022); ring('hh', 0.1, 0.014);
  },
  oscilloscope(pen, { x, y, w, h, m, time, pulse }) {
    pen.lineWidth = m * 0.014;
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
      for (const at of hitTimes(track, voice)) {
        if (at < position) continue;
        if (at > position + FALL) break;
        pen.fillRect(cx - lane * 0.36, line - ((at - position) / FALL) * h * 0.86 - m * 0.02, lane * 0.72, m * 0.04);
      }
      const name = { kick: 'KICK', snare: 'SNARE', hh: 'HATS' }[voice];
      write(pen, name, Math.round(cx - name.length * 6 + 1), Math.round(y + h * 0.45) - 7, 2);
    });
  },
};

export type Scene =
  | { kind: 'idle' }
  | { kind: 'card' } // for fitting the picture to the TV
  | { kind: 'song'; track: Track; position: number; image?: CanvasImageSource & { width?: number; height?: number; displayWidth?: number; displayHeight?: number } | null }
  | { kind: 'countdown'; label: string; left: number; total: number; message: string };

const surface = (read = false) => { const c = document.createElement('canvas'); return { c, pen: c.getContext('2d', { willReadFrequently: read })! }; };
const size = ({ c }: { c: HTMLCanvasElement }, w: number, h: number) => { if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } };

// These cover the whole screen, past the edges the TV cuts off. The rest stay inside them.
const BLEEDS = ['haze', 'road', 'culture', 'contours', 'current', 'ferrofluid', 'magnet', 'dungeon'];

// A degauss lasts this many seconds, and fades smoothly to nothing. There's one every
// bar, and every other one is half as strong.
const DEGAUSS = 2;
export const jolt = (bar: number) => (bar % 2 ? 0.5 : 1);
const settling = (seconds: number) => Math.exp(-seconds * 1.8) * Math.max(0, 1 - seconds / DEGAUSS);

// Everywhere up to 4 pixels away, or 2, for the edge around letters.
const around = (from: number, to: number) => Array.from({ length: 81 }, (_, i) => [(i % 9) - 4, Math.floor(i / 9) - 4]).filter(([x, y]) => Math.hypot(x, y) < to && Math.hypot(x, y) > from);
const AROUND: Record<string, number[][]> = { thick: around(1.5, 4.5), thin: around(0, 2.5) };

// One of these per screen. It draws lit parts of the picture in one color on black.
export class Artist {
  private out: Pen;
  private canvas: HTMLCanvasElement;
  private picture = surface(); // before the effect
  private pixels = surface(); // the shapes, small
  private layer = surface();
  private lettering = surface(true);
  private edge = surface();
  private ink = '#fff'; // everything is drawn in white, and colored at the end

  edges = 0; // the share of each side the TV cuts off
  whole = false; // fit all of an image in, instead of filling the screen with it

  constructor(canvas: HTMLCanvasElement) { this.canvas = canvas; this.out = canvas.getContext('2d')!; }

  draw(scene: Scene) {
    const now = performance.now() / 1000;
    const scale = Math.min(window.devicePixelRatio, 1080 / Math.max(1, this.canvas.clientHeight)); // sharp enough for a TV, and quick
    const fullW = Math.max(1, Math.round(this.canvas.clientWidth * Math.max(scale, 1)));
    const fullH = Math.max(1, Math.round(this.canvas.clientHeight * Math.max(scale, 1)));
    for (const s of [{ c: this.canvas }, this.picture, this.layer]) size(s, fullW, fullH);
    // Everything is laid out in the part that can be seen, from its own top left corner.
    const [left, top] = [Math.round(fullW * this.edges), Math.round(fullH * this.edges)];
    const [w, h] = [fullW - left * 2, fullH - top * 2];
    const { pen } = this.picture;
    const inset = this.edges ? 9 : INSET; // in chunky pixels. More when nobody has said what the TV cuts off
    pen.setTransform(1, 0, 0, 1, 0, 0); pen.globalAlpha = 1; pen.globalCompositeOperation = 'source-over'; pen.filter = 'none';
    pen.fillStyle = '#000'; pen.fillRect(0, 0, fullW, fullH);
    pen.translate(left, top);
    const colors = scene.kind === 'song' ? momentAt(scene.track, scene.position).section.look : { ink: AMBER, color: false };
    const original = scene.kind === 'song' && Boolean(scene.image) && colors.color; // an image keeping its own colors
    this.ink = original ? colors.ink : '#fff';
    pen.fillStyle = pen.strokeStyle = this.ink;

    let lit = false;
    let effect = 'none';
    let beat = { index: 0, age: Infinity, inBar: 0, bar: 0, since: Infinity };
    let rip: Rip | null = null;
    if (scene.kind === 'idle') { pen.translate(-left, -top); this.snow(pen, fullW, fullH, now); }
    if (scene.kind === 'card') this.card(pen, w, h);
    if (scene.kind === 'countdown') this.countdown(pen, scene, inset, w, h);
    if (scene.kind === 'song') {
      const { track, position, image } = scene;
      const m = momentAt(track, position);
      const { look, lines } = m.section;
      lit = look.lit;
      effect = look.effect;
      const index = Math.floor(position / track.beat + 1e-6);
      beat = { index, age: position - index * track.beat, inBar: m.beat, bar: m.bar, since: position - m.section.start - m.bar * m.section.bar };
      rip = ripAt((position - m.section.start) / track.beat, track.beat);
      const words = lines.length ? look.words : 'none';
      if (m.countIn) {
        effect = 'none';
        this.onPixels(pen, w, h, (small, sw, sh) => {
          const k = Math.floor(Math.min(sw / 5, sh / 7) * 0.75);
          write(small, String(m.countIn), Math.round((sw - 5 * k) / 2), Math.round((sh - 7 * k) / 2), k);
        });
      } else if (image) {
        lit = false;
        const [iw, ih] = [Number(image.displayWidth ?? image.width), Number(image.displayHeight ?? image.height)];
        const zoom = this.whole ? Math.min(w / iw, h / ih) : Math.max(fullW / iw, fullH / ih);
        if (!look.color) pen.filter = 'grayscale(1) contrast(1.2) brightness(1.1)';
        pen.drawImage(image, (w - iw * zoom) / 2, (h - ih * zoom) / 2, iw * zoom, ih * zoom);
        pen.filter = 'none';
        if (!look.color) { pen.globalCompositeOperation = 'multiply'; pen.fillRect(-left, -top, fullW, fullH); pen.globalCompositeOperation = 'source-over'; }
        // The image is the same color as the words here, so it steps back.
        if (!look.color && words !== 'none' && look.background !== 'box') { pen.fillStyle = '#000'; pen.globalAlpha = 0.5; pen.fillRect(-left, -top, fullW, fullH); pen.globalAlpha = 1; pen.fillStyle = this.ink; }
        if (words !== 'none') this.words(pen, words, look.background, track, position, w, h, inset, true);
      } else {
        // A part with nothing to sing still needs something to look at.
        const empty = look.scene === 'none' && look.words !== 'none' && !lines.length;
        this.shapes(pen, empty ? 'oscilloscope' : look.scene, words, track, position, w, h, left, top);
        if (words !== 'none') this.words(pen, words, look.background, track, position, w, h, inset, look.scene !== 'none');
      }
    }

    if (effect !== 'tear') rip = null;
    this.finish(effect, beat, rip, Math.min(w, h) / ROWS, fullW, fullH, now, lit);
    if (!original) this.color(colors, fullW, fullH);
    if (effect === 'degauss') this.swirl(beat.since, jolt(beat.bar), fullW, fullH);
  }

  // Draws small, then blows it up.
  private onPixels(target: Pen, w: number, h: number, draw: (pen: Pen, sw: number, sh: number) => void) {
    const { pen, c } = this.pixels;
    const px = Math.min(w, h) / ROWS;
    const [sw, sh] = [Math.round(w / px), Math.round(h / px)];
    size(this.pixels, sw, sh);
    pen.clearRect(0, 0, sw, sh);
    pen.fillStyle = pen.strokeStyle = this.ink;
    draw(pen, sw, sh);
    target.imageSmoothingEnabled = false;
    target.drawImage(c, 0, 0, w, h);
    target.imageSmoothingEnabled = true;
  }

  // Smooth ones are drawn straight onto the picture.
  private shapes(target: Pen, scene: string, words: string, track: Track, position: number, w: number, h: number, left: number, top: number) {
    const { pen, c } = this.pixels;
    const px = Math.min(w, h) / ROWS;
    const [seenW, seenH] = [Math.round(w / px), Math.round(h / px)]; // what can be seen
    const [x, y] = BLEEDS.includes(scene) ? [Math.ceil(left / px), Math.ceil(top / px)] : [0, 0]; // and how far the scene goes past it
    const [sw, sh] = [seenW + x * 2, seenH + y * 2];
    const [sx, sy] = [w / seenW, h / seenH];
    const smooth = (dx: number, dy: number, draw: () => void) => { target.save(); target.translate(-dx * sx, -dy * sy); target.scale(sx, sy); target.lineJoin = 'round'; draw(); target.restore(); };
    size(this.pixels, sw, sh); pen.clearRect(0, 0, sw, sh); pen.fillStyle = pen.strokeStyle = this.ink; pen.lineJoin = 'round';
    const strip = WORDS[words]?.strip ?? 0;
    const room = sh - y - (strip && strip + 4);
    const m = Math.min(sw, room) * 0.86;
    const since = (v: Voice) => sinceHit(track, v, position);
    const pulse = (v: Voice) => pulseAt(track, v, position);
    const moment = momentAt(track, position);
    const { section, bar } = moment;
    const through = (position - section.start) / (section.end - section.start);
    const beats = position / track.beat;
    const view = { w: sw, h: sh, room, track, position, beats, through, pulse };
    if (SMOOTH_SCENES[scene]) smooth(x, y, () => SMOOTH_SCENES[scene](target, view));
    else if (PIXEL_SCENES[scene]) PIXEL_SCENES[scene](pen, view);
    else (SHAPES[scene] ?? SHAPES.constellation)(pen, {
      full: { w: sw, h: sh }, low: strip > 0, beats,
      x: sw / 2, y: room / 2, w: sw * 0.88, h: room * 0.86, m, sx: (sw * 0.88) / m, sy: (room * 0.86) / m, time: position, bar, pads: [6, 4, 6, 8][section.pad],
      through, since, on: (v) => since(v) < HOLD[v], pulse,
    }, track, position);
    target.imageSmoothingEnabled = false; target.drawImage(c, -x * sx, -y * sy, sw * sx, sh * sy); target.imageSmoothingEnabled = true;
  }

  // Drawn on their own, so they can have a dark edge or a box that keeps them clear of what's behind.
  private words(target: Pen, words: string, background: string, track: Track, position: number, w: number, h: number, inset: number, over: boolean) {
    this.onPixels(target, w, h, (pen, sw, sh) => {
      const { lettering: { pen: own, c }, edge } = this;
      size(this.lettering, sw, sh); size(edge, sw, sh);
      own.clearRect(0, 0, sw, sh);
      own.fillStyle = own.strokeStyle = this.ink;
      drawWords(own, words, track, momentAt(track, position), position, sw, sh, inset, over, background === 'box');
      if (words === 'hello') { // curves have soft edges, and pixels don't
        const picture = own.getImageData(0, 0, sw, sh);
        for (let i = 3; i < picture.data.length; i += 4) picture.data[i] = picture.data[i] > 120 ? 255 : 0;
        own.putImageData(picture, 0, 0);
      }
      if (over && AROUND[background]) {
        edge.pen.globalCompositeOperation = 'source-over'; edge.pen.clearRect(0, 0, sw, sh);
        for (const [x, y] of AROUND[background]) edge.pen.drawImage(c, x, y);
        edge.pen.globalCompositeOperation = 'source-in'; edge.pen.fillStyle = '#000'; edge.pen.fillRect(0, 0, sw, sh);
        pen.drawImage(edge.c, 0, 0);
      }
      pen.drawImage(c, 0, 0);
    });
  }

  private snow(pen: Pen, w: number, h: number, now: number) {
    const { pen: small, c } = this.pixels;
    const [sw, sh] = [Math.round((ROWS * w) / Math.min(w, h)), Math.round((ROWS * h) / Math.min(w, h))];
    size(this.pixels, sw, sh);
    const data = small.createImageData(sw, sh);
    const bytes = data.data;
    let n = (Math.imul(Math.floor(now * 15) + 1, 2654435761) | 1) >>> 0;
    for (let i = 0; i < sw * sh; i++) {
      n ^= n << 13; n ^= n >>> 17; n ^= n << 5;
      const v = ((n >>> 0) / 2 ** 32) ** 3;
      bytes[i * 4] = bytes[i * 4 + 1] = bytes[i * 4 + 2] = 255 * v; bytes[i * 4 + 3] = 255;
    }
    small.putImageData(data, 0, 0);
    pen.imageSmoothingEnabled = false;
    pen.globalAlpha = 0.6;
    pen.drawImage(c, 0, 0, w, h);
    pen.globalAlpha = 1;
    pen.imageSmoothingEnabled = true;
  }

  // An outline at the very edge, and a circle that's only round if the shape is right.
  private card(pen: Pen, w: number, h: number) {
    const line = h * 0.012;
    pen.lineWidth = line;
    pen.strokeRect(line / 2, line / 2, w - line, h - line);
    pen.beginPath(); pen.arc(w / 2, h / 2, h * 0.36, 0, TAU); pen.stroke();
    pen.font = FACES.serif.font(h * 0.05); pen.textAlign = 'center'; pen.textBaseline = 'middle';
    ['The circle', 'should be round.', '', 'The outline should', 'just be showing.'].forEach((s, i) => pen.fillText(s, w / 2, h * (0.5 + (i - 2) * 0.065)));
  }

  private countdown(target: Pen, { label, left, total, message }: Extract<Scene, { kind: 'countdown' }>, inset: number, w: number, h: number) {
    this.onPixels(target, w, h, (pen, sw, sh) => {
      const width = sw - inset * 2;
      const center = (text: string, middle: number, most: number, widest = text.length) => {
        const k = Math.max(1, Math.min(most, Math.floor(width / (widest * 6 - 1))));
        write(pen, text, Math.round((sw - (text.length * 6 - 1) * k) / 2), Math.round(sh * middle - 3.5 * k), k);
      };
      const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
      center(plain(label), 0.14, 2);
      center(clock(Math.ceil(left - 1e-6)), 0.4, 10, clock(Math.ceil(total)).length); // the same size all the way down
      const blocks = 40;
      const step = Math.floor((width - 5) / blocks);
      const wide = step * blocks + 5; // a border and a gap on each side
      const [x, y] = [Math.round((sw - wide) / 2), Math.round(sh * 0.64)];
      pen.lineWidth = 1;
      pen.strokeRect(x + 0.5, y + 0.5, wide - 1, 10);
      for (let i = 0; i < Math.round((1 - left / total) * blocks); i++) pen.fillRect(x + 3 + i * step, y + 3, step - 1, 5);
      if (message) drawBig(pen, message, 'serif', inset, Math.round(sh * 0.74), width, Math.round(sh * 0.2), { center: true, most: 30 });
    });
  }

  private finish(effect: string, beat: { index: number; age: number; inBar: number; bar: number; since: number }, rip: Rip | null, px: number, w: number, h: number, now: number, lit: boolean) {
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
        if (i % 2) { out.globalCompositeOperation = 'difference'; out.fillStyle = this.ink; out.globalAlpha = 0.7 * Math.min(1, burst); out.fillRect(0, y, w, tall); out.globalAlpha = 1; out.globalCompositeOperation = 'source-over'; }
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
        out.fillStyle = this.ink; out.globalAlpha = 0.35; out.fillRect(random(i + 130, seed) * w, y, w * 0.3, thick); out.globalAlpha = 1;
      }
    } else if (rip) drawTear(out, source, rip, w, h, px, this.ink);
    else if (effect === 'degauss' && beat.since < DEGAUSS) {
      // The picture lurches and sways, with its three colors out of step, and settles.
      const { since } = beat;
      const strength = settling(since) * jolt(beat.bar);
      const squash = 1 + Math.sin(since * 27) * 0.05 * strength;
      const strip = Math.ceil(h / 108);
      ['#f00', '#0f0', '#00f'].forEach((color, i) => {
        const { pen, c } = layer;
        pen.globalCompositeOperation = 'source-over'; pen.drawImage(source, 0, 0);
        pen.globalCompositeOperation = 'multiply'; pen.fillStyle = color; pen.fillRect(0, 0, w, h);
        out.globalCompositeOperation = 'lighter';
        for (let y = 0; y < h; y += strip) {
          const sway = Math.sin((y / h) * 5 + since * 34) * 0.03 + Math.sin((y / h) * 9 - since * 21 + i * 2.1) * 0.014;
          const at = (n: number) => Math.round(h / 2 + (n - h / 2) * squash);
          out.drawImage(c, 0, y, w, strip, sway * strength * w, at(y), w, at(y + strip) - at(y));
        }
      });
      out.globalCompositeOperation = 'source-over';
    } else out.drawImage(source, 0, 0);

    if (lit) {
      // Swap lit and unlit: dark shapes on a lit screen.
      out.globalCompositeOperation = 'difference'; out.fillStyle = this.ink; out.fillRect(0, 0, w, h);
      out.globalCompositeOperation = 'source-over';
    }
  }

  // The rainbow a magnet leaves on the glass. It only colors what's lit.
  private swirl(seconds: number, strength: number, w: number, h: number) {
    if (seconds >= DEGAUSS) return;
    const { out } = this;
    const rainbow = out.createConicGradient(seconds * 5, w * (0.5 + Math.sin(seconds * 4) * 0.3), h * (0.5 + Math.cos(seconds * 3) * 0.3));
    for (let i = 0; i <= 12; i++) rainbow.addColorStop(i / 12, `hsl(${i * 60} 100% 50%)`);
    out.globalCompositeOperation = 'color'; out.globalAlpha = Math.min(1, settling(seconds) * 1.3) * strength; out.fillStyle = rainbow;
    out.fillRect(0, 0, w, h);
    out.globalAlpha = 1; out.globalCompositeOperation = 'source-over';
  }

  // White becomes the ink and black the paper, so every effect works with every color.
  private color({ ink, paper }: { ink: string; paper?: string }, w: number, h: number) {
    const { out, layer: { pen, c } } = this;
    if (paper) {
      pen.globalCompositeOperation = 'source-over'; pen.drawImage(out.canvas, 0, 0);
      pen.globalCompositeOperation = 'difference'; pen.fillStyle = '#fff'; pen.fillRect(0, 0, w, h);
      pen.globalCompositeOperation = 'multiply'; pen.fillStyle = paper; pen.fillRect(0, 0, w, h);
    }
    out.globalCompositeOperation = 'multiply'; out.fillStyle = ink; out.fillRect(0, 0, w, h);
    if (paper) { out.globalCompositeOperation = 'lighter'; out.drawImage(c, 0, 0); }
    out.globalCompositeOperation = 'source-over';
  }
}
