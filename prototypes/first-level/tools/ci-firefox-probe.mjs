// Temporary CI diagnosis: which Firefox setup gets WebGL2 on the CI runner (no GPU)?
// Tries several launch variants against the built game and prints, for each, the WebGL renderer
// and whether the game starts. Pass --headed when running under xvfb-run. Remove once Firefox passes.
import { firefox } from '@playwright/test';

const url = process.argv.find((a) => a.startsWith('http')) ?? 'http://localhost:4173/?lab';
const headed = process.argv.includes('--headed');
const force = { 'webgl.force-enabled': true, 'webgl.disabled': false };
const soft = { LIBGL_ALWAYS_SOFTWARE: '1' };
const variants = [
  ['force', force, {}],
  ['force + LIBGL_ALWAYS_SOFTWARE', force, soft],
  ['force + software + MOZ_WEBRENDER=0', force, { ...soft, MOZ_WEBRENDER: '0' }],
  ['force + software + X11 EGL', force, { ...soft, MOZ_X11_EGL: '1' }],
];

for (const [label, prefs, env] of variants) {
  console.log(`\n===== Firefox ${headed ? 'headed (xvfb)' : 'headless'}, ${label} =====`);
  const browser = await firefox.launch({ headless: !headed, firefoxUserPrefs: prefs, env: { ...process.env, ...env } });
  const page = await browser.newPage();
  page.on('console', (m) => {
    if (/webgl/i.test(m.text())) console.log(`[console.${m.type()}]`, m.text().replace(/\s+/g, ' ').slice(0, 300));
  });
  const gl = await page.evaluate(() => {
    const g = document.createElement('canvas').getContext('webgl2');
    if (!g) return null;
    const ext = g.getExtension('WEBGL_debug_renderer_info');
    return g.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : g.RENDERER);
  });
  console.log('[webgl2 renderer]', gl);
  await page.goto(url);
  const started = await page
    .waitForFunction(() => window.lab !== undefined, null, { timeout: 20_000 })
    .then(() => true, () => false);
  console.log('[lab started]', started);
  await browser.close();
}
