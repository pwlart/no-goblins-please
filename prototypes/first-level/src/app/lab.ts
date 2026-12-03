import { cameraFor, initialCamera, type Camera } from './camera';
import { FixedLoop } from './loop';
import type { Assets } from '../render/assets';
import { atmosphereLightning, createAtmosphere, createAtmosphereFx, updateAtmosphere, type Atmosphere } from '../render/atmosphere';
import type { Renderer } from '../render/gl';
import { heroAnimation, INITIAL_HERO_ANIM, type HeroAnimState } from '../render/hero-anim';
import { createEntityAnim, updateEntityAnim, type EntityAnimState } from '../render/entity-anim';
import { captureDrawState, lerpDrawState, playfieldCamera, type DrawState } from '../render/snapshot';
import { drawWorld, figureMemory, stepNods } from '../render/world-draw';
import { drawUi, NO_UI } from '../render/hud';
import { layerCamera, scaledView } from '../render/view';
import { zoneInView } from '../render/parallax';
import { levelDecor } from '../render/decor';
import { computeLayout } from '../render/layout';
import { drawParallax } from '../render/parallax';
import type { LightDecor } from '../render/light';
import { liveParticles } from '../render/particles';
import { AutoQuality, type Quality } from '../render/quality';
import { frameRect } from '../render/sprites';
import { decodeInputs, runReplay, type Replay } from '../replay/replay';
import { createWorld, hashWorld, step, type SimOptions, type World } from '../sim/world';
import { px } from '../sim/fixed';
import { parseLevel } from '../sim/level';
import type { WeaponKind } from '../sim/projectiles';

/** What `Lab.realtime` plays: the loaded replay's ticks `from` to `to`, after `warmup` ticks that are drawn but not recorded. */
export interface RealtimeOptions {
  from: number;
  to: number;
  warmup: number;
  /** Wait for the GPU after every frame, as the game does while it measures its quality (default true). */
  finish?: boolean;
}

export interface RealtimeResult {
  /** The renderer string of `WEBGL_debug_renderer_info`, or "unknown". */
  gpu: string;
  canvas: { w: number; h: number };
  /** The quality the run drew at (pinned: the automatic step-down never changes it here). */
  quality: Quality;
  /** The `requestAnimationFrame` time between two recorded frames, ms. */
  frameMs: number[];
  /** What the game's own measurement sees per recorded frame: the CPU time of the frame plus the wait for the GPU (`finish`), ms. */
  costMs: number[];
  /** Ticks played and recorded. */
  ticks: { from: number; to: number };
  /** The quality the automatic choice would have ended at when it had run on this run's frames, started at `quality` (equal: it would not step down). */
  autoQuality: Quality;
}

/** Test hook on `window.lab` (only with `?lab` in the address): drives the simulation by hand. */
export interface Lab {
  /** Advances `n` ticks with the same input bitmask each tick. */
  step(n: number, input?: number): void;
  hash(): number;
  /** The hero position is in sub-units (`SUB` per world pixel). */
  state(): {
    tick: number;
    mode: string;
    hero: { x: number; y: number; armour: boolean };
    lives: number;
    score: number;
  };
  loadLevel(name: string): void;
  /** Puts the key and relics into the hero's hands (a test hook: the HUD and its drawing are what a test looks at). */
  give(items: { key?: boolean; relics?: number; weapon?: WeaponKind }): void;
  /** Puts the hero's feet (their middle) at world px (x, y), standing still, with the camera on him: a test hook for stills of a place the replay never visits. */
  place(x: number, y: number): void;
  /** Marks a hidden place (1 to 13) as found, a test hook: the sealed cover of its room comes off. */
  find(place: number): void;
  /** Resets the world from a replay (JSON), without playing it. */
  loadReplay(json: string): void;
  /** Plays the loaded replay from its start, up to `ticks` ticks. Returns the hashes every 60 ticks. */
  playReplay(ticks?: number): number[];
  /**
   * Draws immediately. `alpha` (0 to 1, default 1: the current tick) is how far from the tick before to
   * the current one the frame is drawn, as the game loop does between ticks.
   */
  render(alpha?: number): void;
  /**
   * Draws on a black layer with the camera at (x, y) world pixels: `far` only the far parallax layer,
   * `all` the whole world with its atmosphere. Presents it.
   */
  renderAt(x: number, y: number, what: 'far' | 'all'): void;
  /** Live effect particles and the lightning level now. */
  fx(): { particles: number; lightning: number };
  /** Sets what the far figures have counted (ticks the hero stood still, and rested by the shrine checkpoint) for the world's current tick: for stills. */
  setFigureRest(stillTicks: number, restingTicks: number): void;
  /** Draws the arrival (the white flash and the hidden hero) at `age` ticks into it; null for none. For stills. */
  setArrival(age: number | null): void;
  /** Changes the render quality from the next tick and frame on, as the automatic step-down will. */
  setQuality(quality: Quality): void;
  /**
   * Replaces the decoration that gives light (`torch`, `candle`; world px) with `decor`. Loading a level
   * or a replay gives it back the level's own torches and candles (`levelDecor`).
   */
  setDecor(decor: LightDecor[]): void;
  /**
   * A digest of the canvas as last presented: size, mean channel value (0 to 255) and an FNV-1a hash
   * of its RGBA bytes. Call it in the same task as `render` or `renderAt`: the drawing buffer is not kept.
   */
  canvas(): { w: number; h: number; mean: number; hash: number };
  /**
   * The canvas colour (RGBA) at the centre of each layer pixel `[x, y]` of a frame presented without a
   * camera fraction (`renderAt`). Call it in the same task as the render, like `canvas`.
   */
  canvasAt(points: [number, number][]): number[][];
  /** The world as drawn (the playfield layer over the background layer, no full-resolution pass), top-down RGBA bytes. */
  pixels(): { w: number; h: number; data: number[] };
  /** The UI layer (HUD and texts), top-down RGBA bytes; transparent where nothing was drawn. */
  uiPixels(): { w: number; h: number; data: number[] };
  /** Names of the sheets that have a texture. */
  sheets(): string[];
  /**
   * Draws one frame of a sheet alone on the black world layer at pixel (x, y), top left, and presents it.
   * Returns false when the sheet has no texture or description.
   */
  renderSprite(sheet: string, frame: number, x: number, y: number, flipX?: boolean, flash?: boolean): boolean;
  /**
   * Plays the loaded replay in real time: the normal fixed loop on `requestAnimationFrame`, the replay's
   * inputs as the keys, a frame drawn per animation frame. The canvas is sized to the window first. Ticks
   * before `from - warmup` pass without drawing. Resolves at tick `to`, or when the replay ends.
   */
  realtime(opts: RealtimeOptions): Promise<RealtimeResult>;
}

declare global {
  interface Window {
    lab?: Lab;
  }
}

export interface LabConfig {
  renderer: Renderer;
  assets: Assets;
  /** Returns the text of a level file, or throws for an unknown name. */
  levelText(name: string): string;
  level: string;
  /** Draw the hero as a box too. */
  greybox?: boolean;
  seed: number;
  options: SimOptions;
  quality: Quality;
  /** False with `?norain`. */
  rain: boolean;
  /** False with `?nopost`: the frame reaches the canvas as composed, without bloom, grading, vignette, grain or shake (tests of the light read the canvas). */
  post: boolean;
}

export function createLab(cfg: LabConfig): Lab {
  const { renderer: r } = cfg;
  let levelName = cfg.level;
  let world: World;
  let cam: Camera;
  let replay: Replay | null = null;
  let heroAnim: HeroAnimState = INITIAL_HERO_ANIM;
  let entities: EntityAnimState = createEntityAnim();
  let quality = cfg.quality;
  /** Ticks into the arrival, null for none (`setArrival`). */
  let arrival: number | null = null;
  let atmosphere: Atmosphere = createAtmosphere({ quality, rain: cfg.rain });
  const fx = createAtmosphereFx(r, cfg.assets);
  /** The torches and candles that light the scene: the level's own, unless `setDecor` replaced them. */
  let decor: readonly LightDecor[] = [];
  /** One simulation tick, then the camera and the render-side state, as in the game loop. */
  let prev: DrawState | null = null;
  const advance = (input: number): void => {
    prev = captureDrawState(world, cam);
    step(world, input);
    cam = cameraFor(world, cam, r.view.w, r.view.h);
    updateEntityAnim(entities, world, (kind) => cfg.assets.sheets[kind]?.meta);
    heroAnim = heroAnimation(world.hero, world.events, heroAnim, world.tick, cfg.assets.sheets['hero-armour']?.meta);
    stepNods(world, heroAnim);
    updateAtmosphere(atmosphere, world, cam.x, cam.y, r.view.w, r.view.h);
  };
  /** Draws the world with the camera at layer pixel (ix, iy) and presents it with the atmosphere's passes. */
  const draw = (draw: DrawState, ix: number, iy: number, bg: { ix: number; iy: number; fx: number; fy: number } | null, ui: boolean): void => {
    const backdrop = bg ? { x: bg.ix, y: bg.iy } : undefined;
    drawWorld(r, world, cfg.assets, heroAnim, ix, iy, { greybox: cfg.greybox, entities, atmosphere, draw, backdrop, arrival: arrival ?? undefined });
    if (ui) drawUi(scaledView(r), world, 'play', { ...NO_UI, arrival: arrival ?? undefined });
    const stageBg = bg ? { x: bg.ix / r.density, y: bg.iy / r.density } : undefined;
    const stage = cfg.greybox ? {} : fx.stage(world, atmosphere, ix, iy, { draw, backdrop: stageBg, decor });
    r.present(bg?.fx ?? 0, bg?.fy ?? 0, cfg.post ? stage : { ...stage, post: undefined });
  };

  const renderFrame = (alpha = 1): void => {
    const cur = captureDrawState(world, cam);
    const state = prev === null ? cur : lerpDrawState(prev, cur, alpha);
    // As in the game loop: a whole-pixel playfield camera locked to the hero, the background keeps the fraction.
    const pf = playfieldCamera(state.hero, state.cam);
    draw(state, pf.x * r.density, pf.y * r.density, layerCamera(state.cam.x, state.cam.y, r.density), true);
  };

  const adopt = (w: World): void => {
    world = w;
    heroAnim = INITIAL_HERO_ANIM;
    entities = createEntityAnim();
    atmosphere = createAtmosphere({ quality, rain: cfg.rain });
    cam = initialCamera(w, r.view.w, r.view.h);
    prev = null;
  };
  const fresh = (): World => createWorld(parseLevel(cfg.levelText(levelName)), cfg.seed, cfg.options);
  const first = fresh();
  adopt(first);
  decor = levelDecor(first.level);

  return {
    step(n, input = 0) {
      for (let i = 0; i < n; i++) advance(input);
    },
    hash: () => hashWorld(world),
    state: () => ({
      tick: world.tick,
      mode: world.mode,
      hero: { x: world.hero.body.x, y: world.hero.body.y, armour: world.hero.armour > 0 },
      lives: world.lives,
      score: world.score,
    }),
    give(items) {
      if (items.key !== undefined) world.key = items.key;
      if (items.relics !== undefined) world.relics = items.relics;
      if (items.weapon !== undefined) world.weapon = items.weapon;
    },
    place(x, y) {
      const b = world.hero.body;
      b.x = px(x) - (b.w >> 1);
      b.y = px(y) - b.h;
      b.vx = 0;
      b.vy = 0;
      cam = initialCamera(world, r.view.w, r.view.h);
      prev = null;
    },
    find(place) {
      world.found |= 1 << (place - 1);
    },
    loadLevel(name) {
      cfg.levelText(name);
      levelName = name;
      replay = null;
      adopt(fresh());
      decor = levelDecor(world.level);
    },
    loadReplay(json) {
      const loaded = JSON.parse(json) as Replay;
      levelName = loaded.level;
      replay = loaded;
      // No inputs: the run only builds the starting world, including the replay's start override.
      adopt(runReplay(cfg.levelText(levelName), { ...loaded, inputs: [] }).world);
      decor = levelDecor(world.level);
    },
    playReplay(ticks = Infinity) {
      if (!replay) throw new Error('No replay loaded');
      // Same stepping as runReplay, but the camera advances every tick like in the real loop.
      adopt(runReplay(cfg.levelText(levelName), { ...replay, inputs: [] }).world);
      const hashes: number[] = [];
      for (const input of decodeInputs(replay.inputs)) {
        advance(input);
        if (world.tick % 60 === 0) hashes.push(hashWorld(world));
        if (world.tick >= ticks) break;
      }
      return hashes;
    },
    render: renderFrame,
    renderAt(x, y, what) {
      const { ix, iy } = layerCamera(x, y, r.density);
      if (what === 'all') {
        draw(captureDrawState(world, cam), ix, iy, null, false);
        return;
      }
      r.beginBackground();
      drawParallax(r, cfg.assets, 0, ix / r.density, iy / r.density, world.map.h, ['far']);
      r.endBackground();
      r.beginPixels();
      r.endPixels();
      r.present(0, 0);
    },
    fx: () => ({ particles: liveParticles(atmosphere.particles), lightning: atmosphereLightning(atmosphere, world.tick) }),
    setArrival(age) {
      arrival = age;
    },
    setFigureRest(stillTicks, restingTicks) {
      const m = figureMemory(world);
      m.tick = world.tick;
      m.stillTicks = stillTicks;
      m.restingTicks = restingTicks;
    },
    setQuality(q) {
      quality = q;
      atmosphere.quality = q;
    },
    setDecor(d) {
      decor = d.map((x) => ({ ...x }));
    },
    canvas() {
      const gl = r.gl;
      const w = gl.drawingBufferWidth;
      const h = gl.drawingBufferHeight;
      const px = new Uint8Array(w * h * 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      let sum = 0;
      let hash = 0x811c9dc5;
      for (let i = 0; i < px.length; i++) {
        if ((i & 3) !== 3) sum += px[i];
        hash = Math.imul(hash ^ px[i], 0x01000193);
      }
      return { w, h, mean: sum / (w * h * 3), hash: hash >>> 0 };
    },
    canvasAt(points) {
      const gl = r.gl;
      const h = gl.drawingBufferHeight;
      const l = computeLayout(gl.drawingBufferWidth, h, r.grid.w, r.grid.h);
      const px = new Uint8Array(4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return points.map(([x, y]) => {
        const dx = Math.floor(l.offX + (x + 0.5) * l.scale);
        const dy = Math.floor(l.offY + (y + 0.5) * l.scale);
        gl.readPixels(dx, h - 1 - dy, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        return Array.from(px);
      });
    },
    pixels() {
      return { w: r.grid.w + 1, h: r.grid.h + 1, data: Array.from(r.readPixels()) };
    },
    uiPixels() {
      return { w: r.grid.w + 1, h: r.grid.h + 1, data: Array.from(r.readUiPixels()) };
    },
    sheets: () => Object.keys(cfg.assets.sheets).filter((n) => cfg.assets.sheets[n].tex),
    realtime(o) {
      if (!replay) throw new Error('No replay loaded');
      const inputs = decodeInputs(replay.inputs);
      const to = Math.min(o.to, inputs.length);
      const from = Math.min(o.from, to);
      const finish = o.finish ?? true;
      adopt(runReplay(cfg.levelText(levelName), { ...replay, inputs: [] }).world);
      // The warm-up starts at a tick that is drawn: everything before it passes silently.
      let cursor = Math.max(0, from - o.warmup);
      for (let i = 0; i < cursor; i++) advance(inputs[i]);
      const canvas = r.gl.canvas as HTMLCanvasElement;
      r.resize(canvas.clientWidth, canvas.clientHeight, window.devicePixelRatio);
      const info = r.gl.getExtension('WEBGL_debug_renderer_info');
      const gpu = info ? String(r.gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : 'unknown';
      // The automatic choice runs on the side: it sees the frames but never changes the quality.
      const auto = new AutoQuality(quality);
      // Only the first step down counts: the quality stays pinned here, so a later step would not be a real one.
      let firstStep: Quality | null = null;
      const frameMs: number[] = [];
      const costMs: number[] = [];
      const loop = new FixedLoop(() => {
        if (cursor < to) advance(inputs[cursor++]);
      });
      return new Promise<RealtimeResult>((resolve, reject) => {
        let last = performance.now();
        const frame = (now: number): void => {
          // A frame that throws (a lost WebGL context) would stop the chain and leave the promise pending.
          try {
            step(now);
          } catch (e) {
            reject(e);
          }
        };
        const step = (now: number): void => {
          const begin = performance.now();
          loop.advance(now - last);
          renderFrame(loop.alpha);
          if (finish) r.gl.finish();
          const cost = performance.now() - begin;
          auto.enter(world.boss?.locked ? 'arena lock' : zoneInView(world.level, cam.x, r.view.w));
          if (cursor >= from && auto.measuring) firstStep ??= auto.record(now - last);
          if (cursor >= from) {
            frameMs.push(now - last);
            costMs.push(cost);
          }
          last = now;
          if (cursor >= to) {
            resolve({ gpu, canvas: { w: r.gl.drawingBufferWidth, h: r.gl.drawingBufferHeight }, quality, frameMs, costMs, ticks: { from, to }, autoQuality: firstStep ?? quality });
            return;
          }
          requestAnimationFrame(frame);
        };
        requestAnimationFrame(frame);
      });
    },
    renderSprite(sheet, frame, x, y, flipX = false, flash = false) {
      const s = cfg.assets.sheets[sheet];
      if (!s?.tex || !s.meta) return false;
      const { sx, sy } = frameRect(s.meta, frame);
      r.beginPixels();
      r.sprite(s.tex, sx, sy, s.meta.cell[0], s.meta.cell[1], x, y, flipX, 0xffffffff, flash);
      r.endPixels();
      r.present(0, 0);
      return true;
    },
  };
}
