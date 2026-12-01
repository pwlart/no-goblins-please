import type { Renderer } from './gl';
import { hash32 } from '../util/hash';
import { drawBolt } from './bolt';
import { drawCuboctahedron } from './eggs';
import { scaledView } from './view';
import { wrap, type BgSet } from './parallax';

/** Sky gradient end colours (0xRRGGBB): top of the view and near the horizon. */
export const SKY_COLORS: Record<BgSet, { top: number; horizon: number }> = {
  monastery: { top: 0x060a22, horizon: 0x2c2a5e },
  storm: { top: 0x0b0b26, horizon: 0x1d5560 },
};

/** Gradient strip height in world pixels (a stepped, pixel-art gradient). */
const STRIP = 4;

function mix(a: number, b: number, t: number): number {
  const ch = (s: number): number => Math.round(((a >> s) & 0xff) * (1 - t) + ((b >> s) & 0xff) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

/** Sky colour of a set at height `t` (0 top of the view, 1 bottom, the horizon end). */
export function skyGradient(set: BgSet, t: number): number {
  const c = SKY_COLORS[set];
  return mix(c.top, c.horizon, Math.min(1, Math.max(0, t)));
}

/** The gradient of the crossfade: `storm` is the storm share (0 to 1). */
export function blendedSky(storm: number, t: number): number {
  return mix(skyGradient('monastery', t), skyGradient('storm', t), storm);
}

const STAR_COUNT = 70;
const STAR_PERIOD = 90;

/** Brightness (1 to 3) of star `i` at `tick`: a stepped twinkle with its own phase and period. */
export function starLevel(i: number, tick: number): number {
  const h = hash32(i * 7 + 3);
  const period = STAR_PERIOD + (h % 60);
  const phase = (h >>> 8) % period;
  const u = ((tick + phase) % period) / period;
  return u < 0.5 ? 3 : u < 0.62 ? 2 : u < 0.72 ? 1 : u < 0.9 ? 2 : 3;
}

const STAR_SHADES = [0x000000, 0x6a74b0, 0xa8b4e0, 0xf0f4ff];

function rgba(rgb: number, alpha: number): number {
  return ((rgb << 8) | Math.max(0, Math.min(255, Math.round(alpha * 255)))) >>> 0;
}

/** Moon: centre and radius in world pixels, at a fixed position in the view. */
export const MOON = { x: 270, y: 34, r: 12 } as const;

/** Sky colours at the height of a lightning strike, which the sky is mixed towards. */
const LIGHTNING_SKY = { top: 0x2a3358, horizon: 0x6f84b8 };

// The zone grades warm the highlights a little (red up, blue down), so the moon is painted a touch cool to come out pale and neutral.
const MOON_FACE = 0xe8f0ff;
const MOON_LIMB = 0xc4d4f6;
const MOON_MARE = 0xa8b8e0;
const MOON_MARE_CORE = 0x8d9ec8;
const MOON_BRIGHT = 0xf0f6ff;
const MOON_HALO = 0x8ea0da;
/** The dark patches of the face: centre, radii (world px) from the moon's centre. */
const MARIA: readonly [number, number, number, number][] = [
  [-4, -3, 4.5, 3.5],
  [2.5, -5.5, 3, 2],
  [3.5, 2, 4.5, 3.5],
  [-2.5, 5.5, 3.5, 2],
  [-7, 2, 2, 2.5],
];
/** Bright craters: single pixels from the moon's centre. */
const CRATERS: readonly [number, number][] = [
  [6, -4],
  [-7, -6],
  [1, 8],
  [-9, 5],
  [8, 6],
];
/** Halo discs outside the moon (radius beyond its limb, in world px) and the alpha each adds. */
const HALO = [14, 11, 8, 5, 3] as const;
const HALO_ALPHA = 0.05;

/** The moon's face colour at offset (`dx`, `dy`) from its centre: pale, with soft maria and a darker limb. */
export function moonFace(dx: number, dy: number): number {
  const d2 = dx * dx + dy * dy;
  const rad = MOON.r;
  if (d2 > rad * rad) return -1;
  for (const [x, y, rx, ry] of MARIA) {
    const u = (dx - x) / rx;
    const v = (dy - y) / ry;
    const e = u * u + v * v;
    if (e <= 0.3) return MOON_MARE_CORE;
    if (e <= 1) return MOON_MARE;
  }
  for (const [x, y] of CRATERS) if (dx === x && dy === y) return MOON_BRIGHT;
  return d2 > (rad - 1.5) * (rad - 1.5) ? MOON_LIMB : MOON_FACE;
}

function drawMoon(r: Renderer, alpha: number): void {
  const { x, y, r: rad } = MOON;
  // The halo: stepped discs of a faint cool light, the brightest next to the limb.
  for (const grow of HALO) {
    const rr = rad + grow;
    for (let dy = -rr; dy <= rr; dy++) {
      const hw = Math.round(Math.sqrt(Math.max(0, rr * rr - dy * dy)));
      r.rect(x - hw, y + dy, 2 * hw + 1, 1, rgba(MOON_HALO, HALO_ALPHA * alpha));
    }
  }
  for (let dy = -rad; dy <= rad; dy++) {
    let runStart = 0;
    let runColour = -1;
    for (let dx = -rad; dx <= rad + 1; dx++) {
      const c = dx <= rad ? moonFace(dx, dy) : -1;
      if (c !== runColour) {
        if (runColour >= 0) r.rect(x + runStart, y + dy, dx - runStart, 1, rgba(runColour, alpha));
        runStart = dx;
        runColour = c;
      }
    }
  }
}

interface CloudBand {
  y: number;
  w: number;
  h: number;
  /** World pixels per tick, to the left. */
  speed: number;
  /** Start offset in world pixels. */
  at: number;
}

const CLOUDS: Record<BgSet, { colour: number; alpha: number; bands: CloudBand[] }> = {
  monastery: {
    colour: 0x3a3c78,
    alpha: 0.5,
    bands: [
      { y: 38, w: 130, h: 10, speed: 0.04, at: 20 },
      { y: 78, w: 170, h: 12, speed: 0.025, at: 200 },
      { y: 112, w: 110, h: 8, speed: 0.05, at: 330 },
    ],
  },
  storm: {
    colour: 0x0a1119,
    alpha: 0.62,
    bands: [
      { y: 14, w: 190, h: 18, speed: 0.22, at: 60 },
      { y: 48, w: 150, h: 16, speed: 0.3, at: 310 },
      { y: 84, w: 210, h: 18, speed: 0.17, at: 150 },
      { y: 118, w: 140, h: 12, speed: 0.26, at: 420 },
    ],
  },
};

/**
 * A soft-edged cloud: pixel rows that swell to the middle like an ellipse, a solid core and, beyond it
 * on both sides, a fringe of 3 px dashes that thin out with the distance. The dashes come from a hash of
 * their place relative to the cloud, so the cloud drifts without shimmering.
 */
function drawCloud(r: Renderer, x: number, b: CloudBand, colour: number, alpha: number): void {
  const fringe = 12;
  for (let i = 0; i < b.h; i++) {
    const t = (2 * (i + 0.5)) / b.h - 1;
    const swell = Math.sqrt(Math.max(0, 1 - t * t));
    const core = Math.round(b.w * 0.6 * swell);
    const full = core + 2 * Math.round(fringe * swell);
    const y = b.y + i;
    const left = x + ((b.w - core) >> 1);
    const a = alpha * (0.35 + 0.65 * swell);
    if (core > 0) r.rect(left, y, core, 1, rgba(colour, a));
    for (let d = 0; d < full - core >> 1; d += 3) {
      const keep = 1 - (d + 1) / (fringe + 1);
      if ((hash32(i * 977 + d * 31) & 255) / 255 < keep) r.rect(left - d - 3, y, 3, 1, rgba(colour, a * 0.8));
      if ((hash32(i * 977 + d * 31 + 7) & 255) / 255 < keep) r.rect(left + core + d, y, 3, 1, rgba(colour, a * 0.8));
    }
  }
}

function drawClouds(r: Renderer, set: BgSet, weight: number, camX: number, tick: number, viewW: number): void {
  const c = CLOUDS[set];
  for (const b of c.bands) {
    const span = viewW + b.w + 12;
    const x = Math.floor(wrap(b.at - tick * b.speed - camX * 0.08, span)) - b.w - 6;
    drawCloud(r, x, b, c.colour, c.alpha * weight);
  }
}

/**
 * Draws the sky into the world pixel layer (before the parallax layers): a stepped vertical gradient,
 * for the monastery set a twinkling star field and the moon, and for both sets slow cloud bands
 * (storm clouds are darker and faster). `storm` is the storm share (0 monastery, 1 storm); the
 * sets crossfade with it. `camX` is in world pixels. `lightning` (0 to 1) lights the sky up behind
 * the clouds and the background layers. `bolt` is the latest strike (its tick and the ticks since), drawn as a bolt of lightning in the storm.
 */
export function drawSky(
  layerRenderer: Renderer,
  storm: number,
  camX: number,
  tick: number,
  lightning = 0,
  bolt: { strike: number; age: number } | null = null,
): void {
  const r = scaledView(layerRenderer);
  const viewW = layerRenderer.view.w;
  const viewH = layerRenderer.view.h;
  // The layer is one pixel larger than the view in each direction.
  for (let y = 0; y < viewH + 1; y += STRIP) {
    const t = (y + STRIP / 2) / viewH;
    const lit = mix(LIGHTNING_SKY.top, LIGHTNING_SKY.horizon, Math.min(1, t));
    r.rect(0, y, viewW + 1, STRIP, rgba(mix(blendedSky(storm, t), lit, lightning * 0.85), 1));
  }
  const dry = 1 - storm;
  if (dry > 0) {
    for (let i = 0; i < STAR_COUNT; i++) {
      const x = Math.floor(wrap((hash32(i) % viewW) - camX * 0.03, viewW));
      // Stars stay in the upper two thirds, above the horizon glow.
      const y = hash32(i + 1000) % Math.floor(viewH * 0.66);
      r.rect(x, y, 1, 1, rgba(STAR_SHADES[starLevel(i, tick)], dry));
    }
    drawMoon(r, dry);
    drawCuboctahedron(layerRenderer, camX, tick, viewW, dry);
  }
  if (dry > 0) drawClouds(r, 'monastery', dry, camX, tick, viewW);
  if (storm > 0) drawClouds(r, 'storm', storm, camX, tick, viewW);
  // The bolt in front of the clouds: it lights them from behind.
  if (bolt !== null && storm > 0) drawBolt(layerRenderer, bolt.strike, bolt.age, storm);
}
