import { lineRuns } from './eggs';
import type { Renderer } from './gl';
import { hash32 } from '../util/hash';

/**
 * The bolt of a lightning strike, drawn into the sky layer for the few ticks after the strike: a jagged
 * trunk from the top of the view with a few forks, a white core with a cool halo. Its shape comes from
 * a hash of the strike's tick, so every strike looks different and a replay shows the same ones.
 * Render-side only; the schedule of the strikes is `updateLightning` in `weather.ts`.
 */

export interface BoltSegment {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** 0 the trunk, 1 a fork: forks are drawn thinner and fainter. */
  fork: 0 | 1;
}

/** Ticks a strike's bolt can be seen for. */
export const BOLT_TICKS = 8;
/** Brightness (0 to 1) of the bolt by ticks since the strike: the stroke, a flicker, a weaker return stroke. */
const BOLT_LEVEL = [1, 1, 1, 0.2, 0.7, 0.5, 0.25, 0.1] as const;

export function boltLevel(age: number): number {
  return age >= 0 && age < BOLT_TICKS ? BOLT_LEVEL[age] : 0;
}

/** The segments of the bolt of the strike at tick `strike`, in view pixels (320 x 180). */
export function boltSegments(strike: number, viewW = 320, viewH = 180): BoltSegment[] {
  let h = hash32(strike ^ 0x5bd1e995);
  const next = (n: number): number => {
    h = hash32(h);
    return h % n;
  };
  const out: BoltSegment[] = [];
  const reach = Math.round(viewH * (0.52 + next(100) / 400));
  let x = Math.round(viewW * 0.15) + next(Math.round(viewW * 0.55));
  let y = 0;
  const joints: [number, number][] = [];
  while (y < reach) {
    const ny = Math.min(reach, y + 6 + next(8));
    const nx = Math.max(2, Math.min(viewW - 3, x + next(17) - 8));
    out.push({ x0: x, y0: y, x1: nx, y1: ny, fork: 0 });
    joints.push([nx, ny]);
    x = nx;
    y = ny;
  }
  // A few forks, leaving the trunk sideways and down, with a hook or two of their own.
  const forks = 3 + next(3);
  for (let k = 0; k < forks; k++) {
    const [jx, jy] = joints[1 + next(joints.length - 2)];
    const dir = next(2) === 0 ? -1 : 1;
    let fx = jx;
    let fy = jy;
    const steps = 3 + next(4);
    for (let i = 0; i < steps; i++) {
      const nx = Math.max(0, Math.min(viewW - 1, fx + dir * (4 + next(9))));
      const ny = fy + 3 + next(8);
      out.push({ x0: fx, y0: fy, x1: nx, y1: ny, fork: 1 });
      fx = nx;
      fy = ny;
    }
  }
  return out;
}

function rgba(rgb: number, alpha: number): number {
  return ((rgb << 8) | Math.max(0, Math.min(255, Math.round(alpha * 255)))) >>> 0;
}

/**
 * Draws the bolt `age` ticks after its strike into the sky layer. `weight` (0 to 1) is the storm's share
 * of the sky. Lines are whole layer pixels at the layer's grid (a world pixel is `r.density` of them).
 */
export function drawBolt(r: Renderer, strike: number, age: number, weight: number): void {
  const level = boltLevel(age) * weight;
  if (level <= 0) return;
  const d = r.density;
  for (const s of boltSegments(strike, r.view.w, r.view.h)) {
    const fade = s.fork === 1 ? 0.6 : 1;
    const runs = lineRuns(s.x0 * d, s.y0 * d, s.x1 * d, s.y1 * d);
    // Halo first (wider, faint), then the core.
    for (const [x, y, w] of runs) r.rect(x - 2 * d, y - (s.fork === 0 ? d : 0), w + 4 * d, d + (s.fork === 0 ? 2 * d : 0), rgba(0x8cb4ff, 0.45 * level * fade));
    for (const [x, y, w] of runs) r.rect(x, y, w + (s.fork === 0 ? d : 0), d, rgba(s.fork === 0 ? 0xffffff : 0xe0ecff, level * fade));
  }
}
