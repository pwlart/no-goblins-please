// Run from any directory after npm ci in prototypes/first-level.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { createRequire } = require('node:module');
const { pathToFileURL } = require('node:url');
const { parseArgs } = require('node:util');
const { chromium } = createRequire(path.resolve(__dirname, '../../../prototypes/first-level/package.json'))('playwright');
const { values } = parseArgs({ options: { file: { type: 'string' }, screenshot: { type: 'string' } } });
const target = pathToFileURL(path.resolve(values.file || path.join(__dirname, '../demos/vesper-lines/index.html'))).href;

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
    args: ['--use-gl=angle', '--use-angle=swiftshader-webgl', '--enable-unsafe-swiftshader'],
  });
  try {
    const context = await browser.newContext({ offline: true, reducedMotion: 'reduce', viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const errors = [], external = [];
    context.on('request', r => { if (/^(https?|wss?):/i.test(r.url())) external.push(r.url()); });
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(5000);
    await page.goto(target + '#action');
    const stage = page.locator('#stage'), scrub = page.locator('#scrub');
    const paint = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const time = async () => Number(await scrub.inputValue());
    const seek = async t => {
      await scrub.evaluate((el, t) => { el.value = String(t); el.dispatchEvent(new Event('input', { bubbles: true })); }, t);
      await paint();
    };
    async function still(pathname) {
      await paint();
      const png = await stage.screenshot({ scale: 'css' });
      if (pathname) {
        await fs.mkdir(path.dirname(path.resolve(pathname)), { recursive: true });
        await fs.writeFile(pathname, png);
      }
      // Sample the composited browser capture, even when WebGL discards its drawing buffer.
      return page.evaluate(async data => {
        const image = new Image(); image.src = 'data:image/png;base64,' + data; await image.decode();
        const c = document.createElement('canvas'); c.width = 160; c.height = 70;
        const ctx = c.getContext('2d'); ctx.drawImage(image, 0, 0, c.width, c.height);
        const rgba = ctx.getImageData(0, 0, c.width, c.height).data, colours = [];
        for (let i = 0; i < rgba.length; i += 4) {
          colours.push(((rgba[i] >> 3) << 10) | ((rgba[i + 1] >> 3) << 5) | (rgba[i + 2] >> 3));
        }
        return colours;
      }, png.toString('base64'));
    }
    const differ = (a, b) => a.reduce((n, pixel, i) => n + (pixel !== b[i]), 0);
    assert.ok(await stage.isVisible());
    assert.equal(await page.locator('#fallback').isVisible(), false, 'WebGL must initialise');
    await require('./vesper-sky-check.cjs')(page);
    const mode = name => page.locator('#mode-' + name);
    const cue = kind => page.locator('#cues [data-cue="' + kind + '"]');
    assert.equal(await mode('action').getAttribute('aria-pressed'), 'true');
    const initialPose = await time();
    await page.waitForTimeout(150); assert.equal(await time(), initialPose, 'reduced motion starts paused');
    const referenceFrames = {};
    for (const kind of ['run', 'knife', 'spear', 'grenade', 'burst']) {
      await cue(kind).click();
      const position = await time();
      const expected = await page.evaluate(k => VesperAction.cues.find(c => c.kind === k).time, kind);
      assert.ok(Math.abs(position - expected) < .011, kind + ' cue seeks to its pose');
      await page.waitForTimeout(80); assert.equal(await time(), position, 'cue remains paused');
      referenceFrames[kind] = await still(kind === 'burst' && values.screenshot
        ? path.join(path.dirname(values.screenshot), 'vesper-action.png') : undefined);
      assert.ok(new Set(referenceFrames[kind]).size > 14);
    }
    for (const k of ['run', 'knife', 'spear', 'grenade']) {
      assert.ok(differ(referenceFrames[k], referenceFrames.burst) > 50, k + ' has a distinct frame');
    }
    await cue('burst').click();
    assert.equal(differ(await still(), referenceFrames.burst), 0, 'returning to a burst matches pixel for pixel');
    // Drive the real ImGui hit boxes through the browser's pointer and keyboard paths.
    const drawer = page.locator('#tuning > summary'), panel = page.locator('#tuning-canvas');
    const density = page.locator('#star-density'), orbit = page.locator('#orbital-drift'), cap = page.locator('#decal-limit');
    await drawer.click(); await page.locator('#tuning-canvas[data-ready=true]').waitFor();
    await page.waitForFunction(() => !!document.querySelector('#tuning-canvas').dataset.sliderRects);
    const moveSlider = async (key, fraction) => {
      await panel.scrollIntoViewIfNeeded();
      const bounds = await panel.boundingBox();
      const track = await panel.evaluate((c,k) => JSON.parse(c.dataset.sliderRects).find(r=>r.key===k),key);
      assert.ok(track && track.width>50 && track.height>5, key);
      const x=bounds.x+track.x, y=bounds.y+track.y+track.height/2;
      await page.mouse.move(x+track.width/2,y); await page.mouse.down();
      await page.mouse.move(x+1+(track.width-2)*fraction,y,{steps:5}); await page.mouse.up();
      await paint();
    };
    const numberFrom = async loc => Number(await loc.inputValue());
    const marks = () => page.locator('#marks-used').innerText();
    await moveSlider('decalLimit',0);assert.equal(await numberFrom(cap),0);
    assert.ok((await marks()).startsWith('0 / 0'));
    const clean = await stage.screenshot();
    await moveSlider('decalLimit',1);assert.equal(await numberFrom(cap),96);
    const rendered = parseInt(await marks(),10);assert.ok(rendered>24 && rendered<=96);
    assert.ok(!(await stage.screenshot()).equals(clean), 'paving changes at the same paused time');
    await moveSlider('starDensity',0);assert.equal(await numberFrom(density),0);
    const emptySky = await stage.screenshot();
    await moveSlider('starDensity',1);assert.equal(await numberFrom(density),100);
    assert.ok(!(await stage.screenshot()).equals(emptySky), 'star density affects the paused sky');
    await moveSlider('orbit',0);assert.equal(await numberFrom(orbit),0);
    await panel.evaluate(c=>c.blur()); await panel.focus();
    // Returning focus retains the last slider touched by the pointer (orbital drift).
    await page.keyboard.press('End');
    assert.equal(await numberFrom(orbit),100,'keyboard reaches the maximum of the selected slider');
    await page.keyboard.press('ArrowDown');await page.keyboard.press('Home');await page.keyboard.press('ArrowRight');
    assert.equal(await numberFrom(cap),1,'one keyboard step adds one mark');
    const critters=page.locator('#critter-density');
    await page.keyboard.press('ArrowDown');await page.keyboard.press('End');
    assert.equal(await numberFrom(critters),100,'keyboard reaches the wildlife row');
    await moveSlider('critterDensity',0);
    assert.equal(await numberFrom(critters),0,'pointer can remove every decorative critter');
    const torch=page.locator('#torch-particles');
    await page.keyboard.press('ArrowDown');await page.keyboard.press('End');
    assert.equal(await numberFrom(torch),100,'keyboard reaches the torch particles row');
    await moveSlider('torchParticles',0);
    assert.equal(await numberFrom(torch),0,'pointer can turn the extra torch particles off');
    const motion=page.locator('#prop-motion');
    assert.equal(await numberFrom(motion),0,'reduced motion starts with environmental reactions off');
    await page.keyboard.press('ArrowDown');await page.keyboard.press('End');
    assert.equal(await numberFrom(motion),100,'a player can opt into prop motion using the keyboard');
    await moveSlider('propMotion',0);assert.equal(await numberFrom(motion),0);
    await page.keyboard.press('ArrowRight');assert.equal(await numberFrom(motion),1);
    const holdTime=await time();await page.keyboard.press('Space');await page.waitForTimeout(100);
    assert.equal(await time(), holdTime,'panel keys leave playback paused');
    await drawer.click(); await drawer.click(); assert.equal(await numberFrom(cap),1);
    await page.locator('#reset-settings').click();await paint();
    assert.deepEqual(await Promise.all([density,orbit,cap,critters,torch,motion].map(numberFrom)),[65,55,24,50,70,0]);
    assert.ok((await marks()).startsWith('24 / 24'));
    if(values.screenshot)await page.locator('#tuning').screenshot({path:path.join(path.dirname(values.screenshot),'scene-settings.png')});
    await drawer.click();
    const slow = page.getByRole('button', { name: 'Quarter speed' });
    await slow.click(); assert.equal(await slow.getAttribute('aria-pressed'), 'true');
    const before = await time();
    await page.locator('#play-toggle').click();
    const start = await page.evaluate(() => performance.now());
    await page.waitForTimeout(1000); await page.locator('#play-toggle').click();
    const elapsed = (await page.evaluate(() => performance.now()) - start) / 1000;
    const rate = (await time() - before) / elapsed;
    assert.ok(rate > .08 && rate < .5, 'quarter speed advances the action slowly');
    await slow.click(); assert.equal(await slow.getAttribute('aria-pressed'), 'false');
    await mode('greeting').click();
    assert.equal(await mode('greeting').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('#cues').isVisible(), false);
    assert.equal(await time(), 6, 'the greeting opens at six seconds');
    await page.waitForTimeout(150); assert.equal(await time(), 6);
    await seek(6);
    const base = await still(values.screenshot);
    assert.ok(new Set(base).size > 14, 'canvas must contain a coloured scene');
    for (const id of ['depth', 'glow']) {
      const button = page.locator('#' + id);
      assert.equal(await button.getAttribute('aria-pressed'), 'true');
      await button.click();
      assert.equal(await button.getAttribute('aria-pressed'), 'false');
      assert.ok(differ(base, await still()) > 5, `${id} must visibly change the scene`);
      await button.click();
      assert.equal(await button.getAttribute('aria-pressed'), 'true');
    }
    await seek(12); assert.ok(differ(base, await still()) > 50, 'scrubbing changes the visible pose');
    await scrub.focus(); await page.keyboard.press('Space'); await page.waitForTimeout(120);
    assert.equal(await time(), 12, 'a focused slider does not toggle playback on Space');
    await scrub.evaluate(el => el.blur());
    await page.keyboard.press('Space');
    await page.waitForFunction(t => Math.abs(Number(document.querySelector('#scrub').value) - t) > .05, 12);
    await page.locator('#play-toggle').click(); const frozen = await time();
    await page.waitForTimeout(120); assert.equal(await time(), frozen, 'pause keeps the clock still');

    const lost = await stage.evaluate(el => {
      const gl = el.getContext('webgl') || el.getContext('webgl2');
      window.vesperTestLoss = gl && gl.getExtension('WEBGL_lose_context');
      window.vesperTestLoss?.loseContext(); return !!window.vesperTestLoss;
    });
    if (lost) {
      await page.locator('#fallback').waitFor({ state: 'visible' });
      await page.evaluate(() => window.vesperTestLoss.restoreContext());
      await page.locator('#fallback').waitFor({ state: 'hidden' });
      assert.ok(new Set(await still()).size > 14, 'restored context draws the scene');
    }
    await mode('action').click();
    await page.setViewportSize({ width: 390, height: 844 }); await paint();
    assert.ok(await cue('grenade').isVisible());
    await drawer.click();await moveSlider('decalLimit',1);assert.equal(await numberFrom(cap),96);
    await drawer.click();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'controls fit narrow screens');
    const mobile = await stage.boundingBox();
    assert.ok(mobile.x >= -1 && mobile.x + mobile.width <= 391 && mobile.width >= 300, 'scene fits a narrow viewport');
    assert.ok(new Set(await still()).size > 14, 'resized scene is still drawn');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(target + '#greeting');
    assert.equal(await mode('greeting').getAttribute('aria-pressed'), 'true', 'the original scene has a direct link');
    await page.emulateMedia({ reducedMotion: 'no-preference' }); await page.goto(target + '#action'); await page.reload();
    const initial = await time();
    await page.waitForFunction(t => Math.abs(Number(document.querySelector('#scrub').value) - t) > .05, initial);

    // If a second graphics context or WebAssembly is unavailable the scene can still be tuned.
    await page.evaluate(()=>{globalThis.mountVesperPanel=async()=>{throw new Error('test panel unavailable');};});
    await cue('burst').click();await drawer.click();
    await page.locator('#panel-fault').waitFor({state:'visible'});
    assert.equal(await numberFrom(motion),75,'ordinary play starts at the shared prop motion default');
    await motion.fill('43');await cap.focus();
    assert.equal(await numberFrom(motion),43,'the numeric control works without the ImGui panel');
    await page.locator('#reset-settings').click();assert.equal(await numberFrom(motion),75);
    await cap.fill('7');assert.ok((await marks()).startsWith('7 / 7'));
    await mode('greeting').click();assert.ok((await marks()).startsWith('0 / 7'));
    await mode('action').click();await cue('burst').click();assert.ok((await marks()).startsWith('7 / 7'));

    // A machine without a usable WebGL context should still explain what happened.
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(name, ...args) {
        return /webgl/i.test(name) ? null : original.call(this, name, ...args);
      };
    });
    await page.reload(); await page.locator('#fallback').waitFor({ state: 'visible' });
    assert.ok((await page.locator('#fallback').innerText()).trim().length > 8, 'readable fallback');
    await require('./vesper-sound-check.cjs')(context,target);
    assert.deepEqual(errors, [], 'no uncaught page errors');
    assert.deepEqual(external, [], 'all game resources are local');
    console.log('Offline rendering, scrubbing, display switches, motion, keyboard and fallback checks passed.');
  } finally { await browser.close(); }
})().catch(err => {
  if (process.env.GITHUB_ACTIONS) {
    const message = String(err.stack || err).replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');
    console.error('::error title=Vesper browser check::' + message);
  }
  console.error(err); process.exitCode = 1;
});
