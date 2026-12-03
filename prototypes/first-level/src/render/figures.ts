import type { Renderer } from './gl';
import { zoneAt, type Level } from '../sim/level';

/**
 * Background figures: small pixel figures on the far layer (the marchers' way, see `eggs.ts`). A figure is a
 * pure function of the tick, `(tick) => Figure | null` (null while it is out of sight), so a still is repeatable.
 */

export interface Figure {
  /** Position in world px on the far layer's picture: the top left of the figure's pixels. */
  x: number;
  y: number;
  /** Which pose of the figure's pixel art, chosen by the caller; `drawFigure` itself ignores it. */
  frame: number;
  /** Mirrored left to right. */
  flip: boolean;
}

export type FigureAt = (tick: number) => Figure | null;

const rgba = (rgb: number, alpha: number): number => ((rgb << 8) | Math.max(0, Math.min(255, Math.round(alpha * 255)))) >>> 0;

/**
 * Draws one figure on the far layer. `shift` is the layer's whole-pixel shift to the left and `top` the layer y of
 * the picture's top row (as `drawMarchers` gets them); `pixels` is the pose as rows where `#` is lit; `colour` is
 * RGB and `weight` (0 to 1) its alpha. Every lit pixel with no lit pixel above it gets a lighter rim. With an `accent`
 * colour, `o` pixels are drawn in it (a lantern, glinting eyes), without rim.
 */
export function drawFigure(r: Renderer, shift: number, top: number, fig: Figure, pixels: readonly string[], colour: number, weight: number, accent?: number): void {
  if (weight <= 0) return;
  const d = r.density;
  const width = Math.max(0, ...pixels.map((row) => row.length));
  const lit = (col: number, row: number): boolean => pixels[row]?.[col] === '#';
  const glow = accent === undefined ? 0 : rgba(accent, weight);
  const body = rgba(colour, weight);
  const rim = rgba(lighten(colour), weight);
  for (let row = 0; row < pixels.length; row++) {
    for (let col = 0; col < width; col++) {
      const dx = fig.flip ? width - 1 - col : col;
      if (glow !== 0 && pixels[row]?.[col] === 'o') {
        r.rect(-shift + (fig.x + dx) * d, top + (fig.y + row) * d, d, d, glow);
        continue;
      }
      if (!lit(col, row)) continue;
      r.rect(-shift + (fig.x + dx) * d, top + (fig.y + row) * d, d, d, lit(col, row - 1) ? body : rim);
    }
  }
}

function lighten(rgb: number): number {
  const ch = (shift: number): number => Math.min(255, ((rgb >> shift) & 0xff) + 40);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

// ---------------------------------------------------------------------------
// The far figures: the shrine thief, the storm giant and the watching peak (render only, nods to old games).

/** Hero rest (ticks) before the thief sets out, how long he walks, and how far from the checkpoint the hero may stand (px). */
export const THIEF_WAIT = 120;
export const THIEF_WALK = 560;
export const THIEF_NEAR = 48;
/** The thief walks one px per two ticks, from `THIEF_FROM` px right of the view's left edge. */
const THIEF_FROM = 12;
/**
 * The skyline of the monastery's far picture as (column, row) points, left to right: the thief walks along it, as the
 * far hills and peaks are the part of that layer the nearer layers leave open. Rows are those of the picture.
 */
const SKYLINE: readonly (readonly [number, number])[] = [[0, 131], [45, 127], [70, 126], [86, 121], [103, 113], [120, 107], [137, 100], [153, 106], [169, 111], [186, 106], [203, 99], [225, 89], [253, 97], [278, 110], [330, 116], [480, 120]];

/** The skyline's row at picture column `col` (linear between the points, flat beyond the ends). */
export function skylineRow(col: number): number {
  if (col <= SKYLINE[0][0]) return SKYLINE[0][1];
  for (let i = 1; i < SKYLINE.length; i++) {
    const [x1, y1] = SKYLINE[i];
    if (col > x1) continue;
    const [x0, y0] = SKYLINE[i - 1];
    return Math.round(y0 + ((y1 - y0) * (col - x0)) / (x1 - x0));
  }
  return SKYLINE[SKYLINE.length - 1][1];
}

const THIEF_HEIGHT = 9;
/** Lightning level from which the storm giant shows. */
export const GIANT_LIGHTNING = 0.5;
/** Picture position of the storm giant's top left, and the picture column of the statue's. */
const GIANT_X = 18;
const GIANT_Y = 80;
const WATCHER_X = 222;
const WATCHER_Y = 67;
/** A second statue on the left peak (feet on skyline row 100 at column 137), turning with the first: the nearer layers hide each of them over different stretches of the camera. */
const WATCHER2_X = 133;
const WATCHER2_Y = 79;
/** Still ticks per turn step of the statue, and its last step. */
export const WATCHER_STEP_TICKS = 90;
export const WATCHER_STEPS = 8;
/** The far layer's parallax factor (see `PARALLAX_FACTORS` in `parallax.ts`; repeated here so the thief can find the camera). */
const FAR_FACTOR = 0.15;

const THIEF_BODY: readonly string[] = ['.###......', '#####.....', '######.##.', '.#####.###', '..####.##.', '..####..o.'];
/** A hunched figure with a sack on its back and a lantern (`o`) in its hand, walking right; two poses differ in the legs. */
export const THIEF_PIXELS: readonly (readonly string[])[] = [
  [...THIEF_BODY, '..##.##...', '..#...#...', '.##...##..'],
  [...THIEF_BODY, '..##.##...', '...###....', '...#.#....'],
];

const GIANT_BODY: readonly string[] = [
  '.....###.....',
  '....#####....',
  '....#####....',
  '.....###.....',
  '...#######...',
  '.###########.',
  '#############',
  '#############',
  '###.#####.###',
  '###.#####.###',
  '##..#####..##',
  '##..#####..##',
  '##..#####..##',
  '#...#####...#',
  '#...#####...#',
  '....#####....',
  '....#####....',
  '....#####....',
  '....#####....',
  '....##.##....',
];
/** A tall striding outline: one body, two stride poses of the legs. */
export const GIANT_PIXELS: readonly (readonly string[])[] = [
  [...GIANT_BODY, '...###.###...', '...##...##...', '..##.....##..', '..##.....##..', '.###.....###.', '.##.......##.', '###.......###', '##.........##'],
  [...GIANT_BODY, '....###.###..', '....##...##..', '....##...##..', '....##...##..', '....##...##..', '....###.###..', '....##...##..', '...###...###.'],
];

/**
 * The statue's head shifts and its eyes light up as it turns: step 0 looks away (head shifted left, no eyes), steps 1 to 4
 * peek round with one glint, 5 and 6 face the player with two, 7 with two tall ones. `o` pixels are the glints.
 */
const WATCHER_HEAD: readonly (readonly [number, readonly number[], number])[] = [
  [-2, [], 1], [-2, [0], 1], [-1, [0], 1], [-1, [1], 1], [0, [1], 1], [0, [1, 3], 1], [0, [1, 2, 3], 1], [0, [1, 2, 3], 2],
];
function watcherPose(step: number): readonly string[] {
  const [hx, eyes, eyeRows] = WATCHER_HEAD[step];
  const head = ['.###.', '#####', '#####', '.###.'].map((row) => row.split(''));
  for (let r = 1; r <= eyeRows; r++) for (const c of eyes) head[r][c] = 'o';
  // The head sits on the shoulders at columns 2 + hx of a 9 px wide figure.
  const rows = head.map((h) => {
    const line = '.........'.split('');
    h.forEach((ch, i) => (line[2 + hx + i] = ch));
    return line.join('');
  });
  return [
    ...rows,
    '...###...',
    '.#######.',
    '#########',
    '.#######.',
    '.#######.',
    '..#####..',
    '..#####..',
    '..#####..',
    '.#######.',
    '.#######.',
    '..#####..',
    '..#####..',
    '..#####..',
    '..#####..',
    '.#######.',
    '#########',
  ];
}
/** A tall statue on a distant peak; one pose per turn step. */
export const WATCHER_PIXELS: readonly (readonly string[])[] = Array.from({ length: WATCHER_STEPS }, (_, s) => watcherPose(s));

/**
 * The shrine thief: null until the hero has rested `THIEF_WAIT` ticks by the shrine checkpoint, then he walks right
 * across the far layer in `THIEF_WALK` ticks and is gone until the next rest. `x` is in px right of the view's left
 *edge at the moment the rest began, and `y` is left 0: `drawFarFigures` puts the thief on the picture's skyline.
 */
export function shrineThiefAt(tick: number, restingTicks: number): Figure | null {
  const age = restingTicks - THIEF_WAIT;
  if (age < 0 || age >= THIEF_WALK) return null;
  return { x: THIEF_FROM + (age >> 1), y: 0, frame: (tick >> 4) & 1, flip: false };
}

/** The storm giant: only while lightning lights the sky; it strides on, one pixel per 32 ticks, on two leg poses. */
export function stormGiantAt(tick: number, lightning: number): Figure | null {
  if (lightning < GIANT_LIGHTNING) return null;
  return { x: GIANT_X + ((tick >> 5) % 16), y: GIANT_Y, frame: (tick >> 5) & 1, flip: false };
}

/** The statue's turn step, 0 to 7: one step per 90 ticks the hero has stood still. */
export function peakWatcherFacing(heroStillTicks: number): number {
  return Math.min(WATCHER_STEPS - 1, Math.floor(Math.max(0, heroStillTicks) / WATCHER_STEP_TICKS));
}

/** What the far figures need from the hero, counted render-side (the simulation never sees it). */
export interface FigureMemory {
  /** The last tick stepped, -1 before the first. */
  tick: number;
  heroX: number;
  /** Ticks the hero has stood at the same x. */
  stillTicks: number;
  /** Ticks he has stood still within `THIEF_NEAR` px of the shrine checkpoint. */
  restingTicks: number;
}

export function createFigureMemory(): FigureMemory {
  return { tick: -1, heroX: 0, stillTicks: 0, restingTicks: 0 };
}

/** Steps the counts by one tick (once per distinct `tick`); `heroX` and `shrineX` are world px, `shrineX` null without a shrine checkpoint. */
export function stepFigureMemory(mem: FigureMemory, tick: number, heroX: number, shrineX: number | null): void {
  if (mem.tick === tick) return;
  const first = mem.tick < 0;
  mem.tick = tick;
  if (first) {
    mem.heroX = heroX;
    return;
  }
  const still = heroX === mem.heroX;
  mem.heroX = heroX;
  mem.stillTicks = still ? mem.stillTicks + 1 : 0;
  mem.restingTicks = still && shrineX !== null && Math.abs(heroX - shrineX) <= THIEF_NEAR ? mem.restingTicks + 1 : 0;
}

/** What `drawFarFigures` reads: the memory's counts and the checkpoint's x (world px, null when the level has none). */
export interface FigureState {
  restingTicks: number;
  stillTicks: number;
  shrineX: number | null;
}

/** Pale moonlit bodies that read against the dark sky the figures stand in front of, with a warm lantern and pale glinting eyes. */
const THIEF_COLOUR = 0x9aabcf;
const THIEF_ACCENT = 0xffc860;
const WATCHER_COLOUR = 0x2c4466;
const WATCHER_ACCENT = 0xdfeaff;
const GIANT_COLOUR = 0x04070b;

/**
 * Draws the far figures of one background `set` on its far layer, behind the layers over it. `shift` and `top` are the
 * layer's whole-pixel shift and top row as `drawMarchers` gets them, `pictureW` the picture's width in layer px, `weight`
 * the set's share (0 to 1), `lightning` the lightning level (the giant needs it). The picture repeats, and so do they.
 */
export function drawFarFigures(
  r: Renderer,
  set: 'monastery' | 'storm',
  shift: number,
  top: number,
  pictureW: number,
  tick: number,
  weight: number,
  state: FigureState,
  lightning: number,
): void {
  if (weight <= 0) return;
  const d = r.density;
  const world = pictureW / d;
  const draw = (fig: Figure, pixels: readonly string[], colour: number, alpha: number, accent?: number): void => {
    const x = ((fig.x % world) + world) % world;
    for (let k = 0; k < 2; k++) {
      const left = -shift + (k * world + x) * d;
      if (left > r.grid.w || left + 16 * d < 0) continue;
      drawFigure(r, shift - k * pictureW, top, { ...fig, x }, pixels, colour, alpha * weight, accent);
    }
  };
  if (set === 'storm') {
    const giant = stormGiantAt(tick, lightning);
    if (giant) draw(giant, GIANT_PIXELS[giant.frame], GIANT_COLOUR, 0.9);
    return;
  }
  const facing = peakWatcherFacing(state.stillTicks);
  draw({ x: WATCHER_X, y: WATCHER_Y, frame: facing, flip: false }, WATCHER_PIXELS[facing], WATCHER_COLOUR, 0.9, WATCHER_ACCENT);
  draw({ x: WATCHER2_X, y: WATCHER2_Y, frame: facing, flip: false }, WATCHER_PIXELS[facing], WATCHER_COLOUR, 0.9, WATCHER_ACCENT);
  if (state.shrineX === null) return;
  const thief = shrineThiefAt(tick, state.restingTicks);
  if (thief) {
    const x = ((((state.shrineX - 160) * FAR_FACTOR + thief.x) % world) + world) % world;
    draw({ ...thief, x, y: skylineRow(x + 3) - THIEF_HEIGHT + 1 }, THIEF_PIXELS[thief.frame], THIEF_COLOUR, 0.9, THIEF_ACCENT);
  }
}

const cache = new WeakMap<Level, number | null>();

/** The x (world px, tile centre) of the checkpoint in the `shrine` zone, else null; cached per level. */
export function shrineCheckpointX(level: Level): number | null {
  const hit = cache.get(level);
  if (hit !== undefined) return hit;
  const cp = level.entities.find((e) => e.kind === 'S' && zoneAt(level, e.tx) === 'shrine');
  const x = cp ? cp.tx * 16 + 8 : null;
  cache.set(level, x);
  return x;
}
