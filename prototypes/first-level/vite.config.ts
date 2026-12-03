import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

/** The repository root: the MAM music lives in `docs/concept/music/`, outside the Vite root. */
const REPO_ROOT = fileURLToPath(new URL('../..', import.meta.url));

export default defineConfig({
  base: './',
  build: { outDir: 'dist' },
  // The dev server may serve the two MAM pieces from the repository's docs.
  server: { fs: { allow: [REPO_ROOT] } },
  // Playwright specs in e2e/ run with `npm run e2e`.
  test: { exclude: ['e2e/**', 'node_modules/**', 'dist/**', 'dist-single/**'] },
});
