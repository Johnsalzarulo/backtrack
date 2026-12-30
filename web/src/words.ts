// Lyric styles drawn in the same chunky pixels as the scenes, with their own font.
import { drawBig, layOut } from './bigType.ts';
import type { Moment, Track } from './engine.ts';
import { drawHello } from './hello.ts';

type Pen = CanvasRenderingContext2D;

// All of them go on top of the scene or image. `strip` words sit along the bottom, and
// the scene leaves that many pixels for them. `boxed` ones bring their own background,
// and the rest get a dark edge around each letter.
export const WORDS: Record<string, { name: string; strip?: number; boxed?: boolean }> = {
  none: { name: 'None' }, 'lyrics-line': { name: '8-bit lowercase' }, italic: { name: 'Italic' }, 'lyrics-block': { name: 'Big, whole part' },
  subtitle: { name: 'Subtitle', strip: 74, boxed: true }, shout: { name: '8BIT SHOUT', boxed: true }, dialogue: { name: 'Dialogue box', strip: 94, boxed: true }, sign: { name: 'Bar sign', strip: 72, boxed: true },
  terminal: { name: 'Terminal' }, departures: { name: 'Departures board', boxed: true }, cipher: { name: 'Cipher' }, hello: { name: 'Hello' },
};

export const INSET = 15; // old TVs cut off the edges

// The same number every time for the same input, from 0 to 1.
export function random(index: number, seed: number) {
  let n = Math.imul(index + seed * 101 + 1, 2654435761);
  n = Math.imul(n ^ (n >>> 16), 2246822507);
  return ((n ^ (n >>> 13)) >>> 0) / 2 ** 32;
}

// Each letter is 5 wide and 7 tall: two hex digits a row, from the top.
const FONT = Object.fromEntries(`A0E11111F111111 B1E11111E11111E C0E11101010110E D1E11111111111E E1F10101E10101F F1F10101E101010 G0E11101711110F
H1111111F111111 I0E04040404040E J0702020202120C K11121418141211 L1010101010101F M111B1515111111 N11191513111111 O0E11111111110E P1E11111E101010
Q0E11111115120D R1E11111E141211 S0F10100E01011E T1F040404040404 U1111111111110E V11111111110A04 W11111115151B11 X11110A040A1111 Y11110A04040404
Z1F01020408101F 00E13151519110E 1040C040404040E 20E11010204081F 31F02040201110E 402060A121F0202 51F101E0101110E 60608101E11110E 71F010204080808
80E11110E11110E 90E11110F01020C ,00000000040408 .00000000000606 '04040800000000 "0A0A0000000000 ?0E110102040004 !04040404040004 -0000000E000000
>08040201020408 /01010204081010 :00060600060600 ;00060600060204 (02040808080402 )08040202020408 &0C12140815120D #0A0A1F0A1F0A0A *00150E1F0E1500 $040F140E051E04 %18190204081303`
  .split(/\s/).map((s) => [s[0], s.slice(1).match(/../g)!.map((row) => parseInt(row, 16))]));

// Small letters have two more rows, for tails. Only the 8-bit lowercase style has them.
export const SMALL = Object.fromEntries(`a00000E010F110F b1010161911111E c00000E1110110E d01010D1311110F e00000E111F100E f0609081C080808 g00000F1111110F010E h10101619111111 i04000C0404040E
j02000602020202120C k10101214181412 l0C04040404040E m00001A15151515 n00001619111111 o00000E1111110E p00001E1111111E1010 q00000F1111110F0101 r00001619101010 s00000F100E011E
t08081C08080906 u0000111111130D v00001111110A04 w0000111115150A x0000110A040A11 y0000111111110F010E z00001F0204081F`
  .split(/\s/).map((s) => [s[0], s.slice(1).match(/../g)!.map((row) => parseInt(row, 16))]));
// Each letter without the empty columns beside it, so narrow ones sit close together.
const trimmed = (c: string) => {
  const rows = SMALL[c] ?? FONT[c] ?? [];
  const used = [0, 1, 2, 3, 4].filter((i) => rows.some((row) => (row >> (4 - i)) & 1));
  return { rows, from: used[0] ?? 0, wide: used.length ? used.at(-1)! - used[0] + 1 : 2 }; // a space is 2
};
const spanOf = (text: string) => [...text].reduce((n, c) => n + trimmed(c).wide + 1, -1);

// Without accents or typographer's marks. The fonts have nothing else.
export const typed = (text: string) => text.normalize('NFD').replace(/[‘’`]/g, "'").replace(/[“”]/g, '"').replace(/…/g, '...').replace(/[–—]/g, '-').replace(/ß/g, 'ss')
  .replace(/\S/gu, (c) => (FONT[c.toUpperCase()] ? c : '')).replace(/\s+/g, ' ').trim();
export const plain = (text: string) => typed(text).toUpperCase(); // the pixel font only has capitals

function letter(pen: Pen, c: string, x: number, y: number, k: number, dot = k) {
  FONT[c]?.forEach((row, j) => { for (let i = 0; i < 5; i++) if ((row >> (4 - i)) & 1) pen.fillRect(x + i * k, y + j * k, dot, dot); });
}
export const write = (pen: Pen, text: string, x: number, y: number, k: number) => { for (let i = 0; i < text.length; i++) letter(pen, text[i], x + i * 6 * k, y, k); };

export function wrap(words: string[], columns: number): string[][] {
  const rows: string[][] = [[]];
  let used = 0;
  for (const word of words) {
    if (used && used + 1 + word.length > columns) { rows.push([]); used = 0; }
    rows.at(-1)!.push(word);
    used += (used ? 1 : 0) + word.length;
  }
  return rows;
}

// Rows of similar length, not one short one at the end.
export function balance(words: string[], columns: number): string[][] {
  const { length } = wrap(words, columns);
  while (columns > longest(words) && wrap(words, columns - 1).length === length) columns--;
  return wrap(words, columns);
}

const columnsIn = (w: number, k: number) => Math.max(1, Math.floor((w + k) / (6 * k)));
const longest = (words: string[]) => Math.max(1, ...words.map((s) => s.length));
// The biggest whole number of pixels per dot that fits.
function dotSize(words: string[], w: number, h: number, most: number) {
  for (let k = most; k > 1; k--) if (longest(words) <= columnsIn(w, k) && wrap(words, columnsIn(w, k)).length * 9 * k - 2 * k <= h) return k;
  return 1;
}

// Nobody marks when each word is sung, so spread them over their line by length, on
// half beats. A long line's words come early, because late words look like a mistake.
export function wordTimes(words: string[], beats: number): number[] {
  const total = words.reduce((n, s) => n + s.length + 2, 0);
  const span = Math.min(beats * 0.8, words.length);
  let before = 0;
  return words.map((s) => { const at = Math.floor((before / total) * span * 2) / 2; before += s.length + 2; return at; });
}

export interface Line { typed: string; text: string; words: string[]; times: number[]; start: number; beats: number } // start, times, and beats are in beats. typed keeps small letters
const known = new WeakMap<object, Line[]>();
export function linesIn({ section }: Moment, beat: number): Line[] {
  if (!known.has(section)) {
    const beats = (section.end - section.start) / beat;
    known.set(section, section.lines.map((raw, i) => {
      const start = i ? section.lineEnds[i - 1] * beats : 0;
      const text = plain(raw);
      const words = text.split(' ');
      const long = section.lineEnds[i] * beats - start;
      return { typed: typed(raw), text, words, start, beats: long, times: wordTimes(words, long) };
    }));
  }
  return known.get(section)!;
}

// Draws one of the pixel styles on a screen of w by h chunky pixels. The big ones go
// as close to its edges as `inset`. `over` means there's something behind it to leave showing.
export function drawWords(pen: Pen, style: string, track: Track, m: Moment, position: number, w: number, h: number, inset = INSET, over = false) {
  const ink = pen.fillStyle;
  const erase = (x: number, y: number, wide: number, tall: number) => { pen.fillStyle = '#000'; pen.fillRect(x, y, wide, tall); pen.fillStyle = ink; };
  const frame = (x: number, y: number, wide: number, tall: number, k: number) => {
    pen.fillRect(x, y, wide, k); pen.fillRect(x, y + tall - k, wide, k); pen.fillRect(x, y, k, tall); pen.fillRect(x + wide - k, y, k, tall);
  };
  const lines = linesIn(m, track.beat);
  const line = lines[m.line];
  const now = (position - m.section.start) / track.beat; // beats
  const into = now - line.start;
  const word = Math.max(0, line.times.findLastIndex((t) => t <= into + 1e-4));
  const inner = w - INSET * 2;

  // Rows of words from the top left, up to the one being sung. Returns where the cursor goes.
  const type = (rows: string[][], first: number, x: number, y: number, k: number, gap: number) => {
    let i = first;
    let cursor = [x, y];
    rows.forEach((row, r) => {
      let at = x;
      for (const s of row) {
        if (i <= word) {
          const shown = Math.min(s.length, 1 + Math.floor((into - line.times[i]) * track.beat * 28));
          write(pen, s.slice(0, shown), at, y + r * gap, k);
          cursor = [at + shown * 6 * k, y + r * gap];
        }
        at += (s.length + 1) * 6 * k;
        i++;
      }
    });
    return cursor;
  };
  // Small text never shrinks. A line too long for its space turns the page instead.
  const page = (rows: string[][], most: number) => {
    let sung = 0;
    for (let seen = rows[0].length; seen <= word; seen += rows[sung].length) sung++;
    const top = Math.floor(sung / most) * most;
    return { rows: rows.slice(top, top + most), first: rows.slice(0, top).flat().length };
  };

  if (style === 'hello') drawHello(pen, line, into, w, h);
  if (style === 'italic') drawBig(pen, m.section.lines[m.line], 'italic', inset, inset, w - inset * 2, h - inset * 2);
  if (style === 'lyrics-block') drawBig(pen, m.section.lines.join('\n'), 'serif', inset, inset, w - inset * 2, h - inset * 2);

  if (style === 'lyrics-line') {
    const { size: k, rows } = layOut(line.typed, w - inset * 2, h - inset * 2, 10, 9, spanOf, 2);
    const top = Math.round((h - (rows.length * 10 - 2) * k) / 2);
    rows.forEach((row, r) => {
      let x = inset;
      for (const c of row) {
        const { rows: dots, from, wide } = trimmed(c);
        dots.forEach((dot, j) => { for (let i = 0; i < wide; i++) if ((dot >> (4 - from - i)) & 1) pen.fillRect(x + i * k, top + (r * 10 + j) * k, k, k); });
        x += (wide + 1) * k;
      }
    });
  }

  // The subtitle, as big as it goes.
  if (style === 'shout') {
    const k = Math.max(2, dotSize(line.words, w - inset * 2, h - inset * 2, 9));
    const rows = balance(line.words, columnsIn(w - inset * 2, k));
    const top = Math.round((h - (rows.length * 9 - 2) * k) / 2);
    rows.forEach((row, r) => {
      const text = row.join(' ');
      const wide = (text.length * 6 - 1) * k;
      const [x, y] = [Math.round((w - wide) / 2), top + r * 9 * k];
      erase(x - 2 * k, y - 2 * k, wide + 4 * k, 11 * k);
      write(pen, text, x, y, k);
    });
  }

  if (style === 'subtitle') {
    const { rows } = page(wrap(line.words, columnsIn(inner, 2)), 3);
    rows.forEach((row, r) => {
      const text = row.join(' ');
      const wide = text.length * 12 - 2;
      const [x, y] = [Math.round((w - wide) / 2), h - INSET - 16 - (rows.length - 1 - r) * 20];
      erase(x - 5, y - 4, wide + 10, 22);
      write(pen, text, x, y, 2);
    });
  }

  if (style === 'dialogue') {
    const tall = WORDS.dialogue.strip! - INSET;
    const y = h - INSET - tall;
    erase(INSET - 2, y - 2, inner + 4, tall + 4);
    frame(INSET, y, inner, tall, 2);
    frame(INSET + 4, y + 4, inner - 8, tall - 8, 1);
    const name = plain(m.section.name.replace(/\s*\d+\w?$/, ''));
    erase(INSET + 12, y - 3, name.length * 6 + 9, 11);
    write(pen, name, INSET + 17, y - 1, 1);
    const { rows, first } = page(wrap(line.words, columnsIn(inner - 26, 2)), 3);
    type(rows, first, INSET + 13, y + 14, 2, 19);
    if (into >= line.times.at(-1)! + 0.5 && now % 1 < 0.5) [[0, 8], [2, 4], [3, 2]].forEach(([dx, wide], i) => pen.fillRect(w - INSET - 18 + dx, h - INSET - 13 + i * 2, wide, 2));
  }

  // Slides so the word being sung is in the middle.
  if (style === 'sign') {
    const y = h - WORDS.sign.strip!;
    erase(0, y, w, 50);
    pen.fillRect(0, y, w, 2); pen.fillRect(0, y + 48, w, 2);
    const stops: { at: number; x: number; s: string }[] = [];
    let end = 0;
    for (const l of lines) {
      l.words.forEach((s, i) => { stops.push({ at: l.start + l.times[i], x: end, s }); end += (s.length + 1) * 24; });
      end += 72;
    }
    const i = Math.max(0, stops.findLastIndex((s) => s.at <= now + 1e-4));
    const [from, to] = [stops[i], stops[i + 1] ?? { at: (m.section.end - m.section.start) / track.beat, x: end }];
    const through = to.at > from.at ? Math.min(1, (now - from.at) / (to.at - from.at)) : 0;
    const shift = Math.round((from.x + (to.x - from.x) * through) / 4) * 4 - Math.round(w * 0.42);
    for (const { x, s } of stops) if (x - shift < w && x - shift + s.length * 24 > 0) for (let c = 0; c < s.length; c++) letter(pen, s[c], x - shift + c * 24, y + 11, 4, 3);
  }

  if (style === 'terminal') {
    const before = lines[m.line - 1];
    if (before) wrap(['>', ...before.words], columnsIn(inner, 2)).slice(0, 2).forEach((row, r) => write(pen, row.join(' '), INSET, INSET + r * 18, 2));
    const top = INSET + 46;
    const room = h - INSET - top;
    const wide = inner - 12; // leaves some space for the cursor
    const k = dotSize(line.words, wide, room, 7);
    const rows = wrap(line.words, columnsIn(wide, k));
    const [x, y] = type(rows, 0, INSET, top + Math.round((room - (rows.length * 9 - 2) * k) / 2), k, 9 * k);
    if (now % 1 < 0.6 || word < line.words.length - 1) pen.fillRect(x, y, Math.min(4 * k, w - INSET - x + 6), 7 * k);
  }

  // A still field of faint letters that keep changing. Words scramble, lock in bold, and sink back.
  // Over a scene, only the places where words go.
  if (style === 'cipher') {
    const field = (k: number) => ({ k, cw: 6 * k, ch: 8 * k, columns: Math.floor(inner / (6 * k)), most: Math.floor((h - INSET * 2) / (8 * k)) });
    const { k, cw, ch, columns } = [3, 2].map(field).find((f) => lines.every((l) => longest(l.words) <= f.columns && wrap(l.words, f.columns).length <= f.most)) ?? field(1);
    const [across, down] = [Math.ceil(w / cw), Math.ceil(h / ch)];
    const [left, top] = [Math.floor((w - across * cw + k) / 2), Math.floor((h - down * ch + k) / 2)];
    const seconds = now * track.beat;
    const cells = new Map<number, { c: string; age: number }>();
    const rows = wrap(line.words, columns);
    let i = 0;
    rows.forEach((row, r) => {
      let x = Math.floor((across - row.join(' ').length) / 2);
      for (const s of row) {
        [...s].forEach((c, n) => cells.set((Math.floor((down - rows.length) / 2) + r) * across + x + n, { c, age: (into - line.times[i]) * track.beat - n * 0.03 }));
        x += s.length + 1;
        i++;
      }
    });
    const remaining = (line.beats - into) * track.beat; // seconds until the next line
    const sink = Math.min(1, (line.beats * track.beat) / 3);
    const sung = (n: number) => { const cell = cells.get(n); return cell && cell.age >= 0 && remaining >= (0.12 + random(n, m.line) * 0.35) * sink ? cell : undefined; };
    const any = (n: number, speed: number) => String.fromCharCode(65 + Math.floor(random(n, Math.floor(seconds * speed + random(n, 2) * 9)) * 26));
    for (let r = 0; r < down; r++) for (let c = 0; c < across; c++) {
      const n = r * across + c;
      const [x, y] = [left + c * cw, top + r * ch];
      const cell = sung(n);
      if (cell) { if (cell.age < 0.3 && /\w/.test(cell.c)) letter(pen, any(n, 20), x, y, k, Math.max(1, k - 1)); else letter(pen, cell.c, x, y, k); continue; }
      if (!cells.has(n) && ((c && sung(n - 1)) || (c < across - 1 && sung(n + 1)))) continue; // space around words
      if (over ? cells.has(n) : Math.sin(c * 0.55 + seconds * 0.5) + Math.sin(r * 0.8 - seconds * 0.37 + c * 0.2) > -0.75) letter(pen, any(n, 1.2 + random(n, 5) * 2.2), x, y, k, 1);
    }
  }

  if (style === 'departures') {
    // One tile size for the whole part, so the board stays put while its letters turn.
    const board = (k: number) => ({ k, tw: 6 * k + 1, th: 10 * k + 2, columns: Math.floor(inner / (6 * k + 1)), rows: Math.floor((h - INSET * 2) / (10 * k + 2)) });
    const { k, tw, th, columns, rows } = [3, 2].map(board).find((b) => lines.every((l) => longest(l.words) <= b.columns && wrap(l.words, b.columns).length <= b.rows)) ?? board(1);
    const lay = (l?: Line) => {
      const cells = Array<string>(columns * rows).fill(' ');
      const text = l ? wrap(l.words, columns) : [];
      const top = Math.max(0, Math.floor((rows - text.length) / 2));
      text.forEach((row, r) => [...row.join(' ')].forEach((c, i) => { if (i < columns && top + r < rows) cells[(top + r) * columns + i] = c; }));
      return cells;
    };
    const [is, was] = [lay(line), lay(lines[m.line - 1])];
    const age = into * track.beat; // seconds
    const [left, top] = [Math.round((w - columns * tw) / 2), Math.round((h - rows * th) / 2)];
    // Over a scene, the board is only as tall as the part needs.
    const most = Math.max(...lines.map((l) => wrap(l.words, columns).length));
    const [first, last] = over ? [Math.max(0, Math.floor((rows - most) / 2)), Math.min(rows, Math.floor((rows - most) / 2) + most)] : [0, rows];
    if (over) erase(left - 4, top + first * th - 4, columns * tw + 7, (last - first) * th + 6);
    is.forEach((c, i) => {
      if (i < first * columns || i >= last * columns) return;
      const starts = (i % columns) * 0.018 + Math.floor(i / columns) * 0.05;
      const turning = c !== was[i] && age >= starts && age < starts + 0.18 + random(i, m.line) * 0.22;
      const shown = age < starts ? was[i] : turning ? String.fromCharCode(65 + Math.floor(random(i, Math.floor(age * 24) + m.line * 50) * 26)) : c;
      const [x, y] = [left + (i % columns) * tw, top + Math.floor(i / columns) * th];
      if (shown === ' ') { pen.fillRect(x + (tw >> 1) - 1, y + (th >> 1), 2, 1); return; }
      pen.fillRect(x, y, tw - 1, th - 2);
      pen.fillStyle = '#000';
      letter(pen, shown, x + (k >> 1), y + Math.round(1.5 * k), k);
      pen.fillRect(x, y + (th >> 1) - 1, tw - 1, 1);
      pen.fillStyle = ink;
    });
  }
}
