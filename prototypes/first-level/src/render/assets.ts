import type { Renderer, Tex } from './gl';
import { parseSheetMeta, type SheetMeta } from './sprites';

export type { SheetMeta };

/** One sprite sheet or background layer. Every part may be missing: draw the code fallback then. */
export interface Sheet {
  meta?: SheetMeta;
  image?: HTMLImageElement;
  /** Set by `uploadTextures` once a renderer exists. */
  tex?: Tex;
}

export interface Assets {
  density: 1 | 2;
  /**
   * By name: `hero-armour`, `hero-shirt`, `hollow`, `bellbat`, `censer`, `fiend`, `warden`, `items`
   * and `bg/<zone>-<layer>` (e.g. `bg/monastery-far`).
   */
  sheets: Record<string, Sheet>;
}

/** Image URLs by path, e.g. `/assets/hero/hero-armour-x1.png`. Eager, so the single-file build inlines them. */
const IMAGES = import.meta.glob('/assets/**/*.png', { query: '?url', import: 'default', eager: true }) as Record<
  string,
  string
>;
/** Parsed JSON by path, e.g. `/assets/hero/hero.json`. */
const JSONS = import.meta.glob('/assets/**/*.json', { eager: true, import: 'default' }) as Record<string, unknown>;

/** `/assets/<dir>/<file>` split up; undefined for anything deeper or shallower. */
function splitPath(path: string): { dir: string; file: string } | undefined {
  const m = /^\/assets\/([^/]+)\/([^/]+)$/.exec(path);
  return m ? { dir: m[1], file: m[2] } : undefined;
}

/** Sheet name for a file of the given directory: backgrounds get a `bg/` prefix. */
function sheetName(dir: string, base: string): string {
  return dir === 'bg' ? `bg/${base}` : base;
}

function loadImage(url: string): Promise<HTMLImageElement | undefined> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(undefined);
    img.src = url;
  });
}

/**
 * Loads the images and descriptions for a pixel density (1 for the 320 x 180 grid, 2 for 640 x 360).
 * Never throws: whatever is missing or broken is left out of its sheet.
 */
export async function loadAssets(density: 1 | 2): Promise<Assets> {
  const sheets: Record<string, Sheet> = {};
  const sheet = (name: string): Sheet => (sheets[name] ??= {});
  const suffix = `-x${density}.png`;

  const loading: Promise<void>[] = [];
  for (const [path, url] of Object.entries(IMAGES)) {
    const p = splitPath(path);
    if (!p || !p.file.endsWith(suffix)) continue;
    const s = sheet(sheetName(p.dir, p.file.slice(0, -suffix.length)));
    loading.push(
      loadImage(url).then((image) => {
        if (image) s.image = image;
      }),
    );
  }

  for (const [path, json] of Object.entries(JSONS)) {
    const p = splitPath(path);
    if (!p) continue;
    const meta = parseSheetMeta(json, density);
    if (!meta) continue;
    const base = p.file.replace(/\.json$/, '');
    if (p.dir === 'hero') {
      // hero.json describes every hero variant sheet (`hero-armour`, `hero-shirt`).
      for (const name of Object.keys(sheets)) if (name.startsWith(`${base}-`)) sheets[name].meta = meta;
    } else {
      sheet(sheetName(p.dir, base)).meta = meta;
    }
  }

  await Promise.all(loading);
  return { density, sheets };
}

/** Uploads every loaded image as a texture of `r`. Call once the renderer exists. */
export function uploadTextures(assets: Assets, r: Renderer): void {
  for (const s of Object.values(assets.sheets)) {
    if (s.image && !s.tex) s.tex = r.createTexture(s.image);
  }
}

/** Assets with nothing in them, for tests and for running without art. */
export function noAssets(density: 1 | 2 = 1): Assets {
  return { density, sheets: {} };
}
