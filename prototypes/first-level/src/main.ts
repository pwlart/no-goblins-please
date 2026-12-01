import { createMusicPlayer } from './audio/music-player';
import { createSfxPlayer } from './audio/player';
import { createWorkerRenderService } from './audio/render-worker';
import { cameraFor, initialCamera } from './app/camera';
import { readPad } from './app/gamepad';
import { nextScreen, type Screen } from './app/flow';
import { createLab } from './app/lab';
import { keysToActions, trackKeyboard } from './app/keyboard';
import { FixedLoop } from './app/loop';
import { createRenderer, type Renderer } from './render/gl';
import { drawText, textWidth } from './render/font';
import { drawGreybox } from './render/greybox';
import { drawHud } from './render/hud';
import { parseLevel } from './sim/level';
import { continueGame, createWorld, step } from './sim/world';

/** Level files by path, e.g. `/levels/test-room.txt`. Eager, so the single-file build contains them. */
const LEVELS = import.meta.glob('/levels/*.txt', { query: '?raw', import: 'default', eager: true });

const params = new URLSearchParams(location.search);
const GRID = params.get('grid') === '640' ? { w: 640, h: 360 } : { w: 320, h: 180 };
// The lab keeps its test room; the game starts in the first level.
const LEVEL = params.get('level') ?? (params.has('lab') ? 'test-room' : 'level1');
const SIM_OPTIONS = { jumpMode: 'fixed' } as const;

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

if (renderer) {
  if (params.has('lab')) {
    // Lab mode: no real-time loop, tests drive the simulation through window.lab.
    renderer.resize(canvas.clientWidth, canvas.clientHeight, window.devicePixelRatio);
    window.lab = createLab({ renderer, levelText, level: LEVEL, seed: 1, options: SIM_OPTIONS });
  } else {
    start(renderer);
  }
}

const WHITE = 0xe8ecf4ff;
const DIM = 0x000000b0;

function start(r: Renderer): void {
  const newWorld = (): ReturnType<typeof createWorld> => createWorld(parseLevel(levelText(LEVEL)), 1, SIM_OPTIONS);
  let world = newWorld();
  let screen: Screen = 'title';
  let prevInput = 0;
  const keyboard = trackKeyboard(window, (code) => {
    if (code === 'KeyF') toggleFullscreen();
  });
  // Keys and pointers unlock audio through the player's own listeners; lab mode never gets here.
  const audio = !params.has('mute') && typeof AudioContext === 'function';
  const render = audio ? createWorkerRenderService() : undefined;
  const sfx = createSfxPlayer(window, { enabled: audio, render: render?.sfx });
  const music = createMusicPlayer({ enabled: audio, render, context: sfx.context });

  let prevCam = initialCamera(world, GRID.w, GRID.h);
  let cam = prevCam;
  const loop = new FixedLoop(() => {
    const input = keysToActions(keyboard.down) | readPad();
    const pressed = input & ~prevInput;
    prevInput = input;
    if (pressed !== 0) sfx.unlock(); // a gamepad press has no DOM event

    if (screen === 'play') {
      step(world, input);
      prevCam = cam;
      cam = cameraFor(world, cam, GRID.w, GRID.h);
    }
    const next = nextScreen(screen, world, pressed);
    if (next !== screen) {
      if (screen === 'gameover' && next === 'play') continueGame(world);
      if (screen === 'ending' && next === 'title') {
        world = newWorld();
        prevCam = cam = initialCamera(world, GRID.w, GRID.h);
      }
      // A button still held from the menu is not a new press in the game.
      if (next === 'play') world.hero.prevInput = input;
      screen = next;
    }
    sfx.tick(world, screen);
    music.tick(world, screen);
  });

  // The canvas fills the window.
  const resize = (): void => r.resize(canvas.clientWidth, canvas.clientHeight, window.devicePixelRatio);
  resize();
  window.addEventListener('resize', resize);
  watchPixelRatio(resize);

  let last = performance.now();
  let frameCount = 0;
  const frame = (now: number): void => {
    loop.advance(now - last);
    last = now;
    frameCount++;
    // Draw between the previous and the current tick's camera. The whole part goes to
    // the pixel layer, the fraction shifts the layer when it is presented.
    const x = prevCam.x + (cam.x - prevCam.x) * loop.alpha;
    const y = prevCam.y + (cam.y - prevCam.y) * loop.alpha;
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    r.beginPixels();
    drawGreybox(r, world, ix, iy);
    if (screen !== 'title') drawHud(r, world);
    drawScreen(r, screen, frameCount);
    r.endPixels();
    r.present(x - ix, y - iy);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/** Placeholder text screens over the world. Fixed screen positions, no camera. */
function drawScreen(r: Renderer, screen: Screen, frameCount: number): void {
  const centred = (text: string, y: number, rgba = WHITE): void =>
    drawText(r, text, Math.floor((r.grid.w - textWidth(text)) / 2), y, rgba);
  const mid = Math.floor(r.grid.h / 2);
  if (screen === 'play') return;
  r.rect(0, 0, r.grid.w + 1, r.grid.h + 1, DIM);
  switch (screen) {
    case 'title':
      centred('NO GOBLINS PLEASE', mid - 12);
      centred('PRESS JUMP', mid + 8, 0x8a90a8ff);
      break;
    case 'pause':
      centred('PAUSED', mid - 4);
      break;
    case 'gameover': {
      // The cursor blinks every 30 frames; the text stays put either way.
      const line = '> TAKE ARMOUR';
      const x = Math.floor((r.grid.w - textWidth(line + '_')) / 2);
      drawText(r, line, x, mid - 12, WHITE);
      if (Math.floor(frameCount / 30) % 2 === 0) drawText(r, '_', x + textWidth(line) + 1, mid - 12, WHITE);
      centred('JUST ONE MORE TRY', mid + 4);
      break;
    }
    case 'ending':
      centred('IT WAS ALL AN ILLUSION.', mid - 12);
      centred('START AGAIN.', mid);
      break;
  }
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
