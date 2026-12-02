import type { Renderer, Tex } from './gl';
import { Atlas, Cell, hashInts, pick, seeded } from './paint';
import { parseSecrets, T, zoneAt, type Level, type TileMap } from '../sim/level';
import type { Prop } from '../sim/props';
import type { World } from '../sim/world';

/**
 * Procedural tiles. Each zone gets a tileset atlas, painted at load with palette indices from a
 * small palette of its own (light from the upper left, one-pixel dark outlines on open edges) and
 * deterministic per seed. Density 2 is painted with twice the detail, not enlarged: the same stones
 * (all layout decisions are made in world pixels), with finer mortar, bevels and texture.
 *
 *   gate, cloister  stone bricks in courses, chipped edges, moss on the tops
 *   shrine          large worn flagstones, little moss
 *   cliff           rough rock with strata, crevices and cracks
 *   bridge, arena   wet stone deck with plank inlays, a railing on the deck
 *   everywhere      wooden ladders, one-way ledges (stone beams, wooden on bridge, arena and cliff),
 *                   iron gate bars for `G`
 *
 * Atlas layout, `TILESET_COLUMNS` x `TILESET_ROWS` cells of 16 x density pixels:
 *   rows 0 to 11  solid tiles: column = the open sides (`autotile`), row = depth * 4 + variant. Depth 1
 *                 and 2 are the same stones one and two shades darker, for tiles one and two or more
 *                 solid tiles below open air, so the ground recedes under the walkway.
 *   row 12        ladders (columns 0-3), one-way ledges (4-7), gate bars (8-11), railing (12-15)
 *   row 13        overlays for the decoration: cracks (0-3), grass tufts (4-7), puddles (8-11)
 *   rows 14, 15   the props (`PROP_CELLS`): chains, rope, cracked wall, breaking floor, doors, spikes, switches,
 *                 niche, lever, barrel, barricade, rock, bell, arrow shooter. Overlays (cracks, the slab's plate,
 *                 the shooter's slot, the switch) are painted on a transparent cell and drawn over a stone tile.
 */

export const EDGE_TOP = 1;
export const EDGE_RIGHT = 2;
export const EDGE_BOTTOM = 4;
export const EDGE_LEFT = 8;

export const TILESET_COLUMNS = 16;
export const TILESET_ROWS = 16;
/** The seed the game paints its tilesets with. */
export const TILE_SEED = 1;

const TILE = 16;
const SOLID_VARIANTS = 4;
const DEPTHS = 3;
const ROW_PARTS = SOLID_VARIANTS * DEPTHS;
const ROW_OVERLAYS = ROW_PARTS + 1;
const ROW_PROPS = ROW_OVERLAYS + 1;

const propCell = (row: number, col: number): number => (ROW_PROPS + row) * TILESET_COLUMNS + col;

/** Atlas cells of the props (rows 14 and 15): where each is painted and drawn from. */
export const PROP_CELLS = {
  chain: propCell(0, 0),
  chainTop: propCell(0, 1),
  rope: propCell(0, 2),
  ropeTop: propCell(0, 3),
  cracked: propCell(0, 4),
  breaking: propCell(0, 5),
  crumbling: propCell(0, 6),
  slabSeen: propCell(0, 7),
  doorShut: propCell(0, 8),
  doorShutTop: propCell(0, 9),
  doorOpen: propCell(0, 10),
  doorOpenTop: propCell(0, 11),
  spikesIdle: propCell(0, 12),
  spikesOut: propCell(0, 13),
  switchIdle: propCell(0, 14),
  switchPressed: propCell(0, 15),
  nicheIdle: propCell(1, 0),
  nicheOpen: propCell(1, 1),
  leverIdle: propCell(1, 2),
  leverPulled: propCell(1, 3),
  barrelIdle: propCell(1, 4),
  barrelLit: propCell(1, 5),
  barricade: propCell(1, 6),
  rock: propCell(1, 7),
  bell: propCell(1, 8),
  bellRing: propCell(1, 9),
  shooterRight: propCell(1, 10),
  shooterLeft: propCell(1, 11),
} as const;

/** The gate bars (row 12, columns 8 to 11): the arena gates and the portcullis props use the same four. */
export const GATE_CELLS = {
  middle: ROW_PARTS * TILESET_COLUMNS + 8,
  top: ROW_PARTS * TILESET_COLUMNS + 9,
  bottom: ROW_PARTS * TILESET_COLUMNS + 10,
  raised: ROW_PARTS * TILESET_COLUMNS + 11,
} as const;

/** The atlas cell of an overlay drawn by the decoration (`variant` 0 to 3). */
export function overlayCell(kind: 'crack' | 'grass' | 'puddle', variant: number): number {
  const first = kind === 'crack' ? 0 : kind === 'grass' ? 4 : 8;
  return ROW_OVERLAYS * TILESET_COLUMNS + first + (variant & 3);
}

// Palette indices. 0 is transparent.
const OUT = 1;
/** Seven stone shades, darkest (the mortar) first. */
const STONE = 2;
const MOSS = 9;
const WOOD = 14;
const IRON = 19;
const RUST = 23;
const SHEEN = 24;
const WATER = 25;

const RAMPS: readonly [number, number][] = [
  [STONE, STONE + 6],
  [MOSS, MOSS + 4],
  [WOOD, WOOD + 4],
  [IRON, IRON + 3],
];

/** Index `v` moved `k` shades lighter (or darker for negative `k`) within its ramp. */
function shade(v: number, k: number): number {
  for (const [lo, hi] of RAMPS) if (v >= lo && v <= hi) return Math.max(lo, Math.min(hi, v + k));
  return v;
}

const isStone = (v: number): boolean => v >= STONE && v < STONE + 7;

/** Index maps that darken by one and two shades, for the deeper rows. */
const DARKER: readonly Uint8Array[] = [0, 1, 2].map((n) => {
  const lut = new Uint8Array(256);
  for (let i = 0; i < 256; i++) lut[i] = i === 0 || i === OUT ? i : shade(i, -n);
  return lut;
});

type Wall = 'bricks' | 'flagstones' | 'rock' | 'deck';

interface ZoneStyle {
  wall: Wall;
  /** Share of the top edges under moss, 0 to 1. */
  mossCover: number;
  ledge: 'stone' | 'wood';
  /** A railing on the deck, puddles on it. */
  railing: boolean;
  /** 0xRRGGBB by palette index; index 0 is transparent. */
  colours: number[];
}

const WOOD_RAMP = [0x1f1611, 0x34251b, 0x4b3526, 0x684a33, 0x8a6843];
const IRON_RAMP = [0x16181f, 0x2b2f3a, 0x454b59, 0x6c7587];
const RUST_COLOUR = 0x74432e;
/** Weathered, wet planks of the bridge: grey-brown, so torchlight warms them instead of the stone reading rusty. */
const WET_WOOD_RAMP = [0x14171b, 0x23272d, 0x353a42, 0x4b525b, 0x646c76];

function colours(
  outline: number,
  stone: number[],
  moss: number[],
  sheen: number,
  water: [number, number],
  wood: number[] = WOOD_RAMP,
): number[] {
  return [0, outline, ...stone, ...moss, ...wood, ...IRON_RAMP, RUST_COLOUR, sheen, ...water];
}

const MONASTERY = colours(
  0x0c0d18,
  [0x1b1f33, 0x272c47, 0x353c5c, 0x454e72, 0x58628a, 0x717ca3, 0x929dbf],
  [0x1b3833, 0x29553f, 0x427a45, 0x6d9c4c, 0x9fbd5c],
  0xb4c4e0,
  [0x161c30, 0x2c3858],
);

const STYLES: Record<string, ZoneStyle> = {
  gate: { wall: 'bricks', mossCover: 0.85, ledge: 'stone', railing: false, colours: MONASTERY },
  cloister: { wall: 'bricks', mossCover: 0.55, ledge: 'stone', railing: false, colours: MONASTERY },
  shrine: {
    wall: 'flagstones',
    mossCover: 0.15,
    ledge: 'stone',
    railing: false,
    colours: colours(
      0x110d17,
      [0x211c2c, 0x2e283d, 0x3d354f, 0x4e4563, 0x635879, 0x7c6f91, 0x9a8cab],
      [0x1e3530, 0x2c4c3c, 0x456a46, 0x6a8a50, 0x93a85e],
      0xc4b8d4,
      [0x1a1624, 0x342c44],
    ),
  },
  cliff: {
    wall: 'rock',
    mossCover: 0.35,
    ledge: 'wood',
    railing: false,
    colours: colours(
      0x0a0e13,
      [0x151b23, 0x1f2730, 0x2a343e, 0x37434d, 0x47545e, 0x5c6a73, 0x77868d],
      [0x163029, 0x1f4335, 0x2d5b40, 0x44764a, 0x669255],
      0x9fbcc0,
      [0x111c21, 0x23383f],
    ),
  },
  bridge: {
    wall: 'deck',
    mossCover: 0.08,
    ledge: 'wood',
    railing: true,
    colours: colours(
      0x071014,
      [0x0f1c22, 0x172930, 0x20363e, 0x2c4650, 0x3b5862, 0x506f78, 0x6a8a92],
      [0x15302c, 0x1f4236, 0x2d5640, 0x416e48, 0x5f8a52],
      0xd2eeff,
      [0x1a313a, 0x4a6c76],
      WET_WOOD_RAMP,
    ),
  },
  arena: {
    wall: 'deck',
    mossCover: 0,
    ledge: 'wood',
    railing: true,
    colours: colours(
      0x0b080c,
      [0x1a1317, 0x261c22, 0x33262e, 0x42323b, 0x54424c, 0x6b5661, 0x86707b],
      [0x15302c, 0x1f4236, 0x2d5640, 0x416e48, 0x5f8a52],
      0x9fb2ba,
      [0x12161c, 0x283039],
      // Lighter planks: under the arena's dark ambient the plain ramp's inlays read near-black.
      [0x2c1f18, 0x4a362a, 0x6c5039, 0x93704d, 0xb88f62],
    ),
  },
};

/** The style name for a zone: unknown zones (and levels without zones) look like the gate. */
function styleName(zone: string): string {
  return zone in STYLES ? zone : 'gate';
}

/** The colours (0xRRGGBB) a zone's tileset is painted with. */
export function tilesetColours(zone: string): number[] {
  return STYLES[styleName(zone)].colours.slice(1);
}

/** What a cell painter draws with: its size and two generators. */
interface Paint {
  /** Cell size in layer pixels. */
  s: number;
  d: 1 | 2;
  /** Layout decisions, made in world pixels: the same draws at both densities, so both show the same stones. */
  layout: () => number;
  /** Per-pixel texture, which differs between the densities. */
  detail: () => number;
}

// ---------------------------------------------------------------------------
// Autotiling

function codeAt(map: TileMap, tiles: ArrayLike<number>, tx: number, ty: number): number {
  return tiles[ty * map.w + tx];
}

/**
 * The open sides of the tile at (`tx`, `ty`) as a mask of `EDGE_TOP`, `EDGE_RIGHT`, `EDGE_BOTTOM`
 * and `EDGE_LEFT`: the sides whose neighbour is not the same kind of tile. Beyond the map edge the
 * tile goes on, so the map border gets no edge. 0 is an inner tile, `EDGE_TOP` a top edge, all four
 * a single tile. Ladders use the top and bottom bits, ledges the left and right ones. `tiles` are
 * the codes to read (the level's, `map.w` wide).
 */
export function autotile(map: TileMap, tiles: ArrayLike<number>, tx: number, ty: number): number {
  const t = codeAt(map, tiles, tx, ty);
  const same = (x: number, y: number): boolean =>
    x < 0 || y < 0 || x >= map.w || y >= map.h || codeAt(map, tiles, x, y) === t;
  let mask = 0;
  if (!same(tx, ty - 1)) mask |= EDGE_TOP;
  if (!same(tx + 1, ty)) mask |= EDGE_RIGHT;
  if (!same(tx, ty + 1)) mask |= EDGE_BOTTOM;
  if (!same(tx - 1, ty)) mask |= EDGE_LEFT;
  return mask;
}

// ---------------------------------------------------------------------------
// Solid tiles

/** A course of stones: world px from the top, joints (sorted, in [0, 16)), a base shade and a shade per stone. */
interface Course {
  y: number;
  h: number;
  joints: number[];
  base: number;
  shades: number[];
}

function course(p: Paint, y: number, h: number, joints: number[], base: number): Course {
  const sorted = [...joints].sort((a, b) => a - b);
  const shades = sorted.map(() => base + [-1, 0, 0, 0, 1][pick(p.layout, 5)]);
  return { y, h, joints: sorted, base, shades };
}

/**
 * Running bond: even courses always have a joint at the tile edge, odd ones never, so stones that
 * cross the edge match their neighbour. Some stones are long, some split.
 */
function bondJoints(p: Paint, even: boolean, cap: boolean): number[] {
  const roll = p.layout();
  const alt = p.layout();
  if (cap) return roll < 0.5 ? [0] : [0, 8];
  if (roll < 0.2) return even ? [0] : [alt < 0.5 ? 4 : 12];
  if (roll < 0.38) return even ? [0, 8, alt < 0.5 ? 4 : 12] : [4, 8, 12];
  return even ? [0, 8] : [4, 12];
}

function brickCourses(p: Paint, mask: number): Course[] {
  const out: Course[] = [];
  for (let i = 0; i < 4; i++) {
    const cap = i === 0 && (mask & EDGE_TOP) !== 0;
    out.push(course(p, i * 4, 4, bondJoints(p, i % 2 === 0, cap), cap ? 4 : 3));
  }
  return out;
}

function flagstoneCourses(p: Paint, mask: number): Course[] {
  const cap = (mask & EDGE_TOP) !== 0;
  const top = p.layout() < 0.5 ? [0] : [0, 8];
  const bottomRoll = p.layout();
  const bottom = bottomRoll < 0.33 ? [4] : bottomRoll < 0.66 ? [12] : [4, 12];
  return [course(p, 0, 8, top, cap ? 4 : 3), course(p, 8, 8, bottom, 3)];
}

/** Stones of the deck under the walkway: big blocks. */
function deckCourses(p: Paint, mask: number): Course[] {
  if (mask & EDGE_TOP) {
    return [course(p, 6, 5, bondJoints(p, false, false), 3), course(p, 11, 5, bondJoints(p, true, false), 2)];
  }
  return [
    course(p, 0, 5, bondJoints(p, true, false), 3),
    course(p, 5, 5, bondJoints(p, false, false), 3),
    course(p, 10, 6, bondJoints(p, true, false), 2),
  ];
}

/**
 * Paints courses of stones: a dark mortar row under each course and a mortar column at each joint,
 * each stone lit on its top row and shaded on its bottom row (and, at density 2, bevelled left and
 * right). Stones that cross the tile edge take the course's base shade on both sides.
 */
function fillCourses(cell: Cell, p: Paint, courses: Course[], speckle: number, worn: boolean): void {
  const { s, d } = p;
  for (const c of courses) {
    const y0 = c.y * d;
    const y1 = (c.y + c.h) * d;
    const cols = c.joints.map((j) => j * d);
    for (let y = y0; y < y1; y++) {
      const r = y - y0;
      for (let x = 0; x < s; x++) {
        if (y === y1 - 1 || cols.includes(x)) {
          cell.set(x, y, STONE);
          continue;
        }
        // The stone between the joints left and right of x; the last one wraps around the tile edge.
        let k = -1;
        for (let i = 0; i < cols.length; i++) if (cols[i] < x) k = i;
        let left: number;
        let right: number;
        if (k < 0) {
          k = cols.length - 1;
          left = cols[k] - s;
          right = cols[0];
        } else {
          left = cols[k];
          right = k + 1 < cols.length ? cols[k + 1] : cols[0] + s;
        }
        const spans = left < 0 || right > s;
        const lx = x - left - 1;
        const bw = right - left - 1;
        let v = spans ? c.base : c.shades[k];
        if (r === 0) v += 1;
        if (r === y1 - y0 - 2) v -= 1;
        if (d === 2) {
          if (lx === 0) v += 1;
          if (lx === bw - 1) v -= 1;
        }
        if (worn && (lx === 0 || lx === bw - 1) && (r === 0 || r === y1 - y0 - 2)) v = 1;
        if (p.detail() < speckle) v += p.detail() < 0.5 ? 1 : -1;
        cell.set(x, y, STONE + Math.max(1, Math.min(6, v)));
      }
    }
  }
}

/** The walkway of the deck: wooden planks set into stone paving, 5 world px, wet. */
function fillDeckTop(cell: Cell, p: Paint): void {
  const { s, d } = p;
  // The plank inlay spans [a, b) in world px; the rest is a paving stone.
  const planks = p.layout() < 0.65;
  const a = planks ? (p.layout() < 0.5 ? 0 : 2 + pick(p.layout, 5)) : 16;
  const b = planks ? (p.layout() < 0.5 ? 16 : a + 6 + pick(p.layout, Math.max(1, 11 - a))) : 16;
  const seams = [a, b, a + 5 + pick(p.layout, 3)].filter((x) => x > 0 && x < 16);
  const nails = [a + 1, a + 7 + pick(p.layout, 2)];
  const paveShade = 3 + pick(p.layout, 2);
  for (let y = 0; y < 6 * d; y++) {
    for (let x = 0; x < s; x++) {
      const wx = Math.floor(x / d);
      if (y >= 5 * d) {
        cell.set(x, y, STONE);
        continue;
      }
      const r = y / d;
      if (wx >= a && wx < Math.min(b, 16)) {
        if (seams.includes(wx) && x % d === 0) {
          cell.set(x, y, WOOD);
          continue;
        }
        let v = r < 2 ? 3 : r < 4 ? 2 : 1;
        // Grain: short darker dashes.
        if (r >= 2 && r < 4 && p.detail() < 0.18) v -= 1;
        if (nails.includes(wx) && Math.floor(r) === 2 && x % d === 0 && y % d === 0) {
          cell.set(x, y, IRON + 3);
          continue;
        }
        cell.set(x, y, WOOD + v);
      } else {
        let v = paveShade + (r < 1 ? 1 : r >= 4 ? -1 : 0);
        if (p.detail() < 0.06) v += p.detail() < 0.5 ? 1 : -1;
        cell.set(x, y, STONE + Math.max(1, Math.min(6, v)));
      }
    }
  }
}

/** Rain runs down the deck: a few columns of lighter streaks. */
function addStreaks(cell: Cell, p: Paint): void {
  const { s, d } = p;
  const n = 1 + pick(p.layout, 3);
  for (let i = 0; i < n; i++) {
    const wx = pick(p.layout, 16);
    const wy = 6 + pick(p.layout, 6);
    const len = 2 + pick(p.layout, 4);
    for (let y = wy * d; y < Math.min(s, (wy + len) * d); y++) {
      const x = wx * d;
      const v = cell.get(x, y);
      if (isStone(v) && v !== STONE) cell.set(x, y, shade(v, 1));
    }
  }
}

/**
 * Rough rock in strata: two boundaries that bend a little inside the tile (so the top and bottom
 * bands continue their neighbours across the tile edge), each band broken into blocks by slanted
 * joints. Crevices between the blocks; each block lit on its top and left, shaded on its bottom.
 * Blocks that touch the tile's sides keep the band's base shade, so neighbours match.
 */
function fillRock(cell: Cell, p: Paint): void {
  const { s, d } = p;
  const bounds = [5, 11].map((b) => ({ b, amp: pick(p.layout, 3) - 1 }));
  const yAt = (i: number, x: number): number =>
    bounds[i].b * d + Math.round(bounds[i].amp * d * Math.sin((Math.PI * (x + 0.5)) / s));
  const base = [3, 2, 3];
  const joints = base.map(() => {
    const n = 1 + pick(p.layout, 2);
    return Array.from({ length: n }, () => ({ x: 2 + pick(p.layout, 12), slant: pick(p.layout, 3) - 1 })).sort((a, b) => a.x - b.x);
  });
  const shades = joints.map((js, band) =>
    Array.from({ length: js.length + 1 }, (_, k) => (k === 0 || k === js.length ? base[band] : base[band] + pick(p.layout, 3) - 1)),
  );
  const middle = [2.5 * d, 8 * d, 13.5 * d];
  const jointsAt = (band: number, y: number): number[] =>
    joints[band].map((j) => j.x * d + Math.round((j.slant * (y - middle[band])) / 3));
  for (let x = 0; x < s; x++) {
    const y0 = yAt(0, x);
    const y1 = yAt(1, x);
    for (let y = 0; y < s; y++) {
      const band = y < y0 ? 0 : y < y1 ? 1 : 2;
      const js = jointsAt(band, y);
      let v: number;
      if (y === y0 || y === y1 || js.includes(x)) v = 0;
      else {
        v = shades[band][js.filter((jx) => jx < x).length];
        if (y === y0 + 1 || y === y1 + 1) v += 2;
        else if (d === 2 && (y === y0 + 2 || y === y1 + 2)) v += 1;
        if (y === y0 - 1 || y === y1 - 1) v -= 1;
        if (js.includes(x - 1)) v += 1;
        if (js.includes(x + 1)) v -= 1;
        const n = p.detail();
        if (n < 0.08) v -= 1;
        else if (n < 0.12) v += 1;
      }
      cell.set(x, y, STONE + Math.max(0, Math.min(6, v)));
    }
  }
  // Now and then a crack inside a block.
  if (p.layout() < 0.5) {
    let x = 3 + pick(p.layout, 10);
    let y = 1 + pick(p.layout, 8);
    const steps = 2 + pick(p.layout, 3);
    for (let k = 0; k < steps; k++) {
      const nx = Math.max(1, Math.min(14, x + pick(p.layout, 3) - 1));
      const ny = Math.min(15, y + 1);
      cell.line(x * d, y * d, nx * d, ny * d, STONE);
      x = nx;
      y = ny;
    }
  }
}

/**
 * Chips the open sides: a stepped bevel where two open sides meet, and notches along the left,
 * right and bottom sides (rock also on top). Returns the inside mask (1 = stone).
 */
function carve(p: Paint, mask: number, rough: number): Uint8Array {
  const { s, d } = p;
  const inside = new Uint8Array(s * s).fill(1);
  const cut = (x: number, y: number): void => {
    if (x >= 0 && y >= 0 && x < s && y < s) inside[y * s + x] = 0;
  };
  const corners: [number, boolean, boolean][] = [
    [EDGE_TOP | EDGE_LEFT, false, false],
    [EDGE_TOP | EDGE_RIGHT, true, false],
    [EDGE_BOTTOM | EDGE_LEFT, false, true],
    [EDGE_BOTTOM | EDGE_RIGHT, true, true],
  ];
  for (const [sides, right, bottom] of corners) {
    if ((mask & sides) !== sides) continue;
    const size = (1 + pick(p.layout, rough + 1)) * d;
    for (let ly = 0; ly < size; ly++) {
      for (let lx = 0; lx + ly < size; lx++) cut(right ? s - 1 - lx : lx, bottom ? s - 1 - ly : ly);
    }
  }
  for (const side of [EDGE_LEFT, EDGE_RIGHT, EDGE_BOTTOM, EDGE_TOP]) {
    if (!(mask & side) || (side === EDGE_TOP && rough < 2)) continue;
    const n = pick(p.layout, rough + 2);
    for (let k = 0; k < n; k++) {
      const at = 2 + pick(p.layout, 11);
      const len = 1 + pick(p.layout, 1 + rough);
      const depth = side === EDGE_TOP ? 1 : 1 + (rough > 1 && p.layout() < 0.5 ? 1 : 0);
      for (let i = 0; i < len * d; i++) {
        const along = at * d + i;
        const deep = depth * d - (d === 2 && (i === 0 || i === len * d - 1) ? 1 : 0);
        for (let j = 0; j < deep; j++) {
          if (side === EDGE_LEFT) cut(j, along);
          else if (side === EDGE_RIGHT) cut(s - 1 - j, along);
          else if (side === EDGE_BOTTOM) cut(along, s - 1 - j);
          else cut(along, j);
        }
      }
    }
  }
  return inside;
}

/** 1 where an inside pixel borders the outside: a carved pixel, or beyond an open side. */
function outlineMask(inside: Uint8Array, mask: number, s: number): Uint8Array {
  const out = (x: number, y: number): boolean => {
    if (x < 0) return (mask & EDGE_LEFT) !== 0;
    if (x >= s) return (mask & EDGE_RIGHT) !== 0;
    if (y < 0) return (mask & EDGE_TOP) !== 0;
    if (y >= s) return (mask & EDGE_BOTTOM) !== 0;
    return inside[y * s + x] === 0;
  };
  const edge = new Uint8Array(s * s);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      if (inside[y * s + x] && (out(x - 1, y) || out(x + 1, y) || out(x, y - 1) || out(x, y + 1))) edge[y * s + x] = 1;
    }
  }
  return edge;
}

/** Light from the upper left: rims under top outlines and beside left ones, shade along right and bottom ones. */
function lightEdges(cell: Cell, inside: Uint8Array, edge: Uint8Array, mask: number, p: Paint): void {
  const { s, d } = p;
  const at = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < s && y < s && edge[y * s + x] === 1;
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const i = y * s + x;
      if (!inside[i] || edge[i]) continue;
      let k = 0;
      if (at(x, y - 1)) k += 2;
      else if (d === 2 && at(x, y - 2)) k += 1;
      if (at(x - 1, y)) k += 1;
      if (at(x + 1, y)) k -= 1;
      if (at(x, y + 1)) k -= 1;
      else if (d === 2 && at(x, y + 2)) k -= 1;
      if (mask & EDGE_BOTTOM && y >= s - 3 * d) k -= 1;
      if (k !== 0) cell.px[i] = shade(cell.px[i], k);
    }
  }
}

/** Moss along the top edge in patches, with drips and a shadow under it, creeping down open sides. */
function addMoss(cell: Cell, inside: Uint8Array, edge: Uint8Array, mask: number, p: Paint, cover: number): void {
  const { s, d } = p;
  const firstInside = (x: number): number => {
    let y = 0;
    while (y < s && !inside[y * s + x]) y++;
    return y;
  };
  const paintColumn = (x: number, top: number, rows: number): void => {
    for (let k = 1; k <= rows; k++) {
      const y = top + k;
      if (y >= s || !inside[y * s + x] || edge[y * s + x]) return;
      const t = (k - 1) / rows;
      let tone = t < 0.34 ? 3 : t < 0.67 ? 2 : 1;
      if (k === 1 && p.detail() < 0.3) tone = 4;
      if (k === rows && rows >= 3 * d) tone = 0;
      cell.set(x, y, MOSS + tone);
    }
    const below = top + rows + 1;
    if (below < s && inside[below * s + x] && !edge[below * s + x] && isStone(cell.get(x, below))) cell.set(x, below, STONE);
  };
  let wx = 0;
  let leftOn = false;
  let rightOn = false;
  while (wx < 16) {
    const len = 2 + pick(p.layout, 6);
    const on = p.layout() < cover;
    for (let x = wx; x < Math.min(16, wx + len); x++) {
      const drip = p.layout();
      if (!on) continue;
      if (x === 0) leftOn = true;
      if (x === 15) rightOn = true;
      const thick = 1 + (drip < 0.55 ? 1 : 0) + (drip < 0.18 ? 2 : 0);
      for (let lx = x * d; lx < x * d + d; lx++) {
        const rows = thick * d + (d === 2 && p.detail() < 0.35 ? 1 : 0);
        paintColumn(lx, firstInside(lx), rows);
      }
    }
    wx += len;
  }
  // Down the open sides from a mossy corner.
  const creep = 1 + pick(p.layout, 4);
  for (const [open, on, right] of [
    [mask & EDGE_LEFT, leftOn, false],
    [mask & EDGE_RIGHT, rightOn, true],
  ] as const) {
    if (!open || !on) continue;
    for (let y = 0; y < (creep + 2) * d; y++) {
      // The first pixel inside the side outline.
      let x = right ? s - 1 : 0;
      while (x >= 0 && x < s && (!inside[y * s + x] || edge[y * s + x])) x += right ? -1 : 1;
      if (x >= 0 && x < s && isStone(cell.get(x, y))) cell.set(x, y, MOSS + (y < creep * d ? 2 : 1));
    }
  }
}

/** Specular glints on the wet walkway of the deck. */
function addSheen(cell: Cell, inside: Uint8Array, edge: Uint8Array, p: Paint): void {
  const { s, d } = p;
  for (let x = 0; x < s; x++) {
    let y = 0;
    while (y < s && (!inside[y * s + x] || edge[y * s + x])) y++;
    if (y < 3 * d && p.detail() < 0.3) {
      // A streak of two or three pixels along the deck, as rain-wet stone shows a light.
      const len = 2 + (p.detail() < 0.4 ? 1 : 0);
      for (let i = 0; i < len * d && x + i < s; i++) if (inside[y * s + x + i] && !edge[y * s + x + i]) cell.set(x + i, y, SHEEN);
    }
  }
}

function paintSolid(style: ZoneStyle, mask: number, p: Paint): Cell {
  const cell = new Cell(p.s);
  switch (style.wall) {
    case 'bricks':
      fillCourses(cell, p, brickCourses(p, mask), 0.07, false);
      break;
    case 'flagstones':
      fillCourses(cell, p, flagstoneCourses(p, mask), 0.03, true);
      break;
    case 'deck':
      fillCourses(cell, p, deckCourses(p, mask), 0.05, false);
      if (mask & EDGE_TOP) fillDeckTop(cell, p);
      addStreaks(cell, p);
      break;
    case 'rock':
      fillRock(cell, p);
      break;
  }
  const inside = carve(p, mask, style.wall === 'rock' ? 2 : 1);
  const edge = outlineMask(inside, mask, p.s);
  lightEdges(cell, inside, edge, mask, p);
  if (mask & EDGE_TOP) {
    if (style.wall === 'deck') addSheen(cell, inside, edge, p);
    if (style.mossCover > 0) addMoss(cell, inside, edge, mask, p, style.mossCover);
  }
  for (let i = 0; i < cell.px.length; i++) {
    if (!inside[i]) cell.px[i] = 0;
    else if (edge[i]) cell.px[i] = OUT;
  }
  return cell;
}

// ---------------------------------------------------------------------------
// Ladders, ledges, gate bars, railing

/** Rounded wood: a lit left column, a shaded right one (`w` layer px wide). */
function woodColumn(i: number, w: number): number {
  return i === 0 ? WOOD + 3 : i === w - 1 ? WOOD + 1 : WOOD + 2;
}

/** Variant bits: 1 = top end (a landing plank, since the top ladder tile holds the hero), 2 = bottom end. */
function paintLadder(variant: number, p: Paint): Cell {
  const { s, d } = p;
  const cell = new Cell(s);
  const top = (variant & 1) !== 0;
  const bottom = (variant & 2) !== 0;
  // Rungs, 8 px apart as in the greybox, behind the rails.
  for (const wy of [4, 12]) {
    for (let y = wy * d; y < (wy + 2) * d; y++) {
      const v = y === wy * d ? WOOD + 3 : y === (wy + 2) * d - 1 ? WOOD + 1 : WOOD + 2;
      for (let x = 3 * d; x < 13 * d; x++) cell.set(x, y, p.detail() < 0.08 ? shade(v, -1) : v);
    }
  }
  const y0 = top ? 1 * d : 0;
  const y1 = bottom ? 15 * d : s;
  for (const wx of [3, 11]) {
    for (let y = y0; y < y1; y++) {
      for (let i = 0; i < 2 * d; i++) {
        const v = woodColumn(i, 2 * d);
        cell.set(wx * d + i, y, d === 2 && p.detail() < 0.1 ? shade(v, -1) : v);
      }
    }
  }
  if (top) {
    for (let y = d; y < 4 * d; y++) {
      const v = y < 2 * d ? WOOD + 4 : y < 3 * d ? WOOD + 2 : WOOD + 1;
      for (let x = 0; x < s; x++) cell.set(x, y, v);
    }
    for (const wx of [4, 12]) cell.set(wx * d, 2 * d, IRON + 3);
  }
  cell.outline(OUT);
  return cell;
}

/** Variant bits: 1 = left end, 2 = right end. Stone slabs on corbels, or wooden planks on iron brackets. */
function paintLedge(style: ZoneStyle, variant: number, p: Paint): Cell {
  const { s, d } = p;
  const cell = new Cell(s);
  const leftEnd = (variant & 1) !== 0;
  const rightEnd = (variant & 2) !== 0;
  const x0 = leftEnd ? d : 0;
  const x1 = rightEnd ? s - d : s;
  if (style.ledge === 'stone') {
    const joint = (4 + pick(p.layout, 8)) * d;
    for (let y = d; y < 5 * d; y++) {
      for (let x = x0; x < x1; x++) {
        let v = y < 2 * d ? 5 : y >= 4 * d ? 2 : 3 + (p.detail() < 0.08 ? 1 : 0);
        if (x === joint) v = 0;
        cell.set(x, y, STONE + v);
      }
    }
    for (const [end, flip] of [
      [leftEnd, false],
      [rightEnd, true],
    ] as const) {
      if (!end) continue;
      // A stepped corbel under the end of the slab.
      for (let step = 0; step < 3; step++) {
        const w = (4 - step) * d;
        for (let y = (5 + step * 2) * d; y < (7 + step * 2) * d; y++) {
          for (let i = 0; i < w; i++) {
            const x = flip ? x1 - 1 - i : x0 + i;
            cell.set(x, y, STONE + (y === (5 + step * 2) * d ? 2 : i === (flip ? w - 1 : 0) ? 4 : 3));
          }
        }
      }
    }
  } else {
    const seam = (5 + pick(p.layout, 6)) * d;
    for (let y = d; y < 4 * d; y++) {
      for (let x = x0; x < x1; x++) {
        let v = y < 2 * d ? 3 : y >= 3 * d ? 1 : 2;
        if (y >= 2 * d && y < 3 * d && p.detail() < 0.15) v -= 1;
        cell.set(x, y, x === seam ? WOOD : WOOD + v);
      }
    }
    for (const [end, flip] of [
      [leftEnd, false],
      [rightEnd, true],
    ] as const) {
      if (!end) continue;
      // An iron bracket: a strap under the plank and a diagonal brace.
      const bx = flip ? x1 - 3 * d : x0 + d;
      cell.rect(bx, 4 * d, 2 * d, 7 * d, IRON + 2);
      const from = flip ? bx : bx + 2 * d;
      const to = flip ? bx - 4 * d : bx + 6 * d;
      for (let t = 0; t < d; t++) cell.line(from, 10 * d - t, to, 4 * d - t, IRON + 1);
      cell.set(bx, 4 * d, IRON + 3);
    }
  }
  cell.outline(OUT);
  return cell;
}

/**
 * Iron portcullis bars. Variants: 0 middle, 1 top (with a beam), 2 bottom (spiked), 3 raised: the
 * open gate's bars pulled up into its top tile.
 */
function paintGate(variant: number, p: Paint): Cell {
  const { s, d } = p;
  const cell = new Cell(s);
  const raised = variant === 3;
  const top = variant === 1;
  const spikes = variant === 2 || raised;
  const barEnd = raised ? 7 : spikes ? 13 : 16;
  const barStart = top ? 3 : 0;
  for (const wx of [2, 7, 12]) {
    for (let y = barStart * d; y < barEnd * d; y++) {
      for (let i = 0; i < 2 * d; i++) {
        const v = i === 0 ? IRON + 3 : i === 2 * d - 1 ? IRON + 1 : IRON + 2;
        cell.set(wx * d + i, y, p.detail() < 0.06 ? RUST : v);
      }
    }
    if (spikes) {
      // A point under each bar.
      for (let k = 0; k < 3 * d; k++) {
        const w = Math.max(1, 2 * d - Math.floor((k * 2 * d) / (3 * d)));
        const x = wx * d + Math.floor((2 * d - w) / 2);
        cell.rect(x, barEnd * d + k, w, 1, k === 0 ? IRON + 2 : IRON + 1);
      }
    }
  }
  const crossY = raised ? 2 : 7;
  for (let y = crossY * d; y < (crossY + 2) * d; y++) {
    for (let x = d; x < s - d; x++) cell.set(x, y, y === crossY * d ? IRON + 3 : IRON + 1);
  }
  if (top) {
    for (let y = 0; y < 3 * d; y++) for (let x = 0; x < s; x++) cell.set(x, y, y < d ? IRON + 3 : y < 2 * d ? IRON + 2 : IRON + 1);
    for (const wx of [1, 14]) cell.set(wx * d, d, RUST);
  }
  cell.outline(OUT);
  return cell;
}

/** The bridge railing on the deck, behind the hero: a top rail and balusters. Variant bits: 1 = left end, 2 = right end. */
function paintRailing(variant: number, p: Paint): Cell {
  const { s, d } = p;
  const cell = new Cell(s);
  const leftEnd = (variant & 1) !== 0;
  const rightEnd = (variant & 2) !== 0;
  // Dark stone: it stands back from the deck.
  for (const wx of [4, 11]) {
    for (let y = 10 * d; y < s; y++) {
      for (let i = 0; i < 2 * d; i++) cell.set(wx * d + i, y, STONE + (i === 0 ? 2 : 1));
    }
  }
  const x0 = leftEnd ? 1 * d : 0;
  const x1 = rightEnd ? 15 * d : s;
  for (let y = 7 * d; y < 10 * d; y++) {
    for (let x = x0; x < x1; x++) cell.set(x, y, y < 7 * d + 1 ? STONE + 6 : STONE + (y < 8 * d ? 4 : y >= 9 * d ? 0 : 1 + (p.detail() < 0.1 ? 1 : 0)));
  }
  for (const [end, wx] of [
    [leftEnd, 1],
    [rightEnd, 12],
  ] as const) {
    if (!end) continue;
    // A taller end post with a cap.
    cell.rect(wx * d, 5 * d, 3 * d, s - 5 * d, STONE + 1);
    cell.rect(wx * d, 5 * d, d, s - 5 * d, STONE + 2);
    cell.rect((wx - (wx === 1 ? 1 : 0)) * d, 4 * d, 4 * d, d, STONE + 3);
  }
  cell.outline(OUT);
  return cell;
}

// ---------------------------------------------------------------------------
// The props

/** A filled rectangle in world px. */
function box(c: Cell, d: number, x: number, y: number, w: number, h: number, v: number): void {
  c.rect(x * d, y * d, w * d, h * d, v);
}

/** A line in world px, `d` px thick. */
function stroke(c: Cell, d: number, x0: number, y0: number, x1: number, y1: number, v: number): void {
  for (let dx = 0; dx < d; dx++) for (let dy = 0; dy < d; dy++) c.line(x0 * d + dx, y0 * d + dy, x1 * d + dx, y1 * d + dy, v);
}

/** Lights the pixels next to the right side of `ink`: a lip catching the light. */
function lipRight(c: Cell, ink: number, lit: number): void {
  const at: number[] = [];
  for (let y = 0; y < c.s; y++) for (let x = 0; x < c.s - 1; x++) if (c.get(x, y) === ink && c.get(x + 1, y) === 0) at.push(y * c.s + x + 1);
  for (const i of at) c.px[i] = lit;
}

/**
 * A climbing chain in iron: round links face-on and edge-on in turn, 6 px wide, so a chain is never
 * mistaken for the thin brown rope. The top tile has an anchor plate under the ceiling.
 */
function paintChainTile(top: boolean, p: Paint): Cell {
  const { s, d } = p;
  const cell = new Cell(s);
  const link = (y: number): void => {
    for (let wy = y; wy < y + 8; wy++) {
      for (let wx = 5; wx < 11; wx++) {
        if (wx >= 7 && wx < 9 && wy >= y + 2 && wy < y + 6) continue;
        const v = wx === 5 || wy === y ? IRON + 3 : wx === 10 || wy === y + 7 ? IRON + 1 : IRON + 2;
        box(cell, d, wx, wy, 1, 1, v);
      }
    }
  };
  const edge = (y: number, h: number): void => {
    box(cell, d, 7, y, 1, h, IRON + 3);
    box(cell, d, 8, y, 1, h, IRON + 1);
  };
  if (top) {
    box(cell, d, 3, 0, 10, 3, IRON + 2);
    box(cell, d, 3, 0, 10, 1, IRON + 3);
    box(cell, d, 3, 2, 10, 1, IRON + 1);
    for (const wx of [4, 11]) box(cell, d, wx, 1, 1, 1, IRON);
    edge(3, 5);
    link(8);
  } else {
    link(0);
    edge(8, 8);
  }
  if (d === 2) for (let i = 0; i < cell.px.length; i++) if (cell.px[i] === IRON + 2 && p.detail() < 0.06) cell.px[i] = RUST;
  cell.outline(OUT);
  return cell;
}

/** A rope: one thin strand of hemp, twisting, with no outline and none of the chain's iron. The top tile has a knot. */
function paintRopeTile(top: boolean, p: Paint): Cell {
  const { s, d } = p;
  const cell = new Cell(s);
  for (let wy = 0; wy < 16; wy++) {
    const twist = (wy >> 1) & 1;
    box(cell, d, 7, wy, 1, 1, twist ? WOOD + 4 : WOOD + 3);
    box(cell, d, 8, wy, 1, 1, twist ? WOOD + 2 : WOOD + 1);
  }
  if (top) {
    box(cell, d, 6, 0, 3, 3, WOOD + 2);
    box(cell, d, 6, 0, 3, 1, WOOD + 4);
    box(cell, d, 8, 1, 1, 2, WOOD + 1);
    box(cell, d, 6, 2, 3, 1, WOOD + 1);
  }
  return cell;
}

/** Bold cracks across a wall, over its stone: a dark fracture with a branch each way and a lit lip. */
function paintCracked(p: Paint): Cell {
  const { s, d } = p;
  const cell = new Cell(s);
  const path: [number, number][] = [
    [6, 0],
    [8, 4],
    [6, 8],
    [9, 12],
    [8, 15],
  ];
  for (let i = 0; i + 1 < path.length; i++) stroke(cell, d, path[i][0], path[i][1], path[i + 1][0], path[i + 1][1], OUT);
  stroke(cell, d, 8, 4, 12, 6, OUT);
  stroke(cell, d, 6, 8, 2, 10, OUT);
  stroke(cell, d, 9, 12, 13, 13, OUT);
  lipRight(cell, OUT, STONE + 5);
  return cell;
}

/** A floor that gives way under a crouching hero: only a fine hairline, which a careful eye catches. */
function paintBreaking(p: Paint): Cell {
  const { s, d } = p;
  const cell = new Cell(s);
  stroke(cell, d, 7, 4, 8, 7, STONE);
  stroke(cell, d, 8, 7, 7, 10, STONE);
  stroke(cell, d, 7, 10, 9, 12, STONE);
  return cell;
}

/** A crumbling ledge: a crack along its underside and chips ready to fall. */
function paintCrumbling(p: Paint): Cell {
  const { s, d } = p;
  const cell = new Cell(s);
  stroke(cell, d, 0, 11, 4, 13, OUT);
  stroke(cell, d, 4, 13, 8, 10, OUT);
  stroke(cell, d, 8, 10, 12, 13, OUT);
  stroke(cell, d, 12, 13, 15, 11, OUT);
  for (const [x, y] of [
    [3, 5],
    [10, 6],
    [6, 8],
  ]) {
    box(cell, d, x, y, 2, 1, STONE + 1);
  }
  lipRight(cell, OUT, STONE + 4);
  return cell;
}

/** An arrow-trap slab once the hero has seen it: a pressure plate in the floor with a dark gap along its edges. */
function paintSlabSeen(p: Paint): Cell {
  const { s, d } = p;
  const cell = new Cell(s);
  box(cell, d, 0, 3, 16, 1, OUT);
  box(cell, d, 0, 0, 1, 3, OUT);
  box(cell, d, 15, 0, 1, 3, OUT);
  box(cell, d, 1, 0, 14, 3, STONE + 4);
  box(cell, d, 1, 0, 14, 1, STONE + 5);
  box(cell, d, 1, 2, 14, 1, STONE + 3);
  return cell;
}

/** The key door: planks with iron bands and a lock (on the lower tile), or the empty doorway with a leaf swung back. */
function paintDoor(open: boolean, top: boolean, p: Paint): Cell {
  const { s, d } = p;
  const cell = new Cell(s);
  if (open) {
    for (const wx of [0, 14]) {
      box(cell, d, wx, 0, 2, 16, STONE + 1);
      box(cell, d, wx === 0 ? 1 : 14, 0, 1, 16, STONE + 3);
    }
    box(cell, d, 2, top ? 2 : 0, 2, top ? 14 : 16, WOOD + 2);
    box(cell, d, 2, top ? 2 : 0, 1, top ? 14 : 16, WOOD + 3);
    if (top) box(cell, d, 0, 0, 16, 2, STONE + 2);
    return cell;
  }
  for (let wx = 0; wx < 16; wx++) {
    const v = wx === 0 || wx === 15 ? OUT : wx % 4 === 0 ? WOOD + 1 : wx % 4 === 1 ? WOOD + 3 : WOOD + 2;
    box(cell, d, wx, 0, 1, 16, v);
  }
  for (const wy of [3, 11]) {
    box(cell, d, 1, wy, 14, 2, IRON + 2);
    box(cell, d, 1, wy, 14, 1, IRON + 3);
    for (const wx of [2, 13]) box(cell, d, wx, wy, 1, 1, IRON + 1);
  }
  if (top) {
    box(cell, d, 0, 0, 16, 2, STONE + 2);
    box(cell, d, 0, 0, 16, 1, STONE + 4);
  } else {
    box(cell, d, 10, 6, 4, 5, IRON + 3);
    box(cell, d, 10, 10, 4, 1, IRON + 1);
    box(cell, d, 11, 7, 2, 2, OUT);
  }
  if (d === 2) for (let i = 0; i < cell.px.length; i++) if (cell.px[i] === WOOD + 2 && p.detail() < 0.1) cell.px[i] = WOOD + 1;
  return cell;
}

/** Spikes of a trap floor: a grating with stubs at rest, or four iron spikes out. */
function paintSpikes(out: boolean, p: Paint): Cell {
  const { s, d } = p;
  const cell = new Cell(s);
  if (!out) {
    box(cell, d, 1, 15, 14, 1, IRON + 1);
    for (const wx of [2, 6, 10, 13]) box(cell, d, wx, 14, 2, 1, IRON + 3);
  } else {
    box(cell, d, 1, 14, 14, 2, IRON + 1);
    box(cell, d, 1, 14, 14, 1, IRON + 2);
    for (const wx of [1, 5, 9, 13]) {
      for (let k = 0; k < 11; k++) {
        const w = k < 3 ? 1 : k < 6 ? 2 : 3;
        const x = w === 1 ? wx + 1 : wx;
        box(cell, d, x, 13 - k, w, 1, k < 3 ? IRON + 3 : IRON + 2);
        box(cell, d, x + w - 1, 13 - k, 1, 1, IRON + 1);
      }
    }
  }
  cell.outline(OUT);
  return cell;
}

/** The wall switch: an iron stud standing out of the wall, or sunk into it once struck. */
function paintSwitch(pressed: boolean, p: Paint): Cell {
  const { s, d } = p;
  const cell = new Cell(s);
  box(cell, d, 5, 5, 6, 6, OUT);
  if (pressed) {
    box(cell, d, 6, 6, 4, 4, IRON + 1);
  } else {
    box(cell, d, 5, 4, 6, 6, IRON + 2);
    box(cell, d, 5, 4, 6, 1, IRON + 3);
    box(cell, d, 5, 4, 1, 6, IRON + 3);
    box(cell, d, 6, 5, 2, 2, SHEEN);
    box(cell, d, 10, 5, 1, 5, IRON + 1);
    box(cell, d, 5, 9, 6, 1, IRON + 1);
    box(cell, d, 5, 10, 6, 1, OUT);
  }
  return cell;
}

/** A niche in the wall: a small arched recess with a glint, or the dark hollow after it has been struck. */
function paintNiche(open: boolean, p: Paint): Cell {
  const { s, d } = p;
  const cell = new Cell(s);
  box(cell, d, 4, 4, 8, 9, OUT);
  box(cell, d, 5, 3, 6, 1, OUT);
  box(cell, d, 4, 13, 8, 1, STONE + 5);
  box(cell, d, 3, 5, 1, 8, STONE + 1);
  box(cell, d, 12, 5, 1, 8, STONE + 5);
  if (!open) {
    box(cell, d, 7, 7, 2, 3, STONE + 4);
    box(cell, d, 7, 7, 1, 1, SHEEN);
  }
  return cell;
}

/** A lever on its plate, standing up or pulled down. */
function paintLever(pulled: boolean, p: Paint): Cell {
  const { s, d } = p;
  const cell = new Cell(s);
  box(cell, d, 5, 10, 6, 4, IRON + 2);
  box(cell, d, 5, 10, 6, 1, IRON + 3);
  box(cell, d, 5, 13, 6, 1, IRON + 1);
  const [x, y] = pulled ? [13, 12] : [3, 4];
  stroke(cell, d, 8, 11, x, y, IRON + 3);
  box(cell, d, x - 1, y - 1, 3, 3, RUST);
  box(cell, d, x - 1, y - 1, 1, 1, WOOD + 4);
  cell.outline(OUT);
  return cell;
}

/** A dynamite barrel: wooden staves, two iron hoops and a red band; lit, with a burning fuse. */
function paintBarrel(lit: boolean, p: Paint): Cell {
  const { s, d } = p;
  const cell = new Cell(s);
  for (let wy = 3; wy < 16; wy++) {
    const half = wy === 3 || wy === 15 ? 3 : 4;
    for (let wx = 8 - half - 1; wx < 8 + half + 1; wx++) {
      const v = wx === 8 - half - 1 ? WOOD + 3 : wx === 8 + half ? WOOD + 1 : (wx & 1) === 0 ? WOOD + 2 : WOOD + 3;
      box(cell, d, wx, wy, 1, 1, v);
    }
  }
  for (const wy of [5, 12]) {
    box(cell, d, 2, wy, 12, 1, IRON + 2);
    box(cell, d, 2, wy + 1, 12, 1, IRON + 1);
  }
  box(cell, d, 3, 8, 10, 2, RUST);
  if (lit) {
    box(cell, d, 8, 1, 1, 2, WOOD + 1);
    box(cell, d, 7, 0, 3, 1, SHEEN);
  }
  cell.outline(OUT);
  return cell;
}

/** A barricade of planks nailed across the way, with a brace. */
function paintBarricade(p: Paint): Cell {
  const { s, d } = p;
  const cell = new Cell(s);
  stroke(cell, d, 1, 14, 14, 1, WOOD + 1);
  for (const wy of [1, 6, 11]) {
    box(cell, d, 1, wy, 14, 3, WOOD + 2);
    box(cell, d, 1, wy, 14, 1, WOOD + 3);
    box(cell, d, 1, wy + 2, 14, 1, WOOD + 1);
    for (const wx of [2, 13]) box(cell, d, wx, wy + 1, 1, 1, IRON + 3);
  }
  cell.outline(OUT);
  return cell;
}

/** A boulder wedged in the ceiling's crack. */
function paintRock(p: Paint): Cell {
  const { s, d } = p;
  const cell = new Cell(s);
  const widths = [6, 8, 10, 10, 10, 10, 10, 8, 6];
  for (let k = 0; k < widths.length; k++) {
    const w = widths[k];
    const x0 = 8 - (w >> 1);
    for (let wx = x0; wx < x0 + w; wx++) {
      const lit = wx - x0 + k < 5 ? 1 : 0;
      const dark = wx - x0 >= w - 2 || k >= widths.length - 2 ? 1 : 0;
      box(cell, d, wx, 1 + k, 1, 1, STONE + 3 + lit - dark);
    }
  }
  box(cell, d, 6, 5, 3, 1, STONE + 1);
  box(cell, d, 9, 7, 2, 1, STONE + 1);
  cell.outline(OUT);
  return cell;
}

/** The bell on its beam, in bronze; ringing, it swings aside with its clapper out the other way. */
function paintBell(ring: boolean, p: Paint): Cell {
  const { s, d } = p;
  const cell = new Cell(s);
  box(cell, d, 3, 0, 10, 2, IRON + 2);
  box(cell, d, 3, 0, 10, 1, IRON + 3);
  const sway = ring ? 1 : 0;
  box(cell, d, 7 + sway, 2, 2, 2, IRON + 1);
  const rows: [number, number][] = [
    [6, 4],
    [5, 6],
    [5, 6],
    [5, 6],
    [4, 8],
    [4, 8],
    [3, 10],
    [3, 10],
  ];
  for (let k = 0; k < rows.length; k++) {
    const [x0, w] = rows[k];
    for (let wx = x0; wx < x0 + w; wx++) {
      const v = k === rows.length - 1 ? WOOD + 4 : wx - x0 < 2 ? WOOD + 4 : wx - x0 >= w - 2 ? WOOD + 1 : RUST;
      box(cell, d, wx + sway, 4 + k, 1, 1, v);
    }
  }
  box(cell, d, 6 + sway, 6, 1, 2, SHEEN);
  box(cell, d, ring ? 5 : 7, 12, 2, 2, IRON + 2);
  if (ring) {
    box(cell, d, 1, 7, 1, 3, SHEEN);
    box(cell, d, 14, 7, 1, 3, SHEEN);
  }
  cell.outline(OUT);
  return cell;
}

/** The mouth of an arrow shooter in a wall, an iron-rimmed slot opening to the right (or, mirrored, the left). */
function paintShooter(right: boolean, p: Paint): Cell {
  const { s, d } = p;
  const cell = new Cell(s);
  const at = (x: number, w: number): number => (right ? x : 16 - x - w);
  box(cell, d, at(9, 7), 5, 7, 1, IRON + 3);
  box(cell, d, at(9, 7), 10, 7, 1, IRON + 1);
  box(cell, d, at(9, 1), 5, 1, 6, IRON + 2);
  box(cell, d, at(10, 6), 6, 6, 4, OUT);
  return cell;
}

// ---------------------------------------------------------------------------
// Overlays for the decoration

/** A crack: a thin zigzag fracture running down, in the mortar's dark, its right lip catching the light. */
function paintCrack(p: Paint): Cell {
  const { s, d } = p;
  const cell = new Cell(s);
  let x = 4 + pick(p.layout, 8);
  let y = 2 + pick(p.layout, 4);
  const steps = 4 + pick(p.layout, 5);
  for (let k = 0; k < steps; k++) {
    const nx = Math.max(1, Math.min(14, x + pick(p.layout, 3) - 1));
    const ny = Math.min(14, y + 1);
    cell.line(x * d, y * d, nx * d, ny * d, STONE);
    // At density 2 a hairline splits off now and then.
    if (d === 2 && p.detail() < 0.25) cell.line(nx * d, ny * d, nx * d + (p.detail() < 0.5 ? -2 : 2), ny * d + 1, STONE);
    x = nx;
    y = ny;
  }
  const lit: number[] = [];
  for (let yy = 0; yy < s; yy++) for (let xx = 0; xx < s - 1; xx++) if (cell.get(xx, yy) === STONE && cell.get(xx + 1, yy) === 0) lit.push(yy * s + xx + 1);
  for (const i of lit) cell.px[i] = STONE + 4;
  return cell;
}

/** A tuft of grass whose roots sit on the cell's bottom row. */
function paintGrass(p: Paint): Cell {
  const { s, d } = p;
  const cell = new Cell(s);
  const blades = 3 + pick(p.layout, 4);
  const centre = 5 + pick(p.layout, 6);
  for (let k = 0; k < blades; k++) {
    const x = Math.max(1, Math.min(14, centre + pick(p.layout, 7) - 3));
    const h = 2 + pick(p.layout, 5);
    const lean = pick(p.layout, 3) - 1;
    const top = s - 1 - h * d;
    for (let y = s - 1; y > top; y--) {
      const t = (s - 1 - y) / (h * d);
      const lx = x * d + Math.round(lean * t * t * d * 1.5);
      cell.set(lx, y, MOSS + (t < 0.3 ? 1 : t < 0.7 ? 2 : p.detail() < 0.4 ? 4 : 3));
    }
  }
  // Dark roots along the bottom.
  for (let x = 0; x < s; x++) if (cell.get(x, s - 1)) cell.set(x, s - 1, MOSS);
  return cell;
}

/** A puddle on a walkway: its top row on the surface line, bright where it mirrors the sky. */
function paintPuddle(p: Paint): Cell {
  const { s, d } = p;
  const cell = new Cell(s);
  const w = 6 + pick(p.layout, 7);
  const x0 = pick(p.layout, 17 - w);
  const glints = [x0 + 1 + pick(p.layout, Math.max(1, w - 3)), x0 + 2 + pick(p.layout, Math.max(1, w - 4)), x0 + pick(p.layout, w)];
  for (let x = x0 * d; x < (x0 + w) * d; x++) {
    const wx = Math.floor(x / d);
    const end = wx === x0 || wx === x0 + w - 1;
    cell.set(x, 0, glints.includes(wx) ? SHEEN : WATER + 1);
    for (let y = 1; y < (end ? 1 : 2) * d + (end ? 0 : 1); y++) cell.set(x, y, y === 1 && !end ? WATER + 1 : WATER);
  }
  return cell;
}

// ---------------------------------------------------------------------------
// The tileset

function zoneKey(name: string): number {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 0x01000193);
  return h;
}

/**
 * The tileset atlas of a zone (layout at the top of this file), deterministic per seed. Unknown
 * zones get the gate's look.
 */
export function buildTileset(zone: string, density: 1 | 2, seed: number): ImageData {
  const name = styleName(zone);
  const style = STYLES[name];
  const s = TILE * density;
  const atlas = new Atlas(s, TILESET_COLUMNS, TILESET_ROWS);
  const key = zoneKey(name);
  const paint = (row: number, col: number): Paint => ({
    s,
    d: density,
    layout: seeded(hashInts(seed, key, row, col)),
    detail: seeded(hashInts(seed, key, row, col, density, 0x5eed)),
  });
  for (let v = 0; v < SOLID_VARIANTS; v++) {
    for (let mask = 0; mask < 16; mask++) {
      const cell = paintSolid(style, mask, paint(v, mask));
      atlas.put(cell, mask, v);
      // Deeper tiles never have an open top.
      if (mask & EDGE_TOP) continue;
      for (let depth = 1; depth < DEPTHS; depth++) atlas.put(cell.remap(DARKER[depth]), mask, depth * SOLID_VARIANTS + v);
    }
  }
  for (let v = 0; v < 4; v++) {
    atlas.put(paintLadder(v, paint(ROW_PARTS, v)), v, ROW_PARTS);
    atlas.put(paintLedge(style, v, paint(ROW_PARTS, 4 + v)), 4 + v, ROW_PARTS);
    atlas.put(paintGate(v, paint(ROW_PARTS, 8 + v)), 8 + v, ROW_PARTS);
    if (style.railing) atlas.put(paintRailing(v, paint(ROW_PARTS, 12 + v)), 12 + v, ROW_PARTS);
    atlas.put(paintCrack(paint(ROW_OVERLAYS, v)), v, ROW_OVERLAYS);
    if (style.mossCover > 0) atlas.put(paintGrass(paint(ROW_OVERLAYS, 4 + v)), 4 + v, ROW_OVERLAYS);
    if (style.railing) atlas.put(paintPuddle(paint(ROW_OVERLAYS, 8 + v)), 8 + v, ROW_OVERLAYS);
  }
  const put = (cell: number, art: (p: Paint) => Cell): void => {
    const col = cell % TILESET_COLUMNS;
    const row = Math.floor(cell / TILESET_COLUMNS);
    atlas.put(art(paint(row, col)), col, row);
  };
  put(PROP_CELLS.chain, (p) => paintChainTile(false, p));
  put(PROP_CELLS.chainTop, (p) => paintChainTile(true, p));
  put(PROP_CELLS.rope, (p) => paintRopeTile(false, p));
  put(PROP_CELLS.ropeTop, (p) => paintRopeTile(true, p));
  put(PROP_CELLS.cracked, paintCracked);
  put(PROP_CELLS.breaking, paintBreaking);
  put(PROP_CELLS.crumbling, paintCrumbling);
  put(PROP_CELLS.slabSeen, paintSlabSeen);
  put(PROP_CELLS.doorShut, (p) => paintDoor(false, false, p));
  put(PROP_CELLS.doorShutTop, (p) => paintDoor(false, true, p));
  put(PROP_CELLS.doorOpen, (p) => paintDoor(true, false, p));
  put(PROP_CELLS.doorOpenTop, (p) => paintDoor(true, true, p));
  put(PROP_CELLS.spikesIdle, (p) => paintSpikes(false, p));
  put(PROP_CELLS.spikesOut, (p) => paintSpikes(true, p));
  put(PROP_CELLS.switchIdle, (p) => paintSwitch(false, p));
  put(PROP_CELLS.switchPressed, (p) => paintSwitch(true, p));
  put(PROP_CELLS.nicheIdle, (p) => paintNiche(false, p));
  put(PROP_CELLS.nicheOpen, (p) => paintNiche(true, p));
  put(PROP_CELLS.leverIdle, (p) => paintLever(false, p));
  put(PROP_CELLS.leverPulled, (p) => paintLever(true, p));
  put(PROP_CELLS.barrelIdle, (p) => paintBarrel(false, p));
  put(PROP_CELLS.barrelLit, (p) => paintBarrel(true, p));
  put(PROP_CELLS.barricade, paintBarricade);
  put(PROP_CELLS.rock, paintRock);
  put(PROP_CELLS.bell, (p) => paintBell(false, p));
  put(PROP_CELLS.bellRing, (p) => paintBell(true, p));
  put(PROP_CELLS.shooterRight, (p) => paintShooter(true, p));
  put(PROP_CELLS.shooterLeft, (p) => paintShooter(false, p));
  return atlas.toImageData(style.colours);
}

// ---------------------------------------------------------------------------
// Drawing

/** A stable hash of a tile position, for variants and decoration. */
export function tileHash(tx: number, ty: number, salt: number): number {
  return hashInts(tx, ty, salt);
}

/** What the level's tiles look like, worked out once per level. */
interface LevelArt {
  /** Zone name per tile column. */
  zones: string[];
  /** Atlas cell per tile, -1 for none. */
  cells: Int16Array;
  /** Atlas cell of the railing on the empty tile above a deck, -1 for none. */
  rails: Int16Array;
  /** The arena gates: tile and atlas cells when closed and when open (-1: nothing to draw). */
  gates: { tx: number; ty: number; closed: number; open: number }[];
  /** Per tile, the prop that owns it plus one (an index into `Level.props` and `World.props`), 0 for none. */
  props: Int16Array;
  /** The hidden rooms: rooms cut into the rock that stay solid stone to the eye until their place is found. */
  sealed: SealedRoom[];
}

/**
 * A hidden room (the `secrets:` rectangle of a place whose surroundings are stone all round) and the cells that
 * paint it as solid wall while the place is not found: its interior and the stone around it, as the stone sees
 * them with the room filled in. Tiles that belong to a prop keep their own look (a crack is a tell).
 */
interface SealedRoom {
  place: number;
  cells: { tx: number; ty: number; cell: number }[];
}

/** Share of the tiles around a `secrets:` rectangle that must be stone for it to count as a room in the rock. */
const ROOM_STONE_SHARE = 0.9;

/** Props that look like stone while they stand: the stone under them is drawn with their neighbours' autotiling. */
const STONE_PROPS: ReadonlySet<string> = new Set(['breaking', 'crumbling', 'cracked', 'slab', 'switch', 'niche', 'shooter']);

const ARTS = new WeakMap<Level, LevelArt>();

/** The zone name of every tile column. */
export function columnZones(level: Level): string[] {
  return levelArt(level).zones;
}

/** The atlas cell of the stone-eye tile (`stone` is the tiles as the stone sees them), -1 for none. */
function cellOf(level: Level, stone: Uint8Array, tx: number, ty: number): number {
  const { w, h } = level;
  const t = stone[ty * w + tx];
  if (t === T.Empty) return -1;
  const code = (x: number, y: number): number => (x < 0 || y < 0 || x >= w || y >= h ? -1 : stone[y * w + x]);
  const parts = ROW_PARTS * TILESET_COLUMNS;
  const mask = autotile(level, stone, tx, ty);
  if (t === T.Chain) return code(tx, ty - 1) === T.Chain ? PROP_CELLS.chain : PROP_CELLS.chainTop;
  if (t === T.Solid) {
    let run = 0;
    while (run < 3 && code(tx, ty - 1 - run) === T.Solid) run++;
    const depth = Math.min(DEPTHS - 1, run);
    const variant = tileHash(tx, ty, 1) % SOLID_VARIANTS;
    return (depth * SOLID_VARIANTS + variant) * TILESET_COLUMNS + mask;
  }
  if (t === T.Ladder) return parts + (mask & EDGE_TOP ? 1 : 0) + (mask & EDGE_BOTTOM ? 2 : 0);
  if (t === T.OneWay) return parts + 4 + (mask & EDGE_LEFT ? 1 : 0) + (mask & EDGE_RIGHT ? 2 : 0);
  return -1;
}

/** The hidden rooms of a level and the cells that paint them as rock. */
function sealedRooms(level: Level, stone: Uint8Array, propOf: Int16Array): SealedRoom[] {
  const { w, h } = level;
  const out: SealedRoom[] = [];
  for (const [place, r] of parseSecrets(level)) {
    let ring = 0;
    let rock = 0;
    for (let ty = r.y - 1; ty <= r.y + r.h; ty++) {
      for (let tx = r.x - 1; tx <= r.x + r.w; tx++) {
        const inside = tx >= r.x && tx < r.x + r.w && ty >= r.y && ty < r.y + r.h;
        if (inside || tx < 0 || ty < 0 || tx >= w || ty >= h) continue;
        ring++;
        if (stone[ty * w + tx] === T.Solid) rock++;
      }
    }
    if (ring === 0 || rock < ring * ROOM_STONE_SHARE) continue;
    const filled = Uint8Array.from(stone);
    for (let ty = r.y; ty < r.y + r.h; ty++) for (let tx = r.x; tx < r.x + r.w; tx++) filled[ty * w + tx] = T.Solid;
    const cells: SealedRoom['cells'] = [];
    for (let ty = Math.max(0, r.y - 1); ty <= Math.min(h - 1, r.y + r.h); ty++) {
      for (let tx = Math.max(0, r.x - 1); tx <= Math.min(w - 1, r.x + r.w); tx++) {
        const inside = tx >= r.x && tx < r.x + r.w && ty >= r.y && ty < r.y + r.h;
        if (!inside && propOf[ty * w + tx] !== 0) continue;
        const cell = cellOf(level, filled, tx, ty);
        if (cell >= 0) cells.push({ tx, ty, cell });
      }
    }
    out.push({ place, cells });
  }
  return out;
}

function levelArt(level: Level): LevelArt {
  const cached = ARTS.get(level);
  if (cached) return cached;
  const { w, h, tiles } = level;
  const zones = Array.from({ length: w }, (_, tx) => zoneAt(level, tx));
  const cells = new Int16Array(w * h).fill(-1);
  const rails = new Int16Array(w * h).fill(-1);
  const isGate = new Uint8Array(w * h);
  for (const e of level.entities) if (e.kind === 'G') isGate[e.ty * w + e.tx] = 1;
  // The tiles as the stone sees them: the stone-looking props count as solid, so their neighbours show no seam.
  const propOf = new Int16Array(w * h);
  const stone = Uint8Array.from(tiles);
  level.props.forEach((g, id) => {
    for (const i of g.tiles) {
      propOf[i] = id + 1;
      if (STONE_PROPS.has(g.kind)) stone[i] = T.Solid;
    }
  });
  // A false wall (`w`) is empty to the simulation but stone to the eye: it is autotiled as a wall tile like its neighbours.
  for (const m of level.decor) if (m.kind === 'w') stone[m.ty * w + m.tx] = T.Solid;
  const parts = ROW_PARTS * TILESET_COLUMNS;
  for (let ty = 0; ty < h; ty++) {
    for (let tx = 0; tx < w; tx++) cells[ty * w + tx] = cellOf(level, stone, tx, ty);
  }
  // The railing stands on every deck top of a railing zone, but not in a gateway.
  const railed = (tx: number, ty: number): boolean =>
    tx >= 0 &&
    tx < w &&
    ty >= 0 &&
    ty + 1 < h &&
    STYLES[styleName(zones[tx])].railing &&
    tiles[ty * w + tx] === T.Empty &&
    tiles[(ty + 1) * w + tx] === T.Solid &&
    !isGate[ty * w + tx];
  for (let ty = 0; ty < h; ty++) {
    for (let tx = 0; tx < w; tx++) {
      if (!railed(tx, ty)) continue;
      rails[ty * w + tx] = parts + 12 + (railed(tx - 1, ty) ? 0 : 1) + (railed(tx + 1, ty) ? 0 : 2);
    }
  }
  const gate = (tx: number, ty: number): boolean => ty >= 0 && ty < h && isGate[ty * w + tx] === 1;
  const gates = level.entities
    .filter((e) => e.kind === 'G')
    .map(({ tx, ty }) => {
      const top = !gate(tx, ty - 1);
      const bottom = !gate(tx, ty + 1);
      return { tx, ty, closed: parts + 8 + (top ? 1 : bottom ? 2 : 0), open: top ? parts + 8 + 3 : -1 };
    });
  const art = { zones, cells, rails, gates, props: propOf, sealed: sealedRooms(level, stone, propOf) };
  ARTS.set(level, art);
  return art;
}

const TEXTURES = new WeakMap<Renderer, Map<string, Tex>>();

/** The tileset texture of a zone for this renderer, painted on first use. */
export function tileTexture(r: Renderer, zone: string): Tex {
  let byZone = TEXTURES.get(r);
  if (!byZone) {
    byZone = new Map();
    TEXTURES.set(r, byZone);
  }
  const name = styleName(zone);
  let tex = byZone.get(name);
  if (!tex) {
    tex = r.createTexture(buildTileset(name, r.density, TILE_SEED));
    byZone.set(name, tex);
  }
  return tex;
}

/** Paints and uploads every zone's tileset now (at load), so no zone is painted in the middle of play. */
export function uploadTilesets(r: Renderer): void {
  for (const zone of Object.keys(STYLES)) tileTexture(r, zone);
}

/** Draws atlas cell `cell` of a tileset with its top left at layer pixel (x, y). */
export function drawCell(r: Renderer, tex: Tex, cell: number, x: number, y: number): void {
  const s = TILE * r.density;
  r.sprite(tex, (cell % TILESET_COLUMNS) * s, Math.floor(cell / TILESET_COLUMNS) * s, s, s, x, y, false);
}

const SCRATCH: number[] = [];

/**
 * The atlas cells, bottom to top, of tile `i` (at `tx`, `ty`) of prop `p` as it is now: stone with its overlay,
 * the door or the gate in the state it is in, nothing once it is gone. Chests and the chandelier are sprites,
 * not tiles. Reads the world, never writes it.
 */
function propCells(world: World, art: LevelArt, p: Prop, i: number, tx: number, ty: number, out: number[]): void {
  out.length = 0;
  const gone = p.state === 'gone';
  const open = p.state === 'open' || gone;
  const top = ty === p.ty;
  const stoneCell = (): number => art.cells[i];
  switch (p.kind) {
    case 'hiddenLadder': {
      if (p.state !== 'open') return;
      const mask = autotile(world.map, world.map.tiles, tx, ty);
      out.push(ROW_PARTS * TILESET_COLUMNS + (mask & EDGE_TOP ? 1 : 0) + (mask & EDGE_BOTTOM ? 2 : 0));
      return;
    }
    case 'breaking':
      if (!gone) out.push(stoneCell(), PROP_CELLS.breaking);
      return;
    case 'crumbling':
      if (!gone) out.push(stoneCell(), PROP_CELLS.crumbling);
      return;
    case 'cracked':
      if (!gone) out.push(stoneCell(), PROP_CELLS.cracked);
      return;
    case 'slab':
      out.push(stoneCell());
      if (p.seen) out.push(PROP_CELLS.slabSeen);
      return;
    case 'switch':
      out.push(stoneCell(), open ? PROP_CELLS.switchPressed : PROP_CELLS.switchIdle);
      return;
    case 'niche':
      out.push(stoneCell(), open ? PROP_CELLS.nicheOpen : PROP_CELLS.nicheIdle);
      return;
    case 'shooter':
      out.push(stoneCell(), world.level.props[p.id].letter === '<' ? PROP_CELLS.shooterLeft : PROP_CELLS.shooterRight);
      return;
    case 'barricade':
      if (!gone) out.push(PROP_CELLS.barricade);
      return;
    case 'door': {
      const upper = top && p.h > 1;
      out.push(open ? (upper ? PROP_CELLS.doorOpenTop : PROP_CELLS.doorOpen) : upper ? PROP_CELLS.doorShutTop : PROP_CELLS.doorShut);
      return;
    }
    case 'gate':
      if (!open) out.push(top ? GATE_CELLS.top : ty === p.ty + p.h - 1 ? GATE_CELLS.bottom : GATE_CELLS.middle);
      else if (top) out.push(GATE_CELLS.raised);
      return;
    case 'lever':
      out.push(open ? PROP_CELLS.leverPulled : PROP_CELLS.leverIdle);
      return;
    case 'spikes':
      out.push(p.state === 'armed' ? PROP_CELLS.spikesOut : PROP_CELLS.spikesIdle);
      return;
    case 'barrel':
      if (!gone) out.push(p.state === 'triggered' ? PROP_CELLS.barrelLit : PROP_CELLS.barrelIdle);
      return;
    case 'rock':
      if (!gone) out.push(PROP_CELLS.rock);
      return;
    case 'rope':
      if (!gone) out.push(top ? PROP_CELLS.ropeTop : PROP_CELLS.rope);
      return;
    case 'bell':
      // Swinging while the hero climbs its chain, and for good once the swarm is out.
      out.push(p.state === 'triggered' || p.timer > 0 ? PROP_CELLS.bellRing : PROP_CELLS.bell);
      return;
    default:
      return;
  }
}

/**
 * Draws the visible tiles into the pixel layer. `camX`, `camY` are whole layer pixels. The tiles
 * come from the level (so the floor under a gate keeps its look); the arena gates are drawn closed
 * or raised from the world's own tiles.
 */
export function drawTiles(r: Renderer, world: World, camX: number, camY: number): void {
  const level = world.level;
  const art = levelArt(level);
  const s = TILE * r.density;
  const tx0 = Math.max(0, Math.floor(camX / s));
  const ty0 = Math.max(0, Math.floor(camY / s));
  const tx1 = Math.min(level.w - 1, Math.floor((camX + r.grid.w) / s));
  const ty1 = Math.min(level.h - 1, Math.floor((camY + r.grid.h) / s));
  // Zone by zone, so each tileset texture is one batch.
  let from = tx0;
  while (from <= tx1) {
    const zone = art.zones[from];
    let to = from;
    while (to + 1 <= tx1 && art.zones[to + 1] === zone) to++;
    const tex = tileTexture(r, zone);
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = from; tx <= to; tx++) {
        const i = ty * level.w + tx;
        if (art.props[i] !== 0) {
          const prop = world.props[art.props[i] - 1];
          propCells(world, art, prop, i, tx, ty, SCRATCH);
          // A rock about to fall shakes in its place.
          const shake = prop.kind === 'rock' && prop.state === 'triggered' ? (((world.tick >> 1) & 1) * 2 - 1) * r.density : 0;
          for (const cell of SCRATCH) drawCell(r, tex, cell, tx * s - camX + shake, ty * s - camY);
          continue;
        }
        const cell = art.cells[i] >= 0 ? art.cells[i] : art.rails[i];
        if (cell >= 0) drawCell(r, tex, cell, tx * s - camX, ty * s - camY);
      }
    }
    from = to + 1;
  }
  for (const g of art.gates) {
    if (g.tx < tx0 || g.tx > tx1 || g.ty < ty0 || g.ty > ty1) continue;
    const closed = world.map.tiles[g.ty * level.w + g.tx] !== T.Empty;
    const cell = closed ? g.closed : g.open;
    if (cell >= 0) drawCell(r, tileTexture(r, art.zones[g.tx]), cell, g.tx * s - camX, g.ty * s - camY);
  }
}

/** The numbers of the places that are hidden rooms (sealed until found). */
export function sealedPlaces(level: Level): number[] {
  return levelArt(level).sealed.map((room) => room.place);
}

/** True while tile `tx`, `ty` lies inside a hidden room whose place is not found yet (it is painted as rock). */
export function tileSealed(world: World, tx: number, ty: number): boolean {
  return levelArt(world.level).sealed.some(
    (room) => (world.found & (1 << (room.place - 1))) === 0 && room.cells.some((c) => c.tx === tx && c.ty === ty),
  );
}

/**
 * Paints every hidden room whose place is not found yet as solid wall, over everything drawn inside it (props,
 * pickups, enemies, decoration), so nothing of it shows from outside. Call it after the world's bodies and before
 * the hero. Reads `World.found`, never writes the world.
 */
export function drawSealed(r: Renderer, world: World, camX: number, camY: number): void {
  const level = world.level;
  const art = levelArt(level);
  if (art.sealed.length === 0) return;
  const s = TILE * r.density;
  for (const room of art.sealed) {
    if ((world.found & (1 << (room.place - 1))) !== 0) continue;
    for (const { tx, ty, cell } of room.cells) {
      const x = tx * s - camX;
      const y = ty * s - camY;
      if (x + s <= 0 || y + s <= 0 || x >= r.grid.w || y >= r.grid.h) continue;
      drawCell(r, tileTexture(r, art.zones[tx]), cell, x, y);
    }
  }
}
