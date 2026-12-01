import { cameraFor, initialCamera } from './app/camera';
import { readPad } from './app/gamepad';
import { nextScreen, type Screen } from './app/flow';
import { createLab } from './app/lab';
import { keysToActions, trackKeyboard } from './app/keyboard';
import { FixedLoop } from './app/loop';
import { createRenderer, type Renderer } from './render/gl';
import { loadAssets, uploadTextures, type Assets } from './render/assets';
import { drawText } from './render/font';
import { heroAnimation, INITIAL_HERO_ANIM } from './render/hero-anim';
import { createEntityAnim, resetEntityAnim, updateEntityAnim } from './render/entity-anim';
import { createAtmosphere, createAtmosphereFx, resetAtmosphere, updateAtmosphere } from './render/atmosphere';
import { zoneInView } from './render/parallax';
import type { LightDecor } from './render/light';
import { AutoQuality, qualityParam } from './render/quality';
import { drawWorld } from './render/world-draw';
import { drawUi } from './render/hud';
import { layerCamera, scaledView } from './render/view';
import { parseLevel } from './sim/level';
import { continueGame, createWorld, step } from './sim/world';

/** Level files by path, e.g. `/levels/test-room.txt`. Eager, so the single-file build contains them. */
const LEVELS = import.meta.glob('/levels/*.txt', { query: '?raw', import: 'default', eager: true });

const params = new URLSearchParams(location.search);
const GRID = params.get('grid') === '640' ? { w: 640, h: 360 } : { w: 320, h: 180 };
// The lab keeps its test room; the game starts in the greybox level.
const LEVEL = params.get('level') ?? (params.has('lab') ? 'test-room' : 'greybox-gate');
const SIM_OPTIONS = { jumpMode: 'fixed' } as const;
/** The render quality the address asks for; without one the game chooses it (see `AutoQuality`). Read here only. */
const QUALITY = qualityParam(params.get('quality'));
/** Render quality and weather. */
const FX_OPTIONS = { quality: QUALITY ?? 'high', rain: !params.has('norain') };

function levelText(name: string): string {
  const text = LEVELS[`/levels/${name}.txt`];
  if (text === undefined) throw new Error(`Unknown level "${name}"`);
  return text;
}

const canvas = document.getElementById('game') as HTMLCanvasElement;
let renderer: Renderer | null = null;
try {
  renderer = createRenderer(canvas, GRID);
} catch (err) {
  console.error(err);
  document.body.textContent = 'This prototype needs a browser with WebGL2.';
}

if (renderer) void boot(renderer);

/** Shows "LOADING" while the art loads, then starts the game or the lab. */
async function boot(r: Renderer): Promise<void> {
  r.resize(canvas.clientWidth, canvas.clientHeight, window.devicePixelRatio);
  r.beginPixels();
  r.endPixels();
  r.beginUi();
  drawText(r, 'LOADING', 8, 8, 0xe8ecf4ff);
  r.endUi();
  r.present(0, 0);

  const assets = await loadAssets(GRID.w === 640 ? 2 : 1);
  uploadTextures(assets, r);
  if (params.has('lab')) {
    // Lab mode: no real-time loop, tests drive the simulation through window.lab.
    window.lab = createLab({
      renderer: r,
      assets,
      levelText,
      level: LEVEL,
      greybox: params.has('greybox'),
      seed: 1,
      options: SIM_OPTIONS,
      ...FX_OPTIONS,
    });
  } else {
    start(r, assets);
  }
}

function start(r: Renderer, assets: Assets): void {
  const newWorld = (): ReturnType<typeof createWorld> => createWorld(parseLevel(levelText(LEVEL)), 1, SIM_OPTIONS);
  let world = newWorld();
  let screen: Screen = 'title';
  let prevInput = 0;
  let heroAnim = INITIAL_HERO_ANIM;
  const entities = createEntityAnim();
  const atmosphere = createAtmosphere(FX_OPTIONS);
  const atmosphereFx = createAtmosphereFx(r, assets);
  // The torches and candles that light the level: Task 25 places them from its `i` and `u`.
  const decor: LightDecor[] = [];
  // Without `?quality=`: High, stepping down while the first frames are too slow.
  const auto = QUALITY === null ? new AutoQuality(FX_OPTIONS.quality) : null;
  const greybox = params.has('greybox');
  const entityMeta = (kind: string) => assets.sheets[kind]?.meta;
  const keyboard = trackKeyboard(window, (code) => {
    if (code === 'KeyF') toggleFullscreen();
  });

  let prevCam = initialCamera(world, r.view.w, r.view.h);
  let cam = prevCam;
  // Whether the world stepped in the latest tick; otherwise frames show it still (see `FrameTime`).
  let stepped = false;
  const loop = new FixedLoop(() => {
    const input = keysToActions(keyboard.down) | readPad();
    const pressed = input & ~prevInput;
    prevInput = input;

    stepped = screen === 'play';
    if (stepped) {
      step(world, input);
      heroAnim = heroAnimation(world.hero, world.events, heroAnim, world.tick, assets.sheets['hero-armour']?.meta);
      updateEntityAnim(entities, world, entityMeta);
      prevCam = cam;
      cam = cameraFor(world, cam, r.view.w, r.view.h);
      updateAtmosphere(atmosphere, world, cam.x, cam.y, r.view.w, r.view.h);
    }
    const next = nextScreen(screen, world, pressed);
    if (next !== screen) {
      if (screen === 'gameover' && next === 'play') continueGame(world);
      if (screen === 'ending' && next === 'title') {
        world = newWorld();
        heroAnim = INITIAL_HERO_ANIM;
        resetEntityAnim(entities);
        resetAtmosphere(atmosphere);
        prevCam = cam = initialCamera(world, r.view.w, r.view.h);
      }
      // A button still held from the menu is not a new press in the game.
      if (next === 'play') world.hero.prevInput = input;
      screen = next;
    }
  });

  // The canvas fills the window.
  const resize = (): void => r.resize(canvas.clientWidth, canvas.clientHeight, window.devicePixelRatio);
  resize();
  window.addEventListener('resize', resize);
  watchPixelRatio(resize);

  let last = performance.now();
  let frameCount = 0;
  const frame = (now: number): void => {
    const begin = performance.now();
    loop.advance(now - last);
    last = now;
    frameCount++;
    // Draw between the previous and the current tick's camera. The whole part goes to
    // the pixel layer, the fraction shifts the layer when it is presented. While the world
    // stands still (pause, game over, ending, title) the frame shows its current tick: no
    // interpolation jitter, and a lightning flash or the armour's flash does not hang on screen.
    const time = stepped ? { alpha: loop.alpha, still: false } : { alpha: 1, still: true };
    const x = prevCam.x + (cam.x - prevCam.x) * time.alpha;
    const y = prevCam.y + (cam.y - prevCam.y) * time.alpha;
    const { ix, iy, fx, fy } = layerCamera(x, y, r.density);
    drawWorld(r, world, assets, heroAnim, ix, iy, { greybox, entities, atmosphere, time });
    drawUi(scaledView(r), world, screen, frameCount);
    r.present(fx, fy, greybox ? {} : atmosphereFx.stage(world, atmosphere, ix, iy, time, decor));
    // Each new zone, and the boss arena once it locks, is measured again: the title screen is light.
    auto?.enter(world.boss?.locked ? 'arena lock' : zoneInView(world.level, x, r.view.w));
    if (auto?.measuring) {
      // The frame's whole cost, the GPU's work included, whatever the display's refresh rate: wait for
      // the GPU, but only while measuring.
      r.gl.finish();
      const lower = auto.record(performance.now() - begin);
      if (lower) atmosphere.quality = lower;
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

function toggleFullscreen(): void {
  if (document.fullscreenElement) void document.exitFullscreen();
  else void document.documentElement.requestFullscreen();
}

/** Calls `onChange` whenever devicePixelRatio changes (browser zoom, moving to another screen). */
function watchPixelRatio(onChange: () => void): void {
  const arm = (): void => {
    const query = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    query.addEventListener(
      'change',
      () => {
        onChange();
        arm();
      },
      { once: true },
    );
  };
  arm();
}
