// Use the level builder in an offline browser with real mouse and keyboard events on the stage.
// It draws ground, a block and a shelf, places a candle from the palette, erases, undoes, moves and resizes a part, tests from
// a spot with the right mouse button, checks that god mode really takes no damage and that the tools lock when it is off,
// and that the keyboard keeps driving the courier while the mouse edits. It also puts a badge out of reach and follows the
// level check (the warning, its Show button, the camera and the ring) and the Reach overlay switch. The page's small read-only view, `__builder.state()`,
// supplies the level and the courier for the assertions; every edit is made with the mouse.
// The minimap above the level check: a click near its right end moves the view there and Back to courier returns.
// Ungroup takes the pieces of a formation apart, and undo puts them back.
// Select an area: a box drawn on empty stage takes two shelves and a moth; Ctrl+C copies, Ctrl+V pastes twice where the pointer was,
// two undos take both pastes back, and the keys do nothing while the focus is in a form field.
// A second run in a fresh browser profile checks what is kept: draw a ground piece and reload (it is still there); Export, Reset level
// (asked once, in the bar) and Import the downloaded file (the piece is back); Save as, Rename and Delete in My levels; and that a
// hostile file or one over 2 MB is refused with a sentence and changes nothing.
// The run trail and the fall marks (frames driven by hand): dots while walking, a fresh trail after Test from here, a cross where he fell in god mode, Clear marks, the Trail switch, and nothing of it in the export or in storage.
// Then the practice yard: choose it, look along it, edit it and Reset level; Enhance level dresses it (one undo step, counts in the note, a second press adds nothing). Then the monster yard: choose it, wake its monsters, ring its bell.
//   --screenshot <png>       save the builder (toolbar, stage, palette and level check) after the last edit of the crossing
//   --yard-screenshot <png>  save the builder with the practice yard chosen
//   --formation-screenshot <png>  save the builder with Bat ceiling placed and two monsters shift-selected
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createRequire } = require('node:module');
const { pathToFileURL } = require('node:url');
const { parseArgs } = require('node:util');
const { followDev } = require('./vesper-dev-helper.cjs');
const { chromium } = createRequire(path.resolve(__dirname, '../../../prototypes/first-level/package.json'))('playwright');
const { values } = parseArgs({ options: { file: { type: 'string' }, screenshot: { type: 'string' }, 'yard-screenshot': { type: 'string' }, 'formation-screenshot': { type: 'string' } } });

async function check(browser, file) {
  const target = pathToFileURL(path.resolve(file)).href;
  const context = await browser.newContext({ offline: true, reducedMotion: 'no-preference', viewport: { width: 1280, height: 1100 } });
  const errors = [], external = [];
  context.on('request', r => { if (/^(https?|wss?):/i.test(r.url())) external.push(r.url()); });
  try {
    const page = followDev(await context.newPage());
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.setDefaultTimeout(7000);
    const stage = page.locator('#stage');
    const state = () => page.evaluate(() => __builder.state());
    const guard = async () => (await state()).monsters.find(m => m.id === 'candle-1');
    const part = (s, id) => [...s.level.platforms, ...s.level.shelves].find(p => p.id === id);
    const press = name => page.locator('#' + name).click();
    // Where a world point is on screen: the canvas shows 1280 design pixels from the camera, whatever its CSS size.
    const screen = async (x, y, s) => {
      const box = await stage.boundingBox(), { camera } = s || await state();
      return { x: box.x + (x - camera) / 1280 * box.width, y: box.y + y / 560 * box.height };
    };
    const drag = async (from, to) => {
      const s = await state(), a = await screen(from[0], from[1], s), b = await screen(to[0], to[1], s);
      await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 6 }); await page.mouse.up();
    };
    const click = async (x, y, button = 'left') => { const p = await screen(x, y); await page.mouse.click(p.x, p.y, { button }); };
    const atRest = () => page.waitForFunction(() => document.getElementById('stage').dataset.grounded === 'true');
    const frames = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    // Back on the west bank at x, wherever the courier ran to: the first click lands inside the view, the second at x.
    const home = async (x = 240) => { await click((await state()).camera + 20, 300, 'right'); await frames(); await click(x, 300, 'right'); await frames(); await atRest(); };
    const onStage = () => stage.evaluate(s => document.activeElement === s);

    await page.goto(target + '#builder');
    await atRest();
    // The tile comes first and the builder is shown; the plain game stays as it was.
    assert.equal(await page.locator('.studies .choice').first().innerText(), 'Level builder', 'the tile comes first in the scene row');
    assert.equal(await page.locator('#mode-builder').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('#builder-bar').isVisible(), true);
    assert.equal(await page.locator('#god-mode').getAttribute('aria-pressed'), 'true', 'god mode starts on');
    assert.equal(await page.locator('#level-yard').isDisabled(), false, 'the practice yard can be chosen');
    assert.equal(await onStage(), true, 'the stage has the keyboard');
    const start = await state();
    assert.equal(start.level.id, 'crossing');
    assert.equal(start.level.platforms.length, 8);

    // Ground: a horizontal line over the gap between the west bank and the raised span.
    await press('tool-ground');
    await drag([530, 400], [610, 400]);
    let s = await state();
    assert.deepEqual(part(s, 'ground-1'), { id: 'ground-1', kind: 'ground', layer: 'path', x1: 530, x2: 610, y: 400 }, 'the mouse maps to the world through the camera');
    assert.equal(s.undoDepth, 1);
    // Block: a rectangle floating over the raised span.
    await press('tool-block');
    await drag([650, 300], [720, 340]);
    s = await state();
    assert.deepEqual(part(s, 'block-1'), { id: 'block-1', kind: 'block', layer: 'path', x1: 650, x2: 720, y: 300, bottom: 340 });
    // Palette: a candle, put on the stone under the click.
    await press('palette-candle');
    assert.equal(await page.locator('#palette-candle').getAttribute('aria-pressed'), 'true');
    await click(300, 380);
    s = await state();
    const candle = s.level.entities.find(e => e.id === 'candle-1');
    assert.deepEqual([candle.x, candle.y, candle.type], [300, 409, 'candle'], 'a standing item snaps onto the path surface under the click');
    assert.deepEqual(s.selection, ['candle-1']);
    // Eraser: one stroke along the underside of the block takes it away, and the stroke is one undo step.
    const beforeErase = s.level, depth = s.undoDepth;
    await press('tool-eraser');
    await drag([640, 350], [730, 350]);
    s = await state();
    assert.equal(part(s, 'block-1'), undefined, 'a stroke along the underside took the whole block, piece by piece');
    assert.equal(s.undoDepth, depth + 1, 'one stroke is one undo step');
    // Undo, from the button and with Ctrl+Z.
    await press('undo-edit');
    s = await state();
    assert.deepEqual(s.level, beforeErase, 'undo gives the level back exactly');
    assert.equal(await onStage(), true, 'a button press leaves the keyboard on the stage');
    await page.keyboard.press('Control+z');
    s = await state();
    assert.equal(s.level.entities.some(e => e.id === 'candle-1'), false, 'Ctrl+Z took the candle back');
    assert.ok(part(s, 'block-1'), 'and left the block');

    // Right-click: test from here. The courier stands on the surface below the click.
    await click(760, 300, 'right');
    await frames(); await atRest();
    s = await state();
    assert.ok(Math.abs(s.player.x - 760) < 3 && s.player.y === 379, 'the courier moved to the raised span, under the click');
    assert.equal(await onStage(), true);

    // The keyboard keeps playing while the mouse edits: hold the right arrow, draw a shelf, and the courier still runs.
    // He starts on the west bank and the ground line stands in his way, so a slow machine cannot run him off an edge.
    await home(60);
    const x0 = (await state()).player.x;
    await press('tool-shelf');
    await page.keyboard.down('ArrowRight');
    await page.waitForFunction(x => Number(document.getElementById('stage').dataset.playerX) > x + 20, x0);
    const shelfFrom = await state(), a = await screen(shelfFrom.camera + 300, 250, shelfFrom);
    await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(a.x + 80, a.y, { steps: 6 }); await page.mouse.up();
    await page.waitForFunction(x => Number(document.getElementById('stage').dataset.playerX) > x + 50, x0);
    await page.keyboard.up('ArrowRight');
    s = await state();
    assert.ok(s.player.x > x0 + 50, 'the courier ran while the mouse drew');
    assert.equal(s.level.shelves.length, start.level.shelves.length + 1, 'and the shelf was drawn');
    assert.equal(await onStage(), true, 'mouse editing never took the keyboard from the stage');

    // God mode takes no damage: a candle walks into a standing courier and nothing happens.
    await home();
    await press('palette-candle');
    await click(300, 380);
    await click(420, 300, 'right');
    await page.waitForFunction(() => { const { monsters, player } = __builder.state(); return Math.abs(monsters.find(m => m.id === 'candle-1').x - player.x) < 20; });
    await page.waitForTimeout(250);
    assert.equal((await state()).retries, 0, 'god mode: touching the candle does no harm');
    // God mode off: the tools lock, the edit does not happen, and the candle now catches the courier.
    await press('tool-block');
    await press('god-mode');
    s = await state();
    assert.equal(s.god, false);
    assert.equal(await page.locator('#god-mode').getAttribute('aria-pressed'), 'false');
    for (const name of ['tool-select', 'tool-ground', 'tool-shelf', 'tool-block', 'tool-eraser', 'layer-back', 'palette-candle', 'undo-edit']) {
      assert.equal(await page.locator('#' + name).isDisabled(), true, name + ' is locked');
    }
    const locked = s.level;
    await drag([100, 200], [200, 260]);
    await click(300, 300);
    await page.keyboard.press('Control+z');
    assert.deepEqual((await state()).level, locked, 'with god mode off the mouse and Ctrl+Z change nothing');
    await click((await guard()).x, 300, 'right');
    await page.waitForFunction(() => __builder.state().retries >= 1);
    // God mode on again: the tools are back and the candle placement can be taken back.
    await press('god-mode');
    assert.equal(await page.locator('#tool-ground').isDisabled(), false);
    await press('undo-edit');
    assert.equal((await state()).level.entities.some(e => e.id === 'candle-1'), false);

    // Select: pick the ground line, resize its right edge, move it, delete it, and undo the delete.
    await home();
    await press('tool-select');
    await click(570, 450);
    assert.deepEqual((await state()).selection, ['ground-1']);
    {
      const d = (await state()).undoDepth;
      await drag([610, 450], [650, 450]);
      s = await state();
      assert.equal(part(s, 'ground-1').x2, 650, 'the right edge resizes the width');
      assert.equal(s.undoDepth, d + 1, 'one drag is one undo step');
      await drag([560, 470], [560, 450]);
      s = await state();
      assert.deepEqual([part(s, 'ground-1').x1, part(s, 'ground-1').x2, part(s, 'ground-1').y], [530, 650, 380], 'dragging the body moves the part');
      assert.equal(s.undoDepth, d + 2);
    }
    await page.keyboard.press('Delete');
    assert.equal(part(await state(), 'ground-1'), undefined, 'Delete removes the selection');
    await page.keyboard.press('Control+z');
    assert.ok(part(await state(), 'ground-1'), 'and undo brings it back');
    // The niche belongs to the crossing: selectable, never deletable.
    await click(905, 260);
    assert.deepEqual((await state()).selection, ['niche']);
    await page.keyboard.press('Delete');
    s = await state();
    assert.ok(s.level.niche && /cannot be deleted/.test(s.note), 'a set piece stays and says why');

    // Ungroup: the Candle watch is two candles of one group. Ungroup is locked until a grouped piece is selected, takes the
    // group id away from both with one undo step, and undo brings it back.
    assert.equal(await page.locator('#ungroup-item').isDisabled(), true, 'Ungroup is locked while a set piece without a group is selected');
    const beforeGroup = (await state()).level, groupDepth = (await state()).undoDepth;
    await press('palette-candle-watch');
    await click(300, 380);
    s = await state();
    const members = s.level.entities.filter(e => e.group);
    assert.equal(members.length, 2, 'the formation placed two candles in one group');
    assert.deepEqual(s.selection, [members[0].id]);
    assert.equal(await page.locator('#ungroup-item').isDisabled(), false, 'Ungroup is on for a grouped piece');
    assert.equal(await page.getByRole('button', { name: 'Ungroup', exact: true }).count(), 1, 'the button is named Ungroup');
    await press('ungroup-item');
    s = await state();
    assert.equal(s.level.entities.some(e => e.group), false, 'the group id is gone from both candles');
    assert.equal(s.undoDepth, groupDepth + 2, 'one undo step for the ungroup');
    assert.equal(await page.locator('#ungroup-item').isDisabled(), true, 'nothing left to ungroup');
    assert.equal(await onStage(), true, 'a button press leaves the keyboard on the stage');
    await press('undo-edit');
    s = await state();
    assert.deepEqual(s.level.entities.filter(e => e.group).map(e => e.group), [members[0].group, members[1].group], 'undo brings the group back');
    await press('undo-edit');
    assert.deepEqual((await state()).level, beforeGroup, 'and one more takes the formation away');

    // Layers: a back ground and a front block, then the tint legend and the selection handles in the picture.
    await click(40, 100); // an empty spot: nothing selected, so the Layer buttons only choose the layer of new parts
    assert.deepEqual((await state()).selection, []);
    await press('layer-back'); await press('tool-ground');
    await drag([260, 250], [480, 250]);
    await press('layer-front'); await press('tool-block');
    await drag([380, 330], [470, 409]);
    await press('tint-layers');
    await press('palette-badge'); await click(150, 380);
    await press('tool-select'); await click(420, 370);
    s = await state();
    assert.deepEqual(s.level.platforms.slice(-2).map(p => p.layer), ['back', 'front']);
    assert.equal(s.tint, true);
    assert.deepEqual(s.selection, [s.level.platforms.at(-1).id], 'the front block is selected');
    assert.equal(await page.locator('#layer-front').getAttribute('aria-pressed'), 'true');
    await page.mouse.move(5, 5);
    await page.waitForFunction(() => document.getElementById('check-summary').textContent !== '');
    if (!(await state()).warnings.length) {
      assert.equal(await page.locator('#check-summary').innerText(), 'No problems found by these checks.', 'the all-clear says what it covers');
    }
    if (values.screenshot) {
      const bar = await page.locator('#builder-bar').boundingBox(), palette = await page.locator('#level-check').boundingBox();
      await fs.mkdir(path.dirname(path.resolve(values.screenshot)), { recursive: true });
      await page.screenshot({ path: values.screenshot, fullPage: true,
        clip: { x: 0, y: bar.y - 12, width: 1280, height: palette.y + palette.height - bar.y + 24 } });
    }

    // Select an area: draw two shelves and a moth, box-select them, copy, paste twice at the pointer, undo twice.
    {
      await click(40, 100); // nothing selected, so the Layer button only chooses the layer of new parts
      const base = (await state()).level, depth = (await state()).undoDepth;
      await press('layer-path'); await press('tool-shelf');
      await drag([700, 120], [760, 120]); await drag([790, 150], [850, 150]);
      await press('palette-moth');
      await page.evaluate(() => scrollTo(0, 0)); // the palette button is far down the page, and the stage went out of view
      await click(890, 140);
      await press('tool-select');
      const placed = await state();
      assert.equal(placed.undoDepth, depth + 3);
      await drag([680, 90], [940, 200]);
      s = await state();
      assert.equal(s.selection.length, 3, 'the box took both shelves and the moth');
      assert.equal(s.selection.filter(id => /^shelf-/.test(id)).length, 2);
      assert.ok(s.selection.some(id => /^moth-/.test(id)));
      assert.equal(s.undoDepth, depth + 3, 'selecting is no edit');
      assert.equal(await page.locator('#paste-item').isDisabled(), true, 'nothing is copied yet');
      await page.keyboard.press('Control+c');
      s = await state();
      assert.equal(s.clip, 3);
      assert.equal(await page.locator('#paste-item').isDisabled(), false);
      const pasteAt = async x => { const at = await screen(x, 100); await page.mouse.move(at.x, at.y); await page.keyboard.press('Control+v'); return state(); };
      s = await pasteAt(260);
      const first = s.selection;
      assert.equal(first.length, 3, 'the pasted items are the new selection');
      assert.ok(first.every(id => !placed.level.shelves.some(q => q.id === id) && !placed.level.entities.some(e => e.id === id)), 'new ids');
      assert.equal(Math.min(...first.filter(id => /^shelf-/.test(id)).map(id => part(s, id).x1)), 260, 'the corner of the selection went to the pointer');
      assert.equal(s.undoDepth, depth + 4, 'a paste is one undo step');
      s = await pasteAt(480);
      assert.notDeepEqual(s.selection, first);
      assert.equal(s.undoDepth, depth + 5);
      assert.equal(s.level.shelves.length, placed.level.shelves.length + 4);
      await page.keyboard.press('Control+z'); await page.keyboard.press('Control+z');
      s = await state();
      assert.deepEqual(s.level, placed.level, 'two undos take both pastes back');
      assert.equal(s.undoDepth, depth + 3);
      // A form field keeps Ctrl+V for itself.
      await page.locator('#level-name').click();
      await page.keyboard.press('Control+v');
      assert.equal((await state()).undoDepth, depth + 3, 'Ctrl+V in a form field pastes nothing into the level');
      await stage.focus();
      for (let i = 0; i < 3; i++) await press('undo-edit');
      s = await state();
      assert.deepEqual(s.level, base, 'the three placements are taken back');
      assert.equal(s.undoDepth, depth);
    }

    // At another CSS size the same mouse position still means the same world position.
    await click(40, 100);
    await page.setViewportSize({ width: 760, height: 1000 });
    await page.waitForFunction(() => document.getElementById('stage').getBoundingClientRect().width < 720);
    await press('layer-path'); await press('tool-ground');
    await drag([110, 480], [190, 480]);
    s = await state();
    assert.deepEqual(part(s, 'ground-3'), { id: 'ground-3', kind: 'ground', layer: 'path', x1: 110, x2: 190, y: 480 }, 'the mapping follows the CSS size');

    // Level check and reach: a badge on a shelf too high for any jump, even with a spear step.
    await press('layer-path'); await home();
    s = await state();
    assert.equal(s.reach, true, 'the reach overlay starts on');
    await page.waitForFunction(() => __builder.state().reachDrawn?.spans > 0);
    assert.match(await page.locator('#check-scope').innerText(), /do not see walls or ceilings/, 'the limits of the check are always on view');
    assert.equal(await page.locator('#check-scope').isVisible(), true);
    assert.equal(await page.locator('#reach-toggle').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.getByRole('button', { name: 'Reach', exact: true }).count(), 1, 'the switch is a button named Reach');
    assert.equal(await page.locator('#level-check').isVisible(), true, 'the level check list is under the stage');
    assert.ok(!(await state()).warnings.some(id => id.startsWith('unreachable:')), 'no badge is out of reach yet');
    await press('tool-shelf');
    await drag([900, 100], [1000, 100]);
    await press('palette-badge');
    await click(950, 90);
    const badge = (await state()).level.entities.at(-1);
    assert.deepEqual([badge.type, badge.x, badge.y], ['badge', 950, 100], 'the badge stands on the high shelf');
    const entry = page.locator('#check-list li', { hasText: 'out of reach' });
    await entry.waitFor();
    assert.equal(await entry.locator('.sr').innerText(), 'Warning:', 'the severity is in words, not only in colour');
    assert.match(await page.locator('#check-summary').innerText(), /1 warning/);
    const show = entry.getByRole('button', { name: /^Show where: .*out of reach/ });
    await show.click();
    await page.waitForFunction(() => { const b = __builder.state(); return b.look && b.mark && b.camera > 250; });
    s = await state();
    assert.equal(s.look.x, 950, 'the camera override is on the badge');
    assert.deepEqual([s.mark.id, s.mark.x, s.mark.y], [`unreachable:${badge.id}`, 950, 100], 'and the spot is marked');
    assert.ok(s.camera > 250 && s.camera < 400, 'the view moved from the courier to the badge: ' + s.camera);
    assert.equal(await page.locator('#look-back').isVisible(), true);
    assert.equal(await onStage(), true, 'Show leaves the keyboard on the stage');
    await page.waitForFunction(() => __builder.state().mark === null, null, { timeout: 4000 });
    assert.notEqual((await state()).look, null, 'the ring is gone after about two seconds, the view stays');
    await page.locator('#look-back').click();
    await page.waitForFunction(() => __builder.state().look === null && __builder.state().camera < 100);
    await show.click();
    await page.waitForFunction(() => __builder.state().look !== null);
    await page.keyboard.down('ArrowRight');
    await page.waitForFunction(() => __builder.state().look === null);
    await page.keyboard.up('ArrowRight');
    // Minimap: a click near its right end moves the view there and it stays; Back to courier returns; a movement key returns too.
    const strip = page.locator('#minimap');
    assert.equal(await strip.isVisible(), true, 'the minimap is above the level check');
    const stripAt = async share => { const b = await strip.boundingBox(); await page.mouse.click(b.x + b.width * share, b.y + b.height / 2); };
    await stripAt(0.95);
    assert.equal(await onStage(), true, 'a click on the minimap leaves the keyboard on the stage');
    await page.waitForFunction(() => { const b = __builder.state(); return b.look && b.look.x > b.level.width * 0.9 && b.camera > b.level.width * 0.6; });
    s = await state();
    assert.equal(s.camera, s.level.width - 1280, 'the view is clamped to the end of the level');
    await frames(); await frames();
    assert.notEqual((await state()).look, null, 'the minimap view stays');
    await page.locator('#look-back').click();
    await page.waitForFunction(() => __builder.state().look === null && __builder.state().camera < 800);
    await stripAt(0.5);
    await page.waitForFunction(() => { const b = __builder.state(); return b.look && Math.abs(b.look.x - b.level.width / 2) < 120; });
    await page.keyboard.down('ArrowRight');
    await page.waitForFunction(() => __builder.state().look === null);
    await page.keyboard.up('ArrowRight');
    await page.screenshot({ path: path.join(process.env.TEMP || os.tmpdir(), 'minimap-check.png'), clip: await page.locator('#level-check').boundingBox() });
    // Reach switch: the overlay is drawn from the courier's feet while he stands, and the switch turns it off and on.
    await home();
    await page.waitForFunction(() => __builder.state().reachDrawn?.spans > 0 && __builder.state().reachDrawn.spear);
    await press('reach-toggle');
    assert.equal(await page.locator('#reach-toggle').getAttribute('aria-pressed'), 'false');
    await page.waitForFunction(() => __builder.state().reach === false && __builder.state().reachDrawn === null);
    await press('reach-toggle');
    await page.waitForFunction(() => __builder.state().reach === true && __builder.state().reachDrawn?.spans > 0);
    // Taking the badge away takes the warning away.
    await press('undo-edit'); await press('undo-edit');
    await page.waitForFunction(() => !__builder.state().warnings.some(id => id.startsWith('unreachable:')));
    await page.locator('#check-list li', { hasText: 'out of reach' }).waitFor({ state: 'detached' });
    if (!(await state()).warnings.length) {
      await page.waitForFunction(() => document.getElementById('check-summary').textContent === 'No problems found by these checks.');
    }

    // Reset level starts the chosen level again: the edits and the undo steps are gone, the courier is at the start.
    await press('level-reset'); await press('confirm-yes');
    await page.waitForFunction(() => __builder.state().level.platforms.length === 8 && __builder.state().undoDepth === 0);
    s = await state();
    assert.deepEqual([s.player.x, s.player.y, s.retries, s.god], [132, 409, 0, true]);
    assert.deepEqual(s.level, start.level, 'the crossing is as it was');
    assert.equal(await onStage(), true);
    await page.waitForFunction(() => document.getElementById('course-status').textContent === 'Knife · Reach the checkpoint lantern.');

    // Practice yard: choosing it swaps the level and restarts the run; its level check shows only the note about the spear step.
    await press('level-yard');
    await page.waitForFunction(() => __builder.state().level.id === 'practice-yard');
    await page.waitForFunction(() => document.getElementById('check-summary').textContent !== '');
    s = await state();
    const yard = s.level;
    assert.equal(await page.locator('#level-yard').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('#level-crossing').getAttribute('aria-pressed'), 'false');
    assert.deepEqual([s.player.x, s.player.y, s.retries, s.god, s.undoDepth], [132, 409, 0, true, 0], 'a fresh run at the yard\'s start');
    assert.notDeepEqual(yard, start.level, 'the level changed');
    assert.ok(!yard.roost && !yard.belfry && !yard.watch && !yard.niche, 'the yard has none of the crossing\'s set pieces');
    assert.deepEqual((await state()).warnings, ['spear:yard-badge'], 'no warning, only the note about the badge that needs a spear step');
    assert.equal(await page.locator('#check-summary').innerText(), '1 note.');
    assert.equal(await page.locator('#check-list li', { hasText: 'out of reach' }).count(), 0);
    await page.waitForFunction(() => document.getElementById('course-status').textContent === 'Knife · Reach the lantern.');
    if (values['yard-screenshot']) {
      const bar = await page.locator('#builder-bar').boundingBox(), palette = await page.locator('#level-check').boundingBox();
      await fs.mkdir(path.dirname(path.resolve(values['yard-screenshot'])), { recursive: true });
      await page.screenshot({ path: values['yard-screenshot'], fullPage: true,
        clip: { x: 0, y: bar.y - 12, width: 1280, height: palette.y + palette.height - bar.y + 24 } });
    }
    // Look along the yard with test-from-here, so the art draws every stretch of it, then edit it.
    for (let i = 0; i < 12 && (await state()).player.x < yard.width - 400; i++) {
      const at = await state();
      await click(Math.min(yard.width - 300, at.camera + 1000), 300, 'right');
      await frames(); await frames();
    }
    assert.ok((await state()).player.x > yard.width - 700, 'test from here reached the far end of the yard: ' + (await state()).player.x);
    // The bell of the yard ends the run in the yard's own words, not the crossing's.
    await click(yard.entities.find(e => e.id === 'yard-bell').x - 120, 300, 'right');
    await frames(); await atRest();
    await page.keyboard.down('ArrowRight');
    await page.waitForFunction(() => /complete/.test(document.getElementById('course-status').textContent));
    await page.keyboard.up('ArrowRight');
    assert.equal(await page.locator('#course-status').textContent(), 'Knife · Last bell rung. Run complete.');
    await press('tool-select');
    await click(yard.entities.find(e => e.id === 'yard-bell').x, 340);
    assert.deepEqual((await state()).selection, ['yard-bell'], 'the finish bell of the yard can be picked');
    await page.keyboard.press('Delete');
    s = await state();
    assert.equal(s.level.entities.some(e => e.id === 'yard-bell'), false, 'and deleted: the yard has no set piece to protect');
    await page.waitForFunction(() => __builder.state().warnings.some(id => id === 'no-bell'));
    assert.equal(s.undoDepth, 1);
    // Reset level brings the yard back as it was, not the crossing.
    await press('level-reset'); await press('confirm-yes');
    await page.waitForFunction(() => __builder.state().undoDepth === 0 && __builder.state().level.id === 'practice-yard');
    s = await state();
    assert.deepEqual(s.level, yard, 'Reset level restores the practice yard');
    assert.deepEqual([s.player.x, s.player.y, s.retries], [132, 409, 0]);
    await page.waitForFunction(() => __builder.state().warnings.join() === 'spear:yard-badge');
    // Enhance level on the yard: one press dresses it by the rules and says what it added, the note is the count, one Undo takes it all back,
    // a second press adds nothing and records nothing.
    await press('enhance-level');
    await page.waitForFunction(() => /^Added /.test(__builder.state().note));
    s = await state();
    assert.match(s.note, /^Added (\d+ [A-Za-z ]+)(, \d+ [A-Za-z ]+)*\.$/, 'the note is the count: ' + s.note);
    assert.equal(s.undoDepth, 1, 'the whole enhancement is one undo step');
    assert.ok(s.level.entities.length > yard.entities.length, 'things were added');
    for (const e of yard.entities) assert.deepEqual(s.level.entities.find(q => q.id === e.id), e, 'it only adds: ' + e.id + ' is as it was');
    const dressed = s.level;
    assert.ok(s.warnings.every(id => id.startsWith('spear:')), 'the level check has nothing new to say: ' + s.warnings);
    await press('enhance-level');
    await page.waitForFunction(() => /^Nothing to add/.test(__builder.state().note));
    s = await state();
    assert.equal(s.undoDepth, 1, 'a second press records nothing');
    assert.deepEqual(s.level, dressed, 'and adds nothing');
    await press('undo-edit');
    s = await state();
    assert.deepEqual([s.undoDepth, s.level], [0, yard], 'one undo removes everything it added');
    // The crossing is one click away, untouched.
    await press('level-crossing');
    await page.waitForFunction(() => __builder.state().level.id === 'crossing');
    assert.deepEqual((await state()).level, start.level, 'the crossing is as it was');
    assert.equal(await onStage(), true);

    // Monster yard, the third level: choosing it swaps the level and restarts the run, the level check finds nothing, every monster
    // wakes when the courier comes near it (god mode keeps him safe), the bell ends the run and Reset level brings the level back.
    {
      await press('level-monsters');
      await page.waitForFunction(() => __builder.state().level.id === 'monster-yard');
      await page.waitForFunction(() => document.getElementById('check-summary').textContent === 'No problems found by these checks.');
      s = await state();
      const mine = s.level;
      for (const [id, on] of [['level-monsters', 'true'], ['level-yard', 'false'], ['level-crossing', 'false']]) {
        assert.equal(await page.locator('#' + id).getAttribute('aria-pressed'), on, id);
      }
      assert.equal(await page.locator('#level-monsters').isDisabled(), false, 'the monster yard can be chosen');
      assert.deepEqual([s.player.x, s.player.y, s.retries, s.god, s.undoDepth], [132, 409, 0, true, 0], 'a fresh run at the yard\'s start');
      assert.ok(!mine.roost && !mine.belfry && !mine.watch && !mine.niche, 'no set pieces');
      assert.deepEqual(s.warnings, [], 'no warning and no note');
      assert.equal(await page.locator('#check-summary').innerText(), 'No problems found by these checks.');
      const wanted = mine.entities.filter(e => ['bellbat', 'thurible', 'moth'].includes(e.type)).map(e => e.id).sort();
      assert.equal(wanted.length, 10);
      assert.deepEqual(s.monsters.map(m => m.id).sort(), wanted, 'the ten monsters of the yard stand in it');
      await page.waitForFunction(() => document.getElementById('course-status').textContent === 'Knife · Reach the lantern.');
      // Stand the courier a little before a monster with test-from-here, wait a moment and see it move off its place.
      const move = async x => {
        for (let i = 0; i < 12 && Math.abs((await state()).player.x - x) > 30; i++) {
          const at = await state();
          await click(Math.min(x, at.camera + 1000), 300, 'right');
          await frames(); await frames();
        }
      };
      const home = id => mine.entities.find(e => e.id === id);
      const where = async id => (await state()).monsters.find(m => m.id === id);
      for (const [id, near] of [['yard-bat', 700], ['yard-moth', 2700], ['bat-ceiling-bat-1', 3800], ['moth-trio-moth-1', 4850]]) {
        await move(near);
        await page.waitForFunction(([monster, start]) => { const m = __builder.state().monsters.find(x => x.id === monster); return Math.hypot(m.x - start.x, m.y - start.y) > 8; },
          [id, { x: home(id).x, y: home(id).y }]);
        const m = await where(id);
        assert.ok(Math.hypot(m.x - home(id).x, m.y - home(id).y) > 8, id + ' left its place when the courier came near');
      }
      const censer = home('yard-thurible'), seen = new Set();
      await move(1500);
      for (let i = 0; i < 40; i++) { const m = await where('yard-thurible'); seen.add(Math.round(m.x - censer.x)); await frames(); }
      assert.ok(seen.size > 1 && [...seen].every(d => Math.abs(d) <= 6), 'the thurible sways a few pixels about its place, never following the courier');
      await move(mine.entities.find(e => e.id === 'yard-bell').x - 150);
      await page.keyboard.down('ArrowRight');
      await page.waitForFunction(() => /complete/.test(document.getElementById('course-status').textContent));
      await page.keyboard.up('ArrowRight');
      assert.equal(await page.locator('#course-status').textContent(), 'Knife · Last bell rung. Run complete.');
      await press('level-reset'); await press('confirm-yes');
      await page.waitForFunction(() => __builder.state().undoDepth === 0 && __builder.state().level.id === 'monster-yard' && __builder.state().player.x === 132);
      s = await state();
      assert.deepEqual(s.level, mine, 'Reset level starts the monster yard again');
      assert.deepEqual(s.monsters.map(m => m.id).sort(), wanted);
      assert.equal(await onStage(), true);
      await press('level-crossing');
      await page.waitForFunction(() => __builder.state().level.id === 'crossing');
      assert.deepEqual((await state()).level, start.level, 'the crossing is one click away');
    }

    // Bell tower, the fourth level: choosing it swaps the level (three stages high, the Bell Warden on its loft), restarts the run and the level check finds nothing.
    {
      await press('level-tower');
      await page.waitForFunction(() => __builder.state().level.id === 'bell-tower');
      await page.waitForFunction(() => document.getElementById('check-summary').textContent === 'No problems found by these checks.');
      s = await state();
      for (const [id, on] of [['level-tower', 'true'], ['level-monsters', 'false'], ['level-yard', 'false'], ['level-crossing', 'false']]) {
        assert.equal(await page.locator('#' + id).getAttribute('aria-pressed'), on, id);
      }
      assert.deepEqual([s.level.top, s.player.x, s.player.y, s.retries, s.undoDepth], [-1120, 132, 409, 0, 0], 'a fresh run at the foot of the tower');
      assert.deepEqual(s.warnings, [], 'no warning and no note');
      assert.equal(s.level.entities.filter(e => ['gargoyle', 'thurible'].includes(e.type)).length, 2);
      assert.deepEqual(s.monsters.map(m => m.id).sort(), ['bat-ceiling-bat-1', 'bat-ceiling-bat-2', 'bat-ceiling-bat-3', 'bat-ceiling-bat-4', 'tower-gargoyle', 'tower-thurible', 'tower-warden'], 'the seven monsters of the tower stand in it');
      assert.equal(await onStage(), true);
      await press('level-crossing');
      await page.waitForFunction(() => __builder.state().level.id === 'crossing');
      assert.deepEqual((await state()).level, start.level, 'the crossing is one click away');
    }

    // Formations: Bat ceiling under a drawn block, shift-select two bats, save them as "Pair", reload, place "Pair", remove it again.
    {
      await page.setViewportSize({ width: 1280, height: 900 });
      // Pressing a palette button scrolls the page to it, so bring the whole stage into view before every mouse action on it.
      const toStage = () => stage.evaluate(el => el.scrollIntoView({ block: 'center' }));
      const stageClick = async (x, y) => { await toStage(); await click(x, y); };
      const roof = async () => { await press('tool-block'); await toStage(); await drag([100, 250], [480, 300]); await press('tool-select'); };
      const group = (lvl, type) => lvl.entities.filter(e => e.type === type && e.group);
      await press('level-reset'); await press('confirm-yes');
      await page.waitForFunction(() => __builder.state().undoDepth === 0);
      assert.equal(await page.locator('#save-formation').isDisabled(), true, 'Save as formation is off with nothing selected');
      await roof();
      await press('palette-bat-ceiling');
      await stageClick(290, 340);
      s = await state();
      let bats = group(s.level, 'bellbat');
      assert.deepEqual(bats.map(b => [b.x, b.y]), [[185, 300], [255, 300], [325, 300], [395, 300]], 'four bats 70 px apart under the block');
      assert.deepEqual(bats.map(b => b.delayRight), [36, 24, 12, 0]);
      assert.equal(new Set(bats.map(b => b.group)).size, 1, 'one group');
      await press('tool-select');
      await stageClick(185, 310);
      assert.deepEqual((await state()).selection, [bats[0].id]);
      assert.equal(await page.locator('#save-formation').isDisabled(), true, 'one monster is not enough');
      await page.keyboard.down('Shift');
      await stageClick(255, 310);
      await page.keyboard.up('Shift');
      s = await state();
      assert.deepEqual(s.selection, [bats[0].id, bats[1].id], 'shift-click added the second bat');
      assert.equal(await page.locator('#save-formation').isDisabled(), false, 'two monsters can be saved');
      if (values['formation-screenshot']) {
        await page.mouse.move(5, 5);
        const bar = await page.locator('#builder-bar').boundingBox(), palette = await page.locator('#level-check').boundingBox();
        await fs.mkdir(path.dirname(path.resolve(values['formation-screenshot'])), { recursive: true });
        await page.screenshot({ path: values['formation-screenshot'], fullPage: true,
          clip: { x: 0, y: bar.y - 12, width: 1280, height: palette.y + palette.height - bar.y + 24 } });
      }
      const depth = s.undoDepth;
      await page.locator('#formation-name').fill('Pair');
      await press('save-formation');
      assert.equal((await state()).undoDepth, depth, 'saving a formation is no edit of the level');
      assert.equal(await page.locator('#palette-saved-1').count(), 1, 'the saved formation is in the palette');
      assert.match(await page.locator('#palette-saved-1').innerText(), /Pair/);
      assert.equal(await page.locator('#remove-saved-1').count(), 1, 'with a Remove button');
      assert.equal(await page.locator('#formation-name').inputValue(), '', 'the name field is empty again');
      assert.equal(await onStage(), true, 'the keyboard is back on the stage');
      const kept = JSON.parse(await page.evaluate(() => localStorage.getItem('vesper-builder-formations')));
      assert.deepEqual(Object.values(kept).map(f => [f.label, f.members.map(m => [m.card, m.dx, m.dy])]), [['Pair', [['bellbat', -35, 0], ['bellbat', 35, 0]]]]);
      // Reload: the page starts again, and the formation is still there.
      await page.reload();
      await atRest();
      assert.equal(await page.locator('#palette-saved-1').count(), 1, 'the saved formation survived the reload');
      assert.equal(await page.locator('#save-formation').isDisabled(), true);
      assert.equal(await page.locator('#formation-note').innerText(), '', 'no storage note when storage works');
      assert.equal(await page.locator('#storage-note').innerText(), '', 'nor the line about nothing being saved');
      assert.equal(group((await state()).level, 'bellbat').length, 4, 'the page reopens the monster yard with the edits it was left with');
      await press('level-reset'); await press('confirm-yes');
      await page.waitForFunction(() => __builder.state().undoDepth === 0 && !__builder.state().level.entities.some(e => e.group));
      await roof();
      await page.locator('#palette-saved-1').click();
      assert.equal(await page.locator('#palette-saved-1').getAttribute('aria-pressed'), 'true');
      await stageClick(290, 340);
      s = await state();
      bats = group(s.level, 'bellbat');
      assert.deepEqual(bats.map(b => [b.x, b.y, b.face]), [[255, 300, 1], [325, 300, 1]], 'Pair is placed, one bat under the block on each side of the click');
      assert.equal(new Set(bats.map(b => b.group)).size, 1);
      // Remove it from the palette: the button goes, the key no longer holds it, the level keeps what was placed.
      const level = s.level;
      await press('remove-saved-1');
      assert.equal(await page.locator('#palette-saved-1').count(), 0, 'the item is gone from the palette');
      assert.equal(await page.locator('#remove-saved-1').count(), 0);
      assert.deepEqual(JSON.parse(await page.evaluate(() => localStorage.getItem('vesper-builder-formations'))), {});
      assert.deepEqual((await state()).level, level, 'the level is as it was');
      await press('palette-bat-ceiling');
      assert.equal(await page.locator('#palette-bat-ceiling').getAttribute('aria-pressed'), 'true', 'the built-in formation stays');
      assert.equal(await page.locator('#remove-bat-ceiling').count(), 0, 'a built-in formation has no Remove button');
    }

    assert.deepEqual(errors, [], 'no uncaught page errors');
    assert.deepEqual(external, [], 'all resources are available offline');
    console.log('Verified the level builder: draw, place, erase, undo, select, move, resize, delete, layers, test from here, god mode, the keyboard, the level check, the reach overlay, the practice yard, the monster yard, formations: Bat ceiling, shift-select, Save as formation across a reload, and selecting an area with copy, paste and undo.');
  } finally { await context.close(); }
}

// Stamps: each built-in one is placed on the west bank and undone, one is saved from a selection, survives a reload and is placed again.
async function stamps(browser, file) {
  const target = pathToFileURL(path.resolve(file)).href;
  const context = await browser.newContext({ offline: true, reducedMotion: 'no-preference', viewport: { width: 1280, height: 1100 } });
  const errors = [], external = [];
  context.on('request', r => { if (/^(https?|wss?):/i.test(r.url())) external.push(r.url()); });
  try {
    const page = followDev(await context.newPage());
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.setDefaultTimeout(7000);
    const stage = page.locator('#stage');
    const state = () => page.evaluate(() => __builder.state());
    const press = name => page.locator('#' + name).click();
    const atRest = () => page.waitForFunction(() => document.getElementById('stage').dataset.grounded === 'true');
    const click = async (x, y) => {
      await page.evaluate(() => window.scrollTo(0, 0));   // a click far down the palette scrolls the stage away
      const box = await stage.boundingBox(), { camera } = await state();
      await page.mouse.click(box.x + (x - camera) / 1280 * box.width, box.y + y / 560 * box.height);
    };
    const parts = s => [...s.level.platforms, ...s.level.shelves];
    const added = (s, before) => parts(s).filter(q => !parts(before).some(o => o.id === q.id));

    await page.goto(target + '#builder');
    await atRest();
    assert.deepEqual(await page.locator('#builder-palette .palette-group').last().locator('.palette-item .name').allInnerTexts(), ['Stair', 'Shelf ladder', 'Drop gap'], 'the Stamps group lists the built-in stamps');
    assert.equal(await page.locator('#save-stamp').isDisabled(), true, 'Save as stamp is off with nothing selected');
    const clean = await state();
    // Place each built-in stamp on the west bank (409): its base line lands on the bank. One undo takes it back.
    const expected = { stair: { count: 3, tops: [349, 289, 229] }, 'shelf-ladder': { count: 3, tops: [339, 269, 199] }, 'drop-gap': { count: 4, tops: [409, 409, 489, 409] } };
    for (const [name, want] of Object.entries(expected)) {
      await press('palette-' + name);
      assert.equal(await page.locator('#palette-' + name).getAttribute('aria-pressed'), 'true');
      await click(name === 'drop-gap' ? 100 : 150, 380);
      const s = await state(), made = added(s, clean);
      assert.equal(made.length, want.count, name + ' placed its parts');
      assert.deepEqual(made.map(q => q.y), want.tops, name + ' stands on the bank');
      assert.equal(s.undoDepth, 1, name + ' is one undo step');
      assert.equal(s.selection.length, want.count, 'the placed parts are selected');
      await press('undo-edit');
      assert.deepEqual((await state()).level, clean.level, name + ' undone: the level is as it was');
    }
    // Save a stamp: place the stair again, it is selected; name it, save, and it is in the palette without an edit.
    await press('palette-stair');
    await click(150, 380);
    assert.equal(await page.locator('#save-stamp').isDisabled(), false);
    const depth = (await state()).undoDepth;
    await page.locator('#stamp-name').fill('My stair');
    await press('save-stamp');
    assert.equal((await state()).undoDepth, depth, 'saving a stamp is no edit of the level');
    assert.equal(await page.locator('#palette-stamp-1').count(), 1, 'the saved stamp is in the palette');
    assert.match(await page.locator('#palette-stamp-1').innerText(), /My stair/);
    assert.equal(await page.locator('#stamp-name').inputValue(), '', 'the name field is empty again');
    assert.equal(await page.locator('#remove-stair').count(), 0, 'a built-in stamp has no Remove button');
    const kept = JSON.parse(await page.evaluate(() => localStorage.getItem('vesper-builder-stamps')));
    assert.deepEqual(Object.values(kept).map(t => t.label), ['My stair']);
    // Reload: the page starts again, the stamp is still there and can be placed at another spot.
    await page.reload();
    await atRest();
    assert.equal(await page.locator('#palette-stamp-1').count(), 1, 'the saved stamp survived the reload');
    await press('level-reset'); await press('confirm-yes');
    await page.waitForFunction(() => __builder.state().undoDepth === 0 && __builder.state().level.platforms.length === 8);
    const fresh = await state();
    await press('palette-stamp-1');
    await click(300, 380);
    const s = await state();
    assert.equal(added(s, fresh).length, 3, 'the saved stamp places its three steps');
    assert.deepEqual(added(s, fresh).map(q => q.x1), [300, 380, 460], 'at the click');
    // Remove it again.
    await press('remove-stamp-1');
    assert.equal(await page.locator('#palette-stamp-1').count(), 0);
    assert.deepEqual(JSON.parse(await page.evaluate(() => localStorage.getItem('vesper-builder-stamps'))), {});
    assert.deepEqual(errors, [], 'no uncaught page errors');
    assert.deepEqual(external, [], 'all resources are available offline');
    console.log('Verified stamps: each built-in stamp placed on the bank and undone, Save as stamp, a reload, placing the saved stamp, and Remove.');
  } finally { await context.close(); }
}

// What is kept in the browser and what travels in a file. Runs in a fresh profile, so storage starts empty.
async function persistence(browser, file) {
  const target = pathToFileURL(path.resolve(file)).href;
  const context = await browser.newContext({ offline: true, acceptDownloads: true, reducedMotion: 'no-preference', viewport: { width: 1280, height: 1100 } });
  const errors = [], external = [], dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vesper-builder-'));
  context.on('request', r => { if (/^(https?|wss?):/i.test(r.url())) external.push(r.url()); });
  try {
    const page = followDev(await context.newPage());
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.setDefaultTimeout(7000);
    const stage = page.locator('#stage');
    const state = () => page.evaluate(() => __builder.state());
    const press = name => page.locator('#' + name).click();
    const note = () => page.locator('#builder-note').innerText();
    const atRest = () => page.waitForFunction(() => document.getElementById('stage').dataset.grounded === 'true');
    const drag = async (from, to) => {
      const s = await state(), box = await stage.boundingBox();
      const at = ([x, y]) => ({ x: box.x + (x - s.camera) / 1280 * box.width, y: box.y + y / 560 * box.height });
      const a = at(from), b = at(to);
      await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 6 }); await page.mouse.up();
    };
    const grounds = s => s.level.platforms.filter(q => q.id === 'ground-1');
    const refused = async (name, text, pattern) => {
      const before = await state(), file = path.join(dir, name);
      await fs.writeFile(file, text);
      await page.setInputFiles('#import-file', file);
      await page.waitForFunction(re => new RegExp(re).test(document.getElementById('builder-note').textContent), pattern);
      const after = await state();
      assert.equal(after.levelKey, before.levelKey, name + ': the open level is the same');
      assert.deepEqual(after.level, before.level, name + ': the level is untouched');
    };

    await page.goto(target + '#builder');
    await atRest();
    assert.equal(await page.locator('#storage-note').innerText(), '', 'storage works here, so no line about it');
    assert.deepEqual((await page.locator('#level-choice button').allInnerTexts()), ['The crossing', 'Practice yard', 'Monster yard', 'Bell tower', 'Crypt walk', 'Beetle road'], 'the level choice is built from the built-in levels');
    assert.equal(await page.locator('#own-row').isVisible(), false, 'no My levels yet');

    // Autosave: draw a ground piece and reload at once; the piece is still there and the undo history is empty.
    await press('tool-ground');
    await drag([530, 400], [610, 400]);
    assert.equal(grounds(await state()).length, 1);
    await page.reload();
    await atRest();
    let s = await state();
    assert.equal(s.levelKey, 'crossing');
    assert.deepEqual(grounds(s), [{ id: 'ground-1', kind: 'ground', layer: 'path', x1: 530, x2: 610, y: 400 }], 'the piece is there after the reload');
    assert.equal(s.undoDepth, 0, 'an opened level starts with an empty undo history');
    const kept = s.level;

    // Export: a download named after the level, in the file format.
    const [download] = await Promise.all([page.waitForEvent('download'), press('export-level')]);
    assert.equal(download.suggestedFilename(), 'the-crossing.vesper.json');
    const exported = path.join(dir, 'exported.vesper.json');
    await download.saveAs(exported);
    const text = await fs.readFile(exported, 'utf8');
    const data = JSON.parse(text);
    assert.deepEqual([data.format, data.version, data.name], ['vesper-level', 1, 'The crossing']);
    assert.deepEqual(data.level.platforms.at(-1).id, 'ground-1');

    // Reset level asks once in the bar: Keep keeps, Reset throws the edits away.
    await press('level-reset');
    assert.equal(await page.locator('#confirm-text').innerText(), 'Reset and lose your edits?');
    await press('confirm-no');
    assert.equal(await page.locator('#confirm-row').isVisible(), false);
    assert.equal(grounds(await state()).length, 1, 'Keep changed nothing');
    await press('level-reset');
    await press('confirm-yes');
    await page.waitForFunction(() => __builder.state().level.platforms.length === 8);
    assert.equal(grounds(await state()).length, 0, 'Reset gave the built-in level back');
    await page.reload();
    await atRest();
    assert.equal(grounds(await state()).length, 0, 'and the reload does not bring the edits back');

    // Import the downloaded file: it is added to My levels and opened, with the piece.
    await page.setInputFiles('#import-file', exported);
    await page.waitForFunction(() => __builder.state().levelKey === 'own:l1');
    s = await state();
    assert.deepEqual(s.level, kept, 'the imported level is the level that was exported');
    assert.equal(s.undoDepth, 0);
    assert.match(await note(), /Opened "The crossing"/);
    assert.equal(await page.locator('#own-open-l1').innerText(), 'The crossing');
    assert.equal(await page.locator('#own-open-l1').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('#level-reset').isVisible(), false, 'an own level has no Reset');
    // Edits of an own level are kept in its entry.
    await press('tool-ground');
    await drag([700, 400], [780, 400]);
    await page.reload();
    await atRest();
    s = await state();
    assert.equal(s.levelKey, 'own:l1', 'the level opened last is opened on entering');
    assert.deepEqual(s.level.platforms.slice(-2).map(q => q.id), ['ground-1', 'ground-2'], 'with the edit made in it');
    assert.equal(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('vesper-builder-autosave') || '{}')).join()), '', 'the built-in autosave holds no copy of it');

    // Save as, Rename, Delete.
    await page.locator('#level-name').fill('Second try');
    await press('save-as');
    assert.equal((await state()).levelKey, 'own:l2');
    assert.equal(await page.locator('#own-open-l2').innerText(), 'Second try');
    await press('own-rename-l2');
    await page.locator('#own-rename-field').fill('Third try');
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('#own-open-l2').innerText(), 'Third try');
    await press('level-crossing');
    await page.waitForFunction(() => __builder.state().levelKey === 'crossing');
    await press('own-open-l1');
    await page.waitForFunction(() => __builder.state().levelKey === 'own:l1');
    await press('own-delete-l2');
    assert.equal(await page.locator('#confirm-text').innerText(), 'Delete "Third try" for good?');
    await press('confirm-no');
    assert.equal(await page.locator('#own-open-l2').count(), 1, 'Keep keeps it');
    await press('own-delete-l2');
    await press('confirm-yes');
    assert.equal(await page.locator('#own-open-l2').count(), 0, 'Delete removed it');
    assert.equal((await state()).levelKey, 'own:l1', 'the open level stays open');
    await press('own-delete-l1');
    await press('confirm-yes');
    await page.waitForFunction(() => __builder.state().levelKey === 'crossing');
    assert.equal(await page.locator('#own-row').isVisible(), false, 'with nothing left the row goes');

    // A hostile or too large file is refused with a sentence and changes nothing.
    await refused('proto.json', '{"format":"vesper-level","version":1,"name":"x","level":{"__proto__":{"polluted":true}}}', '__proto__');
    await refused('newer.json', JSON.stringify({ ...data, version: 2 }), 'newer version');
    await refused('damaged.json', '{"format":"vesper-level","ver', 'damaged|not a level');
    await refused('large.json', ' '.repeat(3 * 1024 * 1024), '2 MB');
    await refused('nan.json', text.replace(/"width": \d+/, '"width": "wide"'), 'width');
    assert.equal(await page.evaluate(() => ({}).polluted), undefined);
    assert.equal(await page.locator('#own-row').isVisible(), false, 'nothing was added');

    assert.deepEqual(errors, [], 'no uncaught page errors');
    assert.deepEqual(external, [], 'all resources are available offline');
    console.log('Verified what is kept: autosave across a reload, Reset level, Export, Import, Save as, Rename, Delete, and refused files.');
  } finally { await context.close(); await fs.rm(dir, { recursive: true, force: true }); }
}

// Slow motion: the page's animation frames are driven by hand, one 60 Hz frame at a time, so the counts are exact.
async function slowMotion(browser, file) {
  const target = pathToFileURL(path.resolve(file)).href;
  const context = await browser.newContext({ offline: true, reducedMotion: 'no-preference', viewport: { width: 1280, height: 1100 } });
  const errors = [];
  try {
    await context.addInitScript(() => {
      let queue = [], now = 0, nextId = 1;
      window.requestAnimationFrame = cb => { const id = nextId++; queue.push([id, cb]); return id; };
      window.cancelAnimationFrame = id => { queue = queue.filter(q => q[0] !== id); };
      window.__pump = n => { for (let i = 0; i < n; i++) { now += 1000 / 60; const run = queue; queue = []; for (const [, cb] of run) cb(now); } };
    });
    const page = followDev(await context.newPage());
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(7000);
    const state = () => page.evaluate(() => __builder.state());
    const pump = n => page.evaluate(n => window.__pump(n), n);
    // The page adds up frame times as floating point, so a count may be one off the exact figure.
    const near = (got, want, why) => assert.ok(Math.abs(got - want) <= 1, why + ': ' + got);
    const ticksIn = async frames => { const a = (await state()).ticks; await pump(frames); return (await state()).ticks - a; };
    await page.goto(target + '#builder');
    await pump(5);
    const button = page.locator('#slow-motion');
    assert.equal(await button.textContent(), 'Speed 1');
    near(await ticksIn(240), 240, 'at speed 1 the builder steps every frame');
    await button.click();
    assert.equal(await button.textContent(), 'Speed 1/2');
    assert.equal((await state()).speed, 0.5);
    near(await ticksIn(240), 120, 'at speed 1/2 it steps every second frame');
    await button.click();
    assert.equal(await button.textContent(), 'Speed 1/4');
    near(await ticksIn(240), 60, 'at speed 1/4, 240 frames advance 60 ticks');
    // Leave and come back: the speed is 1 again.
    await page.locator('#mode-play').click();
    await pump(2);
    // The play scene steps once per frame still: holding Right for 120 frames puts the courier where 120 ticks of the game's own step put him.
    await pump(2);
    await page.locator('#stage').focus();
    const x0 = Number(await page.locator('#stage').getAttribute('data-player-x'));
    await page.keyboard.down('ArrowRight');
    await pump(120);
    await page.keyboard.up('ArrowRight');
    const x1 = Number(await page.locator('#stage').getAttribute('data-player-x'));
    const want = await page.evaluate(() => { const s = VesperPlay.create(), x = [s.player.x]; for (let i = 1; i <= 121; i++) { VesperPlay.step(s, { right: true }); x.push(s.player.x); } return x; });
    assert.ok(x1 > x0 + 50, 'the courier ran in the play scene: ' + x0 + ' to ' + x1);
    assert.ok(x1 - x0 >= want[119] - want[0] - 0.01 && x1 - x0 <= want[121] - want[0] + 0.01, 'the play scene steps 120 ticks in 120 frames: ' + (x1 - x0) + ' against ' + (want[120] - want[0]));
    await page.locator('#mode-builder').click();
    await pump(2);
    assert.equal((await state()).speed, 1, 'entering the builder starts at speed 1');
    assert.equal(await button.textContent(), 'Speed 1');
    near(await ticksIn(240), 240, 'back at speed 1');
    assert.deepEqual(errors, [], 'no uncaught page errors');
    console.log('Verified slow motion: 1, 1/2 and 1/4 step every, every second and every fourth frame; leaving resets it; the play scene is unchanged.');
  } finally { await context.close(); }
}

// The run trail and the fall marks: the page's animation frames are driven by hand. He walks and leaves a trail; a Test from here over the
// gap makes him fall in god mode and leaves a cross; Clear marks takes it away; a draw, a key press in the autosave and the exported file hold nothing of it.
async function trailAndMarks(browser, file) {
  const target = pathToFileURL(path.resolve(file)).href;
  const context = await browser.newContext({ offline: true, reducedMotion: 'no-preference', viewport: { width: 1280, height: 1600 }, acceptDownloads: true });
  const errors = [];
  try {
    await context.addInitScript(() => {
      let queue = [], now = 0, nextId = 1;
      window.requestAnimationFrame = cb => { const id = nextId++; queue.push([id, cb]); return id; };
      window.cancelAnimationFrame = id => { queue = queue.filter(q => q[0] !== id); };
      window.__pump = n => { for (let i = 0; i < n; i++) { now += 1000 / 60; const run = queue; queue = []; for (const [, cb] of run) cb(now); } };
    });
    const page = followDev(await context.newPage());
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(7000);
    const state = () => page.evaluate(() => __builder.state());
    const pump = n => page.evaluate(n => window.__pump(n), n);
    await page.goto(target + '#builder');
    await pump(5);
    const trailButton = page.locator('#trail-toggle'), stage = page.locator('#stage');
    assert.equal(await trailButton.getAttribute('aria-pressed'), 'true', 'the trail is on by default');
    assert.equal(await page.locator('#clear-marks').isVisible(), true);
    assert.equal(await page.locator('#clear-marks').textContent(), 'Clear marks');
    await stage.focus();
    await page.keyboard.down('ArrowRight');
    await pump(60);   // about 330 px: short of the first gap
    await page.keyboard.up('ArrowRight');
    const walked = await state();
    assert.ok(walked.trail >= 10 && walked.trail <= 20, 'about a point every 4 ticks: ' + walked.trail);
    assert.equal(walked.marks.length, 0);
    // The overlay shows dots: some pixel of its trail colour is there.
    const dots = await page.evaluate(() => { const c = document.getElementById('stage-overlay'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 0 && d[i] < 200 && d[i + 1] > 200 && d[i + 2] > 180) n++; return n; });
    assert.ok(dots > 20, 'the trail is drawn on the overlay: ' + dots);
    // Test from here over the gap (right click in the air where no stone lies below): in god mode he falls, and the game puts him back.
    const gap = { x: (await state()).player.x + 250 };   // about 700: and low in the view, where no stone lies below
    const at = async (x, y) => { const box = await stage.boundingBox(), s = await state(); return { x: box.x + (x - s.camera) / 1280 * box.width, y: box.y + (y - s.cameraY) / 560 * box.height }; };
    const spot = await at(gap.x, 550);
    await page.mouse.click(spot.x, spot.y, { button: 'right' });
    assert.equal((await state()).fading > 0, true, 'Test from here sends the trail so far to fade');
    await pump(1);
    assert.ok((await state()).trail <= 1, 'and starts a new one');
    await pump(200);
    const fell = await state();
    assert.ok(fell.retries >= 1, 'he fell and was put back');
    assert.equal(fell.marks.length, 1);
    assert.equal(fell.marks[0].kind, 'fall');
    assert.equal(fell.marks[0].count, 1);
    // Nothing of it is in the level, the autosave or the exported file.
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#export-level').click()]);
    const exported = await fs.readFile(await download.path(), 'utf8');
    assert.doesNotMatch(exported, /trail|marks|"fall"|"caught"|fading/i, 'the exported file holds no trail or mark');
    const stored = await page.evaluate(() => JSON.stringify(Object.entries(localStorage)));
    assert.doesNotMatch(stored, /trail|"marks"|"fall"|"caught"|fading/i, 'storage holds no trail or mark');
    assert.equal(JSON.stringify((await state()).level).includes('"count"'), false);
    // The toggle hides the drawing and Clear marks takes the cross away.
    await trailButton.click();
    assert.equal((await state()).trailOn, false);
    await pump(2);
    assert.equal(await page.evaluate(() => { const c = document.getElementById('stage-overlay'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 0 && d[i] > 240 && d[i + 1] > 100 && d[i + 1] < 140) n++; return n; }), 0, 'a hidden trail draws no cross');
    await trailButton.click();
    assert.equal((await state()).trailOn, true);
    await page.locator('#clear-marks').click();
    assert.equal((await state()).marks.length, 0, 'Clear marks removed the cross');
    assert.ok((await state()).trail > 0 || (await state()).retries >= 1, 'the run goes on');
    assert.deepEqual(errors, [], 'no uncaught page errors');
    console.log('Verified the run trail and fall marks: dots while walking, a fresh trail after Test from here, a cross where he fell, Clear marks, the toggle, and nothing of it in the export or storage.');
  } finally { await context.close(); }
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
    args: ['--use-gl=angle', '--use-angle=swiftshader-webgl', '--enable-unsafe-swiftshader']
  });
  try {
    const file = values.file || path.join(__dirname, '../demos/vesper-lines/index.html');
    await check(browser, file);
    await persistence(browser, file);
    await stamps(browser, file);
    await slowMotion(browser, file);
    await trailAndMarks(browser, file);
  }
  finally { await browser.close(); }
})().catch(err => {
  if (process.env.GITHUB_ACTIONS) {
    const message = String(err.stack || err).replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');
    console.error('::error title=Vesper builder check::' + message);
  }
  console.error(err); process.exitCode = 1;
});
