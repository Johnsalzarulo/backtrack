// Lyrics in ordinary letters, snapped to the same pixels as everything else on the TV.
// Without that they're smooth and thin, and look like they're from another show.
type Pen = CanvasRenderingContext2D;

export const FACES = {
  italic: { font: (size: number) => `italic 400 ${size}px 'IBM Plex Serif', Georgia, serif`, leading: 1.08 },
  sans: { font: (size: number) => `400 ${size}px 'IBM Plex Sans', system-ui, sans-serif`, leading: 1.12 },
  serif: { font: (size: number) => `600 ${size}px 'IBM Plex Serif', Georgia, serif`, leading: 1.12 },
};
export type Face = keyof typeof FACES;
// Canvas text doesn't wait for its font, so ask for them early.
export const loadFaces = () => Promise.all(Object.values(FACES).map(({ font }) => document.fonts.load(font(20))));

type Measure = (text: string) => number;

// Breaks a line into rows no wider than `most`. A word that's too long gets its own.
function rowsIn(words: string[], most: number, measure: Measure): string[] {
  const rows: string[] = [];
  let row = '';
  for (const word of words) {
    const longer = row ? `${row} ${word}` : word;
    if (row && measure(longer) > most) { rows.push(row); row = word; } else row = longer;
  }
  return [...rows, row];
}

// The biggest size that fits, with each line in rows of similar length instead of a
// short one at the end. `measure` gives the width of some text at size 1.
export function layOut(text: string, w: number, h: number, leading: number, most: number, measure: Measure, least = 8): { size: number; rows: string[] } {
  const lines = text.split('\n').map((l) => l.split(/\s+/).filter(Boolean));
  const longest = Math.max(...lines.flat().map(measure));
  let size = Math.floor(most);
  while (size > least && (longest * size > w || lines.flatMap((l) => rowsIn(l, w / size, measure)).length * leading * size > h)) size--;
  const rows = lines.flatMap((line) => {
    let best = rowsIn(line, w / size, measure);
    let [low, high] = [Math.max(...line.map(measure)), w / size];
    for (let i = 0; i < 12; i++) {
      const mid = (low + high) / 2;
      const tighter = rowsIn(line, mid, measure);
      if (tighter.length <= best.length) { high = mid; best = tighter; } else low = mid;
    }
    return best;
  });
  return { size, rows };
}

const drawn = new Map<string, HTMLCanvasElement>();

// Fills a box on a screen of chunky pixels, in the pen's color.
export function drawBig(pen: Pen, text: string, face: Face, x: number, y: number, w: number, h: number, { center = false, most = 88, boxed = false } = {}) {
  const { font, leading } = FACES[face];
  const key = [text, face, w, h, center, most, boxed, pen.fillStyle, document.fonts.check(font(20))].join('|');
  let c = drawn.get(key);
  if (!c) {
    if (drawn.size > 60) drawn.clear();
    c = document.createElement('canvas');
    // A little bigger than the box, for tails and overhangs.
    c.width = w + 16; c.height = h + 16;
    const own = c.getContext('2d', { willReadFrequently: true })!;
    own.font = font(100);
    const { size, rows } = layOut(text, w, h, leading, most, (s) => own.measureText(s).width / 100);
    own.font = font(size);
    own.textAlign = center ? 'center' : 'left';
    const step = Math.round(size * leading);
    const top = 8 + (h - rows.length * step) / 2 + step * 0.5 + size * 0.3;
    rows.forEach((row, r) => own.fillText(row, center ? 8 + w / 2 : 8, Math.round(top + r * step)));
    const picture = own.getImageData(0, 0, c.width, c.height);
    for (let i = 3; i < picture.data.length; i += 4) picture.data[i] = picture.data[i] > 127 ? 255 : 0;
    own.putImageData(picture, 0, 0);
    own.globalCompositeOperation = 'source-in'; own.fillStyle = pen.fillStyle; own.fillRect(0, 0, c.width, c.height);
    if (boxed) {
      const wide = Math.max(...rows.map((row) => own.measureText(row).width));
      own.globalCompositeOperation = 'destination-over'; own.fillStyle = '#000';
      const [from, to] = [top - size * 0.78, top + (rows.length - 1) * step + size * 0.26].map(Math.round);
      own.fillRect(center ? Math.round(8 + (w - wide) / 2) - 6 : 2, from - 5, Math.ceil(wide) + 12, to - from + 10);
    }
    drawn.set(key, c);
  }
  pen.drawImage(c, x - 8, y - 8);
}
