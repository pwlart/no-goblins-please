import type { Assets } from './assets';
import { cellOrigin } from './entity-draw';
import type { Renderer, Tex } from './gl';
import { createImpatience, mirrorFrame, type HeroSnap, type ImpatienceMemory } from './hero-anim';
import { createLightsOut, isOut, LIGHT_SOURCES, type LightsOut, type LightSource } from './light';
import { Atlas, Cell, hashInts, pick, seeded } from './paint';
import { animFrame, frameRect } from './sprites';
import { columnZones, drawCell, overlayCell, tileHash, tileTexture } from './tiles';
import { T, type Level } from '../sim/level';
import type { World } from '../sim/world';

/**
 * Decoration: props from the level's render-only letters (`i` torch, `u` candles, `g` gravestone,
 * `n` chain) and procedural props from the tile hash (grass tufts on the graveyard floors, cracks in
 * the walls, puddles on the bridge deck), plus the statue (`m`), the picture window (`q`) and the fireflies
 * (`z`), drawn as code rectangles. The false wall (`w`) is drawn as a wall tile by `tiles.ts`. `decorFor` is pure data, with the light each prop gives for
 * the light pass; `drawDecor` draws it. Torches, candles and gravestones are frames of the `items`
 * sheet (code-drawn fallbacks without it); flames and chains are always code-drawn.
 */

export type DecorKind = 'torch' | 'candle' | 'grave' | 'chain' | 'grass' | 'crack' | 'puddle' | 'ivy' | 'banner' | 'statue' | 'window' | 'fireflies'
  // The nods (drawn by their own tasks; until then they are placed and not drawn).
  | 'owl' | 'slugs' | 'drainpipe' | 'ajarDoor' | 'crumblingStatue' | 'runes' | 'mirror' | 'goldBars' | 'boulder' | 'pulley';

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

/** The kind of each nod letter. */
export const NOD_KINDS: Readonly<Record<string, DecorKind>> = {
  a: 'owl',
  J: 'slugs',
  d: 'drainpipe',
  e: 'ajarDoor',
  I: 'crumblingStatue',
  U: 'runes',
  y: 'mirror',
  Q: 'goldBars',
  O: 'boulder',
  V: 'pulley',
};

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
      case 'm':
        out.push({ kind: 'statue', x: tx * TILE + TILE / 2, y: (ty + 1) * TILE, variant: 0, flip: false });
        break;
      case 'q':
        out.push({ kind: 'window', x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2, variant: 0, flip: false });
        break;
      case 'z':
        out.push({ kind: 'fireflies', x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2, variant: 0, flip: false });
        break;
      case 'a':
      case 'J':
      case 'd':
      case 'e':
      case 'I':
      case 'U':
      case 'y':
      case 'Q':
      case 'O':
      case 'V':
        // Bottom centre of the tile, on the floor; the variant and look come with each nod's drawing.
        out.push({ kind: NOD_KINDS[m.kind], x: tx * TILE + TILE / 2, y: (ty + 1) * TILE, variant: 0, flip: false });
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

// ---------------------------------------------------------------------------
// The statue, the picture window and the fireflies (code-drawn rectangles, no sheet)

/** How far the hero's back can turn the statue (world px). */
const STATUE_RANGE = 128;
/** The statue turns this many times, the last time to point at the cracked wall. */
const STATUE_TURNS = 3;
/** The way a statue looks at rest. */
const STATUE_HOME = 1;

export interface StatueLook {
  facing: 1 | -1;
  /** The arm is out, towards the cracked wall; it stays so. */
  pointing: boolean;
  /** How often it has turned to the hero. */
  turns: number;
}

interface StatueState extends StatueLook {
  /** It is turned to the hero now, and counts nothing more until the hero faces it. */
  watching: boolean;
}

/** What each statue of a game has done so far, kept by the renderer (never the simulation); keyed by the statue's place. */
export type StatueMemory = Map<string, StatueState>;

export function createStatueMemory(): StatueMemory {
  return new Map();
}

const statueKey = (o: Decor): string => `${o.x},${o.y}`;

/** How the statue looks now. */
export function statueLook(mem: StatueMemory, o: Decor): StatueLook {
  const m = mem.get(statueKey(o));
  return m ? { facing: m.facing, pointing: m.pointing, turns: m.turns } : { facing: STATUE_HOME, pointing: false, turns: 0 };
}

/** The side of `o` the nearest cracked wall lies on (the statue's home side when the level has none). */
function crackDirection(level: Level, o: Decor): 1 | -1 {
  let best = Infinity;
  let dir: 1 | -1 = STATUE_HOME;
  for (const g of level.props) {
    if (g.kind !== 'cracked') continue;
    const dx = (g.tx + g.w / 2) * TILE - o.x;
    if (Math.abs(dx) < best) {
      best = Math.abs(dx);
      dir = dx < 0 ? -1 : 1;
    }
  }
  return dir;
}

/**
 * Turns the statues of `decor`. A statue within reach turns to look at the hero whenever the hero's back
 * is towards it (he faces away from it), and back again when he faces it; the third time it points at the
 * cracked wall and stays so. Reads only the hero's centre `x` (world px) and facing; the counter lives in `mem`.
 */
export function updateStatues(mem: StatueMemory, decor: readonly Decor[], level: Level, hero: { x: number; facing: 1 | -1 }): void {
  for (const o of decor) {
    if (o.kind !== 'statue') continue;
    const key = statueKey(o);
    let m = mem.get(key);
    if (!m) mem.set(key, (m = { facing: STATUE_HOME, pointing: false, turns: 0, watching: false }));
    if (m.pointing || Math.abs(hero.x - o.x) > STATUE_RANGE || hero.x === o.x) continue;
    const toward = o.x > hero.x ? 1 : -1;
    const back = hero.facing !== toward;
    if (back && !m.watching) {
      m.watching = true;
      m.turns++;
      m.pointing = m.turns >= STATUE_TURNS;
      m.facing = m.pointing ? crackDirection(level, o) : (-toward as 1 | -1);
    } else if (!back && m.watching) {
      m.watching = false;
      m.facing = STATUE_HOME;
    }
  }
}

/** World px the light of a torch or candle reaches a window from, by kind. */
const WINDOW_LIGHT: Partial<Record<DecorKind, number>> = { torch: LIGHT_SOURCES.torch.radius, candle: LIGHT_SOURCES.candle.radius };

/** True when a torch or candle of `decor` lights the window `o`: its picture shows only then. */
export function windowLit(o: Decor, decor: readonly Decor[]): boolean {
  return decor.some((d) => {
    const reach = WINDOW_LIGHT[d.kind];
    return reach !== undefined && Math.hypot(d.x - o.x, d.y - o.y) <= reach;
  });
}

const FLIES = 4;
/** The most a firefly strays from its tile's centre, world px. */
const FLY_REACH_X = 28;
const FLY_REACH_Y = 20;

/** A triangle wave of `period` ticks, -1 to 1. */
function tri(t: number, period: number): number {
  const u = (((t % period) + period) % period) / period;
  return u < 0.5 ? 4 * u - 1 : 3 - 4 * u;
}

/** Where the fireflies of `o` are at `tick` (world px) and which of them glow now. Pure and deterministic: no random numbers. */
export function fireflyPositions(o: Decor, tick: number): { x: number; y: number; glow: boolean }[] {
  const out: { x: number; y: number; glow: boolean }[] = [];
  for (let i = 0; i < FLIES; i++) {
    const h = hashInts(Math.floor(o.x), Math.floor(o.y), 0xf11e + i);
    const px = (h & 0xff) * 3;
    const py = ((h >>> 8) & 0xff) * 3;
    const pg = (h >>> 16) & 0xff;
    out.push({
      x: Math.round(o.x + tri(tick + px, 170 + i * 41) * FLY_REACH_X),
      y: Math.round(o.y - 4 + tri(tick + py, 120 + i * 29) * FLY_REACH_Y),
      glow: (tick + pg) % 96 < 60,
    });
  }
  return out;
}

const STONE_LIGHT = 0xa8aebcff;
const STONE_MID = 0x7e8496ff;
const STONE_DARK = 0x555b6cff;
const STONE_EDGE = 0x2e3240ff;
const GLASS = 0x141a2aff;
const GLASS_BAR = 0x2a3248ff;
const SKY_HIGH = 0x3a5a9aff;
const SKY_LOW = 0x9aaad8ff;
const HILL = 0x2a4a2eff;
const MOON_COLOUR = 0xf4e8b0ff;
const FIREFLY = 0xd8f060ff;

/** Fills a rectangle given in world px into the layer. */
function worldRect(r: Renderer, camX: number, camY: number, wx: number, wy: number, ww: number, wh: number, rgba: number): void {
  const d = r.density;
  r.rect(Math.round(wx * d) - camX, Math.round(wy * d) - camY, Math.round(ww * d), Math.round(wh * d), rgba);
}

/** The statue: a robed figure on a plinth, 12 x 28 px, looking one way, one arm out when it points. */
function drawStatue(r: Renderer, camX: number, camY: number, o: Decor, look: StatueLook): void {
  const left = o.x - 6;
  const top = o.y - 28;
  const f = (x: number, y: number, w: number, h: number, c: number): void => worldRect(r, camX, camY, left + x, top + y, w, h, c);
  f(0, 24, 12, 4, STONE_DARK);
  f(1, 22, 10, 2, STONE_MID);
  f(2, 9, 8, 13, STONE_MID);
  f(2, 9, 3, 13, STONE_LIGHT);
  f(4, 1, 4, 6, STONE_LIGHT);
  f(3, 7, 6, 2, STONE_DARK);
  // The face: an eye and a nose on the side it looks to.
  f(look.facing === 1 ? 6 : 4, 3, 1, 1, STONE_EDGE);
  f(look.facing === 1 ? 8 : 3, 4, 1, 2, STONE_MID);
  if (look.pointing) {
    // The arm reaches out at shoulder height, with a finger.
    f(look.facing === 1 ? 10 : -8, 11, 10, 2, STONE_LIGHT);
    f(look.facing === 1 ? 20 : -10, 11, 2, 1, STONE_LIGHT);
  } else {
    f(4, 13, 4, 2, STONE_DARK);
  }
  f(2, 21, 8, 1, STONE_EDGE);
}

/** The picture window: a stone frame round dark glass; in torchlight the glass shows a painted night landscape. */
function drawWindow(r: Renderer, camX: number, camY: number, o: Decor, lit: boolean): void {
  const left = o.x - 7;
  const top = o.y - 9;
  const f = (x: number, y: number, w: number, h: number, c: number): void => worldRect(r, camX, camY, left + x, top + y, w, h, c);
  f(0, 0, 14, 18, STONE_MID);
  f(0, 0, 14, 1, STONE_LIGHT);
  f(2, 2, 10, 14, GLASS);
  if (lit) {
    f(2, 2, 10, 5, SKY_HIGH);
    f(2, 7, 10, 4, SKY_LOW);
    f(8, 3, 2, 2, MOON_COLOUR);
    f(2, 11, 10, 5, HILL);
    f(5, 10, 4, 1, HILL);
  }
  f(6, 2, 2, 14, GLASS_BAR);
  f(2, 8, 10, 1, GLASS_BAR);
  f(0, 17, 14, 1, STONE_DARK);
}

// The gate nods: the owl on a gravestone, the slugs in the grass and the drainpipe that drops a coin

/** The owl turns its head when the hero is more than this many px to one side. */
const OWL_DEAD_ZONE = 8;
/** Slugs pull back when the hero is within this many px, and take this many ticks to come out again. */
const SLUG_SHY_RANGE = 32;
const SLUG_RETURN_TICKS = 60;
/** The drainpipe lets a coin fall once per slot, at a hashed moment of it; a coin shows for `COIN_TICKS`. */
const COIN_SLOT = 900;
const COIN_TICKS = 40;
/** Ticks the coin falls, then bounces; px of the spout above the floor and its reach to the right of the pipe's middle. */
const COIN_FALL = 14;
const COIN_BOUNCE = 12;
const SPOUT_HEIGHT = 22;
const SPOUT_REACH = 8;
const COIN_BOUNCE_HEIGHT = 5;

/** Which way the owl looks: -1 left, 1 right, 0 straight ahead. */
export function owlHeadTurn(owl: { x: number; y: number }, heroX: number): -1 | 0 | 1 {
  const dx = heroX - owl.x;
  return dx < -OWL_DEAD_ZONE ? -1 : dx > OWL_DEAD_ZONE ? 1 : 0;
}

/** A slug patch's render memory: where it lies (world px, on the floor) and the tick the hero was last near it (-Infinity: never). */
export interface SlugMemory {
  x: number;
  y: number;
  lastNear: number;
}

export function createSlugMemory(x: number, y: number): SlugMemory {
  return { x, y, lastNear: -Infinity };
}

/**
 * How far the slugs have pulled back, 0 (out) to 1 (all in): 1 while the hero is within 32 px, then easing
 * back out over 60 ticks. Remembers the last tick he was near in `slug`; reads only the hero's position.
 */
export function slugRetreat(slug: SlugMemory, heroX: number, heroY: number, tick: number): number {
  if (Math.hypot(heroX - slug.x, heroY - slug.y) <= SLUG_SHY_RANGE) slug.lastNear = tick;
  return Math.min(1, Math.max(0, 1 - (tick - slug.lastNear) / SLUG_RETURN_TICKS));
}

/** A coin on its way down from a drainpipe's spout; `age` is the tick of its 40. */
export interface DrainCoin {
  x: number;
  y: number;
  age: number;
}

/**
 * The coin the drainpipe at (bottom centre) `pipe` is dropping at `tick`, or null. One coin per 900 ticks, at a moment
 * the pipe's place and the slot choose (never across a slot's end): it falls, bounces once and rolls a little. It is
 * decoration only: no body, no pickup, nothing in the world.
 */
export function drainCoinAt(pipe: { x: number; y: number }, tick: number): DrainCoin | null {
  const slot = Math.floor(tick / COIN_SLOT);
  const start = slot * COIN_SLOT + 20 + (hashInts(Math.floor(pipe.x), Math.floor(pipe.y), 0xc01 + slot) >>> 0) % (COIN_SLOT - COIN_TICKS - 40);
  const age = tick - start;
  if (age < 0 || age >= COIN_TICKS) return null;
  const top = pipe.y - SPOUT_HEIGHT;
  const floor = pipe.y - 3;
  const x = pipe.x + SPOUT_REACH;
  if (age < COIN_FALL) return { x, y: top + ((floor - top) * age * age) / (COIN_FALL * COIN_FALL), age };
  const b = age - COIN_FALL;
  if (b < COIN_BOUNCE) {
    const u = b / COIN_BOUNCE;
    return { x: x + Math.round(u * 3), y: floor - Math.round(4 * COIN_BOUNCE_HEIGHT * u * (1 - u)), age };
  }
  return { x: x + 3 + Math.round((b - COIN_BOUNCE) / 4), y: floor, age };
}

/** A door's bucket: the tick its latest splash began (-Infinity: none yet), whether the hero has been away since, and how many splashes there were. */
export interface BucketMemory {
  start: number;
  armed: boolean;
  count: number;
}

export function createBucketMemory(): BucketMemory {
  return { start: -Infinity, armed: true, count: 0 };
}

/** What the nods remember between frames, kept by the renderer (never the simulation). */
export interface NodState {
  hero: { x: number; y: number };
  /** The slug patches by place. */
  slugs: Map<string, SlugMemory>;
  /** The door buckets by place. */
  buckets: Map<string, BucketMemory>;
  /** The crumbling statues by place: the tick their spawner raised a Hollow. */
  crumbles: Map<string, number>;
  /** The torches and candles a knife put out. */
  lightsOut: LightsOut;
  /** The hero's last ticks, for the mirror. */
  trail: HeroSnap[];
  /** His waiting, for the impatient swing. */
  impatience: ImpatienceMemory;
}

export function createNodState(): NodState {
  return { hero: { x: 0, y: 0 }, slugs: new Map(), buckets: new Map(), crumbles: new Map(), lightsOut: createLightsOut(), trail: [], impatience: createImpatience() };
}

const NODS = new WeakMap<World, NodState>();

/** The nods' render memory of `world` (the lab and the light pass read the same one). */
export function nodStateOf(world: World): NodState {
  let n = NODS.get(world);
  if (!n) NODS.set(world, (n = createNodState()));
  return n;
}

// The cloister and crypt nods: the bucket over the door, the crumbling statue, runes, the mirror, gold behind bars and the wobbling rocks

/** The bucket falls when the hero's centre is within this many px of the door's centre (the door tile and a little more, so it falls before he covers it), and is set again when he is `BUCKET_REARM` away. */
const BUCKET_TRIGGER = 14;
const BUCKET_REARM = 64;
/** A splash runs this many ticks; the bucket needs `BUCKET_FALL` of them to reach the floor. */
export const BUCKET_SPLASH_TICKS = 60;
const BUCKET_FALL = 10;
/** The statue crumbles for this many ticks after its spawner raises a Hollow; a spawner within this many px (both ways) counts as its own. */
export const CRUMBLE_TICKS = 30;
const CRUMBLE_REACH = TILE;
/** Runes glow fully within `RUNE_NEAR` px of the hero and not at all from `RUNE_FAR`. */
const RUNE_NEAR = 16;
const RUNE_FAR = 56;
/** A rock sways while the hero is within this many px (at his feet), up to two px, with a period of this many ticks. */
const ROCK_RANGE = 48;
const ROCK_PERIOD = 28;

/**
 * Starts a splash when the hero's centre `heroX` (world px) walks into the door's tile, once per approach: the
 * bucket is set again only after he has been `BUCKET_REARM` px or more away. Returns the splash's age in ticks
 * while one runs, else -1. No damage: it is a drawing, the world never hears of it.
 */
export function bucketSplash(door: { x: number; y: number }, heroX: number, tick: number, mem: BucketMemory): number {
  const dx = Math.abs(heroX - door.x);
  if (dx >= BUCKET_REARM) mem.armed = true;
  if (mem.armed && dx <= BUCKET_TRIGGER) {
    mem.armed = false;
    mem.start = tick;
    mem.count++;
  }
  return splashAge(mem, tick);
}

/** The age of the running splash at `tick`, or -1. */
export function splashAge(mem: BucketMemory, tick: number): number {
  const age = tick - mem.start;
  return age >= 0 && age < BUCKET_SPLASH_TICKS ? age : -1;
}

/** Notes that a Hollow rose at (x, y) (world px, its feet): each crumbling statue of `decor` within a tile of it starts to crumble at `tick`. */
export function noteSpawn(nods: NodState, decor: readonly Decor[], x: number, y: number, tick: number): void {
  for (const o of decor) {
    if (o.kind !== 'crumblingStatue' || Math.abs(o.x - x) > CRUMBLE_REACH || Math.abs(o.y - y) > CRUMBLE_REACH) continue;
    const key = statueKey(o);
    if (!nods.crumbles.has(key)) nods.crumbles.set(key, tick);
  }
}

export interface Crumble {
  stage: 'whole' | 'crumbling' | 'rubble';
  /** Ticks into the crumbling (0 outside it). */
  age: number;
}

/** How the crumbling statue `o` looks at `tick`. */
export function statueCrumble(nods: NodState, o: Decor, tick: number): Crumble {
  const at = nods.crumbles.get(statueKey(o));
  if (at === undefined || tick < at) return { stage: 'whole', age: 0 };
  const age = tick - at;
  return age < CRUMBLE_TICKS ? { stage: 'crumbling', age } : { stage: 'rubble', age: 0 };
}

/** How much the runes at `rune` glow for a hero at `heroX`: 1 near, 0 far, in between linearly. */
export function runeGlow(rune: { x: number; y: number }, heroX: number): number {
  const dx = Math.abs(heroX - rune.x);
  return dx <= RUNE_NEAR ? 1 : dx >= RUNE_FAR ? 0 : (RUNE_FAR - dx) / (RUNE_FAR - RUNE_NEAR);
}

/** The sway of the rock at `rock` (bottom centre) in whole px, -2 to 2: 0 while the hero's feet at (`heroX`, `heroY`) are 48 px or more away. */
export function rockWobble(rock: { x: number; y: number }, heroX: number, heroY: number, tick: number): number {
  const d = Math.hypot(heroX - rock.x, heroY - rock.y);
  if (d >= ROCK_RANGE) return 0;
  const amp = d < ROCK_RANGE / 2 ? 2 : 1;
  return Math.round(tri(tick + (hashInts(Math.floor(rock.x), 0x70c) & 31), ROCK_PERIOD) * amp);
}

const OWL_BODY = 0x8a6a46ff;
const OWL_LIGHT = 0xc8a878ff;
const OWL_DARK = 0x4a3826ff;
const OWL_EYE = 0xf4d848ff;
const OWL_PUPIL = 0x14100aff;
const SLUG_BODY = 0x10101aff;
const SLUG_BACK = 0x3a3a54ff;
const SLUG_EYE = 0xe0e8a0ff;
const PIPE_BODY = 0x4a7a5aff;
const PIPE_LIGHT = 0x7ab08aff;
const PIPE_DARK = 0x2a4a38ff;
const COIN_GOLD = 0xf0c838ff;
const COIN_SHINE = 0xfff0a0ff;
const COIN_EDGE = 0x906a18ff;

/** The owl: a gravestone with a brown owl on it, 14 x 20 px; the head and pupils turn to `turn`. */
function drawOwl(r: Renderer, camX: number, camY: number, o: Decor, turn: -1 | 0 | 1): void {
  const left = o.x - 7;
  const top = o.y - 20;
  const f = (x: number, y: number, w: number, h: number, c: number): void => worldRect(r, camX, camY, left + x, top + y, w, h, c);
  // The stone first.
  f(1, 10, 12, 10, STONE_MID);
  f(1, 10, 12, 1, STONE_LIGHT);
  f(1, 10, 1, 10, STONE_LIGHT);
  f(12, 10, 1, 10, STONE_DARK);
  f(0, 19, 14, 1, STONE_EDGE);
  // The body, wings folded.
  f(4, 4, 6, 7, OWL_BODY);
  f(5, 7, 4, 3, OWL_LIGHT);
  f(3, 5, 1, 5, OWL_DARK);
  f(10, 5, 1, 5, OWL_DARK);
  // The head, shifted one px the way it looks; ear tufts, two big yellow eyes and a beak.
  const h = turn;
  f(4 + h, 0, 1, 2, OWL_DARK);
  f(9 + h, 0, 1, 2, OWL_DARK);
  f(4 + h, 1, 6, 4, OWL_BODY);
  f(4 + h, 2, 3, 3, OWL_EYE);
  f(7 + h, 2, 3, 3, OWL_EYE);
  f(5 + h + turn, 3, 1, 2, OWL_PUPIL);
  f(8 + h + turn, 3, 1, 2, OWL_PUPIL);
  f(6 + h + turn, 5, 2, 1, OWL_LIGHT);
}

/** The slug patch: three black slugs in the grass; with `retreat` 1 they are pulled in to dots with their eyestalks gone. */
function drawSlugs(r: Renderer, camX: number, camY: number, o: Decor, retreat: number): void {
  const slugs: readonly [number, number][] = [
    [-8, 6],
    [-1, 5],
    [6, 7],
  ];
  const stalk = Math.round(3 * (1 - retreat));
  for (const [dx, len] of slugs) {
    const l = Math.max(2, Math.round(len * (1 - 0.6 * retreat)));
    const left = o.x + dx - Math.floor(l / 2);
    worldRect(r, camX, camY, left, o.y - 3, l, 3, SLUG_BODY);
    worldRect(r, camX, camY, left + 1, o.y - 3, Math.max(1, l - 2), 1, SLUG_BACK);
    if (stalk > 0) {
      worldRect(r, camX, camY, left + l - 1, o.y - 3 - stalk, 1, stalk, SLUG_BODY);
      worldRect(r, camX, camY, left + l - 1, o.y - 4 - stalk, 1, 1, SLUG_EYE);
    }
  }
}

/** The drainpipe: a green iron pipe down a wall, its spout bending out at the height the coin falls from; the coin is drawn too, while it falls. */
function drawDrainpipe(r: Renderer, camX: number, camY: number, o: Decor, tick: number): void {
  const left = o.x - 3;
  const top = o.y - 30;
  const f = (x: number, y: number, w: number, h: number, c: number): void => worldRect(r, camX, camY, left + x, top + y, w, h, c);
  f(0, 0, 6, 30, PIPE_BODY);
  f(0, 0, 2, 30, PIPE_LIGHT);
  f(5, 0, 1, 30, PIPE_DARK);
  // Clamps and the foot.
  for (const y of [4, 15, 26]) f(-1, y, 8, 2, PIPE_DARK);
  // The spout: out to the right at the coin's height, open at its end.
  const spoutY = 30 - SPOUT_HEIGHT - 2;
  f(6, spoutY, SPOUT_REACH - 2, 4, PIPE_BODY);
  f(6, spoutY, SPOUT_REACH - 2, 1, PIPE_LIGHT);
  f(SPOUT_REACH - 1, spoutY, 2, 5, PIPE_DARK);
  const coin = drainCoinAt(o, tick);
  if (!coin) return;
  // It spins: 5, 3, 1, 3 px wide, 5 tall, with a dark rim so it reads against the stone.
  const w = [5, 3, 1, 3][Math.floor(coin.age / 3) % 4];
  const x = Math.round(coin.x - w / 2);
  worldRect(r, camX, camY, x - 1, coin.y - 3, w + 2, 6, COIN_EDGE);
  worldRect(r, camX, camY, x, coin.y - 2, w, 4, COIN_GOLD);
  worldRect(r, camX, camY, x, coin.y - 2, w, 1, COIN_SHINE);
}

// The cloister and crypt nods, drawn

const WOOD_DARK = 0x4b3526ff;
const WOOD_MID = 0x684a33ff;
const WOOD_LIGHT = 0x8a6843ff;
const DOOR_GAP = 0x14100cff;
const PAIL = 0x6c7587ff;
const PAIL_LIGHT = 0xa8b0c0ff;
const PAIL_DARK = 0x2b2f3aff;
const WATER = 0x4a86c8ff;
const WATER_LIGHT = 0x9ad4f4ff;
const MOSS_STONE = 0x6e8a6cff;
const CRACK = 0x22262fff;
const RUNE_DIM = 0x56607eff;
const RUNE_LIT = 0x9af0ffff;
const RUNE_CORE = 0xf0ffffff;
const RUNE_HALO = 0x2e4a66ff;
const GLASS_DEEP = 0x5a6c8eff;
const GLASS_LIGHT = 0x9fb4d2ff;
const GLASS_SHINE = 0xe4eefaff;
const REFLECTION = 0xc4d8ffff;
const IRON_BAR = 0x2b2f3aff;
const IRON_BAR_LIGHT = 0x6c7587ff;
const ALCOVE = 0x0d0c14ff;
const GOLD_BODY = 0xe8b830ff;
const GOLD_DARK = 0x9a6c18ff;
const GOLD_SHINE = 0xfff0a0ff;
const ROCK_BODY = 0x8a8474ff;
const ROCK_LIGHT = 0xb8b09cff;
const ROCK_DARK = 0x4c483eff;
const GEMS = [0xe04058ff, 0x50e088ff, 0x5a98f8ff] as const;
const SMOKE = [0xdcdce4ff, 0xaaaab6ff, 0x7a7a88ff] as const;

type Op = readonly [x: number, y: number, w: number, h: number, colour: number];

/** Draws rectangles given as ops relative to (left, top) in world px, leaving out what lies above row `cut` and moving them by `shift` across. */
function drawOps(r: Renderer, camX: number, camY: number, left: number, top: number, ops: readonly Op[], cut = -Infinity, shift = 0): void {
  for (const [x, y, w, h, c] of ops) {
    const y0 = Math.max(y, cut);
    if (y0 >= y + h) continue;
    worldRect(r, camX, camY, left + x + shift, top + y0, w, y + h - y0, c);
  }
}

/** A pail standing upright with its top left at (x, y) of the ops' frame. */
function pailUpright(x: number, y: number): Op[] {
  return [
    [x, y, 9, 1, PAIL_LIGHT],
    [x + 1, y + 1, 7, 6, PAIL],
    [x + 1, y + 1, 2, 6, PAIL_LIGHT],
    [x + 7, y + 1, 1, 6, PAIL_DARK],
    [x + 1, y + 4, 7, 1, PAIL_DARK],
    [x, y + 7, 9, 1, PAIL_DARK],
  ];
}

/** A pail on its side, mouth to the left, with its top left at (x, y). */
function pailLying(x: number, y: number): Op[] {
  return [
    [x, y, 1, 7, PAIL_LIGHT],
    [x + 1, y, 7, 7, PAIL],
    [x + 1, y, 7, 2, PAIL_LIGHT],
    [x + 1, y + 6, 7, 1, PAIL_DARK],
    [x + 3, y + 2, 1, 4, PAIL_DARK],
  ];
}

/** The door's frame, 22 x 36 with the dark opening, and the leaf standing ajar in perspective on the left. */
const AJAR_DOOR: readonly Op[] = [
  [0, 2, 22, 34, STONE_MID],
  [0, 2, 2, 34, STONE_LIGHT],
  [20, 2, 2, 34, STONE_DARK],
  [0, 0, 22, 3, STONE_LIGHT],
  [2, 3, 18, 33, DOOR_GAP],
  [2, 3, 7, 33, WOOD_MID],
  [2, 3, 2, 33, WOOD_LIGHT],
  [8, 3, 1, 33, WOOD_DARK],
  [3, 12, 5, 1, WOOD_DARK],
  [3, 24, 5, 1, WOOD_DARK],
  [7, 17, 1, 3, PAIL_LIGHT],
];
const DOOR_HEIGHT = 36;
const PAIL_REST = -7;

/** The door left ajar with its pail: before the splash the pail sits on the leaf's top edge; during it, it falls and spills; after it, it lies in a puddle. */
function drawAjarDoor(r: Renderer, camX: number, camY: number, o: Decor, age: number, mem: BucketMemory | undefined): void {
  const left = o.x - 11;
  const top = o.y - DOOR_HEIGHT;
  const splashed = (mem?.count ?? 0) > 0;
  drawOps(r, camX, camY, left, top, AJAR_DOOR);
  const floor = DOOR_HEIGHT;
  // The puddle stays after the first splash.
  if (splashed && (age < 0 || age >= BUCKET_FALL)) {
    drawOps(r, camX, camY, left, top, [
      [-6, floor - 2, 34, 2, WATER],
      [-3, floor - 2, 10, 1, WATER_LIGHT],
      [16, floor - 2, 6, 1, WATER_LIGHT],
    ]);
  }
  if (age < 0) {
    // Resting: on the leaf's top edge before any splash; lying in the puddle after one.
    if (!splashed) drawOps(r, camX, camY, left, top, pailUpright(1, PAIL_REST));
    else drawOps(r, camX, camY, left, top, pailLying(16, floor - 9));
    return;
  }
  if (age < BUCKET_FALL) {
    // Falling, tipping over as it goes; the water leaves its mouth.
    const u = age / BUCKET_FALL;
    const y = Math.round(PAIL_REST + (floor - 9 - PAIL_REST) * u * u);
    if (age < 3) drawOps(r, camX, camY, left, top, pailUpright(1 + age, y));
    else {
      drawOps(r, camX, camY, left, top, pailLying(2 + age * 2, y));
      drawOps(r, camX, camY, left, top, [[3 + age * 2, y + 3, 4, Math.max(1, floor - y - 4), WATER], [3 + age * 2, y + 3, 1, Math.max(1, floor - y - 4), WATER_LIGHT]]);
    }
    return;
  }
  drawOps(r, camX, camY, left, top, pailLying(16, floor - 9));
  // Drops fly out of the splash to both sides and fall back.
  const t = age - BUCKET_FALL;
  for (let i = 0; i < 14; i++) {
    const h = hashInts(i, 0xb0c, 7);
    const vx = (((h & 0xff) / 255) * 2 - 1) * 1.1;
    const vy = 1.8 + (((h >>> 8) & 0xff) / 255) * 2.4;
    const x = 12 + vx * t * 1.3 + (vx < 0 ? -2 : 4);
    const y = floor - (vy * t - 0.18 * t * t);
    if (y >= floor) continue;
    const size = i % 2 === 0 ? 3 : 2;
    drawOps(r, camX, camY, left, top, [[Math.round(x), Math.round(y) - size, size, size, i % 3 === 0 ? WATER_LIGHT : WATER]]);
  }
}

/** The statue's figure as rectangles, 14 x 32: a hooded figure with folded hands, cracked and mossy. */
const CRACKED_STATUE: readonly Op[] = [
  [0, 28, 14, 4, STONE_DARK],
  [1, 26, 12, 2, STONE_MID],
  [2, 12, 10, 14, STONE_MID],
  [2, 12, 4, 14, STONE_LIGHT],
  [8, 14, 1, 12, STONE_DARK],
  [11, 14, 1, 12, STONE_DARK],
  [3, 8, 8, 6, STONE_LIGHT],
  [3, 2, 8, 8, STONE_LIGHT],
  [3, 2, 1, 8, STONE_MID],
  [10, 2, 1, 8, STONE_DARK],
  [4, 0, 6, 2, STONE_MID],
  [5, 3, 4, 5, STONE_EDGE],
  [5, 14, 5, 3, STONE_MID],
  [5, 14, 5, 1, STONE_LIGHT],
  // Cracks and a patch of moss.
  [7, 0, 1, 5, CRACK],
  [6, 5, 1, 4, CRACK],
  [9, 12, 1, 7, CRACK],
  [7, 19, 1, 6, CRACK],
  [3, 21, 4, 3, MOSS_STONE],
  [9, 25, 3, 2, MOSS_STONE],
];
const STATUE_HEIGHT = 32;
/** The chunks of the crumbling statue: where each starts in the figure (x, y), where it comes to lie (x, y) and its size. */
const CHUNKS: readonly (readonly [number, number, number, number, number])[] = [
  [5, 1, 3, 24, 4],
  [8, 3, 8, 25, 3],
  [4, 9, -3, 29, 3],
  [9, 10, 14, 29, 3],
  [6, 15, 10, 25, 3],
  [3, 20, -6, 30, 2],
  [8, 22, 17, 30, 2],
];

/** The pile a crumbled statue leaves: a broken stub of the plinth and chunks of stone. */
function drawRubble(r: Renderer, camX: number, camY: number, left: number, top: number): void {
  drawOps(r, camX, camY, left, top, [
    [0, 29, 14, 3, STONE_DARK],
    [1, 28, 5, 1, STONE_MID],
    [9, 28, 4, 1, STONE_MID],
    [6, 29, 3, 1, STONE_MID],
  ]);
  for (const [, , x, y, size] of CHUNKS) drawChunk(r, camX, camY, left, top, x, y, size);
}

function drawChunk(r: Renderer, camX: number, camY: number, left: number, top: number, x: number, y: number, size: number): void {
  drawOps(r, camX, camY, left, top, [
    [x, y, size, size, STONE_MID],
    [x, y, size, 1, STONE_LIGHT],
    [x, y + size - 1, size, 1, STONE_EDGE],
  ]);
}

/** The crumbling statue: whole, cracked; crumbling from the top over `CRUMBLE_TICKS` with its chunks falling; then rubble. */
function drawCrumblingStatue(r: Renderer, camX: number, camY: number, o: Decor, crumble: Crumble): void {
  const left = o.x - 7;
  const top = o.y - STATUE_HEIGHT;
  if (crumble.stage === 'rubble') {
    drawRubble(r, camX, camY, left, top);
    return;
  }
  if (crumble.stage === 'whole') {
    drawOps(r, camX, camY, left, top, CRACKED_STATUE);
    return;
  }
  const a = crumble.age;
  // The figure shakes at first, and loses its top: the cut runs down to the plinth.
  const shake = a < 12 ? (hashInts(a, 0x5ac) & 1) * 2 - 1 : 0;
  const cut = Math.floor((a / CRUMBLE_TICKS) ** 2 * 28 + (a > 3 ? 2 : 0));
  drawOps(r, camX, camY, left, top, CRACKED_STATUE, cut, shake);
  CHUNKS.forEach(([x0, y0, x1, y1, size], i) => {
    const release = 2 + i * 3;
    if (a < release) return;
    const v = Math.min(1, (a - release) / 9);
    drawChunk(r, camX, camY, left, top, Math.round(x0 + (x1 - x0) * v), Math.round(y0 + (y1 - y0) * v * v), size);
  });
}

/** The runes: a slab on the wall with three rows of four glyphs that glow cyan with `glow` (0 to 1), with a halo round it, more when it is full. */
function drawRunes(r: Renderer, camX: number, camY: number, o: Decor, glow: number): void {
  const left = o.x - 16;
  const top = o.y - 28;
  const f = (x: number, y: number, w: number, h: number, c: number): void => worldRect(r, camX, camY, left + x, top + y, w, h, c);
  if (glow > 0.15) {
    f(-2, -2, 36, 2, RUNE_HALO);
    f(-2, 26, 36, 2, RUNE_HALO);
    f(-2, 0, 2, 26, RUNE_HALO);
    f(32, 0, 2, 26, RUNE_HALO);
  }
  f(0, 0, 32, 26, STONE_DARK);
  f(0, 0, 32, 1, STONE_LIGHT);
  f(1, 1, 30, 24, glow > 0.15 ? RUNE_HALO : STONE_MID);
  const ink = glow >= 0.5 ? RUNE_LIT : glow > 0.15 ? 0x6a98b4ff : RUNE_DIM;
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4; col++) {
      const kind = (row * 4 + col) % 6;
      glyph(f, 4 + col * 7, 3 + row * 7, kind, ink);
      if (glow >= 0.9) glyph(f, 4 + col * 7, 3 + row * 7, kind, RUNE_CORE, true);
    }
  }
}

/** One 4 x 5 rune at (x, y); `core` draws only its thin bright centre. */
function glyph(f: (x: number, y: number, w: number, h: number, c: number) => void, x: number, y: number, kind: number, c: number, core = false): void {
  const shapes: readonly (readonly (readonly [number, number, number, number])[])[] = [
    [[1, 0, 2, 5]],
    [[0, 0, 3, 2], [2, 2, 2, 3]],
    [[1, 0, 2, 5], [0, 2, 4, 1]],
    [[0, 0, 1, 3], [3, 0, 1, 3], [1, 3, 2, 2]],
    [[0, 0, 4, 1], [0, 4, 4, 1], [0, 1, 1, 3], [3, 1, 1, 3]],
    [[0, 4, 4, 1], [1, 0, 2, 4], [3, 2, 1, 1]],
  ];
  for (const [sx, sy, w, h] of shapes[kind]) {
    if (core) f(x + sx + (w > 1 ? 1 : 0), y + sy, Math.max(1, w - 2), h, c);
    else f(x + sx, y + sy, w, h, c);
  }
}

/** The mirror's glass, in world px, relative to its bottom centre. */
const MIRROR_GLASS = { dx: -11, dy: -32, w: 22, h: 26 } as const;

/**
 * The mirror: a niche with silvered glass, wider than the hero. The hero's reflection is his frame from `MIRROR_DELAY`
 * ticks ago, turned the other way round and clipped to the glass; `snap` is null while there is none.
 */
function drawMirror(r: Renderer, assets: Assets, camX: number, camY: number, o: Decor, snap: HeroSnap | null): void {
  const left = o.x - 14;
  const top = o.y - 37;
  const f = (x: number, y: number, w: number, h: number, c: number): void => worldRect(r, camX, camY, left + x, top + y, w, h, c);
  // The niche: a stone frame with a rounded top.
  f(2, 0, 24, 1, STONE_LIGHT);
  f(0, 1, 28, 36, STONE_MID);
  f(0, 1, 2, 36, STONE_LIGHT);
  f(26, 1, 2, 36, STONE_DARK);
  f(2, 2, 24, 33, STONE_EDGE);
  // The glass, a lighter top, a pale streak down the left.
  const gx = MIRROR_GLASS.dx + 14;
  const gy = MIRROR_GLASS.dy + 37;
  f(gx, gy, MIRROR_GLASS.w, MIRROR_GLASS.h, GLASS_DEEP);
  f(gx, gy, MIRROR_GLASS.w, 9, 0x6c80a4ff);
  f(gx + 1, gy + 1, 2, 12, GLASS_LIGHT);
  if (snap) drawReflection(r, assets, camX, camY, { x: o.x + MIRROR_GLASS.dx, y: o.y + MIRROR_GLASS.dy, w: MIRROR_GLASS.w, h: MIRROR_GLASS.h }, snap);
  // Shine over the reflection, so the glass still reads as glass with nobody in it.
  f(gx + 14, gy + 2, 2, 7, GLASS_SHINE);
  f(gx + 17, gy + 2, 1, 3, GLASS_LIGHT);
  f(gx + 1, gy + MIRROR_GLASS.h - 2, MIRROR_GLASS.w - 2, 1, GLASS_LIGHT);
  f(2, 35, 24, 2, STONE_DARK);
}

/** Draws the hero's frame `snap` clipped to `glass` (world px), tinted cool. */
function drawReflection(r: Renderer, assets: Assets, camX: number, camY: number, glass: { x: number; y: number; w: number; h: number }, snap: HeroSnap): void {
  const sheet = assets.sheets[`hero-${snap.variant}`];
  const meta = sheet?.meta;
  const def = meta?.animations[snap.name];
  if (!sheet?.tex || !meta || !def) return;
  const d = r.density;
  const scale = sheet.scale ?? 1;
  const { sx, sy } = frameRect(meta, animFrame(def, Math.max(0, snap.tick - snap.startTick)));
  const at = cellOrigin(meta.anchor, meta.cell, snap.x, snap.y, snap.facing, d, scale);
  const cw = meta.cell[0] * scale;
  const ch = meta.cell[1] * scale;
  const x0 = Math.max(at.x, Math.round(glass.x * d));
  const x1 = Math.min(at.x + cw, Math.round((glass.x + glass.w) * d));
  const y0 = Math.max(at.y, Math.round(glass.y * d));
  const y1 = Math.min(at.y + ch, Math.round((glass.y + glass.h) * d));
  if (x1 <= x0 || y1 <= y0) return;
  const flip = snap.facing === -1;
  const l0 = (x0 - at.x) / scale;
  const l1 = (x1 - at.x) / scale;
  r.sprite(sheet.tex, sx + (flip ? meta.cell[0] - l1 : l0), sy + (y0 - at.y) / scale, l1 - l0, (y1 - y0) / scale, x0 - camX, y0 - camY, flip, REFLECTION, false, scale);
}

/** Gold in an alcove behind three iron bars; a glint of light crosses the gold now and then. */
function drawGoldBars(r: Renderer, camX: number, camY: number, o: Decor, tick: number): void {
  const left = o.x - 14;
  const top = o.y - 30;
  const f = (x: number, y: number, w: number, h: number, c: number): void => worldRect(r, camX, camY, left + x, top + y, w, h, c);
  f(0, 0, 28, 24, STONE_MID);
  f(0, 0, 28, 1, STONE_LIGHT);
  f(0, 23, 28, 1, STONE_DARK);
  f(2, 2, 24, 20, ALCOVE);
  // The hoard: a heap of coins and two bars of gold.
  f(3, 17, 22, 5, GOLD_DARK);
  f(5, 14, 18, 3, GOLD_BODY);
  f(8, 12, 12, 2, GOLD_BODY);
  f(4, 16, 8, 1, GOLD_BODY);
  f(5, 18, 8, 4, GOLD_BODY);
  f(5, 18, 8, 1, GOLD_SHINE);
  f(15, 18, 8, 4, GOLD_BODY);
  f(15, 18, 8, 1, GOLD_SHINE);
  f(10, 12, 4, 1, GOLD_SHINE);
  // The glint: every 150 ticks a bright cross shows for 14, at a spot the slot picks.
  const slot = Math.floor(tick / 150);
  const age = tick - slot * 150;
  if (age < 14) {
    const h = hashInts(Math.floor(o.x), slot, 0x601d);
    const gx = 6 + (h % 16);
    const gy = 13 + ((h >>> 8) % 6);
    f(gx, gy, 1, 1, RUNE_CORE);
    if (age < 7) {
      f(gx - 1, gy, 3, 1, GOLD_SHINE);
      f(gx, gy - 1, 1, 3, GOLD_SHINE);
    }
  }
  // The bars, in front of everything, 2 px wide and dark with a light edge.
  for (const x of [6, 13, 20]) {
    f(x, 1, 2, 22, IRON_BAR);
    f(x, 1, 1, 22, IRON_BAR_LIGHT);
  }
  f(2, 5, 24, 1, IRON_BAR);
  f(2, 19, 24, 1, IRON_BAR);
}

/** The rock: a boulder 16 px wide and 14 tall that sways by `sway` px at its top, with gems glinting under its edge. */
function drawBoulder(r: Renderer, camX: number, camY: number, o: Decor, sway: number, tick: number): void {
  const left = o.x - 8;
  const top = o.y - 14;
  const f = (x: number, y: number, w: number, h: number, c: number): void => worldRect(r, camX, camY, left + x, top + y, w, h, c);
  // The gems first: under the rock, showing at its edges, 3 px each, with a sparkle now and then.
  const slot = Math.floor(tick / 40);
  for (let i = 0; i < 3; i++) {
    const on = (hashInts(Math.floor(o.x), i, slot) & 3) !== 0;
    const gx = [-3, 6, 16][i];
    f(gx, 11, 3, 3, on ? GEMS[i] : 0x384050ff);
    if (on) f(gx, 11, 1, 1, RUNE_CORE);
    if (on && ((slot + i) & 3) === 0) {
      f(gx + 1, 9, 1, 1, RUNE_CORE);
      f(gx - 1, 12, 1, 1, RUNE_CORE);
      f(gx + 3, 12, 1, 1, RUNE_CORE);
    }
  }
  // The body in rows, round at the top, the top rows shifted by the sway.
  f(0, 11, 16, 3, ROCK_DARK);
  f(0, 8, 16, 3, ROCK_BODY);
  f(1 + sway, 5, 14, 3, ROCK_BODY);
  f(3 + sway, 2, 10, 3, ROCK_BODY);
  f(5 + sway, 0, 6, 2, ROCK_BODY);
  f(5 + sway, 0, 4, 1, ROCK_LIGHT);
  f(3 + sway, 2, 3, 2, ROCK_LIGHT);
  f(1 + sway, 5, 3, 3, ROCK_LIGHT);
  f(1, 8, 2, 3, ROCK_LIGHT);
  f(13 + sway, 5, 2, 3, ROCK_DARK);
  f(14, 8, 2, 3, ROCK_DARK);
  f(7 + sway, 4, 1, 4, ROCK_DARK);
  f(8 + sway, 8, 1, 3, ROCK_DARK);
}

const PULLEY_WOOD = 0x6a4a2cff;
const PULLEY_WOOD_DARK = 0x45301cff;
const PULLEY_IRON = 0x8890a0ff;
const PULLEY_IRON_DARK = 0x50586aff;
const PULLEY_ROPE = 0xc8b078ff;

/**
 * The pulley (a nod to a certain pirate adventure): a block that hangs from the ceiling over the rubber chicken, an iron wheel with
 * a rope over it, one end a loose knot and the other a hook that dangles just above the chicken and swings a pixel now and then.
 * The tile's bottom centre is 2 tiles below the ceiling.
 */
function drawPulley(r: Renderer, camX: number, camY: number, o: Decor, tick: number): void {
  const left = o.x - 8;
  const top = o.y - 32;
  const f = (x: number, y: number, w: number, h: number, c: number): void => worldRect(r, camX, camY, left + x, top + y, w, h, c);
  // The plate on the ceiling and the hanger.
  f(3, 0, 10, 2, PULLEY_WOOD);
  f(3, 1, 10, 1, PULLEY_WOOD_DARK);
  f(7, 2, 2, 4, PULLEY_IRON_DARK);
  // The wheel: a ring with a hub, rope lying in its groove.
  f(6, 5, 4, 1, PULLEY_IRON);
  f(5, 6, 1, 4, PULLEY_IRON);
  f(10, 6, 1, 4, PULLEY_IRON);
  f(6, 10, 4, 1, PULLEY_IRON);
  f(7, 7, 2, 2, PULLEY_IRON_DARK);
  // The rope: the short end on the left with a knot, the long end on the right down to the hook, which sways a pixel in a slow cycle.
  const sway = tri(tick, 240) > 0.6 ? 1 : 0;
  f(4, 7, 1, 12, PULLEY_ROPE);
  f(3, 19, 3, 2, PULLEY_ROPE);
  f(11, 7, 1, 17, PULLEY_ROPE);
  f(10 + sway, 24, 3, 1, PULLEY_IRON);
  f(12 + sway, 25, 1, 3, PULLEY_IRON);
  f(10 + sway, 28, 3, 1, PULLEY_IRON);
  f(10 + sway, 27, 1, 1, PULLEY_IRON);
}

/** Smoke over a torch or candle a knife put out: grey puffs rising and drifting, out of step by `seed`. */
function drawSmoke(r: Renderer, camX: number, camY: number, x: number, y: number, tick: number, seed: number): void {
  for (let i = 0; i < 5; i++) {
    const t = (tick + i * 13 + seed) % 65;
    const rise = Math.floor(t / 4);
    const sway = Math.round(tri(tick * 2 + i * 40 + seed, 120) * (1 + rise / 4));
    const size = t < 40 ? 2 : 3;
    worldRect(r, camX, camY, x + sway - 1, y + 2 - rise, size, size, SMOKE[Math.min(2, Math.floor(t / 22))]);
  }
}

/**
 * Draws the decoration into the pixel layer, after the tiles and before the bodies: the overlays on
 * the tiles first (cracks, grass, puddles), then chains, posts, gravestones, candles and torches, and
 * the flames last. `camX`, `camY` are whole layer pixels; `tick` animates the flames.
 */
export function drawDecor(r: Renderer, level: Level, assets: Assets, decor: readonly Decor[], camX: number, camY: number, tick: number, statues?: StatueMemory, nods?: NodState): void {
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

  // Windows in the wall, then statues in front of it; the fireflies come last.
  for (const o of visible) if (o.kind === 'window') drawWindow(r, camX, camY, o, windowLit(o, decor));
  for (const o of visible) if (o.kind === 'statue') drawStatue(r, camX, camY, o, statues ? statueLook(statues, o) : { facing: STATUE_HOME, pointing: false, turns: 0 });

  // The gate nods: render-only, they only look at the hero.
  for (const o of visible) {
    if (o.kind === 'owl') drawOwl(r, camX, camY, o, nods ? owlHeadTurn(o, nods.hero.x) : 0);
    else if (o.kind === 'slugs') {
      let m = nods?.slugs.get(statueKey(o));
      if (nods && !m) nods.slugs.set(statueKey(o), (m = createSlugMemory(o.x, o.y)));
      drawSlugs(r, camX, camY, o, m && nods ? slugRetreat(m, nods.hero.x, nods.hero.y, tick) : 0);
    } else if (o.kind === 'drainpipe') drawDrainpipe(r, camX, camY, o, tick);
  }

  // The cloister and crypt nods: render-only; they look at the hero and at what happened to the level.
  for (const o of visible) {
    switch (o.kind) {
      case 'ajarDoor': {
        const m = nods?.buckets.get(statueKey(o));
        drawAjarDoor(r, camX, camY, o, m ? splashAge(m, tick) : -1, m);
        break;
      }
      case 'crumblingStatue':
        drawCrumblingStatue(r, camX, camY, o, nods ? statueCrumble(nods, o, tick) : { stage: 'whole', age: 0 });
        break;
      case 'runes':
        drawRunes(r, camX, camY, o, nods ? runeGlow(o, nods.hero.x) : 0);
        break;
      case 'mirror':
        drawMirror(r, assets, camX, camY, o, nods ? mirrorFrame(nods.trail) : null);
        break;
      case 'goldBars':
        drawGoldBars(r, camX, camY, o, tick);
        break;
      case 'pulley':
        drawPulley(r, camX, camY, o, tick);
        break;
      case 'boulder':
        drawBoulder(r, camX, camY, o, nods ? rockWobble(o, nods.hero.x, nods.hero.y, tick) : 0, tick);
        break;
    }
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
      const out = nods !== undefined && isOut(nods.lightsOut, decor.indexOf(o), tick);
      wicks.forEach(([c, w], i) => {
        if (out) {
          drawSmoke(r, camX, camY, tileX + c / d, tileY + w / d - 1, tick, i * 13);
          return;
        }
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
      if (nods !== undefined && isOut(nods.lightsOut, decor.indexOf(o), tick)) {
        drawSmoke(r, camX, camY, o.x, o.y + 2, tick, 0);
        continue;
      }
      const s = TILE * d;
      const head = TORCH_FLAME.col * d;
      flames.push({
        cell: flameFrame(tick, o.x, o.y, TORCH_FLAMES, 6),
        ...flameAt(d, tileX, tileY, o.flip ? s - 1 - head : head, TORCH_FLAME.base * d),
      });
    }
  }
  for (const f of flames) drawSheetCell(r, f.cell, f.x, f.y, camX, camY);
  for (const o of visible) {
    if (o.kind !== 'fireflies') continue;
    for (const fly of fireflyPositions(o, tick)) if (fly.glow) worldRect(r, camX, camY, fly.x, fly.y, 1, 1, FIREFLY);
  }
}
