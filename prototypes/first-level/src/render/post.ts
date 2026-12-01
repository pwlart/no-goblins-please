import { zoneAverage } from './fog';
import { createProgram } from './glutil';
import type { Quality } from './quality';
import { viewScissor } from './layout';
import type { Rgb, ScreenFrame } from './screen';
import { BLOOM_DOWN_FS, BLOOM_PREFILTER_FS, BLOOM_UP_FS, POST_FS } from './shaders/post.glsl';
import { FULL_VS } from './shaders/stage.glsl';
import { hash32 } from '../util/hash';
import type { SimEvent } from '../sim/events';
import type { Level } from '../sim/level';

/**
 * Post-processing, the last full-resolution step: it reads the composed scene (without the UI) and
 * writes the canvas. In order: the screen shake offsets the scene, the bloom is added, the zone's
 * grading is applied, then the vignette and a subtle grain. The UI layer is drawn afterwards, so none
 * of it touches the HUD.
 *
 * Bloom: a threshold on the brightest channel, a chain of downsampled levels (High 4, Standard 2, Low
 * none) and a tent-filtered upsample that adds each level onto the next larger. With
 * `EXT_color_buffer_float` the scene and the bloom levels are RGBA16F, so bright cores keep their
 * headroom above 1; without it they are RGBA8.
 *
 * Everything here is render-side: the grading follows the camera, the grain and the shake come from
 * the world's tick (never from the simulation's RNG or the clock), so a replay looks the same every time.
 */

/** Colour grading: `c * gain`, shadows lifted by `lift`, `pow(c, 1 / gamma)`, saturation, then a tint on the highlights. */
export interface Grade {
  lift: Rgb;
  gamma: Rgb;
  gain: Rgb;
  saturation: number;
  /** Multiplies the highlights (a split tone: warm light in a cold grade). */
  highlight: Rgb;
  /** 0 to 1: how far yellow-green colours are pulled towards orange (torch light on teal stone reads olive otherwise). */
  warmFix: number;
  /** Strength of the vignette at the corners, 0 to 1. */
  vignette: number;
}

/** Everything the post chain needs for one frame. */
export interface PostParams {
  /** Whether the hue-keeping shoulder compresses what is brighter than the screen can show (off: it is clamped, as composed). */
  tonemap: boolean;
  /** Bloom levels: 4 on High, 2 on Standard, 0 (off) on Low. */
  bloomLevels: number;
  grade: Grade;
  /** The grain's amplitude (peak to peak, 0 to 1) and its seed for this tick. */
  grain: number;
  grainSeed: number;
  /** Screen shake, whole art (layer) pixels: the scene moves by this. */
  shake: { x: number; y: number };
}

export const NEUTRAL_GRADE: Grade = {
  lift: [0, 0, 0],
  gamma: [1, 1, 1],
  gain: [1, 1, 1],
  saturation: 1,
  highlight: [1, 1, 1],
  warmFix: 0,
  vignette: 0,
};

/** No bloom, no grading, no vignette, no grain, no shake: the scene as composed (the greybox, the loading screen). */
export const NEUTRAL_POST: PostParams = {
  tonemap: false,
  bloomLevels: 0,
  grade: NEUTRAL_GRADE,
  grain: 0,
  grainSeed: 0,
  shake: { x: 0, y: 0 },
};

/** Bloom levels by quality. */
export const BLOOM_LEVELS: Record<Quality, number> = { high: 4, standard: 2, low: 0 };
/** The brightest channel above this blooms (with a soft knee); the sum of the levels is added at the gain. */
const BLOOM_THRESHOLD = 0.8;
const BLOOM_KNEE = 0.25;
const BLOOM_GAIN = 0.55;
/** The grain's amplitude, peak to peak; it changes every second tick. */
export const GRAIN = 0.035;

// ---------------------------------------------------------------------------
// Grading per zone

/**
 * The grade of each zone. The monastery (gate, cloister, shrine) is cold blue with warm highlights, so
 * torches contrast; the storm (cliff, bridge) is desaturated teal whose warm highlights lean orange
 * (a yellower one makes torch light on teal stone read olive); the arena is dark and red-tinged.
 */
export const ZONE_GRADES: Readonly<Record<string, Grade>> = {
  gate: {
    lift: [0.0, 0.012, 0.036],
    gamma: [0.98, 1.0, 1.05],
    gain: [0.96, 0.99, 1.06],
    saturation: 1.06,
    highlight: [1.08, 1.0, 0.92],
    warmFix: 0,
    vignette: 0.4,
  },
  cloister: {
    lift: [0.008, 0.012, 0.036],
    gamma: [0.99, 1.0, 1.05],
    gain: [0.97, 0.99, 1.05],
    saturation: 1.06,
    highlight: [1.08, 1.0, 0.92],
    warmFix: 0,
    vignette: 0.4,
  },
  shrine: {
    lift: [0.022, 0.01, 0.03],
    gamma: [1.0, 0.99, 1.03],
    gain: [1.02, 0.97, 1.03],
    saturation: 1.06,
    highlight: [1.1, 0.98, 0.9],
    warmFix: 0,
    vignette: 0.42,
  },
  cliff: {
    lift: [0.0, 0.02, 0.03],
    gamma: [0.98, 1.0, 1.03],
    gain: [0.95, 1.0, 1.04],
    saturation: 0.86,
    highlight: [1.12, 0.94, 0.86],
    warmFix: 0.7,
    vignette: 0.45,
  },
  bridge: {
    lift: [0.012, 0.02, 0.046],
    gamma: [0.99, 1.0, 1.06],
    gain: [0.95, 1.0, 1.08],
    saturation: 0.96,
    highlight: [1.14, 0.92, 0.84],
    warmFix: 0.9,
    vignette: 0.45,
  },
  arena: {
    lift: [0.03, 0.0, 0.012],
    gamma: [1.0, 0.96, 0.97],
    gain: [1.07, 0.92, 0.93],
    saturation: 0.9,
    highlight: [1.1, 0.95, 0.9],
    warmFix: 0.6,
    vignette: 0.55,
  },
};
const DEFAULT_GRADE = ZONE_GRADES.gate;

const flat = (g: Grade): number[] => [...g.lift, ...g.gamma, ...g.gain, g.saturation, ...g.highlight, g.warmFix, g.vignette];
const ZONE_VECTORS: Readonly<Record<string, readonly number[]>> = Object.fromEntries(Object.entries(ZONE_GRADES).map(([zone, g]) => [zone, flat(g)]));

/** The grade at the centre of the view: the zones of the columns around it, crossfaded like the fog tint. */
export function zoneGrade(level: Level, camX: number, viewW: number): Grade {
  const v = zoneAverage(level, camX, viewW, ZONE_VECTORS, flat(DEFAULT_GRADE));
  return {
    lift: [v[0], v[1], v[2]],
    gamma: [v[3], v[4], v[5]],
    gain: [v[6], v[7], v[8]],
    saturation: v[9],
    highlight: [v[10], v[11], v[12]],
    warmFix: v[13],
    vignette: v[14],
  };
}

// ---------------------------------------------------------------------------
// Screen shake

/** A shake in progress: it started at world tick `tick`, with `amp` world px at the start, and is over `dur` ticks later. */
export interface Shake {
  tick: number;
  amp: number;
  dur: number;
}

/** The shakes of the sim events, world px and ticks (12 to 20): the armour breaking, the boss slamming, the boss dying. */
export const SHAKES: Readonly<Partial<Record<SimEvent['type'], { amp: number; dur: number }>>> = {
  armourBreak: { amp: 2, dur: 14 },
  bossSlam: { amp: 3, dur: 18 },
  bossDie: { amp: 4, dur: 20 },
};

/** The shake after a new one of `amp` and `dur` starts at `tick`: it replaces the old one unless that is still stronger. */
export function startShake(current: Shake | null, tick: number, amp: number, dur: number): Shake {
  if (current !== null && shakeStrength(current, tick) > amp) return current;
  return { tick, amp, dur };
}

/** The amplitude left at `time` (ticks, fractional), world px. */
export function shakeStrength(s: Shake, time: number): number {
  const age = time - s.tick;
  return age < 0 || age >= s.dur ? 0 : s.amp * (1 - age / s.dur);
}

/**
 * The offset of the scene at `time` in layer pixels (`density` of them per world px): the amplitude
 * decays linearly to 0, the direction alternates every tick with a seeded flip, so a replay shakes the same
 * every time.
 */
export function shakeOffset(s: Shake | null, time: number, density: 1 | 2): { x: number; y: number } {
  if (s === null) return { x: 0, y: 0 };
  const mag = Math.round(shakeStrength(s, time) * density);
  if (mag === 0) return { x: 0, y: 0 };
  const step = Math.floor(time - s.tick);
  const h = hash32(s.tick * 64 + step);
  const sx = (step + (h & 1)) % 2 === 0 ? 1 : -1;
  const sy = h & 2 ? 1 : -1;
  return { x: sx * mag, y: sy * Math.round(mag * 0.6) };
}

/** The grain's seed for a world tick: it changes every second tick (about 30 times a second). */
export function grainSeed(tick: number): number {
  return hash32((tick >> 1) + 0x2545f491);
}

// ---------------------------------------------------------------------------
// The GPU side

/** Whether the scene and the bloom can be RGBA16F: `EXT_color_buffer_float` is there and a half float target is complete. */
export function supportsFloatTargets(gl: WebGL2RenderingContext): boolean {
  if (!gl.getExtension('EXT_color_buffer_float')) return false;
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, 4, 4);
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.bindTexture(gl.TEXTURE_2D, null);
  gl.deleteFramebuffer(fbo);
  gl.deleteTexture(tex);
  return ok;
}

/** Uniform locations by name without the `u_` prefix; a uniform the compiler dropped is null (and ignored by GL). */
type Locations = Record<string, WebGLUniformLocation | null>;

function locations(gl: WebGL2RenderingContext, program: WebGLProgram, names: string[]): Locations {
  return Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(program, `u_${n}`)]));
}

interface Level2D {
  tex: WebGLTexture;
  fbo: WebGLFramebuffer;
  w: number;
  h: number;
}

/**
 * The post chain: bloom levels (rebuilt when the scene's size or the level count changes) and the
 * final composite. `draw` leaves the canvas bound, the viewport on all of it, blending off and the
 * scissor test off.
 */
export class PostChain {
  private readonly prefilter: WebGLProgram;
  private readonly down: WebGLProgram;
  private readonly up: WebGLProgram;
  private readonly post: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly uPre: Locations;
  private readonly uDown: Locations;
  private readonly uUp: Locations;
  private readonly uPost: Locations;
  private levels: Level2D[] = [];
  private builtFor = '';

  /** `float`: the bloom levels are RGBA16F (as the scene is), else RGBA8. */
  constructor(
    private readonly gl: WebGL2RenderingContext,
    private readonly float: boolean,
  ) {
    this.prefilter = createProgram(gl, FULL_VS, BLOOM_PREFILTER_FS);
    this.down = createProgram(gl, FULL_VS, BLOOM_DOWN_FS);
    this.up = createProgram(gl, FULL_VS, BLOOM_UP_FS);
    this.post = createProgram(gl, FULL_VS, POST_FS);
    this.vao = gl.createVertexArray();
    this.uPre = locations(gl, this.prefilter, ['scene', 'threshold', 'knee']);
    this.uDown = locations(gl, this.down, ['src', 'dst']);
    this.uUp = locations(gl, this.up, ['src', 'weight', 'dst']);
    this.uPost = locations(gl, this.post, [
      'scene', 'bloom', 'view', 'shake', 'scale', 'bloomGain', 'tonemap', 'lift', 'gamma', 'gain',
      'saturation', 'highlight', 'warmFix', 'vignette', 'grain', 'seed',
    ]);
  }

  /** Runs the bloom, then the composite of `scene` (a `canvasW` x `canvasH` texture) onto the default framebuffer. */
  draw(f: ScreenFrame, params: PostParams): void {
    const gl = this.gl;
    const { canvasW, canvasH } = f;
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.vao);
    const bloom = this.bloom(f, params.bloomLevels);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvasW, canvasH);
    const p = this.post;
    gl.useProgram(p);
    const u = this.uPost;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, bloom ?? f.scene);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, f.scene);
    gl.uniform1i(u.scene, 0);
    gl.uniform1i(u.bloom, 1);
    const box = viewScissor(f.layout, canvasW, canvasH);
    gl.uniform4f(u.view, box?.[0] ?? 0, box?.[1] ?? 0, box?.[2] ?? 0, box?.[3] ?? 0);
    const s = f.layout.scale;
    // GL's y points up, the layer's down.
    gl.uniform2f(u.shake, params.shake.x * s, -params.shake.y * s);
    gl.uniform1f(u.scale, s);
    gl.uniform1f(u.bloomGain, bloom ? BLOOM_GAIN : 0);
    gl.uniform1f(u.tonemap, params.tonemap ? 1 : 0);
    const g = params.grade;
    gl.uniform3f(u.lift, g.lift[0], g.lift[1], g.lift[2]);
    gl.uniform3f(u.gamma, g.gamma[0], g.gamma[1], g.gamma[2]);
    gl.uniform3f(u.gain, g.gain[0], g.gain[1], g.gain[2]);
    gl.uniform1f(u.saturation, g.saturation);
    gl.uniform3f(u.highlight, g.highlight[0], g.highlight[1], g.highlight[2]);
    gl.uniform1f(u.warmFix, g.warmFix);
    gl.uniform1f(u.vignette, g.vignette);
    gl.uniform1f(u.grain, params.grain);
    gl.uniform1ui(u.seed, params.grainSeed >>> 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindVertexArray(null);
  }

  /** Renders the bloom chain; returns the texture of its largest level (half the scene), or null when `count` is 0. */
  private bloom(f: ScreenFrame, count: number): WebGLTexture | null {
    if (count <= 0) return null;
    const gl = this.gl;
    this.build(f.canvasW, f.canvasH, count);
    const [first] = this.levels;

    const target = (l: Level2D): void => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, l.fbo);
      gl.viewport(0, 0, l.w, l.h);
    };
    const sample = (tex: WebGLTexture): void => {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
    };

    target(first);
    gl.useProgram(this.prefilter);
    sample(f.scene);
    gl.uniform1i(this.uPre.scene, 0);
    gl.uniform1f(this.uPre.threshold, BLOOM_THRESHOLD);
    gl.uniform1f(this.uPre.knee, BLOOM_KNEE);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    gl.useProgram(this.down);
    gl.uniform1i(this.uDown.src, 0);
    for (let i = 1; i < this.levels.length; i++) {
      const l = this.levels[i];
      target(l);
      sample(this.levels[i - 1].tex);
      gl.uniform2f(this.uDown.dst, l.w, l.h);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    // Each level, tent-filtered, onto the next larger one: the smallest ends up in all of them.
    gl.useProgram(this.up);
    gl.uniform1i(this.uUp.src, 0);
    gl.uniform1f(this.uUp.weight, 1);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = this.levels.length - 1; i >= 1; i--) {
      const l = this.levels[i - 1];
      target(l);
      sample(this.levels[i].tex);
      gl.uniform2f(this.uUp.dst, l.w, l.h);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.disable(gl.BLEND);
    return first.tex;
  }

  /** Makes `count` levels at 1/2, 1/4, ... of the scene's size, unless they exist. */
  private build(w: number, h: number, count: number): void {
    const key = `${w}x${h}x${count}`;
    if (key === this.builtFor) return;
    const gl = this.gl;
    for (const l of this.levels) {
      gl.deleteFramebuffer(l.fbo);
      gl.deleteTexture(l.tex);
    }
    this.levels = [];
    let lw = w;
    let lh = h;
    for (let i = 0; i < count; i++) {
      lw = Math.max(1, Math.ceil(lw / 2));
      lh = Math.max(1, Math.ceil(lh / 2));
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texStorage2D(gl.TEXTURE_2D, 1, this.float ? gl.RGBA16F : gl.RGBA8, lw, lh);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Bloom framebuffer incomplete');
      this.levels.push({ tex, fbo, w: lw, h: lh });
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    this.builtFor = key;
  }
}
