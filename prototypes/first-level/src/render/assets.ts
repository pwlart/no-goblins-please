import type { Renderer, Tex } from './gl';
import { parseSheetMeta, type SheetMeta } from './sprites';

export type { SheetMeta };

/** One sprite sheet or background layer. Every part may be missing: draw the code fallback then. */
export interface Sheet {
  meta?: SheetMeta;
  image?: HTMLImageElement;
  /** Set by `uploadTextures` once a renderer exists. */
  tex?: Tex;
  /** 2 when only the x1 art exists and is shown enlarged at density 2 (the meta is then the x1 one). */
  scale?: 2;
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

  // Image URLs by sheet name and density. At density 2 a sheet without x2 art uses its x1 art, enlarged.
  const urls: Record<string, Partial<Record<1 | 2, string>>> = {};
  for (const [path, url] of Object.entries(IMAGES)) {
    const p = splitPath(path);
    const m = p && /^(.+)-x([12])\.png$/.exec(p.file);
    if (!p || !m) continue;
    (urls[sheetName(p.dir, m[1])] ??= {})[Number(m[2]) as 1 | 2] = url;
  }
  const used: Record<string, 1 | 2> = {};
  const loading: Promise<void>[] = [];
  for (const [name, byDensity] of Object.entries(urls)) {
    const d = byDensity[density] ? density : density === 2 && byDensity[1] ? 1 : undefined;
    if (d === undefined) continue;
    used[name] = d;
    const s = sheet(name);
    if (d !== density) s.scale = 2;
    loading.push(
      loadImage(byDensity[d]!).then((image) => {
        if (image) s.image = image;
      }),
    );
  }

  for (const [path, json] of Object.entries(JSONS)) {
    const p = splitPath(path);
    if (!p) continue;
    const base = p.file.replace(/\.json$/, '');
    const names = p.dir === 'hero' ? Object.keys(sheets).filter((n) => n.startsWith(`${base}-`)) : [sheetName(p.dir, base)];
    // hero.json describes every hero variant sheet (`hero-armour`, `hero-shirt`).
    for (const name of names) {
      const meta = parseSheetMeta(json, used[name] ?? density);
      if (meta) sheet(name).meta = meta;
    }
  }

  await Promise.all(loading);
  return { density, sheets };
}

/** Uploads every loaded image as a texture of `r`. Call once the renderer exists. */
export function uploadTextures(assets: Assets, r: Renderer): void {
  for (const [name, s] of Object.entries(assets.sheets)) {
    if (!s.image || s.tex) continue;
    s.tex = r.createTexture(name.startsWith('hero-') ? (crimsonHero(s.image) ?? s.image) : s.image);
  }
}

/**
 * Shifts the hero's pink cape towards crimson, in place (RGBA bytes): pixels of a saturated red to
 * magenta hue lose most of their blue and a little red and green. Brown, skin and metal are not touched.
 */
export function crimsonCape(data: Uint8ClampedArray): void {
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    // Red is the largest channel, blue is clearly above green (pink, not orange or brown), and it is saturated.
    if (data[i + 3] === 0 || r !== max || max === 0 || (max - min) / max < 0.5 || b <= g || b < 0.2 * r) continue;
    data[i] = Math.round(r * 0.93);
    data[i + 1] = Math.round(g * 0.85);
    data[i + 2] = Math.round(b * 0.5);
  }
}

/** The hero sheet with its cape remapped (see `crimsonCape`); undefined where there is no canvas, so the original is used. */
function crimsonHero(img: HTMLImageElement): ImageData | undefined {
  if (typeof document === 'undefined') return undefined;
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || canvas.width === 0) return undefined;
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  crimsonCape(data.data);
  return data;
}

/** Assets with nothing in them, for tests and for running without art. */
export function noAssets(density: 1 | 2 = 1): Assets {
  return { density, sheets: {} };
}
