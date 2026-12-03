import { fileURLToPath } from 'node:url';
import { searchForWorkspaceRoot } from 'vite';
import { defineConfig } from 'vitest/config';

/** The MAM music lives in `docs/concept/music/`, outside the Vite root: the only part of the repository served besides the workspace. */
const MUSIC_DIR = fileURLToPath(new URL('../../docs/concept/music', import.meta.url));

export default defineConfig({
  base: './',
  build: { outDir: 'dist' },
  // The dev server may serve the two MAM pieces from the repository's docs.
  server: { fs: { allow: [searchForWorkspaceRoot(process.cwd()), MUSIC_DIR] } },
  // Playwright specs in e2e/ run with `npm run e2e`.
  test: { exclude: ['e2e/**', 'node_modules/**', 'dist/**', 'dist-single/**'] },
});
