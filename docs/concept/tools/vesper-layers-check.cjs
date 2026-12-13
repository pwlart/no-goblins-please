// Draw fixed frames of the playable level in an offline browser and save them as PNG files.
//   --frames <dir>  the crossing at fixed states, for comparing two revisions pixel by pixel
//   --layers <dir>  a level with one part per layer (path, back, front), without and with the tint
// With --layers the script also checks that the tint changes the picture and that three layers show.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { createRequire } = require('node:module');
const { pathToFileURL } = require('node:url');
const { parseArgs } = require('node:util');
const { followDev } = require('./vesper-dev-helper.cjs');
const { chromium } = createRequire(path.resolve(__dirname, '../../../prototypes/first-level/package.json'))('playwright');
const { values } = parseArgs({ options: { file: { type: 'string' }, frames: { type: 'string' }, layers: { type: 'string' } } });

// Runs inside the page. Each state is built from the public API, drawn with the page's own renderer and
// returned as a data URL. The courier and the world stand still, so a frame depends on nothing but the code.
function draw(job) {
  const canvas = document.createElement('canvas');
  canvas.width = 1280; canvas.height = 560;
  const paint = makeVesperRenderer(canvas.getContext('webgl', { alpha: false, antialias: true, depth: false, stencil: false }));
  const shot = (s, tint) => {
    paint(VesperScene.viewAt(s.ticks / 60, { mode: 'play', playState: s, settings: VesperScene.defaults, depth: true, glow: true, tint }));
    return canvas.toDataURL('image/png');
  };
  const at = (s, x, y) => { Object.assign(s.player, { x, y, grounded: true, vy: 0 }); return s; };
  if (job === 'frames') {
    const frames = {};
    const make = (name, options, x, y, tweak = () => {}) => {
      const s = at(VesperPlay.create(options), x, y); tweak(s); frames[name] = shot(s, false);
    };
    make('start', {}, 132, 409);
    make('first-shelf', {}, 300, 341);
    make('niche', {}, 900, 379);
    make('candle', {}, 1500, 409, s => { s.ticks = 77; });
    make('watch-gallery', { practiceWatch: true }, 1500, 322);
    make('gargoyle-windup', { practiceToad: true }, 1900, 389, s => {
      Object.assign(s.toad, { phase: 'windup', ticks: 20, x: 1950, y: 250, targetX: 1900, targetY: 355 });
    });
    make('belfry-closed', { practiceBelfry: true }, 2900, 389);
    make('bridge-open', {}, 3200, 389, s => { s.checkpoint = 2; s.bridgeTicks = 48; });
    make('bell-gallery', {}, 3700, 314, s => { s.checkpoint = 2; s.bridgeTicks = 48; });
    make('token-taken', {}, 3980, 208, s => { s.checkpoint = 2; s.bridgeTicks = 48; s.found.push('ringer-token'); });
    make('finish', {}, 4700, 389, s => { s.checkpoint = 2; s.bridgeTicks = 48; s.finished = true; s.found.push('niche-badge'); });
    make('spear', {}, 1000, 379, s => { s.stuck.push({ x1: 1040, x2: 1114, y: 340, face: -1, oneWay: true, life: 20 }); });
    return frames;
  }
  // One part of each layer in the west of the crossing. The courier stands among them.
  const level = structuredClone(VesperLevels.crossing);
  const part = (id, kind, layer, x1, x2, y, bottom) => ({ id, kind, layer, x1, x2, y, ...(bottom ? { bottom } : {}) });
  level.platforms.push(
    part('demo-path-block', 'block', 'path', 90, 200, 300, 346),
    part('demo-back-ground', 'ground', 'back', 270, 520, 232),
    part('demo-front-block', 'block', 'front', 400, 540, 330, 409));
  level.shelves.push(
    part('demo-back-shelf', 'shelf', 'back', 140, 240, 270),
    part('demo-front-shelf', 'shelf', 'front', 300, 420, 372));
  const s = at(VesperPlay.create({ level }), 470, 409);
  return { plain: shot(s, false), tinted: shot(s, true) };
}

async function check(browser, file) {
  const context = await browser.newContext({ offline: true, viewport: { width: 1100, height: 800 } });
  const errors = [];
  try {
    const page = followDev(await context.newPage());
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(pathToFileURL(path.resolve(file)).href + '#greeting');
    const save = async (dir, name, url) => {
      await fs.mkdir(path.resolve(dir), { recursive: true });
      const png = Buffer.from(url.split(',')[1], 'base64');
      await fs.writeFile(path.join(path.resolve(dir), name + '.png'), png);
      return png;
    };
    if (values.frames) {
      for (const [name, url] of Object.entries(await page.evaluate(draw, 'frames'))) await save(values.frames, name, url);
    }
    if (values.layers) {
      const { plain, tinted } = await page.evaluate(draw, 'layers');
      const a = await save(values.layers, 'layers-plain', plain), b = await save(values.layers, 'layers-tinted', tinted);
      assert.ok(!a.equals(b), 'the tint changes the picture');
      // One sample inside the path block, the back ground and the front block. The tint must colour each of them.
      const spots = { path: [55, 320], back: [330, 262], front: [430, 395] };
      const colours = await page.evaluate(async ({ urls, spots }) => {
        const read = async url => {
          const image = new Image(); image.src = url; await image.decode();
          const c = document.createElement('canvas'); c.width = image.width; c.height = image.height;
          const ctx = c.getContext('2d'); ctx.drawImage(image, 0, 0);
          return Object.fromEntries(Object.entries(spots).map(([k, [x, y]]) => [k, Array.from(ctx.getImageData(x, y, 1, 1).data.slice(0, 3))]));
        };
        return { plain: await read(urls[0]), tinted: await read(urls[1]) };
      }, { urls: [plain, tinted], spots });
      const [pr, pg, pb] = colours.plain.path, [r, g, bl] = colours.tinted.path;
      assert.ok(bl - r > 40 && bl > pb && bl - r > pb - pr + 25, 'path stone turns blue: ' + JSON.stringify(colours));
      const grey = colours.tinted.back;
      assert.ok(Math.max(...grey) - Math.min(...grey) < 30 && grey[0] > colours.plain.back[0] + 25, 'the back part turns grey: ' + JSON.stringify(colours));
      const violet = colours.tinted.front;
      assert.ok(violet[0] > violet[1] + 15 && violet[2] > violet[1] + 25, 'the front part turns violet: ' + JSON.stringify(colours));
      assert.deepEqual(Object.keys(colours.plain).filter(k => colours.plain[k].join() === colours.tinted[k].join()), [], 'all three spots changed');
    }
    assert.deepEqual(errors, [], 'no uncaught page errors');
    console.log('Drew ' + [values.frames && 'the crossing frames', values.layers && 'the layer test level with and without the tint'].filter(Boolean).join(' and ') + '.');
  } finally { await context.close(); }
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
    args: ['--use-gl=angle', '--use-angle=swiftshader-webgl', '--enable-unsafe-swiftshader'],
  });
  try { await check(browser, values.file || path.join(__dirname, '../demos/vesper-lines/index.html')); }
  finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
