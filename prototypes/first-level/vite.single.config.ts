import { renameSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const outDir = 'dist-single';
/** The repository root: the MAM music lives in `docs/concept/music/`, outside the Vite root. */
const REPO_ROOT = fileURLToPath(new URL('../..', import.meta.url));

function renameOutput(): Plugin {
  return {
    name: 'rename-single-file-output',
    apply: 'build',
    closeBundle() {
      renameSync(
        resolve(outDir, 'index.html'),
        resolve(outDir, 'no-goblins-please-first-level.html'),
      );
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [viteSingleFile(), renameOutput()],
  build: { outDir },
  // The dev server may serve the two MAM pieces from the repository's docs; the build inlines both.
  server: { fs: { allow: [REPO_ROOT] } },
});
