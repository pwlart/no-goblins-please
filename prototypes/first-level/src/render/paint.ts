/**
 * Small tools for the procedural pixel art (tiles and decoration): a seeded generator, a coordinate
 * hash, and painting with palette indices into square cells that are packed into an atlas and only
 * turned into colours at the end. Index 0 is always transparent.
 */

/** A seeded generator of floats in [0, 1) (mulberry32). Never the simulation's RNG. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A well-mixed unsigned 32-bit hash of a few integers. */
export function hashInts(...ns: number[]): number {
  let h = 0x811c9dc5;
  for (const n of ns) {
    h = Math.imul(h ^ (n | 0), 0x01000193);
    h ^= h >>> 15;
    h = Math.imul(h, 0x85ebca6b);
    h ^= h >>> 13;
  }
  h = Math.imul(h ^ (h >>> 16), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** An integer in [0, n) from a generator. */
export function pick(rand: () => number, n: number): number {
  return Math.floor(rand() * n);
}

/** A square cell of palette indices, `s` x `s`, row by row. */
export class Cell {
  readonly px: Uint8Array;

  constructor(readonly s: number) {
    this.px = new Uint8Array(s * s);
  }

  get(x: number, y: number): number {
    if (x < 0 || y < 0 || x >= this.s || y >= this.s) return 0;
    return this.px[y * this.s + x];
  }

  set(x: number, y: number, v: number): void {
    if (x < 0 || y < 0 || x >= this.s || y >= this.s) return;
    this.px[y * this.s + x] = v;
  }

  /** Fills the rectangle (clipped to the cell). */
  rect(x: number, y: number, w: number, h: number, v: number): void {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) this.set(xx, yy, v);
  }

  /** A one-pixel line (Bresenham). */
  line(x0: number, y0: number, x1: number, y1: number, v: number): void {
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.set(x0, y0, v);
      if (x0 === x1 && y0 === y1) return;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y0 += sy;
      }
    }
  }

  /**
   * A one-pixel `ink` outline on the transparent pixels of the cell next to painted ones (4
   * neighbours). Nothing is added beyond the cell's border: a shape that runs off the cell goes on in
   * the next cell without an outline there.
   */
  outline(ink: number): void {
    const s = this.s;
    const add: number[] = [];
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        if (this.px[y * s + x] !== 0) continue;
        if (this.get(x - 1, y) || this.get(x + 1, y) || this.get(x, y - 1) || this.get(x, y + 1)) add.push(y * s + x);
      }
    }
    for (const i of add) this.px[i] = ink;
  }

  /** Remaps every index through `lut` (index 0 stays transparent if `lut[0]` is 0). */
  remap(lut: ArrayLike<number>): Cell {
    const out = new Cell(this.s);
    for (let i = 0; i < this.px.length; i++) out.px[i] = lut[this.px[i]];
    return out;
  }
}

/** Cells packed in a grid, turned into RGBA at the end. */
export class Atlas {
  readonly idx: Uint8Array;
  readonly w: number;
  readonly h: number;

  constructor(
    readonly s: number,
    readonly columns: number,
    readonly rows: number,
  ) {
    this.w = s * columns;
    this.h = s * rows;
    this.idx = new Uint8Array(this.w * this.h);
  }

  put(cell: Cell, col: number, row: number): void {
    const s = this.s;
    for (let y = 0; y < s; y++) this.idx.set(cell.px.subarray(y * s, y * s + s), (row * s + y) * this.w + col * s);
  }

  /** The atlas in colours: `colours[i]` (0xRRGGBB) for index i, index 0 transparent. */
  toImageData(colours: readonly number[]): ImageData {
    const data = new Uint8ClampedArray(this.w * this.h * 4);
    for (let i = 0; i < this.idx.length; i++) {
      const v = this.idx[i];
      if (v === 0) continue;
      const c = colours[v];
      data[i * 4] = (c >> 16) & 0xff;
      data[i * 4 + 1] = (c >> 8) & 0xff;
      data[i * 4 + 2] = c & 0xff;
      data[i * 4 + 3] = 0xff;
    }
    return imageData(data, this.w, this.h);
  }
}

/** An `ImageData`, or a plain object of the same shape where there is none (Node). */
function imageData(data: Uint8ClampedArray<ArrayBuffer>, w: number, h: number): ImageData {
  if (typeof ImageData === 'function') return new ImageData(data, w, h);
  return { data, width: w, height: h, colorSpace: 'srgb' } as ImageData;
}
