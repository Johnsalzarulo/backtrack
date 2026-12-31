// The end of a part drips off the screen and uncovers what comes next, like the old
// screen in Doom.
import { random } from './words.ts';

const COLUMNS = 144;
const TICS = 48; // a second. Quick, because it covers the first words of the next part
export const LONGEST = 1.5; // seconds until everything is off the bottom

// How long each column waits, in tics. Neighbors are never more than one apart.
const waits = Array.from({ length: COLUMNS }, () => 0);
waits.forEach((_, i) => { waits[i] = i ? Math.max(0, Math.min(15, waits[i - 1] + Math.floor(random(i, 77) * 3) - 1)) : 7; });
const soonest = Math.min(...waits);

// How far a column has slid after some seconds, as a share of the screen's height. It
// starts slowly, and then falls at a steady speed.
export function slid(column: number, seconds: number) {
  const tics = Math.max(0, seconds * TICS - (waits[column] - soonest));
  return Math.min(1, (tics < 8 ? tics * tics / 4 : 16 + (tics - 8) * 4) / 200);
}

interface Last { part: object | null; position: number; left: number; melts: boolean; at: number }

export class Melt {
  private held = document.createElement('canvas');
  private began = -Infinity;
  private last: Last = { part: null, position: 0, left: 0, melts: false, at: -Infinity };

  // Called before anything is drawn, while the canvas still has the last picture. `part` is
  // null when no song is playing, and `left` is how many seconds of the part remain.
  watch(canvas: HTMLCanvasElement, now: number, part: object | null, position = 0, left = 0, melts = false) {
    const { last } = this;
    const ended = part ? part !== last.part || position < last.position - 0.5 : last.part && last.left < 0.25;
    if (last.melts && ended && now - last.at < 0.5) {
      this.held.width = canvas.width; this.held.height = canvas.height;
      this.held.getContext('2d')!.drawImage(canvas, 0, 0);
      this.began = now;
    }
    this.last = { part, position, left, melts, at: now };
  }

  // `px` is the size of one chunky pixel.
  draw(pen: CanvasRenderingContext2D, now: number, w: number, h: number, px: number) {
    const seconds = now - this.began;
    if (seconds > LONGEST || this.held.width !== w || this.held.height !== h) return;
    for (let i = 0; i < COLUMNS; i++) {
      const [x, end] = [Math.round((i * w) / COLUMNS), Math.round(((i + 1) * w) / COLUMNS)];
      const y = Math.round(Math.round((slid(i, seconds) * h) / px) * px);
      if (y < h) pen.drawImage(this.held, x, 0, end - x, h - y, x, y, end - x, h - y);
    }
  }
}
