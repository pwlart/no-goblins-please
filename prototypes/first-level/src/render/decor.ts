import type { Assets } from './assets';
import { cellOrigin } from './entity-draw';
import type { Renderer, Tex } from './gl';
import { LIGHT_SOURCES, type LightSource } from './light';
import { Atlas, Cell, hashInts, pick, seeded } from './paint';
import { frameRect } from './sprites';
import { columnZones, drawCell, overlayCell, tileHash, tileTexture } from './tiles';
import { T, type Level } from '../sim/level';

/**
 * Decoration: props from the level's render-only letters (`i` torch, `u` candles, `g` gravestone,
 * `n` chain) and procedural props from the tile hash (grass tufts on the graveyard floors, cracks in
 * the walls, puddles on the bridge deck). `decorFor` is pure data, with the light each prop gives for
 * the light pass; `drawDecor` draws it. Torches, candles and gravestones are frames of the `items`
 * sheet (code-drawn fallbacks without it); flames and chains are always code-drawn.
 */

export type DecorKind = 'torch' | 'candle' | 'grave' | 'chain' | 'grass' | 'crack' | 'puddle' | 'ivy' | 'banner';

export interface Decor {
  kind: DecorKind;
  /**
   * World px. A torch or candle: the centre of its flame, where its light sits. A gravestone, grass
   * or a puddle: the bottom centre, on the floor. A crack: the centre of its tile. A chain link: the
   * top centre of its tile. A banner: the bottom centre of its pole, on the floor. Ivy: the centre of
   * the edge it grows from (the top of the wall it covers, or the bottom of the one it hangs from).
   */
  x: number;
  y: number;
  /**
   * Which look: grave, grass, crack, puddle 0 to 3 from the tile hash; a chain link's bits are
   * 1 = the end of the chain, 2 = hung from the tile above; a torch's is the number of tiles of post
   * under it down to the floor (0 on a wall); ivy 0 to 3 grows over the top edge of a wall, 4 to 7 hangs
   * from its underside; a banner's is its cloth, 0 or 1.
   */
  variant: number;
  /** Mirrored: a torch whose wall is on its right. */
  flip: boolean;
  /** The light a torch or candle gives at full strength: its kind's in the light pass's `LIGHT_SOURCES`. */
  light?: LightSource;
}

const TILE = 16;
/** Pixel column of a torch's flame in its cell, unmirrored, and the row its flame stands on (x1 px). */
const TORCH_FLAME = { col: 10, base: 1 };
/** Rows from the flame's base up to its centre. */
const TORCH_FLAME_RISE = 4;
/** Wick pixels of the three candles in the `candles` frame (x1 px: column, row), the middle one first. */
const WICKS_X1: readonly [number, number][] = [
  [8, 3],
  [4, 6],
  [11, 8],
];
/** The same in the x2 frame, which the art places a little differently. */
const WICKS_X2: readonly [number, number][] = [
  [16, 6],
  [8, 11],
  [23, 15],
];
/** The longest post a free-standing torch gets, in tiles. */
const MAX_POST = 4;

/** Percent of tiles: walls with a crack, graveyard floors with grass, bridge deck tiles with a puddle. */
const CRACKS = 7;
const GRASS = 45;
const PUDDLES = 30;
/** Percent of wall tops with ivy over them, of undersides with ivy hanging from them, and of floor tiles with a banner on a pole. */
const IVY_TOP = 30;
const IVY_HUNG = 40;
const BANNERS = 9;
/** A banner's pole stands this many tiles tall, and no two stand closer than `BANNER_GAP` tiles in a row. */
const BANNER_TILES = 3;
const BANNER_GAP = 6;
/** The zones with crimson ivy and banners: the monastery, whose stone is otherwise one blue. */
const MONASTERY_ZONES = new Set(['gate', 'cloister', 'shrine']);

/**
 * The decoration of a level, deterministic: the props of its render-only letters, then the
 * procedural ones from the tile hash. Pure; the simulation never reads it.
 */
export function decorFor(level: Level): Decor[] {
  const { w, h, tiles } = level;
  const solid = (tx: number, ty: number): boolean => tx >= 0 && ty >= 0 && tx < w && ty < h && tiles[ty * w + tx] === T.Solid;
  const marked = new Set(level.decor.map((m) => `${m.kind}:${m.tx},${m.ty}`));
  /** Room for a banner's pole on the floor tile (`tx`, `ty`): free air above it and beside it, and no marked prop near. */
  const bannerFits = (tx: number, ty: number): boolean => {
    for (let k = 1; k <= BANNER_TILES; k++) if (ty - k < 0 || solid(tx, ty - k) || solid(tx - 1, ty - k) || solid(tx + 1, ty - k)) return false;
    return !level.decor.some((m) => Math.abs(m.tx - tx) <= 1 && m.ty >= ty - BANNER_TILES && m.ty <= ty);
  };
  const out: Decor[] = [];
  for (const m of level.decor) {
    const { tx, ty } = m;
    switch (m.kind) {
      case 'i': {
        // On the wall beside it (mirrored when that is on the right); under a ceiling on the back
        // wall; in the open on a post down to the floor.
        const flip = !solid(tx - 1, ty) && solid(tx + 1, ty);
        const ceiling = solid(tx, ty - 1) || solid(tx, ty - 2);
        let post = 0;
        if (!solid(tx - 1, ty) && !solid(tx + 1, ty) && !ceiling) {
          while (post < MAX_POST && ty + post + 1 < h && !solid(tx, ty + post + 1)) post++;
          if (!solid(tx, ty + post + 1)) post = 0;
        }
        const col = flip ? TILE - 1 - TORCH_FLAME.col : TORCH_FLAME.col;
        out.push({
          kind: 'torch',
          x: tx * TILE + col + 0.5,
          y: ty * TILE + TORCH_FLAME.base - TORCH_FLAME_RISE,
          variant: post,
          flip,
          light: { ...LIGHT_SOURCES.torch },
        });
        break;
      }
      case 'u': {
        const [col, row] = WICKS_X1[0];
        out.push({ kind: 'candle', x: tx * TILE + col + 0.5, y: ty * TILE + row - 1, variant: 0, flip: false, light: { ...LIGHT_SOURCES.candle } });
        break;
      }
      case 'g':
        out.push({ kind: 'grave', x: tx * TILE + TILE / 2, y: (ty + 1) * TILE, variant: tileHash(tx, ty, 21) % 2, flip: tileHash(tx, ty, 22) % 2 === 1 });
        break;
      case 'n': {
        const end = !marked.has(`n:${tx},${ty + 1}`) ? 1 : 0;
        const hung = solid(tx, ty - 1) ? 2 : 0;
        out.push({ kind: 'chain', x: tx * TILE + TILE / 2, y: ty * TILE, variant: end | hung, flip: false });
        break;
      }
    }
  }
  const zones = columnZones(level);
  const banners = new Map<number, number[]>();
  for (let ty = 0; ty < h; ty++) {
    for (let tx = 0; tx < w; tx++) {
      const monastery = MONASTERY_ZONES.has(zones[tx]);
      if (solid(tx, ty) && monastery) {
        if (!solid(tx, ty - 1) && tileHash(tx >> 1, ty, 31) % 100 < IVY_TOP) {
          out.push({ kind: 'ivy', x: tx * TILE + TILE / 2, y: ty * TILE, variant: tileHash(tx, ty, 32) % 4, flip: tileHash(tx, ty, 33) % 2 === 1 });
        } else if (ty + 1 < h && tiles[(ty + 1) * w + tx] === T.Empty && tileHash(tx >> 1, ty, 34) % 100 < IVY_HUNG) {
          out.push({ kind: 'ivy', x: tx * TILE + TILE / 2, y: (ty + 1) * TILE, variant: 4 + (tileHash(tx, ty, 35) % 4), flip: tileHash(tx, ty, 36) % 2 === 1 });
        }
      }
      if (solid(tx, ty)) {
        // Cracks below the tops, so they never cut through moss.
        if (solid(tx, ty - 1) && tileHash(tx, ty, 11) % 100 < CRACKS) {
          out.push({ kind: 'crack', x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2, variant: tileHash(tx, ty, 12) % 4, flip: false });
        }
        continue;
      }
      if (tiles[ty * w + tx] !== T.Empty || !solid(tx, ty + 1)) continue;
      const floor = { x: tx * TILE + TILE / 2, y: (ty + 1) * TILE, flip: false };
      if (monastery && tileHash(tx, ty, 37) % 100 < BANNERS && bannerFits(tx, ty)) {
        const row = banners.get(ty) ?? [];
        if (row.every((x) => Math.abs(x - tx) >= BANNER_GAP)) {
          row.push(tx);
          banners.set(ty, row);
          out.push({ kind: 'banner', ...floor, variant: tileHash(tx, ty, 38) % 2 });
        }
      }
      if (zones[tx] === 'gate' && tileHash(tx, ty, 13) % 100 < GRASS) {
        out.push({ kind: 'grass', ...floor, variant: tileHash(tx, ty, 14) % 4 });
      }
      if (zones[tx] === 'bridge' && tileHash(tx, ty, 15) % 100 < PUDDLES) {
        out.push({ kind: 'puddle', ...floor, variant: tileHash(tx, ty, 16) % 4 });
      }
    }
  }
  return out;
}

const DECOR_CACHE = new WeakMap<Level, Decor[]>();

/** `decorFor(level)`, worked out once per level. */
export function levelDecor(level: Level): readonly Decor[] {
  let d = DECOR_CACHE.get(level);
  if (!d) {
    d = decorFor(level);
    DECOR_CACHE.set(level, d);
  }
  return d;
}

// ---------------------------------------------------------------------------
// The code-drawn sheet: flames, chains, torch posts and the fallback props

// Palette indices.
const OUT = 1;
const FIRE = 2; // 5 shades, dark red to white-yellow
const IRON = 7; // 4 shades
const WOOD = 11; // 4 shades
const WAX = 15; // 3 shades
const GRAVE = 18; // 4 shades
const MOSS = 22;
const CRIMSON = 23; // 4 shades, dark to light
const STEM = 27;
const GOLD = 28;

const DECOR_COLOURS = [
  0,
  0x0d0c14,
  ...[0x7a1c0c, 0xc4421a, 0xf08a28, 0xffc850, 0xfff4c0],
  ...[0x16181f, 0x2b2f3a, 0x454b59, 0x6c7587],
  ...[0x34251b, 0x4b3526, 0x684a33, 0x8a6843],
  ...[0x9a8a6a, 0xc8b894, 0xe8dcc0],
  ...[0x2c3148, 0x454c68, 0x646c8c, 0x8a92b0],
  0x427a45,
  ...[0x5e0f26, 0x92183a, 0xc72a4a, 0xf0566f],
  0x3a1c1a,
  0xd8b46c,
];

const COLUMNS = 8;
/** Cells of the sheet: row 0 torch flames 0-3 and candle flames 4-6; row 1 chains 0-3, post 4, post foot 5; row 2 fallbacks; row 3 ivy over a wall top 0-3 and hanging 4-7; row 4 banner cloths 0-1, banner pole 2, pole foot 3. */
const TORCH_FLAMES = 4;
const CANDLE_FLAMES = 3;
const CELL_CANDLE_FLAME = 4;
const CELL_CHAIN = COLUMNS;
const CELL_POST = COLUMNS + 4;
const CELL_POST_FOOT = COLUMNS + 5;
const CELL_IVY = 3 * COLUMNS;
const CELL_BANNER = 4 * COLUMNS;
const CELL_BANNER_POLE = 4 * COLUMNS + 2;
const CELL_BANNER_FOOT = 4 * COLUMNS + 3;
const FALLBACK: Record<string, number> = {
  torch: 2 * COLUMNS,
  candles: 2 * COLUMNS + 1,
  'grave-1': 2 * COLUMNS + 2,
  'grave-2': 2 * COLUMNS + 3,
};

/**
 * A flame standing on the cell's bottom row, centred on pixel column 8 (x1; 16 at x2): `height`
 * and `width` in world px, swaying by frame. Hot white-yellow core, orange body, red tips.
 */
function paintFlame(d: number, frame: number, height: number, width: number): Cell {
  const s = TILE * d;
  const cell = new Cell(s);
  const H = height * d;
  const centre = 8 * d;
  const sway = [0, 0.8, 0, -0.8][frame % 4];
  for (let k = 0; k < H; k++) {
    const t = k / H;
    const half = (width / 2) * d * Math.pow(1 - t, 0.8) * (1 + 0.15 * Math.sin((frame + 1) * 1.7 + t * 6));
    const cx = centre + 0.5 + sway * d * t * t * 2;
    const y = s - 1 - k;
    for (let x = 0; x < s; x++) {
      const dist = Math.abs(x + 0.5 - cx) / Math.max(0.5, half);
      if (dist > 1) continue;
      let v = dist < 0.4 && t < 0.45 ? 4 : dist < 0.7 && t < 0.7 ? 3 : t < 0.85 ? 2 : 1;
      if (k === 0 && dist > 0.6) v = 1;
      cell.set(x, y, FIRE + v);
    }
  }
  // A spark above the tip in every other frame.
  if (frame % 2 === 1) cell.set(Math.round(centre + sway * d * 2), s - 1 - H - 2 * d, FIRE + 3);
  return cell;
}

/** A hanging chain: links face-on and edge-on in turn. Variant bits: 1 = end (a broken link), 2 = hung from a plate. */
function paintChain(d: number, variant: number): Cell {
  const s = TILE * d;
  const cell = new Cell(s);
  const end = (variant & 1) !== 0;
  const hung = (variant & 2) !== 0;
  const last = end ? 10 : 16;
  for (let wy = hung ? 2 : 0; wy < last; wy += 8) {
    // Face-on link: an oval ring, 4 x 5.
    const y0 = wy * d;
    for (let y = y0; y < y0 + 5 * d; y++) {
      for (let x = 6 * d; x < 10 * d; x++) {
        const ex = (x + 0.5 - 8 * d) / (2 * d);
        const ey = (y + 0.5 - (y0 + 2.5 * d)) / (2.5 * d);
        const r = ex * ex + ey * ey;
        if (r > 1 || r < 0.3) continue;
        cell.set(x, y, ex < -0.2 || ey < -0.5 ? IRON + 3 : ex > 0.3 ? IRON + 1 : IRON + 2);
      }
    }
    // Edge-on link below it.
    if (wy + 5 < last) {
      cell.rect(7 * d, (wy + 4) * d, d, 5 * d, IRON + 3);
      cell.rect(8 * d, (wy + 4) * d, d, 5 * d, IRON + 1);
    }
  }
  if (end) {
    // A broken, open link.
    cell.rect(7 * d, 10 * d, d, 3 * d, IRON + 3);
    cell.rect(8 * d, 12 * d, 2 * d, d, IRON + 2);
  }
  if (hung) {
    cell.rect(5 * d, 0, 6 * d, 2 * d, IRON + 2);
    cell.rect(5 * d, 0, 6 * d, d, IRON + 3);
  }
  cell.outline(OUT);
  return cell;
}

/** An iron post under a free-standing torch, under its handle (columns 9 and 10); `foot` adds a base plate. */
function paintPost(d: number, foot: boolean): Cell {
  const s = TILE * d;
  const cell = new Cell(s);
  cell.rect(9 * d, 0, d, s, IRON + 3);
  cell.rect(10 * d, 0, d, s, IRON + 1);
  if (foot) {
    cell.rect(6 * d, 13 * d, 8 * d, 3 * d, IRON + 1);
    cell.rect(6 * d, 13 * d, 8 * d, d, IRON + 2);
  }
  cell.outline(OUT);
  return cell;
}

/**
 * Crimson ivy, for a wall's edge. Variants 0 to 3 grow over the top edge of a wall (the cell's row 3 is the
 * edge): a bump above it, a mass of leaves over its face and a few strands; variants 4 to 7 hang from the
 * cell's top row, a mass and longer strands. Mostly crimson in four shades, with dark stems and a few green leaves.
 */
function paintIvy(d: number, variant: number): Cell {
  const s = TILE * d;
  const cell = new Cell(s);
  const hung = variant >= 4;
  const rand = seeded(hashInts(0x1b7e, variant));
  const px = (x: number, y: number, v: number): void => cell.rect(x * d, y * d, d, d, v);
  const leaf = (): number => {
    const roll = rand();
    return roll < 0.1 ? MOSS : roll < 0.2 ? STEM : CRIMSON + (roll < 0.45 ? 1 : roll < 0.8 ? 2 : roll < 0.92 ? 0 : 3);
  };
  const edge = hung ? 0 : 3;
  // How far the mass reaches from the edge, column by column: a random walk, so it forms clumps.
  let depth = 3 + pick(rand, 3);
  for (let x = 0; x < 16; x++) {
    depth = Math.max(1, Math.min(hung ? 6 : 7, depth + pick(rand, 3) - 1));
    for (let y = edge; y < edge + depth; y++) px(x, y, leaf());
    // Above the edge of a wall: a bump of leaves.
    if (!hung) for (let y = edge - 1; y >= edge - 1 - pick(rand, 3) && y >= 0; y--) px(x, y, leaf());
  }
  // Strands that hang below the mass, with a leaf pair at the tip.
  const strands = 2 + pick(rand, 3);
  for (let k = 0; k < strands; k++) {
    let x = 1 + pick(rand, 14);
    const len = 3 + pick(rand, hung ? 6 : 4);
    let y = edge + depth;
    for (let i = 0; i < len && y < 16; i++, y++) {
      if (rand() < 0.3) x = Math.max(0, Math.min(15, x + pick(rand, 3) - 1));
      px(x, y, i % 2 === 0 ? STEM : leaf());
    }
    if (y < 16) {
      px(x, y, CRIMSON + 2);
      px(Math.min(15, x + 1), y, CRIMSON + 1);
    }
  }
  return cell;
}

/** A standing banner: its cloth, hung from a crossbar (the cell's top), with a pale cross; `variant` 0 ends in a V, 1 in two tails. */
function paintBannerCloth(d: number, variant: number): Cell {
  const s = TILE * d;
  const cell = new Cell(s);
  const px = (x: number, y: number, w: number, h: number, v: number): void => cell.rect(x * d, y * d, w * d, h * d, v);
  // The pole behind the cloth, up to the finial.
  px(7, 0, 2, 16, IRON + 2);
  px(7, 0, 1, 16, IRON + 3);
  px(6, 0, 4, 1, GOLD);
  // The crossbar and its ends.
  px(2, 2, 12, 1, IRON + 3);
  px(1, 1, 1, 3, IRON + 2);
  px(14, 1, 1, 3, IRON + 2);
  // The cloth: lit left, dark right, a frayed lower edge.
  for (let x = 3; x < 13; x++) {
    // Variant 0: a point in the middle; variant 1: a notch in the middle and ragged tails either side.
    const bottom = variant === 0 ? Math.round(16 - Math.abs(x - 7.5)) : x === 7 || x === 8 ? 9 : 14 - ((x * 7) % 3);
    for (let y = 3; y < bottom; y++) px(x, y, 1, 1, x < 5 ? CRIMSON + 2 : x > 10 ? CRIMSON : CRIMSON + 1);
    px(x, 3, 1, 1, CRIMSON + 3);
  }
  // A pale cross.
  px(7, 5, 2, 6, GOLD);
  px(5, 7, 6, 2, GOLD);
  return cell;
}

/** The pole of a banner under its cloth; `foot` adds a base plate. */
function paintBannerPole(d: number, foot: boolean): Cell {
  const s = TILE * d;
  const cell = new Cell(s);
  cell.rect(7 * d, 0, 2 * d, s, IRON + 2);
  cell.rect(7 * d, 0, d, s, IRON + 3);
  if (foot) {
    cell.rect(5 * d, 13 * d, 6 * d, 3 * d, IRON + 1);
    cell.rect(5 * d, 13 * d, 6 * d, d, IRON + 2);
  }
  return cell;
}

/** Fallback props in the layout of the `items` frames (same wick and torch head positions). */
function paintFallback(d: number, name: string): Cell {
  const s = TILE * d;
  const c = new Cell(s);
  const r = (x: number, y: number, w: number, h: number, v: number): void => c.rect(x * d, y * d, w * d, h * d, v);
  if (name === 'torch') {
    r(3, 7, 2, 6, IRON + 2); // wall plate
    r(5, 9, 4, 1, IRON + 1); // arm
    r(9, 6, 2, 8, WOOD + 1); // handle
    r(9, 6, 1, 8, WOOD + 2);
    r(8, 1, 4, 5, WOOD); // wrapped head
    r(8, 1, 4, 1, WOOD + 1);
  } else if (name === 'candles') {
    r(1, 13, 14, 2, GRAVE + 1);
    r(1, 13, 14, 1, GRAVE + 2);
    for (const [x, top, w] of [
      [3, 7, 3],
      [7, 4, 3],
      [10, 9, 3],
    ]) {
      r(x, top, w, 13 - top, WAX + 1);
      r(x, top, 1, 13 - top, WAX + 2);
      r(x + w - 1, top, 1, 13 - top, WAX);
    }
    for (const [x, y] of WICKS_X1) r(x, y, 1, 1, OUT);
  } else if (name === 'grave-1') {
    r(3, 5, 10, 11, GRAVE + 2);
    r(4, 3, 8, 2, GRAVE + 2);
    r(3, 5, 1, 11, GRAVE + 3);
    r(12, 5, 1, 11, GRAVE + 1);
    r(7, 6, 2, 6, GRAVE);
    r(5, 8, 6, 2, GRAVE);
    r(2, 15, 12, 1, MOSS);
  } else {
    r(7, 2, 3, 12, GRAVE + 2);
    r(4, 5, 9, 3, GRAVE + 2);
    r(7, 2, 1, 12, GRAVE + 3);
    r(5, 13, 7, 3, GRAVE + 1);
    r(4, 15, 9, 1, MOSS);
  }
  c.outline(OUT);
  return c;
}

/** The code-drawn decoration sheet for a density (cells of 16 world px). */
export function buildDecorSheet(density: 1 | 2): ImageData {
  const atlas = new Atlas(TILE * density, COLUMNS, 5);
  for (let f = 0; f < TORCH_FLAMES; f++) atlas.put(paintFlame(density, f, 9 + [0, 1, -1, 1][f], 5), f, 0);
  for (let f = 0; f < CANDLE_FLAMES; f++) atlas.put(paintFlame(density, f, 4 + [0, 1, 0][f], 2.4), CELL_CANDLE_FLAME + f, 0);
  for (let v = 0; v < 4; v++) atlas.put(paintChain(density, v), v, 1);
  atlas.put(paintPost(density, false), 4, 1);
  atlas.put(paintPost(density, true), 5, 1);
  for (let v = 0; v < 8; v++) atlas.put(paintIvy(density, v), v, 3);
  for (let v = 0; v < 2; v++) atlas.put(paintBannerCloth(density, v), v, 4);
  atlas.put(paintBannerPole(density, false), 2, 4);
  atlas.put(paintBannerPole(density, true), 3, 4);
  for (const [name, cell] of Object.entries(FALLBACK)) atlas.put(paintFallback(density, name), cell % COLUMNS, Math.floor(cell / COLUMNS));
  return atlas.toImageData(DECOR_COLOURS);
}

const SHEETS = new WeakMap<Renderer, Tex>();

/** The decoration sheet's texture for this renderer, painted on first use (or by `uploadDecorSheet` at load). */
function decorTexture(r: Renderer): Tex {
  let tex = SHEETS.get(r);
  if (!tex) {
    tex = r.createTexture(buildDecorSheet(r.density));
    SHEETS.set(r, tex);
  }
  return tex;
}

/** Paints and uploads the decoration sheet now (at load). */
export function uploadDecorSheet(r: Renderer): void {
  decorTexture(r);
}

// ---------------------------------------------------------------------------
// Drawing

/** Draws cell `cell` of the decoration sheet with its top left at world px (wx, wy); `fromRow` leaves out its upper rows. */
function drawSheetCell(r: Renderer, cell: number, wx: number, wy: number, camX: number, camY: number, flip = false, fromRow = 0): void {
  const d = r.density;
  const s = TILE * d;
  const sx = (cell % COLUMNS) * s;
  const sy = Math.floor(cell / COLUMNS) * s + fromRow * d;
  r.sprite(decorTexture(r), sx, sy, s, s - fromRow * d, Math.round(wx * d) - camX, Math.round((wy + fromRow) * d) - camY, flip);
}

/**
 * Draws an `items` frame standing on world px (ax, ay) (bottom centre); without the sheet, the
 * code-drawn fallback in the same place. Returns whether the sheet's own art at this density was used.
 */
function drawItem(r: Renderer, assets: Assets, name: string, ax: number, ay: number, flip: boolean, camX: number, camY: number): boolean {
  const sheet = assets.sheets.items;
  const meta = sheet?.meta;
  const def = meta?.animations[name];
  if (sheet?.tex && meta && def) {
    const scale = sheet.scale ?? 1;
    const { x, y } = cellOrigin(meta.anchor, meta.cell, ax, ay, flip ? -1 : 1, r.density, scale);
    const { sx, sy } = frameRect(meta, def.frames[0]);
    r.sprite(sheet.tex, sx, sy, meta.cell[0], meta.cell[1], x - camX, y - camY, flip, 0xffffffff, false, scale);
    return scale === 1;
  }
  drawSheetCell(r, FALLBACK[name], ax - TILE / 2, ay - TILE, camX, camY, flip);
  return false;
}

/** Flame frame at `tick`, out of step for each place. */
function flameFrame(tick: number, x: number, y: number, frames: number, ticksPerFrame: number): number {
  const phase = hashInts(Math.floor(x), Math.floor(y), 0xf1a3e) % (frames * ticksPerFrame);
  return Math.floor((tick + phase) / ticksPerFrame) % frames;
}

/**
 * A flame cell placed so its centre column stands on layer pixel `col` and its bottom row on layer
 * pixel `row` of the prop's tile at world px (tileX, tileY). Returns the cell's top left in world px.
 */
function flameAt(d: number, tileX: number, tileY: number, col: number, row: number): { x: number; y: number } {
  const s = TILE * d;
  return { x: tileX + (col - 8 * d) / d, y: tileY + (row - (s - 1)) / d };
}

/**
 * Draws the decoration into the pixel layer, after the tiles and before the bodies: the overlays on
 * the tiles first (cracks, grass, puddles), then chains, posts, gravestones, candles and torches, and
 * the flames last. `camX`, `camY` are whole layer pixels; `tick` animates the flames.
 */
export function drawDecor(r: Renderer, level: Level, assets: Assets, decor: readonly Decor[], camX: number, camY: number, tick: number): void {
  const d = r.density;
  const zones = columnZones(level);
  // World px of the view, with a margin for props that reach beyond their tile.
  const left = camX / d - 2 * TILE;
  const right = (camX + r.grid.w) / d + 2 * TILE;
  const top = camY / d - 2 * TILE;
  const bottom = (camY + r.grid.h) / d + (MAX_POST + 1) * TILE;
  const visible = decor.filter((o) => o.x >= left && o.x <= right && o.y >= top && o.y <= bottom);
  const layer = (wx: number, wy: number): [number, number] => [Math.round(wx * d) - camX, Math.round(wy * d) - camY];

  for (const o of visible) {
    if (o.kind === 'ivy') {
      // Over the top of a wall, from three rows above its edge; hanging, from the edge down.
      drawSheetCell(r, CELL_IVY + o.variant, o.x - TILE / 2, o.variant >= 4 ? o.y - 1 : o.y - 3, camX, camY, o.flip);
      continue;
    }
    if (o.kind !== 'crack' && o.kind !== 'grass' && o.kind !== 'puddle') continue;
    const tex = tileTexture(r, zones[Math.min(zones.length - 1, Math.max(0, Math.floor(o.x / TILE)))]);
    // Cracks centred on their tile; puddles from the floor line down; grass roots on the floor's top row.
    const [x, y] =
      o.kind === 'crack' ? layer(o.x - TILE / 2, o.y - TILE / 2) : o.kind === 'puddle' ? layer(o.x - TILE / 2, o.y) : layer(o.x - TILE / 2, o.y - TILE + 1);
    drawCell(r, tex, overlayCell(o.kind, o.variant), x, o.kind === 'grass' ? y - (d - 1) : y);
  }

  for (const o of visible) if (o.kind === 'chain') drawSheetCell(r, CELL_CHAIN + (o.variant & 3), o.x - TILE / 2, o.y, camX, camY);
  // Banners stand behind the bodies: the pole from the floor up, the cloth on top.
  for (const o of visible) {
    if (o.kind !== 'banner') continue;
    for (let k = 1; k < BANNER_TILES; k++) drawSheetCell(r, k === 1 ? CELL_BANNER_FOOT : CELL_BANNER_POLE, o.x - TILE / 2, o.y - k * TILE, camX, camY);
    drawSheetCell(r, CELL_BANNER + o.variant, o.x - TILE / 2, o.y - BANNER_TILES * TILE, camX, camY);
  }

  const flames: { cell: number; x: number; y: number }[] = [];
  for (const o of visible) {
    if (o.kind === 'grave') {
      drawItem(r, assets, o.variant === 0 ? 'grave-1' : 'grave-2', o.x, o.y, o.flip, camX, camY);
    } else if (o.kind === 'candle') {
      const [wickCol, wickRow] = WICKS_X1[0];
      const tileX = Math.round(o.x - 0.5 - wickCol);
      const tileY = o.y + 1 - wickRow;
      const own = drawItem(r, assets, 'candles', tileX + TILE / 2, tileY + TILE, false, camX, camY);
      const wicks = own && d === 2 ? WICKS_X2 : WICKS_X1.map(([c, w]) => [c * d, w * d] as const);
      wicks.forEach(([c, w], i) => {
        const f = flameFrame(tick, o.x + i * 5, o.y, CANDLE_FLAMES, 9);
        flames.push({ cell: CELL_CANDLE_FLAME + f, ...flameAt(d, tileX, tileY, c, w) });
      });
    } else if (o.kind === 'torch') {
      const col = o.flip ? TILE - 1 - TORCH_FLAME.col : TORCH_FLAME.col;
      const tileX = Math.round(o.x - 0.5 - col);
      const tileY = o.y + TORCH_FLAME_RISE - TORCH_FLAME.base;
      for (let k = 0; k <= o.variant && o.variant > 0; k++) {
        // The post: its lower part behind the torch, then down to the floor.
        drawSheetCell(r, k === o.variant ? CELL_POST_FOOT : CELL_POST, tileX, tileY + k * TILE, camX, camY, o.flip, k === 0 ? 10 : 0);
      }
      drawItem(r, assets, 'torch', tileX + TILE / 2, tileY + TILE, o.flip, camX, camY);
      // The flame on the torch head; mirrored, the head's middle moves to the mirrored column.
      const s = TILE * d;
      const head = TORCH_FLAME.col * d;
      flames.push({
        cell: flameFrame(tick, o.x, o.y, TORCH_FLAMES, 6),
        ...flameAt(d, tileX, tileY, o.flip ? s - 1 - head : head, TORCH_FLAME.base * d),
      });
    }
  }
  for (const f of flames) drawSheetCell(r, f.cell, f.x, f.y, camX, camY);
}
