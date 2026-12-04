// Round-trip the user-visible download through the same revision's Wasm replay tool.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export async function checkReplayCapture(page, canvas) {
  const downloadButton = page.locator('#download-replay'), recordButton = page.locator('#record-replay');
  const build = resolve(process.env.NGP_WEB_REPLAY_BUILD ??
    fileURLToPath(new URL('../../build/wasm/', import.meta.url)));
  async function downloadRun(level, start, reason) {
    const [download] = await Promise.all([page.waitForEvent('download'), downloadButton.click()]);
    assert.equal(download.suggestedFilename(), level + '.playtest-replay.json');
    const file = await download.path();
    const replay = JSON.parse(await readFile(file, 'utf8'));
    assert.deepEqual(replay.start, start);
    assert.equal(replay.level, level);
    assert.equal(replay.capture.stop, reason);
    assert.ok(replay.capture.revision.length);
    assert.equal(replay.capture.ticks, replay.inputs.reduce((n, [, count]) => n + count, 0));
    const text = execFileSync(process.execPath, [join(build, 'ngp-replay.cjs'), '--trace',
      join(build, 'generated', level + '.txt'), file], { encoding: 'utf8' }).trim();
    const trace = text.split(/\r?\n/).map(line => JSON.parse(line));
    const last = trace.at(-1), final = replay.capture.final;
    assert.equal(trace.length, replay.capture.ticks);
    assert.deepEqual([last.hero.x, last.hero.y, last.hero.grounded, last.encounter.armour,
      last.encounter.score, last.encounter.lives, last.encounter.enemies.length, last.spears.length],
      [final.x, final.y, final.grounded, final.armour, final.score, final.lives, final.enemies, final.spears]);
    if (last.inventory) assert.deepEqual(final.inventory, {active: last.inventory.active, spare: last.inventory.spare});
    else assert.equal(final.inventory, undefined);
    assert.equal(await recordButton.isDisabled(), false);
    return {replay, trace, final};
  }

  assert.equal(await downloadButton.isDisabled(), true);
  await canvas.focus();
  await page.keyboard.press('5');
  await page.keyboard.press('t');
  await page.waitForFunction(() => Module._ngp_scene() === 5 && Module._ngp_hero_x() === 514 * 256);
  await recordButton.click();
  assert.equal(await recordButton.isDisabled(), true);
  await page.keyboard.down('ArrowUp');
  try {
    await page.waitForFunction(() => Module._ngp_climbing() && Module._ngp_hero_y() <= 108 * 256);
  } finally { await page.keyboard.up('ArrowUp'); }

  // A scene change freezes the completed prefix, so later gameplay cannot leak into it.
  await page.keyboard.press('1');
  await page.waitForFunction(() => Module._ngp_scene() === 1);
  const ladder = await downloadRun('gate-ladder', { tx: 32, ty: 9, lives: 3 }, 'run changed');
  assert.ok(ladder.replay.inputs.some(([mask]) => (mask & 4) !== 0));
  assert.ok(ladder.final.climbing && ladder.final.y <= 108 * 256);

  // The practice start is before the pickup. Equip knives, throw a fan, swap back to the spear.
  await canvas.focus();
  await page.keyboard.press('6');
  await page.keyboard.press('t');
  await page.waitForFunction(() => Module._ngp_scene() === 6 && Module._ngp_hero_x() === 514 * 256 &&
    Module._ngp_hero_y() === 48 * 256 && !Module._ngp_knives_equipped());
  await recordButton.click();
  await page.keyboard.down('ArrowRight');
  try { await page.waitForFunction(() => Module._ngp_knives_equipped()); }
  finally { await page.keyboard.up('ArrowRight'); }
  await page.keyboard.press('j');
  await page.waitForFunction(() => Module._ngp_last_throw_tick() > 0);
  await page.keyboard.press('k');
  await page.waitForFunction(() => !Module._ngp_knives_equipped());
  const knives = await downloadRun('gate-knives', { tx: 32, ty: 4, lives: 3 }, 'download');
  assert.deepEqual(knives.final.inventory, {active: 'spear', spare: 'knives'});
  assert.equal(knives.trace.filter(f => f.events.includes('pickup')).length, 1);
  assert.ok(knives.trace.some(f => f.events.includes('swap')));
  assert.ok(knives.trace.some(f => f.spears.filter(p => p.kind === 'knives').length === 3));
}
