import { expect, test } from '@playwright/test';
import { openLab, webglWarnings } from './helpers';

/** The first level's start, camera at world (0, 12), seen with and without post-processing. */
const START = '&level=level1&norain';
const sum = (px: number[]): number => px[0] + px[1] + px[2];

async function startFrame(page: Parameters<typeof openLab>[0], query: string): Promise<{ errors: string[]; corner: number; centre: number }> {
  const errors = await openLab(page, query);
  const px = await page.evaluate(() => {
    window.lab!.renderAt(0, 12, 'all');
    return window.lab!.canvasAt([[3, 3], [160, 90]]);
  });
  return { errors, corner: sum(px[0]), centre: sum(px[1]) };
}

test('post-processing darkens the corners of the frame; without it the frame is as composed', async ({ page }) => {
  const warnings = await webglWarnings(page);
  const plain = await startFrame(page, `${START}&nopost`);
  const graded = await startFrame(page, START);
  // The vignette takes more from the corner than from the centre, whatever the content.
  expect(graded.corner / plain.corner).toBeLessThan(graded.centre / plain.centre);
  expect(graded.corner).toBeLessThan(plain.corner);
  expect(warnings).toEqual([]);
  expect(plain.errors).toEqual([]);
  expect(graded.errors).toEqual([]);
});

test('every quality draws with post-processing without errors or warnings', async ({ page }) => {
  const warnings = await webglWarnings(page);
  for (const quality of ['high', 'standard', 'low']) {
    const errors = await openLab(page, `${START}&quality=${quality}`);
    await page.evaluate(() => {
      const lab = window.lab!;
      for (let i = 0; i < 10; i++) {
        lab.step(1, 2);
        lab.render();
      }
    });
    expect(errors, quality).toEqual([]);
  }
  expect(warnings).toEqual([]);
});

test('the scene shakes when the armour breaks and rests again after it', async ({ page }) => {
  const errors = await openLab(page, '&level=light-test');
  // Frames of the floor's top edge at one fixed camera: the rows (sum of the channels over a few columns) across it.
  const rows = async (): Promise<number[]> =>
    page.evaluate(() => {
      const lab = window.lab!;
      const hero = lab.state().hero;
      lab.renderAt(Math.round(hero.x / 256) - 160, 12, 'all');
      // Floor at world y 176, so layer row 164; look at rows 150 to 175 under the pillar-free columns 40 to 100.
      const points: [number, number][] = [];
      for (let y = 150; y < 176; y++) for (let x = 40; x < 100; x += 4) points.push([x, y]);
      const px = lab.canvasAt(points);
      const out: number[] = [];
      for (let y = 0; y < 26; y++) {
        let s = 0;
        for (let i = 0; i < 15; i++) s += px[y * 15 + i].slice(0, 3).reduce((a, b) => a + b, 0);
        out.push(s / 15);
      }
      return out;
    });
  // The horizontal component: the pillar's left edge (world x 192) at the camera x 92 is at layer column 100.
  const pillarCols = async (): Promise<number[]> =>
    page.evaluate(() => {
      const lab = window.lab!;
      lab.renderAt(92, 12, 'all');
      const points: [number, number][] = [];
      for (let x = 80; x < 120; x++) for (let y = 125; y < 155; y += 5) points.push([x, y]);
      const px = lab.canvasAt(points);
      const out: number[] = [];
      for (let x = 0; x < 40; x++) {
        let s = 0;
        for (let i = 0; i < 6; i++) s += px[x * 6 + i].slice(0, 3).reduce((a, b) => a + b, 0);
        out.push(s / 6);
      }
      return out;
    });
  // The sharpest step down the rows: the top edge of the floor.
  const edge = (r: number[]): number => r.reduce((best, v, i) => (i > 0 && Math.abs(v - r[i - 1]) > Math.abs(r[best] - r[best - 1] || 0) ? i : best), 1);
  await page.evaluate(() => {
    const lab = window.lab!;
    for (let i = 0; i < 900 && lab.state().hero.armour; i++) lab.step(1);
  });
  const hitStop = await rows();
  const hitStopCols = await pillarCols();
  // Past the shake (at most 20 ticks) and the hit stop.
  await page.evaluate(() => window.lab!.step(40, 0));
  const rest = await rows();
  const restCols = await pillarCols();
  await page.evaluate(() => window.lab!.step(3, 0));
  const rest2 = await rows();
  const restCols2 = await pillarCols();
  expect(Math.abs(edge(rest) - edge(rest2))).toBe(0);
  expect(edge(hitStop)).not.toBe(edge(rest));
  expect(Math.abs(edge(restCols) - edge(restCols2))).toBe(0);
  expect(edge(hitStopCols)).not.toBe(edge(restCols));
  expect(errors).toEqual([]);
});
