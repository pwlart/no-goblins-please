import { renameSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const outDir = 'dist-single';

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
});
