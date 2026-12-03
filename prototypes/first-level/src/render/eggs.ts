import type { Renderer } from './gl';

/**
 * Two easter eggs for the background, both render-side: a function of the tick and the camera only, no
 * randomness and no clock, and never read by the simulation.
 *
 *  - A faint wireframe cuboctahedron turning slowly high in the monastery night sky (`drawCuboctahedron`).
 *  - Six tiny figures marching one by one along a ridge of the storm's far layer to a cliff edge and
 *    dropping off, once every 40 s (`drawMarchers`).
 */

// ---------------------------------------------------------------------------
// The cuboctahedron

/** The 12 vertices: every permutation of (+-1, +-1, 0). */
const VERTICES: readonly (readonly [number, number, number])[] = (() => {
  const out: [number, number, number][] = [];
  for (const a of [-1, 1]) {
    for (const b of [-1, 1]) {
      out.push([a, b, 0], [a, 0, b], [0, a, b]);
    }
  }
  return out;
})();

/** The 24 edges: the vertex pairs at distance sqrt(2). */
export const CUBOCTAHEDRON_EDGES: readonly (readonly [number, number])[] = (() => {
  const out: [number, number][] = [];
  for (let i = 0; i < VERTICES.length; i++) {
    for (let j = i + 1; j < VERTICES.length; j++) {
      const d = VERTICES[i].reduce((s, v, k) => s + (v - VERTICES[j][k]) ** 2, 0);
      if (d === 2) out.push([i, j]);
    }
  }
  return out;
})();

/** Vertex radius in world px: the figure is about 24 px across. */
const CUBO_RADIUS = 12;
/** Where it hangs in the view (world px), before the slow drift with the camera; it moves like the far stars. */
const CUBO_AT = { x: 92, y: 26 };
const CUBO_COLOUR = 0x9aa6e0;
/** Its brightest edge alpha; the edges at the back are dimmer. */
const CUBO_ALPHA = 0.4;
/** Radians per tick around the vertical axis, and the fixed tilt towards the viewer. */
const CUBO_SPIN = 0.0045;
const CUBO_TILT = 0.6;

/** One projected edge, in world px (fractions), with its depth (0 back, 1 front). */
export interface CuboEdge {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  depth: number;
}

/** The edges of the cuboctahedron at `tick`, centred on the origin, orthographic, radius `CUBO_RADIUS` at the vertices. */
export function cuboctahedronEdges(tick: number): CuboEdge[] {
  const yaw = tick * CUBO_SPIN;
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const ct = Math.cos(CUBO_TILT);
  const st = Math.sin(CUBO_TILT);
  const s = CUBO_RADIUS / Math.SQRT2;
  const pts = VERTICES.map(([x, y, z]) => {
    const x1 = x * cy + z * sy;
    const z1 = -x * sy + z * cy;
    const y2 = y * ct - z1 * st;
    const z2 = y * st + z1 * ct;
    return { x: x1 * s, y: y2 * s, z: z2 / Math.SQRT2 };
  });
  return CUBOCTAHEDRON_EDGES.map(([i, j]) => ({
    x0: pts[i].x,
    y0: pts[i].y,
    x1: pts[j].x,
    y1: pts[j].y,
    depth: Math.min(1, Math.max(0, 0.5 + (pts[i].z + pts[j].z) / 2)),
  }));
}

/** The pixels of a line between two whole pixels (Bresenham) as horizontal runs `[x, y, width]`; a steep line gives runs of 1. */
export function lineRuns(x0: number, y0: number, x1: number, y1: number): [number, number, number][] {
  const runs: [number, number, number][] = [];
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  let runStart = x;
  for (;;) {
    if (x === x1 && y === y1) {
      runs.push([Math.min(runStart, x), y, Math.abs(x - runStart) + 1]);
      return runs;
    }
    const e2 = 2 * err;
    let nx = x;
    let ny = y;
    if (e2 >= dy) {
      err += dy;
      nx += sx;
    }
    if (e2 <= dx) {
      err += dx;
      ny += sy;
    }
    if (ny !== y) {
      runs.push([Math.min(runStart, x), y, Math.abs(x - runStart) + 1]);
      runStart = nx;
    }
    x = nx;
    y = ny;
  }
}

function rgba(rgb: number, alpha: number): number {
  return ((rgb << 8) | Math.max(0, Math.min(255, Math.round(alpha * 255)))) >>> 0;
}

/**
 * Draws the cuboctahedron into the sky layer as whole-pixel lines at the layer's own grid (finer at
 * `?grid=640`). `camX` is the background camera in world px, `viewW` the view width, `weight` (0 to 1)
 * the share of the night sky that is left (it fades out with the storm).
 */
export function drawCuboctahedron(r: Renderer, camX: number, tick: number, viewW: number, weight: number): void {
  if (weight <= 0) return;
  const d = r.density;
  // It drifts with the camera like the farthest stars and wraps with a margin, so it never pops in view.
  const span = viewW + 2 * CUBO_RADIUS + 8;
  const drift = (((CUBO_AT.x - camX * 0.02) % span) + span) % span;
  const cx = Math.round((drift - CUBO_RADIUS - 4) * d);
  const cy = Math.round(CUBO_AT.y * d);
  for (const e of cuboctahedronEdges(tick)) {
    const colour = rgba(CUBO_COLOUR, CUBO_ALPHA * weight * (0.4 + 0.6 * e.depth));
    const runs = lineRuns(cx + Math.round(e.x0 * d), cy + Math.round(e.y0 * d), cx + Math.round(e.x1 * d), cy + Math.round(e.y1 * d));
    for (const [x, y, w] of runs) r.rect(x, y, w, 1, colour);
  }
}

// ---------------------------------------------------------------------------
// The marchers

/** The far layer's picture is 480 world px wide; the cliff edge is at this column of it, its top at `EDGE_Y` (picture rows). */
export const MARCH_EDGE = { x: 141, y: 64 };
/** Picture rows of the ridge the figures walk up, every 2 columns from `RIDGE_FROM`; the last entry is the edge. */
const RIDGE_FROM = 98;
const RIDGE: readonly number[] = [
  78, 78, 78, 77, 77, 75, 74, 74, 73, 72, 70, 70, 69, 68, 67, 66, 66, 64, 65, 64, 64, 64,
];
export const MARCHERS = 6;
/** One lap of the loop: 40 s at 60 ticks per second. */
export const MARCH_LOOP = 2400;
/** Ticks per world px of the walk, and between two figures setting out (8 px apart). */
const MARCH_PACE = 7;
const MARCH_GAP = 8 * MARCH_PACE;
/** Ticks of the fade in when a figure appears on the slope, and of its fall. */
const FADE_IN = 24;
export const FALL_TICKS = 36;
/** The one marcher of each lap that opens an umbrella at the edge, and how long it floats. */
export const UMBRELLA_MARCHER = 3;
export const UMBRELLA_TICKS = 150;
const MARCH_START_X = RIDGE_FROM;
/** A dark body one step lighter than the ridge's shadow, and a lighter rim where nothing of the figure is above a pixel (the moon's light on heads and shoulders). */
const MARCH_COLOUR = 0x142230;
const MARCH_RIM = 0x6f8aa8;
const MARCH_ALPHA = 0.92;
/** The floater's canopy is lit by the moon: a pale colour that reads against the dark sky. */
const UMBRELLA_COLOUR = 0xb4c6e4;

/** Ridge height (picture row) under picture column `x`, between `RIDGE_FROM` and the edge. */
function ridgeAt(x: number): number {
  const i = Math.min(RIDGE.length - 1, Math.max(0, (x - RIDGE_FROM) >> 1));
  return RIDGE[i];
}

/** A figure as drawn: its feet in picture px, the walk frame (0 or 1), whether it falls, and its alpha (0 to 1). */
export interface Marcher {
  index: number;
  x: number;
  y: number;
  frame: 0 | 1;
  falling: boolean;
  /** Falls with an open umbrella: one marcher per lap (`UMBRELLA_MARCHER`). */
  umbrella: boolean;
  alpha: number;
}

/**
 * The figures to draw at `tick`, in picture coordinates of the far layer. The loop repeats every 40 s:
 * the first figure sets out at its start, one more every 56 ticks, each walks to the edge at one px per 7
 * ticks, falls for 36 ticks and is gone until the loop starts again.
 */
export function marchersAt(tick: number): Marcher[] {
  const t = ((tick % MARCH_LOOP) + MARCH_LOOP) % MARCH_LOOP;
  const walk = MARCH_EDGE.x - MARCH_START_X;
  const out: Marcher[] = [];
  for (let i = 0; i < MARCHERS; i++) {
    const age = t - i * MARCH_GAP;
    const fall = i === UMBRELLA_MARCHER ? UMBRELLA_TICKS : FALL_TICKS;
    if (age < 0 || age >= walk * MARCH_PACE + fall) continue;
    if (age < walk * MARCH_PACE) {
      const x = MARCH_START_X + Math.floor(age / MARCH_PACE);
      // The feet bob by a pixel on every other step.
      const frame = (Math.floor(age / 14) & 1) as 0 | 1;
      out.push({ index: i, x, y: ridgeAt(x), frame, falling: false, umbrella: false, alpha: Math.min(1, (age + 1) / FADE_IN) });
    } else {
      const f = age - walk * MARCH_PACE;
      if (i === UMBRELLA_MARCHER) {
        // It floats: a slow drift to the right and a sink of one px per 24 ticks, fading out at the end.
        out.push({
          index: i,
          x: MARCH_EDGE.x + Math.floor(f / 12),
          y: MARCH_EDGE.y + Math.floor(f / 24),
          frame: 0,
          falling: true,
          umbrella: true,
          alpha: Math.min(1, (UMBRELLA_TICKS - f) / 24),
        });
        continue;
      }
      out.push({
        index: i,
        x: MARCH_EDGE.x + Math.floor(f / 6),
        y: MARCH_EDGE.y + Math.floor((f * f) / 90),
        frame: 0,
        falling: true,
        umbrella: false,
        alpha: Math.min(1, (FALL_TICKS - f) / 12),
      });
    }
  }
  return out;
}

/** The figure's 3 x 5 pixels as `[dx, dy]` from its top left; the walk frames differ in the legs. */
export function marcherPixels(m: Pick<Marcher, 'frame' | 'falling'> & { umbrella?: boolean }): [number, number][] {
  // The floater hangs under a canopy of 5 x 2 pixels above its head (rows -2 and -1).
  if (m.umbrella) return [[0, -2], [1, -2], [2, -2], [-1, -1], [0, -1], [1, -1], [2, -1], [3, -1], [1, 0], [1, 1], [0, 2], [1, 2], [2, 2], [0, 3], [2, 3], [0, 4], [2, 4]];
  if (m.falling) return [[0, 0], [2, 0], [0, 1], [1, 1], [2, 1], [1, 2], [0, 3], [2, 4]];
  const head: [number, number][] = [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]];
  return m.frame === 0 ? [...head, [0, 3], [2, 3], [0, 4], [2, 4]] : [...head, [1, 3], [1, 4], [2, 3]];
}

/**
 * Draws the marchers on the storm's far layer. `shift` is the layer's whole-pixel shift to the left
 * (layer px, as `tileOffset` gives it), `top` the layer y of the picture's top row, `weight` (0 to 1) the
 * storm's share. The picture repeats every 480 world px, and so do they.
 */
export function drawMarchers(r: Renderer, shift: number, top: number, tick: number, weight: number): void {
  if (weight <= 0) return;
  const figures = marchersAt(tick);
  if (figures.length === 0) return;
  const d = r.density;
  const pictureW = 480 * d;
  for (let k = 0; k < 2; k++) {
    const left = -shift + k * pictureW;
    if (left > r.grid.w || left + (MARCH_EDGE.x + 12) * d < 0) continue;
    for (const m of figures) {
      const body = rgba(MARCH_COLOUR, MARCH_ALPHA * weight * m.alpha);
      const rim = rgba(MARCH_RIM, MARCH_ALPHA * weight * m.alpha);
      const pixels = marcherPixels(m);
      for (const [dx, dy] of pixels) {
        const lit = !pixels.some(([x, y]) => x === dx && y === dy - 1);
        const canopy = m.umbrella && dy < 0;
        r.rect(left + (m.x + dx - 1) * d, top + (m.y - 5 + dy) * d, d, d, canopy ? rgba(UMBRELLA_COLOUR, MARCH_ALPHA * weight * m.alpha) : lit ? rim : body);
      }
    }
  }
}
