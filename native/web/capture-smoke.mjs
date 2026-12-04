// Round-trip the user-visible download through the same revision's Wasm replay tool.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export async function checkReplayCapture(page, canvas) {
  const downloadButton = page.locator('#download-replay');
  assert.equal(await downloadButton.isDisabled(), true);
  await canvas.focus();
  await page.keyboard.press('t');
  await page.waitForFunction(() => Module._ngp_scene() === 5 && Module._ngp_hero_x() === 514 * 256);
  await page.locator('#record-replay').click();
  assert.equal(await page.locator('#record-replay').isDisabled(), true);
  await page.keyboard.down('ArrowUp');
  try {
    await page.waitForFunction(() => Module._ngp_climbing() && Module._ngp_hero_y() <= 108 * 256);
  } finally { await page.keyboard.up('ArrowUp'); }

  // A scene change freezes the completed prefix, so later gameplay cannot leak into it.
  await page.keyboard.press('1');
  await page.waitForFunction(() => Module._ngp_scene() === 1);
  const [download] = await Promise.all([page.waitForEvent('download'), downloadButton.click()]);
  assert.equal(download.suggestedFilename(), 'gate-ladder.playtest-replay.json');
  const file = await download.path();
  const replay = JSON.parse(await readFile(file, 'utf8'));
  assert.deepEqual(replay.start, { tx: 32, ty: 9, lives: 3 });
  assert.equal(replay.level, 'gate-ladder');
  assert.equal(replay.capture.stop, 'run changed');
  assert.ok(replay.capture.revision.length);
  assert.equal(replay.capture.ticks, replay.inputs.reduce((n, [, count]) => n + count, 0));
  assert.ok(replay.inputs.some(([mask]) => (mask & 4) !== 0));
  const build = resolve(process.env.NGP_WEB_REPLAY_BUILD ??
    fileURLToPath(new URL('../../build/wasm/', import.meta.url)));
  const trace = execFileSync(process.execPath, [join(build, 'ngp-replay.cjs'), '--trace',
    join(build, 'generated/gate-ladder.txt'), file], { encoding: 'utf8' }).trim().split(/\r?\n/);
  const last = JSON.parse(trace.at(-1)), final = replay.capture.final;
  assert.equal(trace.length, replay.capture.ticks);
  assert.deepEqual([last.hero.x, last.hero.y, last.hero.grounded, last.encounter.armour,
    last.encounter.score, last.encounter.lives, last.encounter.enemies.length, last.spears.length],
    [final.x, final.y, final.grounded, final.armour, final.score, final.lives, final.enemies, final.spears]);
  assert.ok(final.climbing && final.y <= 108 * 256);
  assert.equal(await page.locator('#record-replay').isDisabled(), false);
}
