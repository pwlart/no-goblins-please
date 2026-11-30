import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { cameraFor, initialCamera } from '../src/app/camera';
import { Recorder, runReplay } from '../src/replay/replay';
import { toPx } from '../src/sim/fixed';
import { A } from '../src/sim/input';
import { parseLevel } from '../src/sim/level';
import { createWorld, hashWorld, step } from '../src/sim/world';
import { openLab } from './helpers';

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

test('the rendered hero has its colour where the camera puts it', async ({ page }) => {
  await openLab(page);
  const { pixels, state } = await page.evaluate(() => {
    window.lab!.step(30);
    window.lab!.render();
    return { pixels: window.lab!.pixels(), state: window.lab!.state() };
  });

  // The same 30 ticks in Node give the camera.
  const w = createWorld(parseLevel(LEVEL_TEXT), 1, OPTIONS);
  let cam = initialCamera(w, 320, 180);
  for (let i = 0; i < 30; i++) {
    step(w, 0);
    cam = cameraFor(w, cam, 320, 180);
  }
  expect(state.hero.x).toBe(w.hero.body.x);

  expect([pixels.w, pixels.h]).toEqual([321, 181]);
  const px = toPx(w.hero.body.x) - Math.floor(cam.x);
  const py = toPx(w.hero.body.y) - Math.floor(cam.y);
  const at = (x: number, y: number): number[] => {
    const i = (y * pixels.w + x) * 4;
    return pixels.data.slice(i, i + 4);
  };
  expect(at(px, py)).toEqual([0xc8, 0xcc, 0xd8, 0xff]);
  // Just left of the hero it is not the hero colour.
  expect(at(px - 3, py)).not.toEqual([0xc8, 0xcc, 0xd8, 0xff]);
});
