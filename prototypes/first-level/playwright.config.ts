import { defineConfig } from '@playwright/test';

// Software WebGL for machines without a GPU (CI).
const chromiumArgs = process.env.CI
  ? ['--use-gl=angle', '--use-angle=swiftshader-webgl', '--enable-unsafe-swiftshader']
  : [];

// Firefox blocks WebGL on a software renderer (Mesa llvmpipe on CI), so the game cannot create
// its WebGL2 context and never starts. Force WebGL on to use the software renderer anyway.
const firefoxPrefs = process.env.CI ? { 'webgl.force-enabled': true, 'webgl.disabled': false } : {};

// Another checkout may use 4173 at the same time: set E2E_PORT to pick a different port.
const PORT = Number(process.env.E2E_PORT ?? 4173);

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  // Software WebGL in three browsers is heavy: more workers made the timing-sensitive tests flaky.
  workers: 2,
  // The lit scene renders slowly in software (Firefox's read-backs, SwiftShader): a render-heavy test can need 30-40 s.
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['dot'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: `http://localhost:${PORT}` },
  webServer: {
    command: `npm run build && npm run build:single && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium', launchOptions: { args: chromiumArgs } } },
    { name: 'firefox', use: { browserName: 'firefox', launchOptions: { firefoxUserPrefs: firefoxPrefs } } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
});
