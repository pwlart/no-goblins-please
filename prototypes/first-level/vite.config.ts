import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  build: { outDir: 'dist' },
  // Playwright specs in e2e/ run with `npm run e2e`.
  test: { exclude: ['e2e/**', 'node_modules/**', 'dist/**', 'dist-single/**'] },
});
