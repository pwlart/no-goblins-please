import { expect, test } from '@playwright/test';
import { tilesetColours } from '../src/render/tiles';
import { openLab } from './helpers';

interface Layer {
  w: number;
  h: number;
  data: number[];
}

async function renderAt(page: import('@playwright/test').Page, x: number, y: number, what: 'far' | 'all'): Promise<Layer> {
  return page.evaluate(
    ([cx, cy, w]) => {
      window.lab!.renderAt(cx as number, cy as number, w as 'far' | 'all');
      return window.lab!.pixels();
    },
    [x, y, what],
  );
}

/** The row of the layer as one RGBA string per pixel. */
function row(l: Layer, y: number): string[] {
  const out: string[] = [];
  for (let x = 0; x < l.w; x++) out.push(l.data.slice((y * l.w + x) * 4, (y * l.w + x) * 4 + 4).join(','));
  return out;
}

test('the far layer moves slower than the tiles between two camera positions', async ({ page, browserName }) => {
  test.slow(browserName === 'chromium', 'SwiftShader renders the lit scene on the CPU; times out under parallel load');
  const errors = await openLab(page);
  expect(await page.evaluate(() => window.lab!.sheets())).toContain('bg/monastery-far');

  // Far layer alone on black: its content at camera 40 equals the one at camera 0 shifted by 6 px.
  const a = await renderAt(page, 0, 12, 'far');
  const b = await renderAt(page, 40, 12, 'far');
  let found = false;
  let best = -1;
  for (let y = 0; y < a.h && !found; y++) {
    const ra = row(a, y);
    const rb = row(b, y);
    if (new Set(ra).size < 4) continue;
    // b(x) == a(x + shift)
    for (let shift = 0; shift <= 20; shift++) {
      let same = true;
      for (let x = 0; x < a.w - 30; x++) if (rb[x] !== ra[x + shift]) { same = false; break; }
      if (same) { best = shift; found = true; break; }
    }
  }
  expect(best).toBe(6);

  // The tiles: the floor gap of the test room (tile columns 17 and 18, x 272 to 303) at row y 178
  // (the floor's lowest rows, below the render-only ivy that hangs over the floor's top), where the floor's
  // colours (the test room looks like the gate) give way to the background.
  const tile = new Set(tilesetColours('gate').map((c) => `${c >> 16},${(c >> 8) & 0xff},${c & 0xff},255`));
  const gapStart = (l: Layer): number => {
    const r = row(l, 178);
    for (let x = 100; x < r.length; x++) if (tile.has(r[x - 1]) && !tile.has(r[x])) return x;
    return -1;
  };
  const t0 = gapStart(await renderAt(page, 0, 12, 'all'));
  const t1 = gapStart(await renderAt(page, 40, 12, 'all'));
  expect(t0 - t1).toBe(40);
  expect(errors).toEqual([]);
});
