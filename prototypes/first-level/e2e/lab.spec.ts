import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { cameraFor, initialCamera, type Camera } from '../src/app/camera';
import { playfieldCamera } from '../src/render/snapshot';
import { decodeInputs, Recorder, runReplay } from '../src/replay/replay';
import { toPx } from '../src/sim/fixed';
import { A } from '../src/sim/input';
import { tilesetColours } from '../src/render/tiles';
import { decorFor } from '../src/render/decor';
import { parseLevel } from '../src/sim/level';
import { createWorld, hashWorld, step, type World } from '../src/sim/world';
import { openLab } from './helpers';
import { readPng } from './png';

const LEVEL_TEXT = readFileSync('levels/test-room.txt', 'utf8');
const OPTIONS = { jumpMode: 'fixed' } as const;

/**
 * Walk, jump the wall at col 12, jump the floor gap, crouch on the platform side, jump the wall
 * at col 27, walk to the ladder at col 31 and climb it. About 510 ticks.
 */
function routeInputs(): number[] {
  const frames: number[] = [];
  const hold = (input: number, n: number): void => {
    for (let i = 0; i < n; i++) frames.push(input);
  };
  const R = A.Right;
  hold(R, 90);
  hold(R | A.Jump, 30);
  hold(R, 52);
  hold(R | A.Jump, 30);
  hold(R, 70);
  hold(A.Down, 20);
  hold(R, 12);
  hold(R | A.Jump, 30);
  hold(R, 45);
  hold(A.Up, 100);
  hold(0, 30);
  return frames;
}

test('lab mode has no console errors and exposes window.lab', async ({ page }) => {
  const errors = await openLab(page);
  expect(await page.evaluate(() => typeof window.lab)).toBe('object');
  expect(errors).toEqual([]);
});

test('stepping matches the Node simulation', async ({ page }) => {
  await openLab(page);
  const hash = await page.evaluate((input) => {
    window.lab!.step(120, input);
    return window.lab!.hash();
  }, A.Right);

  const w = createWorld(parseLevel(LEVEL_TEXT), 1, OPTIONS);
  for (let i = 0; i < 120; i++) step(w, A.Right);
  expect(hash).toBe(hashWorld(w));
});

test('a recorded replay gives the same hashes as Node', async ({ page }) => {
  const rec = new Recorder('test-room', 1, OPTIONS);
  for (const f of routeInputs()) rec.push(f);
  const replay = rec.finish();
  const expected = runReplay(LEVEL_TEXT, replay);
  expect(expected.hashes.length).toBeGreaterThanOrEqual(8);
  // The route really climbs the ladder (hero ends above row 5), so the replay exercises it.
  expect(expected.world.hero.body.y).toBeLessThan(5 * 16 * 256);

  await openLab(page);
  const hashes = await page.evaluate((json) => {
    window.lab!.loadReplay(json);
    return window.lab!.playReplay();
  }, JSON.stringify(replay));
  expect(hashes).toEqual(expected.hashes);
});

const HERO = [0xc8, 0xcc, 0xd8, 0xff];

interface Layer {
  w: number;
  h: number;
  data: number[];
}

/** Checks the hero's whole rectangle in the pixel layer: inside the corners, outside the edges. */
function expectHeroRect(pixels: Layer, w: World, cam: Camera): void {
  const b = w.hero.body;
  // The playfield camera is whole pixels, locked to the hero's drawn position.
  const pf = playfieldCamera({ x: toPx(b.x), y: toPx(b.y) }, cam);
  const x0 = toPx(b.x) - pf.x;
  const y0 = toPx(b.y) - pf.y;
  const x1 = toPx(b.x + b.w) - pf.x; // exclusive
  const y1 = toPx(b.y + b.h) - pf.y; // exclusive
  expect(x0).toBeGreaterThanOrEqual(1);
  expect(y0).toBeGreaterThanOrEqual(1);
  expect(x1).toBeLessThan(pixels.w - 1);
  expect(y1).toBeLessThan(pixels.h - 1);
  const at = (x: number, y: number): number[] => {
    const i = (y * pixels.w + x) * 4;
    return pixels.data.slice(i, i + 4);
  };
  const mx = (x0 + x1 - 1) >> 1;
  const my = (y0 + y1 - 1) >> 1;
  for (const [x, y] of [
    [x0, y0],
    [x1 - 1, y0],
    [x0, y1 - 1],
    [x1 - 1, y1 - 1],
  ]) {
    expect(at(x, y), `inside (${x},${y})`).toEqual(HERO);
  }
  for (const [x, y] of [
    [x0 - 1, my],
    [x1, my],
    [mx, y0 - 1],
    [mx, y1],
  ]) {
    expect(at(x, y), `outside (${x},${y})`).not.toEqual(HERO);
  }
}

test('the rendered hero fills its rectangle where the scrolled camera puts it', async ({ page }) => {
  await openLab(page, '&greybox');
  const { pixels, state } = await page.evaluate((input) => {
    window.lab!.step(100, input);
    window.lab!.render();
    return { pixels: window.lab!.pixels(), state: window.lab!.state() };
  }, A.Right);

  // The same 100 ticks in Node give the world and the camera.
  const w = createWorld(parseLevel(LEVEL_TEXT), 1, OPTIONS);
  let cam = initialCamera(w, 320, 180);
  for (let i = 0; i < 100; i++) {
    step(w, A.Right);
    cam = cameraFor(w, cam, 320, 180);
  }
  expect(cam.x).toBeGreaterThan(0);
  expect(state.hero.x).toBe(w.hero.body.x);
  expect([pixels.w, pixels.h]).toEqual([321, 181]);
  expectHeroRect(pixels, w, cam);
});

test('after playReplay the camera has followed the replayed ticks', async ({ page }) => {
  const rec = new Recorder('test-room', 1, OPTIONS);
  for (const f of routeInputs()) rec.push(f);
  const replay = rec.finish();

  await openLab(page, '&greybox');
  const pixels = await page.evaluate((json) => {
    window.lab!.loadReplay(json);
    window.lab!.playReplay();
    window.lab!.render();
    return window.lab!.pixels();
  }, JSON.stringify(replay));

  const w = createWorld(parseLevel(LEVEL_TEXT), 1, OPTIONS);
  let cam = initialCamera(w, 320, 180);
  for (const input of decodeInputs(replay.inputs)) {
    step(w, input);
    cam = cameraFor(w, cam, 320, 180);
  }
  expect(cam.x).toBeGreaterThan(0);
  expectHeroRect(pixels, w, cam);
});

test('the sprite hero is drawn inside its body rectangle with colours from the sheet', async ({ page }) => {
  await openLab(page);
  const { pixels, state } = await page.evaluate((input) => {
    window.lab!.step(100, input);
    window.lab!.render();
    return { pixels: window.lab!.pixels(), state: window.lab!.state() };
  }, A.Right);

  const w = createWorld(parseLevel(LEVEL_TEXT), 1, OPTIONS);
  let cam = initialCamera(w, 320, 180);
  for (let i = 0; i < 100; i++) {
    step(w, A.Right);
    cam = cameraFor(w, cam, 320, 180);
  }
  expect(state.hero.x).toBe(w.hero.body.x);
  const b = w.hero.body;
  const pf = playfieldCamera({ x: toPx(b.x), y: toPx(b.y) }, cam);
  const x0 = toPx(b.x) - pf.x;
  const y0 = toPx(b.y) - pf.y;
  const x1 = toPx(b.x + b.w) - pf.x;
  const y1 = toPx(b.y + b.h) - pf.y;

  const sheet = readPng('assets/hero/hero-armour-x1.png');
  const sheetColours = new Set<number>();
  for (let i = 0; i < sheet.data.length; i += 4) {
    if (sheet.data[i + 3] === 255) sheetColours.add((sheet.data[i] << 16) | (sheet.data[i + 1] << 8) | sheet.data[i + 2]);
  }
  let fromSheet = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * pixels.w + x) * 4;
      if (pixels.data[i + 3] !== 255) continue;
      const c = (pixels.data[i] << 16) | (pixels.data[i + 1] << 8) | pixels.data[i + 2];
      if (sheetColours.has(c)) fromSheet++;
    }
  }
  // Much of the 12 x 32 body is covered by sheet colours, and it is not the flat greybox box.
  expect(fromSheet).toBeGreaterThan(100);
  const corner = (y0 * pixels.w + x0) * 4;
  expect(pixels.data.slice(corner, corner + 3)).not.toEqual([0xc8, 0xcc, 0xd8]);
});

/** The one-pixel outline of the test room's tiles (it has no zones, so it looks like the gate). */
const OUTLINE = tilesetColours('gate')[0];
/** Greybox colours the hero art must not be confused with. */
const GREYBOX = new Set([0x0b0e1a, 0x3a3f55, 0x6b7394, 0x8a6a3a]);

/** Draws the start state at the given grid and returns the layer, the camera and the hero's body in world pixels. */
async function startFrame(
  page: import('@playwright/test').Page,
  grid: string,
): Promise<{ pixels: Layer; w: World; cam: Camera }> {
  await openLab(page, grid);
  const pixels = await page.evaluate(() => {
    window.lab!.render();
    return window.lab!.pixels();
  });
  const w = createWorld(parseLevel(LEVEL_TEXT), 1, OPTIONS);
  return { pixels, w, cam: initialCamera(w, 320, 180) };
}

test('at grid=640 the world area is the same and the art is twice as dense', async ({ browser, browserName }) => {
  // Two lit pages in software GL (SwiftShader): about 7 s alone, close to 30 s beside three other workers.
  test.slow(browserName === 'chromium', 'SwiftShader renders the lit scene on the CPU');
  const sheetColours = new Set<number>();
  const sheet = readPng('assets/hero/hero-armour-x1.png');
  for (let i = 0; i < sheet.data.length; i += 4) {
    const c = (sheet.data[i] << 16) | (sheet.data[i + 1] << 8) | sheet.data[i + 2];
    if (sheet.data[i + 3] === 255 && !GREYBOX.has(c)) sheetColours.add(c);
  }
  const x2 = readPng('assets/hero/hero-armour-x2.png');
  for (let i = 0; i < x2.data.length; i += 4) {
    const c = (x2.data[i] << 16) | (x2.data[i + 1] << 8) | x2.data[i + 2];
    if (x2.data[i + 3] === 255 && !GREYBOX.has(c)) sheetColours.add(c);
  }

  const heights: number[] = [];
  for (const [grid, d] of [['', 1], ['&grid=640', 2]] as const) {
    const page = await browser.newPage();
    const { pixels, w, cam } = await startFrame(page, grid);
    await page.close();
    expect([pixels.w, pixels.h]).toEqual([320 * d + 1, 180 * d + 1]);

    const outline = (x: number, y: number): boolean => {
      const i = (y * pixels.w + x) * 4;
      return ((pixels.data[i] << 16) | (pixels.data[i + 1] << 8) | pixels.data[i + 2]) === OUTLINE;
    };
    // The wall at tile column 12, rows 9 and 10 (world x 192, y 144): its outline starts at d times
    // the world position. Edge chips move single rows of the side inwards, and the top corners are
    // bevelled, so take the leftmost outline pixel over the side and the topmost over the top.
    const pf = playfieldCamera({ x: toPx(w.hero.body.x), y: toPx(w.hero.body.y) }, cam);
    const wallX = (192 - pf.x) * d;
    const wallY = (144 - pf.y) * d;
    const firstFrom = (from: number, to: number, hit: (v: number) => boolean): number => {
      for (let v = from; v <= to; v++) if (hit(v)) return v;
      return Infinity;
    };
    let wallLeft = Infinity;
    for (let y = wallY + 3 * d; y < wallY + 29 * d; y++) wallLeft = Math.min(wallLeft, firstFrom(wallX - 4 * d, wallX + 4 * d, (x) => outline(x, y)));
    // The top of the wall carries render-only ivy (decorFor), which covers its outline, so the
    // vertical placement is measured on the floor's top at tile columns 13 to 15 (world y 176), where there is none.
    expect(decorFor(parseLevel(LEVEL_TEXT)).filter((o) => o.kind === 'ivy' && o.x > 208 && o.x < 256 && o.y === 176), 'ivy on the measured floor').toEqual([]);
    const floorY = (176 - pf.y) * d;
    let floorTop = Infinity;
    for (let x = (208 - pf.x + 3) * d; x < (256 - pf.x - 3) * d; x++) floorTop = Math.min(floorTop, firstFrom(floorY - 4 * d, floorY + 4 * d, (y) => outline(x, y)));
    expect(wallLeft, 'left side of the wall').toBe(wallX);
    expect(floorTop, 'top of the floor').toBe(floorY);

    // The hero art: rows that hold pixels of the sheet's colours, near the hero.
    const b = w.hero.body;
    const cx = (toPx(b.x + (b.w >> 1)) - pf.x) * d;
    const feet = (toPx(b.y + b.h) - pf.y) * d;
    let top = Infinity;
    let bottom = -Infinity;
    for (let y = feet - 60 * d; y < feet; y++) {
      for (let x = cx - 24 * d; x < cx + 24 * d; x++) {
        const i = (y * pixels.w + x) * 4;
        if (pixels.data[i + 3] !== 255) continue;
        const c = (pixels.data[i] << 16) | (pixels.data[i + 1] << 8) | pixels.data[i + 2];
        if (!sheetColours.has(c)) continue;
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
    heights.push(bottom - top + 1);
  }
  expect(heights[0]).toBeGreaterThan(20);
  expect(heights[1] / heights[0]).toBeGreaterThan(1.9);
  expect(heights[1] / heights[0]).toBeLessThan(2.1);
});

test('half a tick apart the hero stays at the same canvas x while the tiles scroll in whole art pixels', async ({ page }) => {
  await openLab(page, '&greybox');
  // Measured in the page (the pixel layers are big): per frame the leftmost hero pixel and the left
  // edge of the first solid run exactly one tile wide, the wall.
  const frames = await page.evaluate(
    ({ input, heroColours, solid }) => {
      const lab = window.lab!;
      const measure = (): { hero: number; wall: number } => {
        const p = lab.pixels();
        const colour = (x: number, y: number): number => {
          const i = (y * p.w + x) * 4;
          return (p.data[i] << 16) | (p.data[i + 1] << 8) | p.data[i + 2];
        };
        let hero = Infinity;
        let wall = Infinity;
        for (let y = 0; y < p.h; y++) {
          for (let x = 0; x < p.w; x++) if (heroColours.includes(colour(x, y))) hero = Math.min(hero, x);
        }
        for (let y = 0; y < p.h && wall === Infinity; y++) {
          let x = 0;
          while (x < p.w) {
            if (colour(x, y) !== solid) {
              x++;
              continue;
            }
            let e = x;
            while (e < p.w && colour(e, y) === solid) e++;
            if (e - x === 16) wall = x;
            x = e;
          }
        }
        return { hero, wall };
      };
      // Long enough that the camera's lookahead has settled: hero and camera move together.
      lab.step(60, input);
      const out: { half: { hero: number; wall: number }; whole: { hero: number; wall: number } }[] = [];
      for (let tick = 0; tick < 20; tick++) {
        lab.step(1, input);
        lab.render(0.5);
        const half = measure();
        lab.render(1);
        out.push({ half, whole: measure() });
      }
      return out;
    },
    { input: A.Right, heroColours: [0xc8ccd8, 0xe8d2b0], solid: 0x3a3f55 },
  );
  let moved = 0;
  frames.forEach(({ half, whole }, tick) => {
    expect(half.hero, `hero x, tick ${tick}`).toBe(whole.hero);
    expect(Number.isInteger(half.wall) && Number.isInteger(whole.wall), `wall on screen, tick ${tick}`).toBe(true);
    if (half.wall !== whole.wall) moved++;
  });
  // The camera does move: the world scrolls past the standing hero.
  expect(moved).toBeGreaterThan(0);
});
