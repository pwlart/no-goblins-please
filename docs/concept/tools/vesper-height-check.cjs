// Build and play upwards in an offline browser. A level four stages high (built here, not stored in the repository) stands in place of
// the monster yard of the builder. The check climbs it with the right mouse button (Test from here), one stage at a time, and then
// confirms that
//   - the camera follows the courier up and snaps at each jump of its target, never easing across the level,
//   - the courier at the top of the level is on the stage, and is drawn there,
//   - a click on a part up there selects it, and the builder's handles sit on that part,
//   - a shelf drawn with the mouse up there lands at the world height under the pointer,
//   - the level grows upwards by 280 px when the courier's head comes within 200 px of its top, and a part drawn within 200 px of the
//     top of a level one stage high grows it too, which an undo takes back,
//   - a click on the minimap looks at that height as well,
//   - the crossing, drawn by the same page, keeps its camera at exactly 0.
//   --file <html>        check a packed single file instead of the checkout
//   --screenshot <png>   save the builder at the top of the tall level
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { createRequire } = require('node:module');
const { pathToFileURL } = require('node:url');
const { parseArgs } = require('node:util');
const { followDev } = require('./vesper-dev-helper.cjs');
const { chromium } = createRequire(path.resolve(__dirname, '../../../prototypes/first-level/package.json'))('playwright');
const { values } = parseArgs({ options: { file: { type: 'string' }, screenshot: { type: 'string' } } });

// Four stages high: the base stage and three above it. Ledges every 300 px, each in sight from the one below it.
const ledgeYs = [300, -20, -320, -620, -920, -1220, -1520];
const tall = {
  id: 'tall-test', width: 1400, capDepth: 26, bodyHeight: 69, crouchHeight: 39, bodyHalfWidth: 10, rearFloorY: 304, fallY: 630, top: -1680,
  start: { x: 132, y: 409 },
  platforms: [
    { id: 'floor', kind: 'ground', layer: 'path', x1: 0, x2: 1400, y: 409 },
    ...ledgeYs.map((y, i) => ({ id: 'ledge-' + (i + 1), kind: 'ground', layer: 'path', x1: 300, x2: 700, y })),
  ],
  shelves: [],
  entities: [
    { id: 'tall-lantern', type: 'lantern', x: 240, y: 409 },
    { id: 'tall-bell', type: 'bell', x: 690, y: ledgeYs.at(-1) },
  ],
};
// The top ledge is 160 px under the top of the level, so the courier's head there is within 200 px of it and the level grows by 280.
const topLedge = ledgeYs.at(-1), grownTop = tall.top - 280, reachable = Math.max(grownTop, topLedge - 373);

// Runs in the page before its own scripts: when level-data.js hands over its frozen table, the monster yard in it is the tall level.
function swapLevel(level) {
  let table;
  Object.defineProperty(globalThis, 'VesperLevels', {
    configurable: true,
    get: () => table,
    set(value) { table = Object.freeze({ ...value, monsterYard: level }); },
  });
}

// Runs in the page. Draws the tall level with the courier at the top, and once more with him 300 px along, the view held where it was
// (a look-away with its own y), and returns the two frames as data URLs for the pixels to be compared.
function drawTop(job) {
  const canvas = document.createElement('canvas');
  canvas.width = 1280; canvas.height = 560;
  const paint = makeVesperRenderer(canvas.getContext('webgl', { alpha: false, antialias: true, depth: false, stencil: false, preserveDrawingBuffer: true }));
  const read = s => {
    paint(VesperScene.viewAt(s.ticks / 60, { mode: 'play', playState: s, settings: VesperScene.defaults, depth: true, glow: true, tint: false }));
    return canvas.toDataURL('image/png');
  };
  const s = VesperPlay.create({ level: structuredClone(job.level) });
  Object.assign(s.player, { x: job.x, y: job.y, grounded: true, vy: 0 });
  const here = read(s);
  const cameraY = VesperPlay.cameraY(s), cameraX = VesperPlay.cameraX(s);
  // Hold the camera on the same spot while the courier steps aside.
  s.look = { x: cameraX + 640, y: cameraY, held: true };
  s.player.x = job.x + 300;
  return { here, aside: read(s), cameraY };
}

async function check(browser, file) {
  const target = pathToFileURL(path.resolve(file)).href;
  const context = await browser.newContext({ offline: true, reducedMotion: 'no-preference', viewport: { width: 1280, height: 1100 } });
  const errors = [], external = [];
  context.on('request', r => { if (/^(https?|wss?):/i.test(r.url())) external.push(r.url()); });
  try {
    await context.addInitScript(swapLevel, tall);
    const page = followDev(await context.newPage());
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.setDefaultTimeout(8000);
    const stage = page.locator('#stage');
    const state = () => page.evaluate(() => __builder.state());
    const frames = (n = 2) => page.evaluate(count => new Promise(done => { const tick = () => --count > 0 ? requestAnimationFrame(tick) : done(); requestAnimationFrame(tick); }), n);
    // Where a world point is on screen: x from the camera, y from the camera's height, whatever the CSS size.
    const screen = async (x, y, s) => {
      const box = await stage.boundingBox(), { camera, cameraY } = s || await state();
      return { x: box.x + (x - camera) / 1280 * box.width, y: box.y + (y - cameraY) / 560 * box.height };
    };
    const click = async (x, y, button = 'left') => { const p = await screen(x, y); await page.mouse.click(p.x, p.y, { button }); };
    const feetTarget = (y, top) => Math.min(0, Math.max(top, y - 373));

    await page.goto(target + '#builder');
    await page.waitForFunction(() => document.getElementById('stage').dataset.grounded === 'true');
    await page.locator('#level-monsters').click();
    await frames(3);
    let s = await state();
    assert.equal(s.level.id, 'tall-test', 'the tall level is open');
    assert.equal(s.level.top, -1680);
    assert.equal(s.cameraY, 0, 'the courier on the floor: the base stage');
    assert.equal(s.look, null);
    assert.equal(s.player.y, 409);

    // Up the ledges, one right-click each. The camera snaps for every jump of its target: no frame in between shows a view that is
    // half way (the page's own value is read straight after the click, before a second frame could ease it).
    let seen = 0;
    for (const y of ledgeYs) {
      await click(500, y - 5, 'right');
      await frames(2);
      s = await state();
      assert.equal(s.player.y, y, 'the courier stands on the ledge at ' + y);
      assert.equal(s.cameraY, feetTarget(y, s.level.top), 'the camera is on its target at once after the jump to ' + y);
      seen++;
    }
    assert.equal(seen, ledgeYs.length);
    assert.equal(s.level.top, grownTop, 'his head at the top ledge made the level grow by 280 px');
    assert.equal(s.cameraY, reachable, 'at the top the camera follows him, and stops at the top of the level');
    const feet = await screen(s.player.x, s.player.y, s), box = await stage.boundingBox();
    assert.ok(feet.y > box.y + 20 && feet.y < box.y + box.height - 20, 'the courier is on the stage: ' + JSON.stringify([feet.y, box.y, box.height]));

    // He is drawn there, in the page's own picture: the region around his feet changes when he walks away from it.
    const regionAt = async (x, y) => {
      const box = await stage.boundingBox(), p = await screen(x, y, await state());
      const png = await page.screenshot({ clip: { x: p.x - 40 * box.width / 1280, y: p.y - 90 * box.width / 1280, width: 80 * box.width / 1280, height: 100 * box.width / 1280 } });
      return 'data:image/png;base64,' + png.toString('base64');
    };
    const changed = (a, b) => page.evaluate(async ({ a, b }) => {
      const load = async url => {
        const image = new Image(); image.src = url; await image.decode();
        const c = document.createElement('canvas'); c.width = image.width; c.height = image.height;
        const ctx = c.getContext('2d'); ctx.drawImage(image, 0, 0);
        return ctx.getImageData(0, 0, c.width, c.height).data;
      };
      const [one, two] = [await load(a), await load(b)];
      let n = 0;
      for (let i = 0; i < one.length; i += 4) if (Math.abs(one[i] - two[i]) + Math.abs(one[i + 1] - two[i + 1]) + Math.abs(one[i + 2] - two[i + 2]) > 60) n++;
      return n;
    }, { a, b });
    await page.locator('#reach-toggle').click();   // the overlay's own drawing must not stand in for the courier
    await frames(2);
    const standing = await regionAt(s.player.x, s.player.y), x0 = s.player.x;
    await stage.focus();
    await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(300); await page.keyboard.up('ArrowLeft');
    await frames(2);
    s = await state();
    assert.ok(s.player.x < x0 - 30 && s.player.y === topLedge, 'he walked left along the top ledge');
    const walked = await regionAt(x0, topLedge);
    const moved = await changed(standing, walked);
    assert.ok(moved > 1000, 'the courier is drawn at the top of the level, where the camera puts him: ' + moved + ' pixels changed');
    await click(x0, topLedge - 5, 'right');
    await page.locator('#reach-toggle').click();
    await frames(2);

    // The same frame drawn straight from the page's renderer, with him 300 px along and the view held where it was.
    s = await state();
    const top = await page.evaluate(drawTop, { level: tall, x: s.player.x, y: s.player.y });
    assert.equal(top.cameraY, Math.max(tall.top, topLedge - 373), 'the level handed to the drawing is the tall one as built, not the grown one');
    assert.ok(await changed(top.here, top.aside) > 150, 'the renderer draws him at the top of the level');

    // A click on the top ledge's stone selects it, and the handle of its width sits on its right edge.
    await click(450, topLedge + 60);
    s = await state();
    assert.deepEqual(s.selection, ['ledge-' + ledgeYs.length], 'the part up there is selected by a click');
    const ledge = s.level.platforms.find(p => p.id === s.selection[0]);
    const handle = await page.evaluate(({ x, y }) => {
      const overlay = document.getElementById('stage-overlay'), ctx = overlay.getContext('2d');
      const px = Math.round(x / 1280 * overlay.width), py = Math.round(y / 560 * overlay.height);
      return Array.from(ctx.getImageData(px, py, 1, 1).data);
    }, { x: ledge.x2 - s.camera, y: ledge.y + 20 - s.cameraY });
    assert.deepEqual(handle, [255, 217, 138, 255], 'the handle of the width is drawn on the ledge, where the camera puts it: ' + handle);
    const apart = await page.evaluate(({ x, y }) => {
      const overlay = document.getElementById('stage-overlay'), ctx = overlay.getContext('2d');
      return Array.from(ctx.getImageData(Math.round(x / 1280 * overlay.width), Math.round(y / 560 * overlay.height), 1, 1).data);
    }, { x: ledge.x2 - s.camera, y: ledge.y + 20 - s.cameraY + 300 });
    assert.equal(apart[3], 0, 'and nowhere else');
    // Dragging the handle widens the ledge by the pointer's distance.
    const from = await screen(ledge.x2, ledge.y + 20, s), to = await screen(ledge.x2 + 100, ledge.y + 20, s);
    await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps: 5 }); await page.mouse.up();
    s = await state();
    assert.equal(s.level.platforms.find(p => p.id === ledge.id).x2, ledge.x2 + 100, 'the handle drags at height');

    // A shelf drawn with the mouse up there is where the pointer was, in the world.
    await page.locator('#tool-shelf').click();
    const a = await screen(800, topLedge - 150, s), b = await screen(900, topLedge - 150, s);
    await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 5 }); await page.mouse.up();
    s = await state();
    const drawn = s.level.shelves.at(-1);
    assert.deepEqual([drawn.x1, drawn.x2, drawn.y], [800, 900, topLedge - 150], 'the shelf is at the world height under the pointer');
    // The minimap shows the level at one scale in both directions, so its strip grows with the level; a click high on it looks at that
    // height, and the view stays until Back to courier.
    const strip = page.locator('#minimap');
    await strip.scrollIntoViewIfNeeded();
    const stripBox = await strip.boundingBox();
    assert.ok(stripBox.height > 48 * 1.5, 'the strip of a tall level is taller than the one of a level one stage high: ' + stripBox.height);
    await page.mouse.click(stripBox.x + stripBox.width * 0.3, stripBox.y + stripBox.height * 0.08);
    await page.waitForFunction(() => __builder.state().look !== null);
    await frames(2);
    s = await state();
    assert.ok(s.look.y !== undefined && s.look.y <= -1700, 'a click near the top of the strip looks near the top of the level: ' + JSON.stringify(s.look));
    assert.equal(s.cameraY, s.look.y, 'the camera is on that height at once');
    await page.locator('#look-back').click();
    await page.waitForFunction(() => __builder.state().look === null);
    await frames(2);
    s = await state();
    assert.equal(s.cameraY, feetTarget(s.player.y, s.level.top), 'Back to courier returns to him');
    await page.evaluate(() => scrollTo(0, 0));
    if (values.screenshot) {
      await page.locator('#tool-select').click();
      await page.mouse.move(box.x + 5, box.y + 5);
      await frames(2);
      await fs.mkdir(path.dirname(path.resolve(values.screenshot)), { recursive: true });
      await page.screenshot({ path: path.resolve(values.screenshot), fullPage: true });
    }

    // The crossing in the same page keeps its camera at exactly 0, at the start and with the courier sent up on its highest shelf.
    await page.locator('#level-crossing').click();
    await frames(3);
    s = await state();
    assert.equal(s.level.id, 'crossing');
    assert.ok(!('top' in s.level), 'the crossing has no top');
    assert.ok(Object.is(s.cameraY, 0), 'the crossing has no vertical camera');
    await click(905, 215, 'right');
    await frames(3);
    assert.ok(Object.is((await state()).cameraY, 0), 'nor on its niche');
    assert.ok(!('top' in (await state()).level), 'and his head up there did not make it grow');
    // A shelf drawn with the mouse within 200 px of the top of a level one stage high makes it a tall level; Ctrl+Z takes both back.
    await page.locator('#tool-shelf').click();
    s = await state();
    const g = await screen(s.camera + 600, 100, s), h = await screen(s.camera + 700, 100, s);
    await page.mouse.move(g.x, g.y); await page.mouse.down(); await page.mouse.move(h.x, h.y, { steps: 5 }); await page.mouse.up();
    s = await state();
    assert.equal(s.level.top, -280, 'a shelf at 100 gave the level 280 px more');
    await stage.focus();
    await page.keyboard.press('Control+z');
    s = await state();
    assert.ok(!('top' in s.level), 'undo gives the level its old height back');
    assert.deepEqual(external, [], 'nothing was requested from the network');
    assert.deepEqual(errors, [], 'no uncaught page errors');
    console.log('Verified the vertical camera on a level four stages high: ' + ledgeYs.length + ' jumps up with a snapping camera, the courier on the stage and drawn, handles and drawing at height, growing upwards by head and by a drawn part, the minimap at height, the crossing unchanged.');
  } finally { await context.close(); }
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
    args: ['--use-gl=angle', '--use-angle=swiftshader-webgl', '--enable-unsafe-swiftshader'],
  });
  try { await check(browser, values.file || path.join(__dirname, '../demos/vesper-lines/index.html')); }
  finally { await browser.close(); }
})().catch(err => {
  if (process.env.GITHUB_ACTIONS) {
    const message = String(err.stack || err).replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');
    console.error('::error title=Vesper height check::' + message);
  }
  console.error(err); process.exitCode = 1;
});
