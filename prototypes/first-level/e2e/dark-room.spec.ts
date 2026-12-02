import { expect, test } from '@playwright/test';
import { openLab } from './helpers';

/**
 * The dark cellar of level 1 (hidden place 7) is black without a flask, yet its wall switch and its chain
 * glow faintly, so the player can find them. The glow only shows once the place is found.
 */
const LEVEL = '&level=level1&nopost&norain';
/** World px of the camera: the cellar's left part, 148 tiles in, 20 tiles down. */
const CAM = { x: 140 * 16, y: 14 * 16 };

test('the switch and the chain glow in the dark cellar, but not before it is found', async ({ page }, info) => {
  const errors = await openLab(page, LEVEL);
  const shot = async (found: boolean): Promise<number[][]> => {
    return page.evaluate(
      ({ cam, found: f }) => {
        const lab = window.lab!;
        if (f) lab.find(7);
        lab.renderAt(cam.x, cam.y, 'all');
        // Layer pixels: the switch (147, 22), the chain (149, 21) and the plain cellar floor (155, 21).
        const px = (tx: number, ty: number): [number, number] => [tx * 16 + 8 - cam.x, ty * 16 + 8 - cam.y];
        return lab.canvasAt([px(147, 22), px(149, 21), px(155, 21)]);
      },
      { cam: CAM, found },
    );
  };
  const before = await shot(false);
  const after = await shot(true);
  const bright = (p: number[]): number => p[0] + p[1] + p[2];
  const [sw, chain, floor] = after;
  expect(bright(sw)).toBeGreaterThan(bright(floor) + 30);
  expect(bright(chain)).toBeGreaterThan(bright(floor) + 30);
  expect(bright(sw)).toBeLessThan(500);
  // Not found: the room is still rock, nothing marks it.
  expect(bright(before[1])).toBeLessThan(bright(chain) - 30);
  await page.screenshot({ path: info.outputPath('dark-cellar.png') });
  expect(errors).toEqual([]);
});
