import { cameraFor, initialCamera } from './app/camera';
import { readPad } from './app/gamepad';
import { createLab } from './app/lab';
import { keysToActions, trackKeyboard } from './app/keyboard';
import { FixedLoop } from './app/loop';
import { createRenderer, type Renderer } from './render/gl';
import { drawGreybox } from './render/greybox';
import { parseLevel } from './sim/level';
import { createWorld, step } from './sim/world';

/** Level files by path, e.g. `/levels/test-room.txt`. Eager, so the single-file build contains them. */
const LEVELS = import.meta.glob('/levels/*.txt', { query: '?raw', import: 'default', eager: true });

const params = new URLSearchParams(location.search);
const GRID = params.get('grid') === '640' ? { w: 640, h: 360 } : { w: 320, h: 180 };
const LEVEL = params.get('level') ?? 'test-room';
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

function start(r: Renderer): void {
  const world = createWorld(parseLevel(levelText(LEVEL)), 1, SIM_OPTIONS);
  const keyboard = trackKeyboard(window, (code) => {
    if (code === 'KeyF') toggleFullscreen();
  });

  let prevCam = initialCamera(world, GRID.w, GRID.h);
  let cam = prevCam;
  const loop = new FixedLoop(() => {
    step(world, keysToActions(keyboard.down) | readPad());
    prevCam = cam;
    cam = cameraFor(world, cam, GRID.w, GRID.h);
  });

  // The canvas fills the window.
  const resize = (): void => r.resize(canvas.clientWidth, canvas.clientHeight, window.devicePixelRatio);
  resize();
  window.addEventListener('resize', resize);
  watchPixelRatio(resize);

  let last = performance.now();
  const frame = (now: number): void => {
    loop.advance(now - last);
    last = now;
    // Draw between the previous and the current tick's camera. The whole part goes to
    // the pixel layer, the fraction shifts the layer when it is presented.
    const x = prevCam.x + (cam.x - prevCam.x) * loop.alpha;
    const y = prevCam.y + (cam.y - prevCam.y) * loop.alpha;
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    r.beginPixels();
    drawGreybox(r, world, ix, iy);
    r.endPixels();
    r.present(x - ix, y - iy);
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
