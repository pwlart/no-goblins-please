import { expect, test } from '@playwright/test';
import { crimsonCape } from '../src/render/cape';
import { readPng } from './png';
import { openLab } from './helpers';

const HERO = readPng('assets/hero/hero-armour-x1.png');
const CELL = 48;
const COLUMNS = 8;
const AT = { x: 10, y: 20 };

interface Layer {
  w: number;
  h: number;
  data: number[];
}

/** The world layer after drawing one hero frame on its own. */
async function drawFrame(
  page: import('@playwright/test').Page,
  frame: number,
  flipX = false,
  flash = false,
): Promise<Layer> {
  return page.evaluate(
    ([f, fx, fl, x, y]) => {
      if (!window.lab!.renderSprite('hero-armour', f as number, x as number, y as number, fx as boolean, fl as boolean)) {
        throw new Error('hero-armour has no texture');
      }
      return window.lab!.pixels();
    },
    [frame, flipX, flash, AT.x, AT.y],
  );
}

/** The colour the renderer uploads for a sheet pixel: the hero's pink cape is remapped to crimson at texture upload. */
function uploaded(sheet: { data: ArrayLike<number> }, si: number): number[] {
  const px = Uint8ClampedArray.from([sheet.data[si], sheet.data[si + 1], sheet.data[si + 2], sheet.data[si + 3]]);
  crimsonCape(px);
  return Array.from(px.subarray(0, 3));
}

/** Compares every fully opaque or fully transparent pixel of the cell with the layer. */
function expectCell(layer: Layer, frame: number, flipX: boolean, flash: boolean): number {
  const sx = (frame % COLUMNS) * CELL;
  const sy = Math.floor(frame / COLUMNS) * CELL;
  let opaque = 0;
  for (let j = 0; j < CELL; j++) {
    for (let i = 0; i < CELL; i++) {
      const si = ((sy + j) * HERO.w + sx + (flipX ? CELL - 1 - i : i)) * 4;
      const a = HERO.data[si + 3];
      if (a !== 0 && a !== 255) continue;
      const li = ((AT.y + j) * layer.w + AT.x + i) * 4;
      const got = layer.data.slice(li, li + 3);
      if (a === 0) {
        expect(got, `transparent (${i},${j})`).toEqual([0, 0, 0]);
      } else {
        opaque++;
        const want = flash ? [255, 255, 255] : uploaded(HERO, si);
        expect(got, `opaque (${i},${j})`).toEqual(want);
      }
    }
  }
  return opaque;
}

test('lab draws a hero frame from the PNG with its exact colours', async ({ page }) => {
  const errors = await openLab(page);
  expect(await page.evaluate(() => window.lab!.sheets())).toContain('hero-armour');
  const layer = await drawFrame(page, 0, false, false);
  expect(expectCell(layer, 0, false, false)).toBeGreaterThan(100);
  expect(errors).toEqual([]);
});

test('a frame from the second row, mirrored, matches the mirrored cell', async ({ page }) => {
  await openLab(page);
  const layer = await drawFrame(page, 9, true, false);
  expect(expectCell(layer, 9, true, false)).toBeGreaterThan(100);
});

test('flash draws the opaque pixels white and keeps the silhouette', async ({ page }) => {
  await openLab(page);
  const layer = await drawFrame(page, 0, false, true);
  expect(expectCell(layer, 0, false, true)).toBeGreaterThan(100);
});

test('the HUD is in the UI layer, not in the world layer', async ({ page }) => {
  await openLab(page);
  const { world, ui } = await page.evaluate(() => {
    window.lab!.render();
    return { world: window.lab!.pixels(), ui: window.lab!.uiPixels() };
  });
  expect([ui.w, ui.h]).toEqual([world.w, world.h]);

  /** Counts pixels of the HUD text colour 0xe8ecf4 in the top strip (score and weapon name). */
  const textPixels = (l: Layer): number => {
    let n = 0;
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < l.w; x++) {
        const i = (y * l.w + x) * 4;
        if (l.data[i] === 0xe8 && l.data[i + 1] === 0xec && l.data[i + 2] === 0xf4 && l.data[i + 3] === 255) n++;
      }
    }
    return n;
  };
  expect(textPixels(ui)).toBeGreaterThan(20);
  expect(textPixels(world)).toBe(0);
  // Where the HUD draws nothing, the UI layer stays transparent.
  const centre = ((ui.h >> 1) * ui.w + (ui.w >> 1)) * 4;
  expect(ui.data.slice(centre, centre + 4)).toEqual([0, 0, 0, 0]);
});
