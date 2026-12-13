// Exercise the playable crossing through its public controls in an offline browser.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { createRequire } = require('node:module');
const { pathToFileURL } = require('node:url');
const { parseArgs } = require('node:util');
const { devOn, followDev } = require('./vesper-dev-helper.cjs');
const { chromium } = createRequire(path.resolve(__dirname, '../../../prototypes/first-level/package.json'))('playwright');
const { values } = parseArgs({ options: { file: { type: 'string' }, screenshot: { type: 'string' } } });

async function check(browser, file) {
  const target = pathToFileURL(path.resolve(file)).href;
  const context = await browser.newContext({ offline: true, hasTouch:true, reducedMotion: 'no-preference', viewport: { width: 1100, height: 800 } });
  const errors = [], external = [];
  await devOn(context);
  context.on('request', r => { if (/^(https?|wss?):/i.test(r.url())) external.push(r.url()); });
  try {
    const page = followDev(await context.newPage());
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(7000);
    // Observe real buffer starts while leaving Web Audio and the game controller in charge.
    await page.addInitScript(() => {
      const probe = window.crossingProbe = { lengths:[], pad:null };
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function(...args) {
        probe.lengths.push(this.buffer?.length); return start.apply(this,args);
      };
      Object.defineProperty(navigator,'getGamepads',{ configurable:true, value:() => probe.pad ? [probe.pad] : [] });
    });
    const stage = page.locator('#stage'), play = page.locator('#play-toggle');
    const active = name => page.locator('#mode-' + name).getAttribute('aria-pressed');
    const point = () => stage.evaluate(s => [Number(s.dataset.playerX), Number(s.dataset.playerY)]);
    const controls = page.locator('#tuning > summary');
    const density = page.locator('#critter-density');
    const atRest = () => page.waitForFunction(() => document.getElementById('stage').dataset.grounded === 'true');
    const paint = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));

    await page.goto(target + '#play');
    await atRest();
    assert.ok((await stage.boundingBox()).y>=0,'the play link opens on the game, without scrolling down to the transport');
    assert.equal(await active('play'), 'true');
    assert.equal(await play.locator('.verb').innerText(), 'Pause', 'ordinary entry is playable immediately');
    assert.equal(await page.locator('#fallback').isVisible(), false);
    await page.locator('#sound-enable').click();
    await page.waitForFunction(() => document.getElementById('sound-enable').getAttribute('aria-pressed') === 'true');
    await stage.focus();
    // The film releases its first knife at 4.65 s. The courier standing here should never do so.
    await page.waitForFunction(() => document.getElementById('music-action').currentTime >= 5, null, { timeout:16000 });
    assert.equal(await page.evaluate(() => crossingProbe.lengths.includes(VesperBank.clips['throw-knife'].frames)), false,
      'a score playing in the field does not run film throw cues');
    // Also check unscripted browser frame delivery. A CI graphics driver is not a hardware benchmark.
    await page.waitForFunction(()=>document.getElementById('frame-meter').dataset.state==='live');
    const live=await page.locator('#frame-meter').evaluate(el=>({...el.dataset}));
    assert.ok(Number(live.fps)>0 && Number(live.workMs)>=0 && Math.abs(Number(live.fps)*Number(live.frameMs)-1000)<6,
      'delivered frames and their mean interval describe the same real browser window');
    const [x0, y0] = await point();
    assert.ok(Number.isFinite(x0) && Number.isFinite(y0), 'the courier has a spawn position');
    assert.equal(await stage.getAttribute('data-checkpoint'), '0');
    // Keep all three keys down together, as on a physical keyboard.
    for (const key of ['ArrowRight', 'Space', 'KeyX']) await page.keyboard.down(key);
    await page.waitForFunction(([x,y]) => {
      const d = document.getElementById('stage').dataset;
      return Number(d.playerX) > x && Number(d.playerY) < y - 10 && Number(d.throws) > 0;
    }, [x0,y0]);
    await page.keyboard.press('KeyP');
    for (const key of ['KeyX','Space','ArrowRight']) await page.keyboard.up(key);
    assert.equal(await play.locator('.verb').innerText(), 'Play');
    const suspended = await point();
    await paint(); await page.waitForTimeout(100);
    assert.deepEqual(await point(), suspended, 'pause holds the airborne courier');
    assert.equal(await stage.getAttribute('data-throws'), '1');
    assert.equal(await page.evaluate(() => crossingProbe.lengths.filter(n => n === VesperBank.clips['throw-knife'].frames).length), 1,
      'one live throw starts exactly one matching MAM knife buffer');

    // Changing the decoration on a frozen frame must neither advance time nor move the player.
    await controls.click();
    await page.locator('#tuning-canvas[data-ready=true]').waitFor();
    if (!(await density.isVisible())) await page.locator('#numeric-settings > summary').click();
    await density.fill('0'); await paint();
    const clean = await stage.screenshot();
    await density.fill('100'); await paint();
    const populated = await stage.screenshot();
    assert.ok(!clean.equals(populated), 'critter density changes visible scenery on the frozen frame');
    const band = await page.evaluate(async pair => {
      async function rgba(encoded) {
        const image = new Image(); image.src = 'data:image/png;base64,' + encoded; await image.decode();
        const c = document.createElement('canvas'); c.width = image.width; c.height = image.height;
        const ctx = c.getContext('2d'); ctx.drawImage(image, 0, 0);
        return ctx.getImageData(0, 0, c.width, c.height);
      }
      const [a,b] = await Promise.all(pair.map(rgba)); let changed = 0, lowest = 0;
      for (let p = 0; p < a.width * a.height; p++) {
        const i = p * 4;
        if (Math.max(...[0,1,2].map(k => Math.abs(a.data[i+k] - b.data[i+k]))) < 3) continue;
        changed++; lowest = Math.max(lowest, (Math.floor(p / a.width) + 1) / a.height * 560);
      }
      return { changed, lowest };
    }, [clean,populated].map(png => png.toString('base64')));
    assert.ok(band.changed > 10 && band.lowest < 335, 'new marks are visible on the rear ledge, clear of the playable floor');
    assert.deepEqual(await point(), suspended, 'density leaves the gameplay position alone');
    if (values.screenshot) {
      await fs.mkdir(path.dirname(path.resolve(values.screenshot)), { recursive: true });
      await fs.writeFile(values.screenshot, populated);
    }
    await controls.click();
    await play.click(); await atRest();
    assert.equal(await stage.getAttribute('data-throws'), '1', 'unpausing does not repeat the held throw');
    assert.equal(await stage.evaluate(s => document.activeElement === s), true, 'resuming returns input to the stage');
    await page.keyboard.down('KeyA');
    await page.waitForFunction(x => Number(document.getElementById('stage').dataset.playerX) < x - 1, suspended[0]);
    await page.keyboard.up('KeyA');
    await page.locator('#restart-crossing').click();
    await atRest();
    assert.deepEqual(await point(), [x0, y0], 'restart restores the starting lane');
    assert.equal(await stage.getAttribute('data-throws'), '0');
    assert.equal(await stage.getAttribute('data-checkpoint'), '0');

    await stage.focus(); await page.keyboard.down('KeyC');
    await page.waitForFunction(y => {
      const d = document.getElementById('stage').dataset;
      return Number(d.playerY) < y && Number(d.throws) === 1;
    }, y0);
    await page.keyboard.up('KeyC'); await atRest();

    for (const name of ['greeting', 'action']) {
      await page.locator('#mode-' + name).click(); assert.equal(await active(name), 'true');
      assert.ok(await page.locator('#scrub').isVisible(), 'returning to a reel restores the timeline');
      assert.equal(await page.locator('#restart-crossing').isVisible(), false);
    }
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(target + '#play'); await page.reload(); await atRest();
    assert.equal(await play.locator('.verb').innerText(), 'Play', 'reduced motion waits for a deliberate start');
    await stage.focus(); await page.keyboard.press('KeyX'); await paint();
    assert.equal(await stage.getAttribute('data-throws'), '0', 'paused input stays silent');
    await play.click(); await paint();
    assert.equal(await stage.getAttribute('data-throws'), '0', 'a key pressed during pause is not buffered');
    // The standard mapping is supplied by the browser. Physical pad and keyboard
    // both use the same focused stage, then unplugging must leave no button held.
    await page.evaluate(() => {
      const buttons = Array.from({length:16}, () => ({pressed:false}));
      buttons[0].pressed = buttons[2].pressed = true;
      crossingProbe.pad = { connected:true, mapping:'standard', axes:[.8,0], buttons };
    });
    await page.waitForFunction(([x,y]) => {
      const d = document.getElementById('stage').dataset;
      return Number(d.playerX)>x && Number(d.playerY)<y && Number(d.throws)===1;
    }, [x0,y0]);
    await page.evaluate(() => { crossingProbe.pad = null; });
    await atRest();
    const unplugged = await point(); await paint(); await page.waitForTimeout(100);
    assert.deepEqual(await point(), unplugged, 'unplugging the gamepad releases its controls');
    await page.locator('#restart-crossing').click();await atRest();
    // Trusted touch contacts target different buttons and retain independent pointer capture.
    const pad=page.locator('.field-pad');await pad.scrollIntoViewIfNeeded();
    const points=[];
    for(const [i,name] of ['right','jump','throw'].entries()){
      const b=await pad.locator('[data-move="'+name+'"]').boundingBox();
      points.push({x:b.x+b.width/2,y:b.y+b.height/2,id:i+1});
    }
    const session=await context.newCDPSession(page);
    await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points});
    await page.waitForFunction(([x,y])=>{
      const d=document.getElementById('stage').dataset;
      return Number(d.playerX)>x && Number(d.playerY)<y-5 && Number(d.throws)===1;
    },[x0,y0]);
    await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await atRest();const released=await point();await paint();
    assert.deepEqual(await point(),released,'lifting all fingers releases movement');
    await session.detach();
    assert.deepEqual(errors, [], 'no uncaught page errors');
    assert.deepEqual(external, [], 'all resources are available offline');
    console.log('Verified offline movement, airborne throw, density on a held frame, restart, motion preference and reel switching.');
  } finally { await context.close(); }
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
    args: ['--use-gl=angle', '--use-angle=swiftshader-webgl', '--enable-unsafe-swiftshader']
  });
  try { await check(browser, values.file || path.join(__dirname, '../demos/vesper-lines/index.html')); }
  finally { await browser.close(); }
})().catch(err => {
  if (process.env.GITHUB_ACTIONS) {
    const message = String(err.stack || err).replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');
    console.error('::error title=Vesper play check::' + message);
  }
  console.error(err); process.exitCode = 1;
});
