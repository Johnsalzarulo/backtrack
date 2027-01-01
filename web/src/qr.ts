// Makes a QR code for a short link: always 29 by 29 squares (version 3, level L), up to 53 characters.
const SIZE = 29;
const DATA = 55;
const CHECK = 15;

// Arithmetic for the error correction, on bytes.
const times = (a: number, b: number) => { let out = 0; for (; b; b >>= 1) { if (b & 1) out ^= a; a = (a << 1) ^ (a & 128 ? 0x11d : 0); } return out; };
function checksum(data: number[]) {
  let divisor = [1];
  for (let i = 0, root = 1; i < CHECK; i++, root = times(root, 2)) {
    const next = [...divisor, 0];
    divisor.forEach((v, j) => { next[j + 1] ^= times(v, root); });
    divisor = next;
  }
  const rest = [...data, ...Array<number>(CHECK).fill(0)];
  for (let i = 0; i < data.length; i++) { const first = rest[i]; divisor.forEach((v, j) => { rest[i + j] ^= times(v, first); }); }
  return rest.slice(data.length);
}

export function qr(text: string): boolean[][] {
  const bytes = [...new TextEncoder().encode(text)];
  if (bytes.length > DATA - 2) throw new Error('Too long for this code');
  const bits = ['0100', bytes.length.toString(2).padStart(8, '0'), ...bytes.map((b) => b.toString(2).padStart(8, '0')), '0000'].join('');
  const data = bits.match(/.{8}/g)!.map((b) => parseInt(b, 2));
  for (let i = 0; data.length < DATA; i++) data.push(i % 2 ? 0x11 : 0xec);
  const stream = [...data, ...checksum(data)].map((b) => b.toString(2).padStart(8, '0')).join('');

  const grid: (boolean | null)[][] = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
  const put = (x: number, y: number, on: boolean) => { if (x >= 0 && y >= 0 && x < SIZE && y < SIZE) grid[y][x] = on; };
  const square = (cx: number, cy: number, far: number, light: number) => {
    for (let y = -far; y <= far; y++) for (let x = -far; x <= far; x++) { const d = Math.max(Math.abs(x), Math.abs(y)); put(cx + x, cy + y, d !== light && d !== 4); }
  };
  for (let i = 0; i < SIZE; i++) { put(i, 6, i % 2 === 0); put(6, i, i % 2 === 0); }
  square(3, 3, 4, 2); square(SIZE - 4, 3, 4, 2); square(3, SIZE - 4, 4, 2); // corners
  square(22, 22, 2, 1);
  // Which level and mask this is, twice
  const format = [...'111011111000100'].map((b) => b === '1');
  const first = [[0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8], [7, 8], [8, 8], [8, 7], [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0]];
  format.forEach((on, i) => {
    put(first[i][0], first[i][1], on);
    if (i < 7) put(8, SIZE - 1 - i, on); else put(SIZE - 15 + i, 8, on);
  });
  put(8, SIZE - 8, true);

  // The data zigzags up and down in columns two wide, from the right
  let n = 0;
  for (let right = SIZE - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right--;
    for (let i = 0; i < SIZE; i++) for (const x of [right, right - 1]) {
      const y = up ? SIZE - 1 - i : i;
      if (grid[y][x] === null) grid[y][x] = (stream[n++] === '1') !== ((x + y) % 2 === 0);
    }
  }
  return grid as boolean[][];
}
