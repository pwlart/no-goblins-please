import { createAmbiencePlayer } from './audio/ambience';
import { createMixer } from './audio/mixer';
import { createMusicPlayer, type PlayTrackId } from './audio/music-player';
// The two MAM pieces stay where they are, in the repository's concept docs; Vite serves and bundles them from there.
import vespersUrl from '../../../docs/concept/music/moonlit-monastery.flac?url';
import spanUrl from '../../../docs/concept/music/storm-bridge.flac?url';
import { createSfxPlayer } from './audio/player';
import { createWorkerRenderService } from './audio/render-worker';
import { cameraFor, initialCamera } from './app/camera';
import { createGodState, godReadout, LEVEL1_ROW_OFFSET, stepGod } from './app/god';
import { readPad } from './app/gamepad';
import { moveCursor, nextScreen, stepPausedFor, TITLE_ITEMS, type MenuState, type Screen } from './app/flow';
import { loadOptions, OPTION_ROWS, saveOptions, stepOption, type Options } from './app/options';
import { A } from './sim/input';
import { ARRIVAL_TICKS } from './render/arrival';
import { titleDrift } from './render/title';
import pkg from '../package.json';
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
import { AutoQuality, qualityParam } from './render/quality';
import { captureDrawState, lerpDrawState, playfieldCamera } from './render/snapshot';
import { drawWorld, stepNods } from './render/world-draw';
import { levelDecor, uploadDecorSheet } from './render/decor';
import { uploadTilesets } from './render/tiles';
import { parseSummary, runSummary, type RunSummary } from './render/ending';
import { drawUi } from './render/hud';
import { layerCamera, scaledView } from './render/view';
import { parseLevel } from './sim/level';
import { continueGame, createWorld, step } from './sim/world';

/** Level files by path, e.g. `/levels/test-room.txt`. Eager, so the single-file build contains them. */
const LEVELS = import.meta.glob('/levels/*.txt', { query: '?raw', import: 'default', eager: true });

const params = new URLSearchParams(location.search);

/** `localStorage`, or null where the browser refuses it. */
function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** The player's options; the address (`?grid=`, `?quality=`) wins over them for the grid and the quality. */
let options: Options = loadOptions(storage());
/** `?debug` (or `?screen=`) exposes the current screen and menu state on `window.__ui`, for the e2e. */
const DEBUG = params.has('debug') || params.has('screen');
/** `?god`: the hero cannot be hurt, for playtesting only (`app/god.ts`). */
const GOD = params.has('god');
/** Page loads of this tab so far, counted only while debugging. */
const LOADS = DEBUG ? countLoad() : 0;

function countLoad(): number {
  try {
    const n = Number(sessionStorage.getItem('ngp.loads') ?? 0) + 1;
    sessionStorage.setItem('ngp.loads', String(n));
    return n;
  } catch {
    return 0;
  }
}

declare global {
  interface Window {
    __ui?: {
      screen: Screen;
      cursor: number;
      optionsCursor: number;
      grid: 320 | 640;
      /** The track that sounds now (see `MusicPlayer.current`). */
      music: PlayTrackId | null;
      /** Loop ticks since this page load. */
      ticks: number;
      /** How many times this tab loaded the page (`sessionStorage`): a second reload shows. */
      loads: number;
      /** Pixels of the renderer's pixel layer as read back now: (grid.w + 1) x (grid.h + 1). */
      layerPixels(): number;
    };
  }
}

const GRID_W = params.has('grid') ? (params.get('grid') === '640' ? 640 : 320) : options.grid;
const GRID = GRID_W === 640 ? { w: 640, h: 360 } : { w: 320, h: 180 };
// The lab keeps its test room; the game starts in the first level.
const LEVEL = params.get('level') ?? (params.has('lab') ? 'test-room' : 'level1');
/** The lab always plays the fixed jump; the game uses the option (see `newWorld`). */
const SIM_OPTIONS = { jumpMode: 'fixed' } as const;
/** The render quality the address asks for, else the option when it names one; otherwise the game chooses it (see `AutoQuality`). */
const QUALITY = qualityParam(params.get('quality')) ?? (options.quality === 'auto' ? null : options.quality);
/** Render quality and weather. */
const FX_OPTIONS = { quality: QUALITY ?? 'high', rain: !params.has('norain') };

function levelText(name: string): string {
  const text = LEVELS[`/levels/${name}.txt`];
  if (text === undefined) throw new Error(`Unknown level "${name}"`);
  return text;
}

/**
 * The audio graph. Created at page load, so the key and pointer listeners that unlock audio already
 * exist while the art loads and the first press anywhere counts. `?mute` and lab mode have no audio
 * at all.
 */
const AUDIO = !params.has('mute') && !params.has('lab') && typeof AudioContext === 'function';
const mixer = createMixer(window, { enabled: AUDIO, debug: params.has('debug') || import.meta.env.DEV });
mixer.setVolume('music', options.music);
mixer.setVolume('sfx', options.sfx);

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
      post: !params.has('nopost'),
      ...FX_OPTIONS,
    });
  } else {
    start(r, assets);
  }
}

function start(r: Renderer, assets: Assets): void {
  const newWorld = (): ReturnType<typeof createWorld> =>
    createWorld(parseLevel(levelText(LEVEL)), 1, { jumpMode: options.jumpMode });
  let world = newWorld();
  // `?screen=` and `?age=` start on another screen (for the e2e and the stills); the game never sets them.
  const wanted = params.get('screen');
  let screen: Screen = wanted === 'options' || wanted === 'controls' || wanted === 'ending' || wanted === 'pause' ? wanted : 'title';
  /** Ticks since the screen was entered. */
  let age = Number(params.get('age') ?? 0) | 0;
  const menu: MenuState = { cursor: 0, back: wanted === 'pause' ? 'pause' : 'title' };
  /** Ticks in the pause menu, Options or Controls since play was left; the pause line shows after ten minutes. A still may start it with `?screen=pause&age=`. */
  let pausedFor = screen === 'pause' ? age : 0;
  /** The won run for the ending, built once when the ending is entered; a still gives it by `?summary=ticks,score,relics,found,chickens`. */
  let summary: RunSummary = parseSummary(params.get('summary'));
  let optionsCursor = 0;
  let prevInput = 0;
  /** Ticks since a run began from the title: the white flash and the hero stepping out of it (render only); undefined once it is over. */
  let arrival: number | undefined;
  let godState = createGodState();
  let heroAnim = INITIAL_HERO_ANIM;
  const entities = createEntityAnim();
  const atmosphere = createAtmosphere(FX_OPTIONS);
  const atmosphereFx = createAtmosphereFx(r, assets);
  // Without `?quality=`: High, stepping down while the first frames are too slow.
  let auto = QUALITY === null ? new AutoQuality(FX_OPTIONS.quality) : null;
  const greybox = params.has('greybox');
  // The procedural tiles and decoration are painted here, under the loading screen, not in play.
  if (!greybox) {
    uploadTilesets(r);
    uploadDecorSheet(r);
  }
  const entityMeta = (kind: string) => assets.sheets[kind]?.meta;
  const keyboard = trackKeyboard(window, (code) => {
    if (code === 'KeyF') toggleFullscreen();
  });
  // Keys and pointers unlock audio through the mixer's listeners; lab mode never gets here.
  const render = AUDIO ? createWorkerRenderService() : undefined;
  const sfx = createSfxPlayer({ enabled: AUDIO, mixer, render: render?.sfx });
  const music = createMusicPlayer({
    enabled: AUDIO,
    render,
    context: mixer.context,
    output: () => mixer.bus('music'),
    soundtrack: () => options.soundtrack,
    files: { 'mam-vespers': vespersUrl, 'mam-span': spanUrl },
  });
  const ambience = createAmbiencePlayer({ enabled: AUDIO, mixer, render: render?.ambience });

  /** Applies a changed option that takes effect at once: the volumes and the quality. */
  const applyOptions = (): void => {
    mixer.setVolume('music', options.music);
    mixer.setVolume('sfx', options.sfx);
    if (QUALITY === null) {
      auto = options.quality === 'auto' ? new AutoQuality('high') : null;
      atmosphere.quality = options.quality === 'auto' ? 'high' : options.quality;
    }
    saveOptions(storage(), options);
  };

  let cam = initialCamera(world, r.view.w, r.view.h);
  // The hero, every body with an id and the camera after the previous and the latest tick.
  let prevDraw = captureDrawState(world, cam);
  let curDraw = prevDraw;
  // Whether the world stepped in the latest tick; otherwise frames show it still (see `FrameTime`).
  let stepped = false;
  /** Moves the cursors and changes the options for this tick's presses. */
  const menuTick = (pressed: number): void => {
    if (screen === 'title' || screen === 'pause') {
      const cursor = moveCursor(menu.cursor, TITLE_ITEMS.length, pressed);
      if (cursor !== menu.cursor) sfx.play('ui-select');
      menu.cursor = cursor;
    } else if (screen === 'options') {
      const cursor = moveCursor(optionsCursor, OPTION_ROWS.length + 1, pressed);
      const row = OPTION_ROWS[optionsCursor];
      const dir = pressed & A.Right ? 1 : pressed & A.Left ? -1 : pressed & (A.Jump | A.Throw) ? 1 : 0;
      if (row !== undefined && dir !== 0) {
        options = stepOption(options, row, dir);
        applyOptions();
        sfx.play('ui-select');
      } else if (cursor !== optionsCursor) {
        sfx.play('ui-select');
      }
      optionsCursor = cursor;
    }
  };
  /** Loop ticks since the page started: the title's drift and the blinking follow them, not display frames. */
  let ticks = 0;
  const loop = new FixedLoop(() => {
    ticks++;
    const input = keysToActions(keyboard.down) | readPad();
    const pressed = input & ~prevInput;
    prevInput = input;
    if (pressed !== 0) sfx.resume(); // a gamepad press is no user gesture: it can only resume a context that a key or pointer press made

    stepped = screen === 'play';
    if (stepped) {
      if (GOD) {
        if (stepGod(world, input, godState)) {
          cam = initialCamera(world, r.view.w, r.view.h);
          curDraw = captureDrawState(world, cam);
          prevDraw = curDraw;
        }
      } else step(world, input);
      heroAnim = heroAnimation(world.hero, world.events, heroAnim, world.tick, assets.sheets['hero-armour']?.meta);
      stepNods(world, heroAnim);
      updateEntityAnim(entities, world, entityMeta);
      cam = cameraFor(world, cam, r.view.w, r.view.h);
      updateAtmosphere(atmosphere, world, cam.x, cam.y, r.view.w, r.view.h);
      if (arrival !== undefined && ++arrival >= ARRIVAL_TICKS) arrival = undefined;
      prevDraw = curDraw;
      curDraw = captureDrawState(world, cam);
    }
    const next = nextScreen(screen, world, pressed, age, menu, optionsBack(screen, optionsCursor));
    menuTick(pressed);
    if (next !== screen) {
      if (screen === 'gameover' && next === 'play') {
        continueGame(world);
        godState = createGodState();
      }
      // A new run: the ending is over, or the title starts after the jump option changed.
      const fresh =
        (screen === 'ending' && next === 'title') ||
        (screen === 'title' && next === 'play' && world.options.jumpMode !== options.jumpMode);
      if (fresh) {
        world = newWorld();
        godState = createGodState();
        heroAnim = INITIAL_HERO_ANIM;
        resetEntityAnim(entities);
        resetAtmosphere(atmosphere);
        cam = initialCamera(world, r.view.w, r.view.h);
      }
      // A run that starts from the title arrives in a flash; coming back from a pause or game over does not.
      if (screen === 'title' && next === 'play') arrival = 0;
      // A button still held from the menu is not a new press in the game.
      if (next === 'play') world.hero.prevInput = input;
      // The hero or the whole world is somewhere else now: no frame blends from where it was.
      if (next === 'play' || fresh) prevDraw = curDraw = captureDrawState(world, cam);
      // Options and controls remember where they were opened from; the menus start at the top.
      const inMenu = next === 'options' || next === 'controls';
      if (inMenu && (screen === 'title' || screen === 'pause')) menu.back = screen;
      if (next === 'options') optionsCursor = 0;
      if (next === 'title' || next === 'pause') menu.cursor = screen === 'options' || screen === 'controls' ? menu.cursor : 0;
      if (inMenu || screen === 'options' || screen === 'controls') sfx.play(inMenu ? 'ui-confirm' : 'ui-select');
      // A grid change needs another renderer: leaving the options on the title loads the page again with it.
      if (screen === 'options' && next === 'title' && options.grid !== GRID_W) reloadWithGrid(options.grid);
      if (next === 'ending') summary = runSummary(world);
      screen = next;
      age = 0;
    } else {
      age++;
    }
    pausedFor = stepPausedFor(pausedFor, screen, menu.back);
    // Options and controls sound like the screen behind them.
    const heard = screen === 'options' || screen === 'controls' ? menu.back : screen;
    if (DEBUG) window.__ui = { screen, cursor: menu.cursor, optionsCursor, grid: options.grid, music: music.current(), ticks, loads: LOADS, layerPixels: () => r.readPixels().length / 4 };
    sfx.tick(world, heard);
    music.tick(world, heard);
    ambience.tick(world, atmosphere.lightning, heard);
  });

  // The canvas fills the window.
  const resize = (): void => r.resize(canvas.clientWidth, canvas.clientHeight, window.devicePixelRatio);
  resize();
  window.addEventListener('resize', resize);
  watchPixelRatio(resize);

  let last = performance.now();
  let frameCount = 0;
  const frame = (now: number): void => {
    const interval = now - last;
    loop.advance(interval);
    last = now;
    frameCount++;
    // Draw between the previous and the current tick: the hero, the bodies and the camera by the
    // same alpha, so nothing jitters against the camera. The playfield camera is whole pixels, the
    // background's fraction shifts that layer when it is presented. While the world
    // stands still (pause, game over, ending, title) the frame shows its current tick: no
    // interpolation jitter, and a lightning flash or the armour's flash does not hang on screen.
    const time = stepped ? { alpha: loop.alpha, still: false } : { alpha: 1, still: true };
    let draw = lerpDrawState(prevDraw, curDraw, time.alpha);
    // The title scene's camera drifts right and back, behind its menus too; it also has more layers in the distance.
    const onTitle = screen === 'title' || ((screen === 'options' || screen === 'controls') && menu.back === 'title');
    if (onTitle) {
      draw = { ...draw, cam: { x: draw.cam.x + titleDrift(ticks), y: draw.cam.y } };
    }
    // The playfield sits on whole pixels, locked to the hero; only the background keeps the fraction.
    const pf = playfieldCamera(draw.hero, draw.cam);
    const ix = pf.x * r.density;
    const iy = pf.y * r.density;
    const bg = layerCamera(draw.cam.x, draw.cam.y, r.density);
    const backdrop = { x: bg.ix, y: bg.iy };
    drawWorld(r, world, assets, heroAnim, ix, iy, { greybox, entities, atmosphere, time, draw, backdrop, arrival, titleLayers: onTitle });
    drawUi(scaledView(r), world, screen, {
      frame: ticks,
      age,
      pausedFor,
      summary,
      cursor: menu.cursor,
      optionsCursor,
      options,
      version: pkg.version,
      god: GOD,
      arrival,
      godPos: GOD ? godReadout(world, LEVEL === 'level1' ? LEVEL1_ROW_OFFSET : 0) : undefined,
    });
    // The light follows the same drawn state as the sprites; the level's torches and candles light it.
    r.present(bg.fx, bg.fy, greybox ? {} : atmosphereFx.stage(world, atmosphere, ix, iy, { time, draw, backdrop: { x: bg.ix / r.density, y: bg.iy / r.density }, decor: levelDecor(world.level) }));
    // Each new zone, and the boss arena once it locks, is measured again: the title screen is light.
    auto?.enter(world.boss?.locked ? 'arena lock' : zoneInView(world.level, draw.cam.x, r.view.w));
    if (auto?.measuring) {
      // The interval between frames is what the display shows, the GPU's work included.
      const lower = auto.record(interval);
      if (lower) atmosphere.quality = lower;
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/** Whether the options screen's cursor stands on its Back row. */
function optionsBack(screen: Screen, cursor: number): boolean {
  return screen === 'options' && cursor === OPTION_ROWS.length;
}

/** Loads the page again with the grid the options name; the options are stored, the address carries the grid. */
function reloadWithGrid(grid: 320 | 640): void {
  const url = new URL(location.href);
  url.searchParams.set('grid', String(grid));
  location.replace(url);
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
