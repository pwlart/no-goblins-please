import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));

/** Every file below `dir`, as paths relative to the prototype folder with forward slashes. */
function files(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) out.push(...files(path));
    else out.push(path);
  }
  return out;
}

const table = readFileSync(join(ROOT, 'ASSETS.md'), 'utf8');

describe('ASSETS.md', () => {
  // Every file is named by its path under `assets/`, in backticks, so a missing row cannot hide behind a similar name.
  test.each(files('assets'))('lists %s', (path) => {
    expect(table).toContain(`\`${path.slice('assets/'.length)}\``);
  });

  test('lists every sound recipe and every music track', () => {
    for (const path of files('audio-src/sfx')) {
      const id = path.slice(path.lastIndexOf('/') + 1).replace(/\.json$/, '');
      expect(table, id).toContain(`\`${id}\``);
    }
    for (const id of ['title', 'monastery', 'storm', 'boss', 'gameover', 'victory', 'wind', 'rain', 'thunder', 'bell', 'land']) {
      expect(table, id).toContain(`\`${id}\``);
    }
  });
});
