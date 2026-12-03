import { zoneColour } from './fog';
import { createProgram, uniform } from './glutil';
import type { Layout } from './layout';
import type { Quality } from './quality';
import { bindTarget, type LitFrame, type Rgb, type ScreenFrame, type WorldView } from './screen';
import { LIGHT_FS, LIGHT_VS } from './shaders/light.glsl';
import { hash32 } from '../util/hash';
import { MOON } from './sky';
import type { DrawState, Point } from './snapshot';
import type { Enemy } from '../sim/enemies';
import type { SimEvent } from '../sim/events';
import { SUB } from '../sim/fixed';
import { parseDark, T, type Level, type TileMap } from '../sim/level';
import type { Projectile } from '../sim/projectiles';
import { BOSS_DYING, CENSER_CLOSING, CENSER_OPENING } from '../sim/tuning';
import type { World } from '../sim/world';

/**
 * Light: point lights collected from the world every frame, a light buffer at reduced resolution
 * with soft shadows, and the ambient light of each zone. The composite in `present` multiplies the
 * pixel layers with it (see `LitFrame`): `lit = base * (ambient + light) + emissive glow`.
 *
 * Emissive light comes only from the lights: each has a small glow core that is added to the scene
 * unshadowed, so the boss's weak spot, embers, fire and an open Censer shine through their lights.
 * The sprites have no emissive mask yet; one could come later as a channel of its own.
 */

/** A point light, world px. `intensity` is its brightness this tick, its flicker already applied. */
export interface Light {
  x: number;
  y: number;
  radius: number;
  /** 0xRRGGBB. */
  color: number;
  intensity: number;
  /** How much it flickers, 0 (steady) to 1 (down to dark). */
  flicker: number;
}

/**
 * A decoration that may give light: `torch` and `candle` do, any other kind does not. World px of the
 * light's centre. The level's own come from `levelDecor` (its `i` torches and `u` candles).
 */
export interface LightDecor {
  kind: string;
  x: number;
  y: number;
}

/** A simulation event with the tick it happened in, for light that outlives its tick (sparks). */
export interface RecentEvent extends SimEvent {
  tick: number;
}

/** What a kind of light looks like at full strength. */
export interface LightSource {
  /** World px. */
  radius: number;
  color: number;
  intensity: number;
  flicker: number;
}

/** Every kind of light, the decoration's torches and candles included: the one table of light values. */
export const LIGHT_SOURCES = {
  /**
   * Torches and candles carry little blue: on the blue-grey stone under the cold ambient a bluer warm
   * light reads pink-mauve, this one warm gold.
   */
  torch: { radius: 112, color: 0xff9c20, intensity: 1.9, flicker: 0.25 },
  candle: { radius: 48, color: 0xffd838, intensity: 1, flicker: 0.18 },
  /** A fire flask in flight. */
  flask: { radius: 48, color: 0xffa452, intensity: 1.1, flicker: 0.25 },
  /** A fire flask burning on the ground. */
  fire: { radius: 112, color: 0xff8a34, intensity: 1.9, flicker: 0.3 },
  /** The Censer's embers in flight. */
  ember: { radius: 36, color: 0xff7432, intensity: 1, flicker: 0.3 },
  /** An open Censer, at its mouth. */
  censer: { radius: 72, color: 0xff9640, intensity: 1.3, flicker: 0.25 },
  /** The Bell Warden's glowing core. */
  weakSpot: { radius: 80, color: 0xff6a3a, intensity: 1.3, flicker: 0.15 },
  /** Sparks where a spear sticks. */
  spark: { radius: 48, color: 0xffc464, intensity: 1.6, flicker: 0 },
  /** The burning fuse of a lit dynamite barrel, at its top. */
  fuse: { radius: 40, color: 0xffb040, intensity: 1.2, flicker: 0.4 },
  /** A chandelier hanging from its rope: its candles, at the middle of its body. */
  chandelier: { radius: 120, color: 0xffc870, intensity: 1.5, flicker: 0.15 },
} as const satisfies Record<string, LightSource>;

// ---------------------------------------------------------------------------
// Lights put out by a thrown knife (render only: the world and its hash never change)

/** Ticks a torch or candle stays out after a knife flew through its flame. */
export const LIGHTS_OUT_TICKS = 1800;
/** The flame of a torch and of a candle group as a box round the decoration's light point, world px (left/right, up, down). */
const FLAME_BOX: Record<string, { hw: number; up: number; down: number }> = {
  torch: { hw: 3, up: 5, down: 5 },
  candle: { hw: 6, up: 5, down: 3 },
};

/** Which torches and candles are out, by their index in the decoration list, and until which tick (render side only). */
export interface LightsOut {
  until: Map<number, number>;
}

export function createLightsOut(): LightsOut {
  return { until: new Map() };
}

/**
 * Puts out every torch and candle of `decor` that a flying knife of `projectiles` has its body in at `tick`:
 * the body overlaps the flame's box. Spears, sickles, flasks and a knife that is stuck do nothing.
 */
export function updateLightsOut(mem: LightsOut, projectiles: readonly Projectile[], decor: readonly LightDecor[], tick: number): void {
  for (const p of projectiles) {
    if (p.kind !== 'knives' || p.state !== 'fly') continue;
    const b = p.body;
    const x0 = b.x / SUB;
    const x1 = (b.x + b.w) / SUB;
    const y0 = b.y / SUB;
    const y1 = (b.y + b.h) / SUB;
    for (let i = 0; i < decor.length; i++) {
      const d = decor[i];
      const box = FLAME_BOX[d.kind];
      if (box && x1 > d.x - box.hw && x0 < d.x + box.hw && y1 > d.y - box.up && y0 < d.y + box.down) mem.until.set(i, tick + LIGHTS_OUT_TICKS);
    }
  }
}

/** True while the torch or candle at `decorIndex` is out at `tick`. */
export function isOut(mem: LightsOut, decorIndex: number, tick: number): boolean {
  const until = mem.until.get(decorIndex);
  return until !== undefined && tick < until;
}

/** Ticks the sparks of a sticking spear light the wall, fading. */
export const SPARK_TICKS = 10;
/** Ticks of events the light needs to remember (see `RecentEvent`). */
export const RECENT_TICKS = SPARK_TICKS;
/** World px above the Warden's feet where the art has its glowing core (`weakSpot` in `warden.json`, x1). */
export const WEAK_SPOT_HEIGHT = 58;
/** The fire's light sits this many world px below the top of its body, among the flames. */
const FIRE_LIGHT_Y = 2;
/** The fire dies down over its last ticks. */
const FIRE_FADE_TICKS = 12;
/** The Censer's light sits this many world px below its top, at its mouth. */
const CENSER_LIGHT_Y = 4;
/** The weak spot flares up while the boss flashes from a hit. */
const HIT_GLOW = 1.5;
/** Flicker ids of the lights that move (they flicker in step with each other). */
const FLASK_ID = 0x1f1a5c;
const EMBER_ID = 0x3e3b0a;
/** Flicker seed of the lights of props: this plus the prop's id. */
const PROP_LIGHT_ID = 0x5a0000;
const TILE_PX = 16;

/** A dark room in world px (the level's `dark:` header, tiles times 16). */
export interface DarkRoom {
  x: number;
  y: number;
  w: number;
  h: number;
}

const DARK_ROOMS = new WeakMap<Level, DarkRoom[]>();

/** The level's dark rooms in world px, worked out once per level. Only the renderer reads them. */
export function darkRooms(level: Level): readonly DarkRoom[] {
  let rooms = DARK_ROOMS.get(level);
  if (!rooms) {
    rooms = parseDark(level).map((r) => ({ x: r.x * TILE_PX, y: r.y * TILE_PX, w: r.w * TILE_PX, h: r.h * TILE_PX }));
    DARK_ROOMS.set(level, rooms);
  }
  return rooms;
}

/** True when the centre of `x`, `y` (world px) lies in the room. */
function inRoom(room: DarkRoom, x: number, y: number): boolean {
  return x >= room.x && x < room.x + room.w && y >= room.y && y < room.y + room.h;
}

/**
 * A dark room shows its contents only while a burning flask lies inside it (the centre of the fire's
 * body is in the room). Reads the world, never writes it.
 */
export function roomLit(room: DarkRoom, w: Pick<World, 'projectiles'>): boolean {
  return w.projectiles.some((p) => {
    if (p.kind !== 'flask' || p.state !== 'burn') return false;
    const b = p.body;
    return inRoom(room, (b.x + b.w / 2) / SUB, (b.y + b.h / 2) / SUB);
  });
}

/**
 * Flicker at `tick` of the light with id `id`, 0 to 1: smooth value noise over the ticks, a slow and
 * a fast wave, from a seeded hash of the tick and the id (never the simulation's RNG), so replays
 * look the same.
 */
export function flickerNoise(tick: number, id: number): number {
  return 0.6 * valueNoise(tick / 5, id) + 0.4 * valueNoise(tick / 2, id ^ 0x5bd1e995);
}

function valueNoise(t: number, id: number): number {
  const i = Math.floor(t);
  const f = t - i;
  const u = f * f * (3 - 2 * f);
  const a = hash32(Math.imul(i, 0x27d4eb2d) ^ id) / 4294967296;
  const b = hash32(Math.imul(i + 1, 0x27d4eb2d) ^ id) / 4294967296;
  return a + (b - a) * u;
}

/** A flicker id for a light that stays in place. */
function placeId(x: number, y: number): number {
  return Math.imul(Math.round(x), 0x9e3779b1) ^ Math.round(y);
}

/** How far an open Censer is open: 0 closed, rising while it opens, 1 open, falling while it closes. */
function censerOpen(e: Enemy): number {
  switch (e.state) {
    case 'open':
      return 1;
    case 'opening':
      return 1 - e.timer / CENSER_OPENING;
    case 'closing':
      return e.timer / CENSER_CLOSING;
    default:
      return 0;
  }
}

/**
 * The point lights of the world at `tick`, in world px:
 * - torches and candles of the decoration (flickering)
 * - a fire flask in flight and its fire on the ground (dying down at its end)
 * - the Censer's embers in flight
 * - a Censer while it is open (rising and falling as it opens and closes)
 * - the Bell Warden's core until the boss is dead (fading while it dies, flaring on a hit)
 * - sparks for `SPARK_TICKS` after a `spearStick` in `events`, fading
 * Lightning is no point light: it raises the ambient (`ambientLight`). Flicker is applied here, from
 * a hash of the tick and the light's id. `draw` is where the frame draws each body (by id, see
 * `lerpDrawState`), the same state the sprites are drawn from: the lights of flasks, embers and fire,
 * and the sparks' origin at their spear, follow their sprites between ticks. Without it, or for a
 * projectile it lacks, the current tick. `level` is the world's level; the decoration comes in
 * through `decor` (the game passes `levelDecor(level)`), so nothing here reads it. A torch or candle
 * that a knife put out (`lightsOut`, by index in `decor`) gives no light.
 */
export function collectLights(
  w: World,
  level: Level,
  decor: readonly LightDecor[],
  events: readonly RecentEvent[],
  tick: number,
  draw?: DrawState,
  lightsOut?: LightsOut,
): Light[] {
  const out: Light[] = [];
  /** The top left of a projectile's body as the frame draws it, world px. */
  const place = (p: Projectile): Point => draw?.byId.get(p.id) ?? { x: p.body.x / SUB, y: p.body.y / SUB };
  const add = (s: LightSource, x: number, y: number, id: number, scale = 1): void => {
    const intensity = s.intensity * scale * (1 - s.flicker * flickerNoise(tick, id));
    if (intensity > 0) out.push({ x, y, radius: s.radius, color: s.color, intensity, flicker: s.flicker });
  };
  for (let i = 0; i < decor.length; i++) {
    const d = decor[i];
    const s = d.kind === 'torch' ? LIGHT_SOURCES.torch : d.kind === 'candle' ? LIGHT_SOURCES.candle : null;
    if (s && !(lightsOut && isOut(lightsOut, i, tick))) add(s, d.x, d.y, placeId(d.x, d.y));
  }
  for (const p of w.projectiles) {
    const b = p.body;
    if (p.kind !== 'flask' && p.kind !== 'ember') continue;
    const at = place(p);
    const cx = at.x + b.w / 2 / SUB;
    if (p.kind === 'flask' && p.state === 'burn') {
      // Keyed on the fire's centre, which stays put while the fire spreads (its left edge moves).
      add(LIGHT_SOURCES.fire, cx, at.y + FIRE_LIGHT_Y, placeId((b.x + (b.w >> 1)) / SUB, b.y / SUB), Math.min(1, p.timer / FIRE_FADE_TICKS));
    } else {
      add(p.kind === 'flask' ? LIGHT_SOURCES.flask : LIGHT_SOURCES.ember, cx, at.y + b.h / 2 / SUB, p.kind === 'flask' ? FLASK_ID : EMBER_ID);
    }
  }
  for (const e of w.enemies) {
    const open = e.kind === 'censer' ? censerOpen(e) : 0;
    if (open > 0) add(LIGHT_SOURCES.censer, (e.body.x + e.body.w / 2) / SUB, e.body.y / SUB + CENSER_LIGHT_Y, e.id, open);
  }
  const boss = w.boss;
  if (boss !== null && boss.state !== 'dead') {
    const b = boss.body;
    const fade = boss.state === 'dying' ? 1 - boss.timer / BOSS_DYING : 1;
    // Centred: the art's core sits 5 px towards the facing, which only the renderer knows.
    add(LIGHT_SOURCES.weakSpot, (b.x + b.w / 2) / SUB, (b.y + b.h) / SUB - WEAK_SPOT_HEIGHT, boss.id, fade * (boss.flash > 0 ? HIT_GLOW : 1));
  }
  for (const p of w.props) {
    if (p.kind === 'barrel' && p.state === 'triggered') add(LIGHT_SOURCES.fuse, p.tx * TILE_PX + (p.w * TILE_PX) / 2, p.ty * TILE_PX + 2, PROP_LIGHT_ID + p.id);
    else if (p.kind === 'chandelier' && p.state !== 'gone') add(LIGHT_SOURCES.chandelier, p.tx * TILE_PX + (p.w * TILE_PX) / 2, p.ty * TILE_PX + (p.h * TILE_PX) / 2, PROP_LIGHT_ID + p.id);
  }
  for (const ev of events) {
    const age = tick - ev.tick;
    if (ev.type !== 'spearStick' || age < 0 || age >= SPARK_TICKS) continue;
    const left = 1 - age / SPARK_TICKS;
    // At the tip of the spear as it is drawn: in the tick it sticks, it may still be sliding in.
    let dx = 0;
    let dy = 0;
    const spear = stuckSpearAt(w, ev);
    if (spear) {
      const at = place(spear);
      dx = at.x - spear.body.x / SUB;
      dy = at.y - spear.body.y / SUB;
    }
    add(LIGHT_SOURCES.spark, ev.x / SUB + dx, ev.y / SUB + 1 + dy, 0, left * left);
  }
  // A dark room stays black while no fire burns in it, so nothing inside it shines either.
  const black = darkRooms(level).filter((room) => !roomLit(room, w));
  return black.length === 0 ? out : out.filter((l) => !black.some((room) => inRoom(room, l.x, l.y)));
}

/** The stuck spear whose tip (and top) is where the `spearStick` event `ev` happened, if it is still there. */
export function stuckSpearAt(w: World, ev: SimEvent): Projectile | undefined {
  return w.projectiles.find(
    (p) => (p.kind === 'spear' || p.kind === 'golden') && p.state === 'stuck' && p.body.y === ev.y && (p.dir === 1 ? p.body.x + p.body.w : p.body.x) === ev.x,
  );
}

// ---------------------------------------------------------------------------
// Ambience

/**
 * The ambient light per zone (0xRRGGBB, the multiplier of the playfield's colours): cold blue moonlight
 * in the monastery, slate under the storm, darker in the arena. Unknown zones get the gate's.
 */
export const ZONE_AMBIENT: Readonly<Record<string, number>> = {
  gate: 0x8a98d4,
  cloister: 0x8a96d4,
  shrine: 0x9094cc,
  cliff: 0x8e98a4,
  bridge: 0x8a96a4,
  arena: 0x6c6476,
};

/** The zone ambience at the centre of the view, crossfaded between zones like the fog colour. */
export function zoneAmbient(level: Level, camX: number, viewW: number): number {
  return zoneColour(level, camX, viewW, ZONE_AMBIENT, ZONE_AMBIENT.gate);
}

/** How much of the zone's ambience darkens the background: it keeps most of its painted colour. */
const BG_AMBIENT_SHARE = 0.4;
/** What a lightning strike adds to the ambient at its peak, playfield and background. */
const LIGHTNING_AMBIENT: Rgb = [0.55, 0.6, 0.75];
const LIGHTNING_BG = 0.2;

export interface Ambience {
  playfield: Rgb;
  background: Rgb;
}

/** The ambient light at the centre of the view, with `lightning` (0 to 1, see `lightningLevel`) raising it. */
export function ambientLight(level: Level, camX: number, viewW: number, lightning: number): Ambience {
  const c = zoneAmbient(level, camX, viewW);
  const zone = [(c >> 16) & 0xff, (c >> 8) & 0xff, c & 0xff].map((v) => v / 255);
  const pf = (i: number): number => zone[i] + lightning * LIGHTNING_AMBIENT[i];
  const bg = (i: number): number => 1 - BG_AMBIENT_SHARE * (1 - zone[i]) + lightning * LIGHTNING_BG;
  return { playfield: [pf(0), pf(1), pf(2)], background: [bg(0), bg(1), bg(2)] };
}

// ---------------------------------------------------------------------------
// Light buffer

/** The light buffer's size (the view divided by `divisor`) and the shadow march's steps (0: none), by quality. */
export const LIGHT_QUALITY: Record<Quality, { divisor: number; steps: number }> = {
  high: { divisor: 2, steps: 24 },
  standard: { divisor: 3, steps: 16 },
  low: { divisor: 4, steps: 0 },
};
/** The buffers hold the light divided by this, so an RGBA8 buffer has room above 1. */
const LIGHT_RANGE = 4;
/** The share of the point light that falls on the background: it is far behind the playfield. */
const BG_LIGHT = 0.5;
/** The moon's rim light on edges facing it: moonlight colour times strength, in a fully monastery view. */
const MOON_RIM: Rgb = [0.62 * 0.3, 0.72 * 0.3, 0.95 * 0.3];

const MAX_LIGHTS = 256;
/** Per vertex: corner x, y; light x, y, radius, intensity; colour r, g, b. */
const FLOATS = 9;

/** What the light buffer needs for a frame. */
export interface LightFrameParams {
  lights: readonly Light[];
  /** The world's tiles: solid ones cast shadows. */
  map: TileMap;
  quality: Quality;
  ambience: Ambience;
  /** The monastery share of the view (1 - storm share): the moon rim's strength. */
  moon: number;
}

interface Target {
  fbo: WebGLFramebuffer;
  light: WebGLTexture;
  glow: WebGLTexture;
  w: number;
  h: number;
}

/**
 * Renders the light of a frame into two buffers over the view, at the quality's reduced resolution:
 * the diffuse light (with soft shadows in High and Standard) and the glow cores, each light an
 * additive quad over its radius. RGBA16F where the browser can render to it, else RGBA8; both hold
 * the light divided by `LIGHT_RANGE`.
 */
export class LightBuffer {
  private readonly program: WebGLProgram;
  private readonly u: Record<string, WebGLUniformLocation>;
  private readonly vao: WebGLVertexArrayObject;
  private readonly vbo: WebGLBuffer;
  private readonly data = new Float32Array(MAX_LIGHTS * 4 * FLOATS);
  private float: boolean;
  private target: Target | null = null;
  private readonly occ: WebGLTexture;
  /** The tiles the occlusion texture was made from. */
  private occMap: TileMap | null = null;
  private occTiles = new Uint8Array(0);

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.float = gl.getExtension('EXT_color_buffer_float') !== null;
    this.program = createProgram(gl, LIGHT_VS, LIGHT_FS);
    const names = ['origin', 'ppw', 'view', 'size', 'occ', 'steps', 'gain'];
    this.u = Object.fromEntries(names.map((n) => [n, uniform(gl, this.program, `u_${n}`)]));
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    this.vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    const stride = FLOATS * 4;
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, stride, 8);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 24);
    const indices = new Uint16Array(MAX_LIGHTS * 6);
    for (let q = 0; q < MAX_LIGHTS; q++) {
      const v = q * 4;
      indices.set([v, v + 1, v + 2, v + 2, v + 1, v + 3], q * 6);
    }
    const ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);

    // One open texel until the first map is uploaded: Low never marches, but the shader still binds it.
    this.occ = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.occ);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array(1));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_2D, null);
  }

  /** Renders the light of the frame (`v` maps world px to device px) and returns what the composite needs. */
  render(f: ScreenFrame, v: WorldView, p: LightFrameParams): LitFrame {
    const gl = this.gl;
    const l = f.layout;
    const q = LIGHT_QUALITY[p.quality];
    const t = this.ensureTarget(Math.max(1, Math.ceil(l.viewW / q.divisor)), Math.max(1, Math.ceil(l.viewH / q.divisor)));
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
    gl.viewport(0, 0, t.w, t.h);
    gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const n = this.fill(p.lights, v, l);
    if (n > 0) {
      if (q.steps > 0) this.updateOcclusion(p.map);
      const u = this.u;
      gl.useProgram(this.program);
      gl.uniform2f(u.origin, v.x0, v.y0);
      gl.uniform1f(u.ppw, v.ppw);
      gl.uniform4f(u.view, l.offX, l.offY, l.viewW, l.viewH);
      gl.uniform2f(u.size, t.w, t.h);
      gl.uniform1i(u.steps, q.steps);
      gl.uniform1f(u.gain, 1 / LIGHT_RANGE);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.occ);
      gl.uniform1i(u.occ, 0);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.bindVertexArray(this.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, n * 4 * FLOATS);
      gl.drawElements(gl.TRIANGLES, n * 6, gl.UNSIGNED_SHORT, 0);
      gl.bindVertexArray(null);
      gl.disable(gl.BLEND);
    }
    bindTarget(f);
    const rim = p.moon;
    return {
      light: t.light,
      glow: t.glow,
      range: LIGHT_RANGE,
      ambient: p.ambience.playfield,
      ambientBg: p.ambience.background,
      bgLight: BG_LIGHT,
      rim: [MOON_RIM[0] * rim, MOON_RIM[1] * rim, MOON_RIM[2] * rim],
      // The moon is drawn into the background layer at a fixed place in the view.
      moonX: f.bgOriginX + (MOON.x + 0.5) * v.ppw,
      moonY: f.bgOriginY + (MOON.y + 0.5) * v.ppw,
      rimOffset: f.density,
    };
  }

  /** Writes the quads of the lights that reach into the view; returns how many. */
  private fill(lights: readonly Light[], v: WorldView, l: Layout): number {
    const right = v.camX + l.viewW / v.ppw;
    const bottom = v.camY + l.viewH / v.ppw;
    let n = 0;
    for (const light of lights) {
      if (n === MAX_LIGHTS) break;
      const r = light.radius;
      if (light.x + r < v.camX || light.x - r > right || light.y + r < v.camY || light.y - r > bottom) continue;
      const cr = ((light.color >> 16) & 0xff) / 255;
      const cg = ((light.color >> 8) & 0xff) / 255;
      const cb = (light.color & 0xff) / 255;
      for (let corner = 0; corner < 4; corner++) {
        const o = (n * 4 + corner) * FLOATS;
        this.data[o] = (corner & 1) * 2 - 1;
        this.data[o + 1] = (corner >> 1) * 2 - 1;
        this.data[o + 2] = light.x;
        this.data[o + 3] = light.y;
        this.data[o + 4] = r;
        this.data[o + 5] = light.intensity;
        this.data[o + 6] = cr;
        this.data[o + 7] = cg;
        this.data[o + 8] = cb;
      }
      n++;
    }
    return n;
  }

  /** The two buffers at `w` x `h`, made again when the size changes. */
  private ensureTarget(w: number, h: number): Target {
    if (this.target && this.target.w === w && this.target.h === h) return this.target;
    const gl = this.gl;
    if (this.target) {
      gl.deleteFramebuffer(this.target.fbo);
      gl.deleteTexture(this.target.light);
      gl.deleteTexture(this.target.glow);
      this.target = null;
    }
    const target = this.createTarget(w, h);
    if (target) return (this.target = target);
    // Some browsers announce float rendering but cannot attach it: RGBA8 always works.
    this.float = false;
    const fallback = this.createTarget(w, h);
    if (!fallback) throw new Error('Light buffer framebuffer incomplete');
    return (this.target = fallback);
  }

  private createTarget(w: number, h: number): Target | null {
    const gl = this.gl;
    const make = (): WebGLTexture => {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texStorage2D(gl.TEXTURE_2D, 1, this.float ? gl.RGBA16F : gl.RGBA8, w, h);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return tex;
    };
    const light = make();
    const glow = make();
    gl.bindTexture(gl.TEXTURE_2D, null);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, light, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, glow, 0);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    const complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    if (complete) return { fbo, light, glow, w, h };
    gl.deleteFramebuffer(fbo);
    gl.deleteTexture(light);
    gl.deleteTexture(glow);
    return null;
  }

  /** Uploads the occlusion texture, one texel per tile (255 for solid), when the tiles changed (the arena's gates). */
  private updateOcclusion(map: TileMap): void {
    if (map === this.occMap && sameTiles(map.tiles, this.occTiles)) return;
    const gl = this.gl;
    this.occMap = map;
    this.occTiles = map.tiles.slice();
    const texels = new Uint8Array(map.w * map.h);
    for (let i = 0; i < texels.length; i++) texels[i] = map.tiles[i] === T.Solid ? 255 : 0;
    gl.bindTexture(gl.TEXTURE_2D, this.occ);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, map.w, map.h, 0, gl.RED, gl.UNSIGNED_BYTE, texels);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  }
}

function sameTiles(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}
