import { createRenderer, type Renderer } from './render/gl';
import { drawGreybox } from './render/greybox';
import { parseLevel } from './sim/level';
import { createWorld } from './sim/world';

/** Level files by path, e.g. `/levels/test-room.txt`. Eager, so the single-file build contains them. */
const LEVELS = import.meta.glob('/levels/*.txt', { query: '?raw', import: 'default', eager: true });

const GRID = { w: 320, h: 180 };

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
  const world = createWorld(parseLevel(levelText('test-room')), 1, { jumpMode: 'fixed' });
  // The canvas fills the window.
  renderer.resize(canvas.clientWidth, canvas.clientHeight, window.devicePixelRatio);
  renderer.beginPixels();
  drawGreybox(renderer, world, 0, 0);
  renderer.endPixels();
  renderer.present(0, 0);
}
