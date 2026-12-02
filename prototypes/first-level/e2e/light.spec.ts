import { expect, test, type Page } from '@playwright/test';
import { openLab, webglWarnings } from './helpers';
import type { Quality } from '../src/render/quality';

/**
 * `levels/light-test.txt`: a dark shrine (no ground mist, no rain, no lightning) with a floor at
 * world y 176 and a one-tile pillar at x 192 to 208, three tiles high. A torch stands 24 px left of
 * the pillar, 20 px above the floor. The camera sits at (0, 12), so a layer pixel is world y - 12.
 * From column 24 on it is a cloister: the hero, a fire flask to pick up and a Hollow that rises and
 * breaks his armour if he waits.
 */
// `nopost`: these tests read the canvas as the light composes it, before grading, vignette, grain and shake.
const LEVEL = '&level=light-test&nopost';
const TORCH = { kind: 'torch', x: 168, y: 156 };
/** Floor pixels 3 px below its top (no moon rim there): under the torch, 48 px either side of it, and far away. */
const FLOOR_Y = 179 - 12;
const UNDER: [number, number] = [168, FLOOR_Y];
const OPEN: [number, number] = [168 - 48, FLOOR_Y];
const BEHIND: [number, number] = [168 + 48, FLOOR_Y];
const FAR: [number, number] = [300, FLOOR_Y];

type Px = number[];
const sum = (px: Px): number => px[0] + px[1] + px[2];

/**
 * The floor is textured (flagstones, mortar), so two spots differ without any light: the shadow test
 * compares how much the light multiplies each spot, per channel, over five pixels in a row.
 */
const row = ([x, y]: [number, number]): [number, number][] => [-2, -1, 0, 1, 2].map((d) => [x + d, y]);
function gain(lit: Px[], dark: Px[]): number[] {
  return [0, 1, 2].map((c) => lit.reduce((s, p) => s + p[c], 0) / dark.reduce((s, p) => s + p[c], 0));
}

/** Renders the room with the torch (or none) at `quality` and reads the canvas at `points`, in the same task. */
async function look(page: Page, torch: boolean, quality: Quality, points: [number, number][]): Promise<Px[]> {
  return page.evaluate(
    ({ decor, q, pts }) => {
      const lab = window.lab!;
      lab.setQuality(q);
      lab.setDecor(decor);
      lab.renderAt(0, 12, 'all');
      return lab.canvasAt(pts);
    },
    { decor: torch ? [TORCH] : [], q: quality, pts: points },
  );
}

test('a torch-lit spot is brighter than an unlit spot in the final canvas', async ({ page }) => {
  const errors = await openLab(page, LEVEL);
  const [under, far] = await look(page, true, 'high', [UNDER, FAR]);
  const [dark, darkFar] = await look(page, false, 'high', [UNDER, FAR]);
  expect(sum(under)).toBeGreaterThan(sum(far) + 60);
  expect(sum(under)).toBeGreaterThan(sum(dark) + 60);
  // Warm light: it raises red more than blue.
  expect(under[0] - dark[0]).toBeGreaterThan(under[2] - dark[2]);
  // The torch does not reach the far spot.
  expect(far).toEqual(darkFar);
  expect(errors).toEqual([]);
});

test('the pillar casts a shadow in High and Standard, and Low has no shadow difference behind it', async ({ page }) => {
  const errors = await openLab(page, LEVEL);
  const points = [...row(OPEN), ...row(BEHIND)];
  const dark = await look(page, false, 'high', points);
  const gains = async (quality: Quality): Promise<{ open: number[]; behind: number[] }> => {
    const lit = await look(page, true, quality, points);
    return { open: gain(lit.slice(0, 5), dark.slice(0, 5)), behind: gain(lit.slice(5), dark.slice(5)) };
  };
  for (const quality of ['high', 'standard'] as const) {
    const { open, behind } = await gains(quality);
    // The open side is lit (red at least 1.5 times) ...
    expect(open[0], quality).toBeGreaterThan(1.5);
    // ... and behind the pillar the torch hardly reaches the floor.
    expect(behind[0], quality).toBeLessThan(1.15);
  }
  // Low: no shadow, both sides 48 px from the torch take the same light.
  const { open, behind } = await gains('low');
  expect(open[0]).toBeGreaterThan(1.5);
  for (let c = 0; c < 3; c++) expect(Math.abs(open[c] - behind[c]), `channel ${c}`).toBeLessThanOrEqual(0.04 * open[c]);
  expect(errors).toEqual([]);
});

test("level1's own torches light it: the wall beside the first torch is warm and bright, and dark without them", async ({ page }) => {
  // The first torch hangs on the left wall (tile column 0) with its flame at world (26.5, 237). The
  // camera at (0, 164) puts it at layer y 73; the wall pixel is 18 px left of it and one row up (the wall texture is darker on row 73 since the level grew).
  const errors = await openLab(page, '&level=level1');
  const [lit, unlit] = await page.evaluate(() => {
    const lab = window.lab!;
    const wall: [number, number][] = [[8, 72]];
    lab.renderAt(0, 164, 'all');
    const before = lab.canvasAt(wall)[0];
    lab.setDecor([]);
    lab.renderAt(0, 164, 'all');
    return [before, lab.canvasAt(wall)[0]];
  });
  expect(sum(lit)).toBeGreaterThan(sum(unlit) + 60);
  // Warm: red gains more than blue.
  expect(lit[0] - unlit[0]).toBeGreaterThan(lit[2] - unlit[2]);
  expect(errors).toEqual([]);
});

test('Low with a burning fire flask in view logs no WebGL warnings', async ({ page }) => {
  const warnings = await webglWarnings(page);
  const errors = await openLab(page, `${LEVEL}&quality=low`);
  const embers = await page.evaluate(() => {
    const lab = window.lab!;
    // Walk onto the flask, throw it, and draw every tick while it flies and burns.
    lab.step(24, 2);
    lab.step(1, 0);
    lab.step(1, 32);
    for (let i = 0; i < 50; i++) {
      lab.step(1);
      lab.render();
    }
    return lab.fx().particles;
  });
  // The fire throws embers.
  expect(embers).toBeGreaterThan(0);
  expect(warnings).toEqual([]);
  expect(errors).toEqual([]);
});

test('a flashing sprite bypasses the light: the hero flashes white when his armour breaks', async ({ page }) => {
  const errors = await openLab(page, LEVEL);
  const seen = await page.evaluate(() => {
    const lab = window.lab!;
    // The Hollow rises and walks into the waiting hero.
    for (let i = 0; i < 900 && lab.state().hero.armour; i++) lab.step(1);
    const hero = lab.state().hero;
    if (hero.armour) return null;
    // The tick of the break: the body flashes white in the playfield layer.
    lab.renderAt(Math.round(hero.x / 256) - 160, 12, 'all');
    const layer = lab.pixels();
    const white: [number, number][] = [];
    for (let y = 0; y < layer.h; y++) {
      for (let x = 0; x < layer.w; x++) {
        const i = (y * layer.w + x) * 4;
        if (layer.data[i] === 255 && layer.data[i + 1] === 255 && layer.data[i + 2] === 255) white.push([x, y]);
      }
    }
    return { white: white.length, canvas: lab.canvasAt(white) };
  });
  expect(seen).not.toBeNull();
  expect(seen!.white).toBeGreaterThan(40);
  // White on the canvas too: not dimmed by the cold ambient (only the thin ground mist lies over it).
  for (const px of seen!.canvas) expect(Math.min(px[0], px[1], px[2])).toBeGreaterThanOrEqual(215);
  expect(errors).toEqual([]);
});
