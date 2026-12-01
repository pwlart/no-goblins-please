import { expect, test, type Page } from '@playwright/test';
import { openLab } from './helpers';
import type { Quality } from '../src/render/quality';

/**
 * `levels/light-test.txt`: a dark shrine (no ground mist, no rain, no lightning) with a floor at
 * world y 176 and a one-tile pillar at x 192 to 208, three tiles high. A torch stands 24 px left of
 * the pillar, 20 px above the floor. The camera sits at (0, 12), so a layer pixel is world y - 12.
 */
const LEVEL = '&level=light-test';
const TORCH = { kind: 'torch', x: 168, y: 156 };
/** Floor pixels 3 px below its top (no moon rim there): under the torch, 48 px either side of it, and far away. */
const FLOOR_Y = 179 - 12;
const UNDER: [number, number] = [168, FLOOR_Y];
const OPEN: [number, number] = [168 - 48, FLOOR_Y];
const BEHIND: [number, number] = [168 + 48, FLOOR_Y];
const FAR: [number, number] = [300, FLOOR_Y];

type Px = number[];
const sum = (px: Px): number => px[0] + px[1] + px[2];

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
  // The same floor, lit and unlit.
  expect(dark).toEqual(darkFar);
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
  // Without light both sides are the same floor.
  const [openDark, behindDark] = await look(page, false, 'high', [OPEN, BEHIND]);
  expect(openDark).toEqual(behindDark);
  for (const quality of ['high', 'standard'] as const) {
    const [open, behind] = await look(page, true, quality, [OPEN, BEHIND]);
    expect(sum(open), quality).toBeGreaterThan(sum(openDark) + 30);
    // Behind the pillar, the torch hardly reaches the floor.
    expect(sum(open) - sum(behind), quality).toBeGreaterThan(30);
  }
  const [open, behind] = await look(page, true, 'low', [OPEN, BEHIND]);
  expect(sum(open)).toBeGreaterThan(sum(openDark) + 30);
  for (let i = 0; i < 3; i++) expect(Math.abs(open[i] - behind[i]), `channel ${i}`).toBeLessThanOrEqual(4);
  expect(errors).toEqual([]);
});
