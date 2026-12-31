// Lyrics in one long pen stroke, like the "hello" on the first Macintosh.
import type { Line } from './words.ts';

type Pen = CanvasRenderingContext2D;
type Stroke = [number, number][];

const EM = 31.75; // the font's own units per line of text
const SPACE = 10.5;
const LEADING = 1.12;

// How far through writing each word is, from 0 to 1.
export function written({ times, beats }: Line, into: number): number[] {
  return times.map((at, i) => {
    const until = times[i + 1] ?? Math.min(at + 1.5, beats - runOff(beats));
    return Math.max(0, Math.min(1, (into - at) / Math.max(0.3, Math.min(1.6, until - at))));
  });
}
// The ink runs off in the last moments of a line, for this many beats.
const runOff = (beats: number) => Math.min(0.65, beats * 0.12);
const ease = (k: number) => { const t = Math.max(0, Math.min(1, k)); return t * t * (3 - 2 * t); };

type Back = (x: number, y: number, wide: number, tall: number) => void;

interface Placed { strokes: Stroke[]; length: number }
const placed = new WeakMap<Line, { key: string; size: number; words: Placed[] }>();
const wide = (word: string) => [...word].reduce((n, c) => n + (LETTERS[c]?.wide ?? 10), 0);

// The biggest writing that fits, centered.
function place(line: Line, w: number, h: number) {
  const key = `${w} ${h}`;
  const before = placed.get(line);
  if (before?.key === key) return before;
  const words = line.typed.split(' ');
  const [roomW, roomH] = [w - 36, h - 28];
  let rows: string[][] = [];
  let size = 96;
  for (; size > 10; size--) {
    const k = size / EM;
    rows = [[]];
    let used = 0;
    for (const word of words) {
      if (used && used + (SPACE + wide(word)) * k > roomW) { rows.push([]); used = 0; }
      rows.at(-1)!.push(word);
      used += (used ? SPACE : 0) * k + wide(word) * k;
    }
    if (rows.length * LEADING * size <= roomH && Math.max(...words.map(wide)) * k <= roomW) break;
  }
  const k = size / EM;
  const top = (h - rows.length * LEADING * size) / 2 + size * 0.835;
  const all = rows.flatMap((row, r) => {
    let x = (w - (row.reduce((n, word) => n + wide(word), 0) + SPACE * (row.length - 1)) * k) / 2;
    const y = top + r * LEADING * size;
    return row.map((word) => {
      const strokes: Stroke[] = [];
      for (const c of word) {
        for (const s of LETTERS[c]?.strokes ?? []) strokes.push(s.map(([a, b]) => [x + a * k, y - b * k]));
        x += wide(c) * k;
      }
      x += SPACE * k;
      return { strokes, length: strokes.reduce((n, s) => n + lengthOf(s), 0) };
    });
  });
  const now = { key, size, words: all };
  placed.set(line, now);
  return now;
}
const gap = (a: number[], b: number[]) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const lengthOf = (s: Stroke) => s.reduce((n, p, i) => n + (i ? gap(s[i - 1], p) : 0), 0);

// The part of a word between two points along its strokes, from 0 to 1.
function trace(pen: Pen, { strokes, length }: Placed, from: number, to: number) {
  let at = 0;
  pen.beginPath();
  for (const s of strokes) {
    const cut: Stroke = [];
    s.forEach((p, i) => {
      if (!i) { if (at >= from * length && at <= to * length) cut.push(p); return; }
      const last = s[i - 1];
      const step = gap(last, p);
      const mix = (d: number): [number, number] => { const t = (d - at) / step; return [last[0] + (p[0] - last[0]) * t, last[1] + (p[1] - last[1]) * t]; };
      const [a, b] = [from * length, to * length];
      if (at < a && at + step > a) cut.push(mix(a));
      if (at + step >= a && at + step <= b) cut.push(p);
      else if (at < b && at + step > b) cut.push(mix(b));
      at += step;
    });
    if (cut.length < 2) continue;
    pen.moveTo(...cut[0]);
    for (let i = 1; i < cut.length - 1; i++) pen.quadraticCurveTo(...cut[i], (cut[i][0] + cut[i + 1][0]) / 2, (cut[i][1] + cut[i + 1][1]) / 2);
    pen.lineTo(...cut.at(-1)!);
  }
  pen.stroke();
}

// `into` is how many beats of the line have passed.
export function drawHello(pen: Pen, line: Line, into: number, w: number, h: number, back: Back) {
  const { size, words } = place(line, w, h);
  // Behind the whole line from the start, so it doesn't grow with the writing.
  const points = words.flatMap((word) => word.strokes.flat());
  if (points.length) {
    const [left, top] = [0, 1].map((i) => Math.floor(Math.min(...points.map((p) => p[i]))) - 8);
    const [right, bottom] = [0, 1].map((i) => Math.ceil(Math.max(...points.map((p) => p[i]))) + 8);
    back(left, top, right - left, bottom - top);
  }
  const over = ease((into - line.beats + runOff(line.beats)) / (runOff(line.beats) * 0.92));
  pen.lineCap = pen.lineJoin = 'round';
  pen.lineWidth = Math.max(2.2, size * 0.062);
  written(line, into).forEach((done, i) => {
    const gone = Math.max(0, Math.min(1, over * words.length - i));
    const to = (ease(done) + done) / 2;
    if (to > gone) trace(pen, words[i], gone, to);
  });
}

// Each letter: its width, then its strokes as x and y points, with y going up.
//
// This is the Script Simplex face of the Hershey Fonts. The Hershey Fonts were originally
// created by Dr. A. V. Hershey while working at the U. S. National Bureau of Standards.
// The format of the font data in the distribution this came from was originally created by
// James Hurt, Cognition, Inc., 900 Technology Park Drive, Billerica, MA 01821
// (mit-eddie!ci-dandelion!hurt). Both credits must stay with the data.
export const LETTERS: Record<string, { wide: number; strokes: Stroke[] }> = Object.fromEntries(`A20|1 0 3 1 6 4 9 8 13 15 16 21 16 0 15 3 13 6 11 8 8 10 6 10 5 9 5 7 6 5 8 3 11 1 14 0 19 0
B23|14 19 15 18 15 15 14 11 13 8 12 6 10 3 8 1 6 0 5 0 4 1 4 4 5 9 6 12 7 14 9 17 11 19 13 20 16 21 19 21 21 20 22 18 22 16 21 14 20 13 18 12 15 11|14 11 15 11 18 10 19 9 20 7 20 4 19 2 18 1 16 0 13 0 11 1 10 3
C20|13 15 13 14 14 13 16 13 18 14 19 16 19 18 18 20 16 21 13 21 10 20 8 18 6 15 5 13 4 9 4 5 5 2 6 1 8 0 10 0 13 1 15 3 16 5
D23|14 21 12 20 11 18 10 14 9 8 8 5 7 3 5 1 3 0 1 0 0 1 0 3 1 4 3 4 5 3 7 1 10 0 13 0 16 1 18 3 20 7 21 12 21 16 20 19 19 20 17 21 14 21 12 19 12 17 13 14 15 11 17 9 20 7 22 6
E20|15 17 15 16 16 15 18 15 19 16 19 18 18 20 15 21 11 21 8 20 7 18 7 15 8 13 9 12 12 11 9 11 6 10 5 9 4 7 4 4 5 2 6 1 9 0 12 0 15 1 17 3 18 5
F20|11 15 9 15 7 16 6 18 7 20 10 21 13 21 17 20 20 20 22 21|17 20 15 13 13 7 11 3 9 1 7 0 5 0 3 1 2 3 2 5 3 6 5 6 7 5|10 11 19 11
G23|1 0 3 1 7 5 10 10 11 13 12 17 12 20 11 21 10 21 9 20 8 18 8 15 9 13 11 12 15 12 18 13 19 14 20 16 20 10 19 5 18 3 16 1 13 0 9 0 6 1 4 3 3 5 3 7
H24|8 14 6 15 5 17 5 18 6 20 8 21 9 21 11 20 12 18 12 16 11 12 9 6 7 2 5 0 3 0 2 1 2 3|8 9 17 12 19 13 22 15 24 17 25 19 25 20 24 21 23 21 21 19 19 15 17 9 16 4 16 1 17 0 18 0 20 1 21 2 23 5
I17|15 5 13 7 11 10 10 12 9 15 9 18 10 20 11 21 13 21 14 20 15 18 15 15 14 10 12 5 11 3 9 1 7 0 5 0 3 1 2 3 2 5 3 6 5 6 7 5
J15|11 -3 9 0 7 5 6 11 6 17 7 20 9 21 11 21 12 20 13 17 13 14 12 9 9 0 7 -6 6 -9 5 -11 3 -12 2 -11 2 -9 3 -6 5 -3 7 -1 10 1 14 3
K24|8 14 6 15 5 17 5 18 6 20 8 21 9 21 11 20 12 18 12 16 11 12 9 6 7 2 5 0 3 0 2 1 2 3|25 18 25 20 24 21 23 21 21 20 19 18 17 15 15 13 13 12 11 12|13 12 14 10 14 3 15 1 16 0 17 0 19 1 20 2 22 5
L19|5 9 7 9 11 10 14 12 16 14 17 16 17 19 16 21 14 21 13 20 12 18 11 13 10 8 9 5 8 3 6 1 4 0 2 0 1 1 1 3 2 4 4 4 6 3 9 1 12 0 14 0 17 1 19 3
M33|6 14 4 15 3 17 3 18 4 20 6 21 7 21 9 20 10 18 10 16 9 11 8 7 6 0|8 7 11 15 13 19 14 20 16 21 17 21 19 20 20 18 20 16 19 11 18 7 16 0|18 7 21 15 23 19 24 20 26 21 27 21 29 20 30 18 30 16 29 11 27 4 27 1 28 0 29 0 31 1 32 2 34 5
N24|6 14 4 15 3 17 3 18 4 20 6 21 7 21 9 20 10 18 10 16 9 11 8 7 6 0|8 7 11 15 13 19 14 20 16 21 18 21 20 20 21 18 21 16 20 11 18 4 18 1 19 0 20 0 22 1 23 2 25 5
O21|13 21 10 20 8 18 6 15 5 13 4 9 4 5 5 2 6 1 8 0 10 0 13 1 15 3 17 6 18 8 19 12 19 16 18 19 17 20 15 21 13 21 11 19 11 16 12 13 14 10 16 8 19 6 21 5
P25|14 19 15 18 15 15 14 11 13 8 12 6 10 3 8 1 6 0 5 0 4 1 4 4 5 9 6 12 7 14 9 17 11 19 13 20 16 21 21 21 23 20 24 19 25 17 25 14 24 12 23 11 21 10 18 10 16 11 15 12
Q22|14 15 13 13 12 12 10 11 8 11 7 13 7 15 8 18 10 20 13 21 16 21 18 20 19 18 19 14 18 11 16 8 12 4 9 2 7 1 4 0 2 0 1 1 1 3 2 4 4 4 6 3 9 1 12 0 15 0 18 1 20 3
R25|14 19 15 18 15 15 14 11 13 8 12 6 10 3 8 1 6 0 5 0 4 1 4 4 5 9 6 12 7 14 9 17 11 19 13 20 16 21 20 21 22 20 23 19 24 17 24 14 23 12 22 11 20 10 17 10 14 11 15 10 16 8 16 3 17 1 19 0 21 1 22 2 24 5
S20|1 0 3 1 5 3 8 7 10 10 12 14 13 17 13 20 12 21 11 21 10 20 9 18 9 16 10 14 12 12 15 10 17 8 18 6 18 4 17 2 16 1 13 0 9 0 6 1 4 3 3 5 3 7
T19|11 15 9 15 7 16 6 18 7 20 10 21 13 21 17 20 20 20 22 21|17 20 15 13 13 7 11 3 9 1 7 0 5 0 3 1 2 3 2 5 3 6 5 6 7 5
U24|6 14 4 15 3 17 3 18 4 20 6 21 7 21 9 20 10 18 10 16 9 12 8 9 7 5 7 3 8 1 10 0 12 0 14 1 15 2 17 6 20 14 22 21|20 14 19 10 18 4 18 1 19 0 20 0 22 1 23 2 25 5
V23|6 14 4 15 3 17 3 18 4 20 6 21 7 21 9 20 10 18 10 16 9 12 8 9 7 5 7 2 8 0 10 0 12 1 15 4 17 7 19 11 20 14 21 18 21 20 20 21 19 21 18 20 17 18 17 16 18 13 20 11 22 10
W28|6 14 4 15 3 17 3 18 4 20 6 21 7 21 9 20 10 18 10 15 9 0|19 21 9 0|19 21 17 0|31 21 29 20 26 17 23 13 20 7 17 0
X24|9 15 7 15 6 16 6 18 7 20 9 21 11 21 13 20 14 18 14 15 12 6 12 3 13 1 15 0 17 0 19 1 20 3 20 5 19 6 17 6|24 18 24 20 23 21 21 21 19 20 17 18 15 15 11 6 9 3 7 1 5 0 3 0 2 1 2 3
Y23|6 14 4 15 3 17 3 18 4 20 6 21 7 21 9 20 10 18 10 16 9 12 8 9 7 5 7 3 8 1 9 0 11 0 13 1 15 3 17 6 18 8 20 14|22 21 20 14 17 4 15 -2 13 -7 11 -11 9 -12 8 -11 8 -9 9 -6 11 -3 14 0 17 2 22 5
Z21|14 15 13 13 12 12 10 11 8 11 7 13 7 15 8 18 10 20 13 21 16 21 18 20 19 18 19 14 18 11 16 7 13 4 9 1 7 0 4 0 3 1 3 3 4 4 7 4 9 3 10 2 11 0 11 -3 10 -6 9 -8 7 -11 5 -12 4 -11 4 -9 5 -6 7 -3 10 0 13 2 19 5
a16|10 6 9 8 7 9 5 9 3 8 2 7 1 5 1 3 2 1 4 0 6 0 8 1 9 3 11 9 10 4 10 1 11 0 12 0 14 1 15 2 17 5
b14|1 5 3 8 6 13 7 15 8 18 8 20 7 21 5 20 4 18 3 14 2 7 2 1 3 0 4 0 6 1 8 3 9 6 9 9 10 5 11 4 13 4 15 5
c11|8 7 8 8 7 9 5 9 3 8 2 7 1 5 1 3 2 1 4 0 7 0 10 2 12 5
d16|10 6 9 8 7 9 5 9 3 8 2 7 1 5 1 3 2 1 4 0 6 0 8 1 9 3 15 21|11 9 10 4 10 1 11 0 12 0 14 1 15 2 17 5
e10|2 2 4 3 5 4 6 6 6 8 5 9 4 9 2 8 1 6 1 3 2 1 4 0 6 0 8 1 9 2 11 5
f8|1 5 5 10 7 13 8 15 9 18 9 20 8 21 6 20 5 18 3 10 0 1 -3 -6 -4 -9 -4 -11 -3 -12 -1 -11 0 -8 1 1 2 0 4 0 6 1 7 2 9 5
g15|10 6 9 8 7 9 5 9 3 8 2 7 1 5 1 3 2 1 4 0 6 0 8 1 9 2|11 9 9 2 5 -9 4 -11 2 -12 1 -11 1 -9 2 -6 5 -3 8 -1 10 0 13 2 16 5
h15|1 5 3 8 6 13 7 15 8 18 8 20 7 21 5 20 4 18 3 14 2 8 1 0|1 0 2 3 3 5 5 8 7 9 9 9 10 8 10 6 9 3 9 1 10 0 11 0 13 1 14 2 16 5
i7|4 14 4 13 5 13 5 14 4 14|1 5 3 9 1 3 1 1 2 0 3 0 5 1 6 2 8 5
j7|4 14 4 13 5 13 5 14 4 14|1 5 3 9 -3 -9 -4 -11 -6 -12 -7 -11 -7 -9 -6 -6 -3 -3 0 -1 2 0 5 2 8 5
k14|1 5 3 8 6 13 7 15 8 18 8 20 7 21 5 20 4 18 3 14 2 8 1 0|1 0 2 3 3 5 5 8 7 9 9 9 10 8 10 6 8 5 5 5|5 5 7 4 8 1 9 0 10 0 12 1 13 2 15 5
l8|1 5 3 8 6 13 7 15 8 18 8 20 7 21 5 20 4 18 3 14 2 7 2 1 3 0 4 0 6 1 7 2 9 5
m25|1 5 3 8 5 9 6 8 6 7 5 3 4 0|5 3 6 5 8 8 10 9 12 9 13 8 13 7 12 3 11 0|12 3 13 5 15 8 17 9 19 9 20 8 20 6 19 3 19 1 20 0 21 0 23 1 24 2 26 5
n18|1 5 3 8 5 9 6 8 6 7 5 3 4 0|5 3 6 5 8 8 10 9 12 9 13 8 13 6 12 3 12 1 13 0 14 0 16 1 17 2 19 5
o14|7 9 5 9 3 8 2 7 1 5 1 3 2 1 4 0 6 0 8 1 9 2 10 4 10 6 9 8 7 9 6 8 6 6 7 4 9 3 12 3 14 4 15 5
p15|1 5 3 8 4 10 3 6 -3 -12|3 6 4 8 6 9 8 9 10 8 11 6 11 4 10 2 9 1 7 0|3 1 5 0 8 0 11 1 13 2 16 5
q15|10 6 9 8 7 9 5 9 3 8 2 7 1 5 1 3 2 1 4 0 6 0 8 1|11 9 10 6 8 1 5 -6 4 -9 4 -11 5 -12 7 -11 8 -8 8 -1 10 0 13 2 16 5
r13|1 5 3 8 4 10 4 8 7 8 8 7 8 5 7 2 7 1 8 0 9 0 11 1 12 2 14 5
s11|1 5 3 8 4 10 4 8 6 5 7 3 7 1 5 0|1 1 3 0 7 0 9 1 10 2 12 5
t9|1 5 3 8 5 12|8 21 2 3 2 1 3 0 5 0 7 1 8 2 10 5|2 13 9 13
u15|1 5 3 9 1 3 1 1 2 0 4 0 6 1 8 3 10 6|11 9 9 3 9 1 10 0 11 0 13 1 14 2 16 5
v15|1 5 3 9 2 4 2 1 3 0 4 0 7 1 9 3 10 6 10 9|10 9 11 5 12 4 14 4 16 5
w21|4 9 2 7 1 4 1 2 2 0 4 0 6 1 8 3|10 9 8 3 8 1 9 0 11 0 13 1 15 3 16 6 16 9|16 9 17 5 18 4 20 4 22 5
x16|1 5 3 8 5 9 7 9 8 8 8 1 9 0 12 0 15 2 17 5|14 8 13 9 11 9 10 8 6 1 5 0 3 0 2 1
y15|1 5 3 9 1 3 1 1 2 0 4 0 6 1 8 3 10 6|11 9 5 -9 4 -11 2 -12 1 -11 1 -9 2 -6 5 -3 8 -1 10 0 13 2 16 5
z14|1 5 3 8 5 9 7 9 9 7 9 5 8 3 6 1 3 0 5 -1 6 -3 6 -6 5 -9 4 -11 2 -12 1 -11 1 -9 2 -6 5 -3 8 -1 12 2 15 5
!11|11 21 10 20 8 8|11 20 8 8|11 21 12 20 8 8|6 2 5 1 6 0 7 1 6 2
"18|8 21 6 14|9 21 6 14|17 21 15 14|18 21 15 14
#21|12 25 5 -7|18 25 11 -7|5 12 19 12|4 6 18 6
$21|13 25 5 -4|18 25 10 -4|19 17 18 16 19 15 20 16 20 17 19 19 18 20 15 21 11 21 8 20 6 18 6 16 7 14 8 13 15 9 17 7|6 16 8 14 15 10 16 9 17 7 17 4 16 2 15 1 12 0 8 0 5 1 4 2 3 4 3 5 4 6 5 5 4 4
%24|22 21 4 0|9 21 11 19 11 17 10 15 8 14 6 14 4 16 4 18 5 20 7 21 9 21 11 20 14 19 17 19 20 20 22 21|18 7 16 6 15 4 15 2 17 0 19 0 21 1 22 3 22 5 20 7 18 7
&26|24 13 23 12 24 11 25 12 25 13 24 14 23 14 21 13 19 11 14 3 12 1 10 0 7 0 4 1 3 3 3 5 4 7 5 8 7 9 12 11 14 12 16 14 17 16 17 18 16 20 14 21 12 20 11 18 11 15 12 9 13 6 15 3 17 1 19 0 21 0 22 2 22 3|7 0 5 1 4 3 4 5 5 7 6 8 12 11|11 15 12 10 13 7 15 4 17 2 19 1 21 1 22 2
'11|9 19 8 20 9 21 10 20 10 19 9 17 7 15
(15|16 25 12 22 9 19 7 16 5 12 4 7 4 3 5 -2 6 -5 7 -7|12 22 9 18 7 14 6 11 5 6 5 1 6 -4 7 -7
)15|10 25 11 23 12 20 13 15 13 11 12 6 10 2 8 -1 5 -4 1 -7|10 25 11 22 12 17 12 12 11 7 10 4 8 0 5 -4
*17|11 21 11 9|6 18 16 12|16 18 6 12
,11|4 0 3 1 4 2 5 1 5 0 4 -2 2 -4
-26|5 9 23 9
.10|6 2 5 1 6 0 7 1 6 2
/22|25 25 -1 -7
021|13 21 10 20 8 18 6 15 5 12 4 8 4 5 5 2 6 1 8 0 10 0 13 1 15 3 17 6 18 9 19 13 19 16 18 19 17 20 15 21 13 21|13 21 11 20 9 18 7 15 6 12 5 8 5 5 6 2 8 0|10 0 12 1 14 3 16 6 17 9 18 13 18 16 17 19 15 21
121|13 17 8 0|15 21 9 0|15 21 12 18 9 16 7 15|14 18 10 16 7 15
221|8 17 9 16 8 15 7 16 7 17 8 19 9 20 12 21 15 21 18 20 19 18 19 16 18 14 16 12 13 10 9 8 6 6 4 4 2 0|15 21 17 20 18 18 18 16 17 14 15 12 9 8|3 2 4 3 6 3 11 1 14 1 16 2 17 4|6 3 11 0 14 0 16 1 17 4
321|8 17 9 16 8 15 7 16 7 17 8 19 9 20 12 21 15 21 18 20 19 18 19 16 18 14 15 12 12 11|15 21 17 20 18 18 18 16 17 14 15 12|10 11 12 11 15 10 16 9 17 7 17 4 16 2 15 1 12 0 8 0 5 1 4 2 3 4 3 5 4 6 5 5 4 4|12 11 14 10 15 9 16 7 16 4 15 2 14 1 12 0
421|17 20 11 0|18 21 12 0|18 21 3 6 19 6
521|10 21 5 11|10 21 20 21|10 20 15 20 20 21|5 11 6 12 9 13 12 13 15 12 16 11 17 9 17 6 16 3 14 1 11 0 8 0 5 1 4 2 3 4 3 5 4 6 5 5 4 4|12 13 14 12 15 11 16 9 16 6 15 3 13 1 11 0
621|18 18 17 17 18 16 19 17 19 18 18 20 16 21 13 21 10 20 8 18 6 15 5 12 4 8 4 4 5 2 6 1 8 0 11 0 14 1 16 3 17 5 17 8 16 10 15 11 13 12 10 12 8 11 6 9 5 7|13 21 11 20 9 18 7 15 6 12 5 8 5 3 6 1|11 0 13 1 15 3 16 5 16 9 15 11
721|7 21 5 15|20 21 19 18 17 15 12 9 10 6 9 4 8 0|17 15 11 9 9 6 8 4 7 0|6 18 9 21 11 21 16 18|7 19 9 20 11 20 16 18 18 18 19 19 20 21
821|12 21 9 20 8 19 7 17 7 14 8 12 10 11 13 11 17 12 18 13 19 15 19 18 18 20 15 21 12 21|12 21 10 20 9 19 8 17 8 14 9 12 10 11|13 11 16 12 17 13 18 15 18 18 17 20 15 21|10 11 6 10 4 8 3 6 3 3 4 1 7 0 11 0 15 1 16 2 17 4 17 7 16 9 15 10 13 11|10 11 7 10 5 8 4 6 4 3 5 1 7 0|11 0 14 1 15 2 16 4 16 8 15 10
921|18 14 17 12 15 10 13 9 10 9 8 10 7 11 6 13 6 16 7 18 9 20 12 21 15 21 17 20 18 19 19 17 19 13 18 9 17 6 15 3 13 1 10 0 7 0 5 1 4 3 4 4 5 5 6 4 5 3|8 10 7 12 7 16 8 18 10 20 12 21|17 20 18 18 18 13 17 9 16 6 14 3 12 1 10 0
:11|7 14 6 13 7 12 8 13 7 14|4 2 3 1 4 0 5 1
;11|7 14 6 13 7 12 8 13 7 14|4 0 3 1 4 2 5 1 5 0 4 -2 2 -4
<24|21 18 5 9 21 0
>24|5 18 21 9 5 0
?21|8 17 9 16 8 15 7 16 7 17 8 19 9 20 12 21 16 21 19 20 20 18 20 16 19 14 18 13 12 11 10 10 10 8 11 7 13 7|16 21 18 20 19 18 19 16 18 14 17 13 15 12|9 2 8 1 9 0 10 1 9 2`
  .split('\n').map((row) => {
    const [width, ...strokes] = row.slice(1).split('|');
    return [row[0], { wide: Number(width), strokes: strokes.filter(Boolean).map((s) => s.match(/\S+ \S+/g)!.map((p) => p.split(' ').map(Number) as [number, number])) }];
  }));
