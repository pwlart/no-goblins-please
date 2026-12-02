/**
 * The sound effects: one recipe per sound id, or a MAM render that replaces it.
 *
 * Recipes are MAM rack files in `audio-src/sfx/<id>.json`. The landing sound `land` is the repository's
 * own `audio/landing.json`, imported as JSON from outside the prototype so there is no copy to keep in
 * step. A WAV under `assets/audio/mam/<id>.wav` replaces the recipe with that id.
 *
 * No DOM here: tests and tools render the same recipes in Node.
 */
import landing from '../../../../audio/landing.json';
import type { Rack, RackNode } from './synth/rack';
import { renderRack } from './synth/render';

/** MAM's rack layout plus the render length the game uses (MAM takes the length on its command line). */
export interface SfxRecipe extends Rack {
  durationMs?: number;
}

export type SoundSource = { kind: 'mam'; url: string } | { kind: 'recipe'; recipe: SfxRecipe };

/** A rendered sound, stereo, ready to copy into an `AudioBuffer`. */
export interface SfxSamples {
  left: Float32Array<ArrayBuffer>;
  right: Float32Array<ArrayBuffer>;
}

/** Render rate of the recipes, like the exported WAV files and MAM's reference renders. */
export const SFX_SAMPLE_RATE = 48000;
/** Render length for a recipe without `durationMs`; the silent tail is trimmed afterwards. */
export const DEFAULT_DURATION_MS = 600;
/** Fade at the end of the render window, so a sound cut short there does not click. */
const FADE_MS = 10;
/** Below this the tail counts as silent (-80 dB). */
const SILENCE = 1e-4;
/** Silence kept after the last audible sample. */
const KEEP_MS = 5;

const byId = <T>(files: Record<string, T>): Record<string, T> => {
  const out: Record<string, T> = {};
  for (const [path, value] of Object.entries(files)) {
    const name = path.slice(path.lastIndexOf('/') + 1);
    out[name.slice(0, name.lastIndexOf('.'))] = value;
  }
  return out;
};

/** The same recipe an octave higher: every oscillator and filter frequency doubled (the sound keeps its length). */
export function octaveUp(recipe: SfxRecipe): SfxRecipe {
  const up = (params: RackNode['params'], keys: string[]): RackNode['params'] => {
    if (!params) return params;
    const out = { ...params };
    for (const k of keys) {
      const v = out[k];
      if (typeof v === 'number') out[k] = v * 2;
    }
    return out;
  };
  return {
    ...recipe,
    nodes: recipe.nodes.map((n) =>
      n.type === 'ngp-osc'
        ? { ...n, params: up(n.params, ['freq', 'freqEnd']) }
        : n.type === 'ngp-filter'
          ? { ...n, params: up(n.params, ['cutoff', 'cutoffEnd']) }
          : n,
    ),
  };
}

const FILES = byId(import.meta.glob<SfxRecipe>('/audio-src/sfx/*.json', { import: 'default', eager: true }));

/** Sound id -> recipe. */
export const RECIPES: Readonly<Record<string, SfxRecipe>> = {
  ...FILES,
  land: landing as SfxRecipe,
  /** The second rubber chicken: the first one's squeak an octave higher. */
  'pickup-chicken2': octaveUp(FILES['pickup-chicken']),
};

/** Sound id -> URL of a MAM render. Eager, so the single-file build inlines them. */
export const MAM_URLS: Readonly<Record<string, string>> = byId(
  import.meta.glob<string>('/assets/audio/mam/*.wav', { query: '?url', import: 'default', eager: true }),
);

/** A MAM render if there is one, else the recipe, else null. */
export function resolveSound(
  id: string,
  recipes: Readonly<Record<string, SfxRecipe>> = RECIPES,
  mam: Readonly<Record<string, string>> = MAM_URLS,
): SoundSource | null {
  if (Object.hasOwn(mam, id)) return { kind: 'mam', url: mam[id] };
  if (Object.hasOwn(recipes, id)) return { kind: 'recipe', recipe: recipes[id] };
  return null;
}

/** True unless a MAM render replaces the sound. */
export function isPlaceholder(id: string, mam: Readonly<Record<string, string>> = MAM_URLS): boolean {
  return !Object.hasOwn(mam, id);
}

/**
 * Renders a recipe for `durationMs` (or the default), fades out the last few milliseconds of that
 * window and trims the silent tail.
 */
export function renderSfx(recipe: SfxRecipe, sampleRate: number, seed = 0): SfxSamples {
  const { left, right } = renderRack(recipe, {
    sampleRate,
    durationMs: recipe.durationMs ?? DEFAULT_DURATION_MS,
    seed,
  });
  const fade = Math.min(left.length, Math.round((FADE_MS * sampleRate) / 1000));
  for (let i = 0; i < fade; i++) {
    const g = i / fade;
    left[left.length - 1 - i] *= g;
    right[right.length - 1 - i] *= g;
  }
  let last = -1;
  for (let i = left.length - 1; i >= 0; i--) {
    if (Math.abs(left[i]) > SILENCE || Math.abs(right[i]) > SILENCE) {
      last = i;
      break;
    }
  }
  const end = Math.min(left.length, last + 1 + Math.round((KEEP_MS * sampleRate) / 1000));
  return { left: left.slice(0, end), right: right.slice(0, end) };
}
