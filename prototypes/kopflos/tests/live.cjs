// Plays the real page in real time with a keyboard, then with touch: node tests/live.cjs
const { chromium } = require('playwright'), path = require('path'), assert = require('assert');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] }), bad = [];
  const open = async (o, q) => { const c = await b.newContext(o), p = await c.newPage(); p.on('pageerror', e => bad.push(e.message)); p.on('console', m => m.type() === 'error' && bad.push(m.text())); await p.goto('file://' + path.join(__dirname, '../kopflos.html') + q); return p; };
  const st = p => p.evaluate(() => { const g = KOPFLOS.state; return { mode: KOPFLOS.mode, x: g.p.x, t: g.t, skull: g.s.st, deaths: g.deaths, dead: g.p.dead, armour: g.p.armour }; });
  const ready = p => p.waitForFunction(() => KOPFLOS.mode === 'play' && KOPFLOS.state.p.build <= 0, null, { timeout: 40000 }); // software rendering runs in slow motion
  await Promise.all([(async () => {
    const p = await open({ viewport: { width: 320, height: 200 } }, '?q=low&lang=en'); await p.waitForTimeout(1500); let s = await st(p); assert.equal(s.mode, 'title'); assert.ok(s.t > 0, 'attract mode runs');
    await p.keyboard.press('Enter'); await ready(p); s = await st(p); assert.equal(s.mode, 'play'); assert.ok(Math.abs(s.x) < .1, 'the start key does not move the hero');
    await p.keyboard.down('KeyX'); await p.waitForFunction(() => KOPFLOS.state.s.st === 'fly', null, { timeout: 15000 }); await p.keyboard.up('KeyX'); await p.waitForFunction(() => KOPFLOS.state.s.st === 'home', null, { timeout: 25000 });
    await p.keyboard.down('ArrowRight'); await p.waitForFunction(() => KOPFLOS.state.deaths > 0, null, { timeout: 90000 }); await p.keyboard.up('ArrowRight');
    await p.waitForFunction(() => KOPFLOS.state.p.dead === 0 && KOPFLOS.state.p.armour === 1, null, { timeout: 30000 }); console.log('keyboard ok', await st(p)); await p.keyboard.press('Escape'); assert.equal((await st(p)).mode, 'title');
  })(), (async () => {
    const p = await open({ viewport: { width: 390, height: 220 }, hasTouch: true, isMobile: true }, '?q=low&lang=de'); await p.waitForTimeout(1000); await p.touchscreen.tap(200, 60); await p.waitForFunction(() => KOPFLOS.mode === 'play'); await ready(p);
    const c = await p.context().newCDPSession(p), r = await p.locator('[data-k=r]').boundingBox(); await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: r.x + 30, y: r.y + 30 }] }); await p.waitForFunction(() => KOPFLOS.state.p.x > 2, null, { timeout: 40000 }); await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); console.log('touch ok', await st(p)); if (process.argv[2]) await p.screenshot({ path: process.argv[2] });
  })()]);
  await b.close(); assert.deepEqual(bad, []);
})().catch(e => { console.error(e); process.exit(1); });
