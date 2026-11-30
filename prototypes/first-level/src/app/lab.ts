import { cameraFor, initialCamera, type Camera } from './camera';
import type { Assets } from '../render/assets';
import type { Renderer } from '../render/gl';
import { heroAnimation, INITIAL_HERO_ANIM, type HeroAnimState } from '../render/hero-anim';
import { createEntityAnim, updateEntityAnim, type EntityAnimState } from '../render/entity-anim';
import { drawWorld } from '../render/world-draw';
import { drawUi } from '../render/hud';
import { layerCamera, scaledView } from '../render/view';
import { drawParallax } from '../render/parallax';
import { frameRect } from '../render/sprites';
import { decodeInputs, runReplay, type Replay } from '../replay/replay';
import { createWorld, hashWorld, step, type SimOptions, type World } from '../sim/world';
import { parseLevel } from '../sim/level';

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
  /** Resets the world from a replay (JSON), without playing it. */
  loadReplay(json: string): void;
  /** Plays the loaded replay from its start, up to `ticks` ticks. Returns the hashes every 60 ticks. */
  playReplay(ticks?: number): number[];
  /** Draws the current state immediately. */
  render(): void;
  /**
   * Draws on a black layer with the camera at (x, y) world pixels: `far` only the far parallax layer,
   * `all` the whole world. Presents it.
   */
  renderAt(x: number, y: number, what: 'far' | 'all'): void;
  /** The world pixel layer, top-down RGBA bytes. */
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
}

export function createLab(cfg: LabConfig): Lab {
  const { renderer: r } = cfg;
  let levelName = cfg.level;
  let world: World;
  let cam: Camera;
  let replay: Replay | null = null;
  let heroAnim: HeroAnimState = INITIAL_HERO_ANIM;
  let entities: EntityAnimState = createEntityAnim();
  const animate = (): void => {
    updateEntityAnim(entities, world, (kind) => cfg.assets.sheets[kind]?.meta);
    heroAnim = heroAnimation(world.hero, world.events, heroAnim, world.tick, cfg.assets.sheets['hero-armour']?.meta);
  };

  const adopt = (w: World): void => {
    world = w;
    heroAnim = INITIAL_HERO_ANIM;
    entities = createEntityAnim();
    cam = initialCamera(w, r.view.w, r.view.h);
  };
  const fresh = (): World => createWorld(parseLevel(cfg.levelText(levelName)), cfg.seed, cfg.options);
  adopt(fresh());

  return {
    step(n, input = 0) {
      for (let i = 0; i < n; i++) {
        step(world, input);
        animate();
        cam = cameraFor(world, cam, r.view.w, r.view.h);
      }
    },
    hash: () => hashWorld(world),
    state: () => ({
      tick: world.tick,
      mode: world.mode,
      hero: { x: world.hero.body.x, y: world.hero.body.y, armour: world.hero.armour },
      lives: world.lives,
      score: world.score,
    }),
    loadLevel(name) {
      cfg.levelText(name);
      levelName = name;
      replay = null;
      adopt(fresh());
    },
    loadReplay(json) {
      const loaded = JSON.parse(json) as Replay;
      levelName = loaded.level;
      replay = loaded;
      // No inputs: the run only builds the starting world, including the replay's start override.
      adopt(runReplay(cfg.levelText(levelName), { ...loaded, inputs: [] }).world);
    },
    playReplay(ticks = Infinity) {
      if (!replay) throw new Error('No replay loaded');
      // Same stepping as runReplay, but the camera advances every tick like in the real loop.
      adopt(runReplay(cfg.levelText(levelName), { ...replay, inputs: [] }).world);
      const hashes: number[] = [];
      for (const input of decodeInputs(replay.inputs)) {
        step(world, input);
        animate();
        cam = cameraFor(world, cam, r.view.w, r.view.h);
        if (world.tick % 60 === 0) hashes.push(hashWorld(world));
        if (world.tick >= ticks) break;
      }
      return hashes;
    },
    render() {
      const { ix, iy, fx, fy } = layerCamera(cam.x, cam.y, r.density);
      r.beginPixels();
      drawWorld(r, world, cfg.assets, heroAnim, ix, iy, { greybox: cfg.greybox, entities });
      r.endPixels();
      drawUi(scaledView(r), world, 'play', 0);
      r.present(fx, fy);
    },
    renderAt(x, y, what) {
      const { ix, iy } = layerCamera(x, y, r.density);
      r.beginPixels();
      if (what === 'far') drawParallax(r, cfg.assets, 0, ix / r.density, iy / r.density, world.map.h, ['far']);
      else drawWorld(r, world, cfg.assets, heroAnim, ix, iy, { greybox: cfg.greybox, entities });
      r.endPixels();
      r.present(0, 0);
    },
    pixels() {
      return { w: r.grid.w + 1, h: r.grid.h + 1, data: Array.from(r.readPixels()) };
    },
    uiPixels() {
      return { w: r.grid.w + 1, h: r.grid.h + 1, data: Array.from(r.readUiPixels()) };
    },
    sheets: () => Object.keys(cfg.assets.sheets).filter((n) => cfg.assets.sheets[n].tex),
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
