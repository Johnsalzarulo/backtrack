// Scenes that look like old games. No score to lose: the band plays them.
import { hitsBetween } from './hits.ts';
import type { Track } from './engine.ts';
import { DOTS, field } from './instruments.ts';
import type { Instrument } from './instruments.ts';
import { INSET, random, write } from './words.ts';

type Pen = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

// The dungeon: a closed walk through open squares. Everything else is wall.
const WALK: [number, number][] = [];
const OPEN = new Set<string>();
{
  const steps = { R: [1, 0], D: [0, 1], L: [-1, 0], U: [0, -1] };
  let [x, y] = [2, 2];
  for (const [way, count] of [['R', 6], ['D', 3], ['R', 5], ['D', 5], ['L', 4], ['D', 3], ['L', 5], ['U', 4], ['L', 2], ['U', 7]] as const) for (let i = 0; i < count; i++) {
    WALK.push([x, y]); OPEN.add(`${x},${y}`);
    x += steps[way][0]; y += steps[way][1];
  }
  for (const side of ['5,3', '4,3', '9,6', '10,7', '14,4', '12,9', '7,12', '5,8', '1,6']) OPEN.add(side); // side rooms
}
const hasLamp = (x: number, y: number) => (x * 7 + y * 3) % 4 === 0;

// Where the walker is after a number of squares, with rounded corners.
function walked(squares: number): [number, number] {
  const n = WALK.length;
  const i = Math.floor(squares);
  const f = squares - i;
  const [from, here, to] = [-1, 0, 1].map((step) => WALK[(((i + step) % n) + n) % n]);
  const at = (k: 0 | 1) => 0.5 + (1 - f) ** 2 * ((from[k] + here[k]) / 2) + 2 * (1 - f) * f * here[k] + f * f * ((to[k] + here[k]) / 2);
  return [at(0), at(1)];
}

// The runner. Two kinds of legs while it runs, and one in the air.
const BODY = ['..........#####', '.........##.###', '.........######', '.........####..', '#.......#####..', '##.....######..', '###...#######..', '.##########.#..', '..#########....', '...#######.....', '....#####......'];
const LEGS = [['....##..#......', '....#...##.....', '....##.........'], ['....#..##......', '....##..#......', '........##.....'], ['....##.##......', '....#...#......', '...............']];
const CACTI = [['..##..', '#.##..', '#.##.#', '####.#', '..####', '..##..', '..##..', '..##..'], ['.##.', '.##.', '.###', '###.', '.##.', '.##.'], ['.##....#.', '.##.#.##.', '###.#.###', '.####.##.', '.##.####.', '.##...##.', '.##...##.']];
function sprite(pen: Pen, rows: string[], x: number, y: number, k: number) {
  rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === '#') pen.fillRect(Math.round(x) + i * k, Math.round(y) + j * k, k, k); });
}

// Every snare is a cactus. A part with no snare gets one at the start of each bar.
const planted = new WeakMap<Track, number[]>();
export function cactusTimes(track: Track, from: number, to: number): number[] {
  if (!planted.has(track)) planted.set(track, track.sections.flatMap((s) => {
    const snares = hitsBetween(track, 'snare', s.start, s.end - 0.001).map((h) => h.time);
    return snares.length ? snares : Array.from({ length: s.bars }, (_, i) => s.start + (i * (s.end - s.start)) / s.bars);
  }));
  return planted.get(track)!.filter((time) => time >= from && time <= to);
}
// From 0 on the ground to 1 at the top, which is exactly on the hit.
export const jumpHeight = (track: Track, time: number) =>
  Math.max(0, ...cactusTimes(track, time - track.beat / 2, time + track.beat / 2).map((at) => 1 - ((time - at) / (track.beat / 2)) ** 2));

export const GAMES: Record<string, Instrument> = {
  // Stone corridors, one square a beat. The kick lights the walls and the snare flares the lamps.
  dungeon(pen, { w, room, beats, pulse }) {
    const [here, ahead, behind] = [0, 0.55, -0.12].map((more) => walked(beats + more));
    const angle = Math.atan2(ahead[1] - behind[1], ahead[0] - behind[0]);
    const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
    const [kick, snare] = [pulse('kick'), pulse('snare')];
    const middle = room / 2 - 2 + Math.sin(beats * TAU) * 2.2;
    // What each column of the screen looks at: how far, where along the wall, and which wall.
    const columns = Array.from({ length: w }, (_, i) => {
      const turn = ((i - (w - 1) / 2) / 144) * 0.72;
      const [rx, ry] = [dx - dy * turn, dy + dx * turn];
      let [x, y] = [Math.floor(here[0]), Math.floor(here[1])];
      const [stepX, stepY] = [Math.abs(1 / rx), Math.abs(1 / ry)];
      let toX = (rx < 0 ? here[0] - x : x + 1 - here[0]) * stepX;
      let toY = (ry < 0 ? here[1] - y : y + 1 - here[1]) * stepY;
      let side = false;
      for (let n = 0; n < 40; n++) {
        side = toX >= toY;
        if (side) { toY += stepY; y += ry < 0 ? -1 : 1; } else { toX += stepX; x += rx < 0 ? -1 : 1; }
        if (!OPEN.has(`${x},${y}`)) break;
      }
      const far = Math.max(0.08, side ? toY - stepY : toX - stepX);
      const along = side ? here[0] + far * rx : here[1] + far * ry;
      return { far, along: along - Math.floor(along), side, lamp: hasLamp(x, y), tall: 150 / far };
    });
    field(pen, w, room, 1, (x, y) => {
      const { far, along, side, lamp, tall } = columns[x];
      const v = (y - middle) / tall + 0.5;
      if (v < 0) return false;
      const dot = (DOTS[((y >> 1) & 7) * 8 + ((x >> 1) & 7)] + 0.5) / 64;
      if (v > 1) { const near = (y - middle) / 75; return (near - 0.75) * 0.1 + kick * 0.05 * near > dot; }
      if (lamp && along > 0.36 && along < 0.64 && v > 0.2 && v < 0.56) {
        if (Math.abs(along - 0.5) < 0.1 && v > 0.25 && v < 0.51) return 0.45 + snare * 0.6 > dot;
        return along < 0.38 || along > 0.62 || v < 0.23 || v > 0.53;
      }
      const row = Math.floor(v * 5);
      const across = along * 2.5 + (row % 2) * 0.5;
      const gap = Math.max(0.012, 0.012 * far);
      if (v * 5 - row < gap * 5 || across % 1 < gap * 2.5) return false; // between the stones
      const light = (side ? 0.62 : 0.95) / (1 + far * 0.34) + (kick * 0.22) / (1 + far * 0.2) - 0.08 + (random(row * 9 + Math.floor(across), 4) - 0.5) * 0.16 + (lamp ? snare * 0.3 : 0);
      return light > dot;
    });
  },

  // Jumping cactuses. Hats are pebbles, and the kick thumps the ground.
  runner(pen, { w, h, room, track, position, beats, pulse }) {
    const low = room < h; // words along the bottom
    const ink = pen.fillStyle;
    const k = low ? 2 : 3;
    const ground = room - (low ? 20 : 48);
    const left = Math.round(w * 0.22);
    const thump = pulse('kick') > 0.8 ? 2 : 0;
    const SPEED = 92; // a beat
    const middle = left + 7 * k;
    const place = (time: number) => middle + ((time - position) / track.beat) * SPEED;
    const [from, to] = [position - ((middle + 40) / SPEED) * track.beat, position + ((w - middle + 40) / SPEED) * track.beat];
    const box = (x: number, y: number, wide: number, tall: number) => pen.fillRect(Math.round(x), Math.round(y), wide, tall);

    const sky = w + 92;
    for (let i = 0; i < sky / 95; i++) {
      const x = ((((random(i, 3) * 380 + i * 95 - beats * 9) % sky) + sky) % sky) - 46;
      const y = (low ? 32 : 38) + random(i, 4) * (low ? 14 : 34);
      box(x + 8, y, 16, 2); box(x + 4, y + 4, 28, 2); box(x, y + 8, 40, 2);
    }
    for (let x = 0; x < w; x += 3) {
      const a = (x + Math.floor(beats * 6) * 3) * 0.011;
      box(x, Math.round((ground - 14 - 12 - 8 * Math.sin(a * 1.7) - 5 * Math.sin(a * 4.1)) / 3) * 3, 3, 2);
    }
    box(0, ground + thump, w, 2);
    for (const { time, id } of hitsBetween(track, 'hh', from, to)) box(place(time), ground + 7 + random(id, 2) * (low ? 6 : 16) + thump, random(id, 3) > 0.5 ? 6 : 3, 2);
    for (const { time } of hitsBetween(track, 'kick', from, to)) {
      pen.fillStyle = '#000'; box(place(time) - 7, ground + thump, 14, 2);
      pen.fillStyle = ink; box(place(time) - 7, ground + 3 + thump, 14, 2);
    }
    for (const time of cactusTimes(track, from, to)) {
      const cactus = CACTI[Math.floor(random(Math.round((time / track.beat) * 4), 7) * 3)];
      sprite(pen, cactus, place(time) - (cactus[0].length * (k + 1)) / 2, ground - cactus.length * (k + 1) + 2 + thump, k + 1);
    }
    const jump = jumpHeight(track, position);
    sprite(pen, [...BODY, ...LEGS[jump ? 2 : Math.floor(beats * 4) % 2]], left, ground - 14 * k + 2 - jump * 18 * k + (jump ? 0 : thump), k);

    const score = (n: number) => String(Math.max(0, Math.floor(n * 10))).padStart(5, '0');
    const total = (track.duration / track.beat) - track.countInBeats;
    const text = `HI ${score(total)} ${score(beats - track.countInBeats)}`;
    write(pen, text, w - INSET - text.length * 12 + 2, INSET + 1, 2);
  },
};
