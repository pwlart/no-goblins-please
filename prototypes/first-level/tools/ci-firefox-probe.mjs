// Temporary CI diagnosis: why does the game not start in Firefox on the CI runner?
// Opens the built game in Firefox with and without forced WebGL and prints the page's console,
// page errors with their stacks, and what WebGL the page gets. Remove once Firefox passes.
import { firefox } from '@playwright/test';

const url = process.argv[2] ?? 'http://localhost:4173/?lab';
const variants = [
  ['default prefs', {}],
  ['webgl.force-enabled', { 'webgl.force-enabled': true, 'webgl.disabled': false }],
];

for (const [label, prefs] of variants) {
  console.log(`\n===== Firefox, ${label} =====`);
  const browser = await firefox.launch({ firefoxUserPrefs: prefs });
  console.log('version', browser.version());
  const page = await browser.newPage();
  page.on('console', (m) => console.log(`[console.${m.type()}]`, m.text()));
  page.on('pageerror', (e) => {
    console.log('[pageerror] name:', e.name, '| message:', JSON.stringify(e.message));
    console.log('[pageerror] stack:', e.stack);
  });
  page.on('requestfailed', (r) => console.log('[requestfailed]', r.url(), r.failure()?.errorText));
  const gl = await page.evaluate(() => {
    const c = document.createElement('canvas');
    const g2 = c.getContext('webgl2');
    const g1 = document.createElement('canvas').getContext('webgl');
    const info = (g) => {
      if (!g) return null;
      const ext = g.getExtension('WEBGL_debug_renderer_info');
      return {
        renderer: g.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : g.RENDERER),
        version: g.getParameter(g.VERSION),
        maxTexture: g.getParameter(g.MAX_TEXTURE_SIZE),
      };
    };
    return { webgl2: info(g2), webgl1: info(g1) };
  });
  console.log('[gl on about:blank]', JSON.stringify(gl));
  await page.goto(url);
  const started = await page
    .waitForFunction(() => window.lab !== undefined, null, { timeout: 20_000 })
    .then(() => true, () => false);
  console.log('[lab started]', started);
  if (!started) console.log('[body text]', (await page.evaluate(() => document.body?.innerText ?? '')).slice(0, 500));
  await browser.close();
}
