import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { runReplay, type Replay } from '../src/replay/replay';
import { openLab } from './helpers';

// Acceptance 1 and 5: the bot's golden run of the whole level and the boss, played in every browser.
const LEVEL = readFileSync('levels/level1.txt', 'utf8');
const JSON_TEXT = readFileSync('replays/full-run.json', 'utf8');

test('the golden replay wins in the browser with the Node hashes and no console error', async ({ page }) => {
  // Over 10 000 simulated ticks with the camera, animation and atmosphere updates of the real loop.
  test.slow();
  const expected = runReplay(LEVEL, JSON.parse(JSON_TEXT) as Replay);
  const errors = await openLab(page);
  const result = await page.evaluate((json) => {
    const lab = window.lab!;
    lab.loadReplay(json);
    const hashes = lab.playReplay();
    // One lit frame of the end state, so the renderer runs on the won world too.
    lab.render();
    return { hashes, mode: lab.state().mode };
  }, JSON_TEXT);
  expect(result.hashes).toEqual(expected.hashes);
  expect(result.mode).toBe('won');
  expect(errors).toEqual([]);
});
