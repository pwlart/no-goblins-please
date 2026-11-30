import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { cameraFor, initialCamera, type Camera } from '../src/app/camera';
import { decodeInputs, Recorder, runReplay } from '../src/replay/replay';
import { toPx } from '../src/sim/fixed';
import { A } from '../src/sim/input';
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
  const x0 = toPx(b.x) - Math.floor(cam.x);
  const y0 = toPx(b.y) - Math.floor(cam.y);
  const x1 = toPx(b.x + b.w) - Math.floor(cam.x); // exclusive
  const y1 = toPx(b.y + b.h) - Math.floor(cam.y); // exclusive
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
  const x0 = toPx(b.x) - Math.floor(cam.x);
  const y0 = toPx(b.y) - Math.floor(cam.y);
  const x1 = toPx(b.x + b.w) - Math.floor(cam.x);
  const y1 = toPx(b.y + b.h) - Math.floor(cam.y);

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
