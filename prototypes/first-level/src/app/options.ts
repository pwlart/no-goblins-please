/**
 * The player's options, kept in `localStorage` under `ngp.options.v1`. Anything unreadable gives the
 * defaults, and so does a single field that holds nothing valid. Storage that throws (private
 * windows, blocked site data) never reaches the game.
 */
import type { Quality } from '../render/quality';

export interface Options {
  /** The pixel grid: 320 x 180 or 640 x 360. */
  grid: 320 | 640;
  /** The jump: `fixed` height or `air` control (see `SimOptions`). */
  jumpMode: 'fixed' | 'air';
  /** `auto` measures the frames and steps down (see `AutoQuality`). */
  quality: 'auto' | Quality;
  /** Volume from 0 to 10. */
  music: number;
  /** The level music: our own scores, or the two MAM pieces from `docs/concept/music/`. */
  soundtrack: 'own' | 'mam';
  sfx: number;
}

export const OPTIONS_KEY = 'ngp.options.v1';

export const DEFAULT_OPTIONS: Readonly<Options> = { grid: 320, jumpMode: 'fixed', quality: 'auto', music: 7, soundtrack: 'own', sfx: 8 };

/** The rows of the options screen, in order; a last row (Back) follows them. */
export const OPTION_ROWS = ['grid', 'jumpMode', 'quality', 'music', 'soundtrack', 'sfx'] as const;
export type OptionRow = (typeof OPTION_ROWS)[number];

/** The values a row cycles through. Volumes are 0 to 10. */
export const CHOICES = {
  grid: [320, 640],
  jumpMode: ['fixed', 'air'],
  quality: ['auto', 'high', 'standard', 'low'],
  soundtrack: ['own', 'mam'],
} as const;

const MAX_VOLUME = 10;

function volume(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= MAX_VOLUME ? value : fallback;
}

function oneOf<T>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.find((a) => a === value) ?? fallback;
}

/** The options a stored text holds: the defaults for no text, broken JSON or a field out of range. */
export function parseOptions(text: string | null): Options {
  let raw: unknown;
  try {
    raw = text === null ? null : JSON.parse(text);
  } catch {
    return { ...DEFAULT_OPTIONS };
  }
  if (typeof raw !== 'object' || raw === null) return { ...DEFAULT_OPTIONS };
  const o = raw as Record<string, unknown>;
  const d = DEFAULT_OPTIONS;
  return {
    grid: oneOf(o.grid, CHOICES.grid, d.grid),
    jumpMode: oneOf(o.jumpMode, CHOICES.jumpMode, d.jumpMode),
    quality: oneOf(o.quality, CHOICES.quality, d.quality),
    music: volume(o.music, d.music),
    soundtrack: oneOf(o.soundtrack, CHOICES.soundtrack, d.soundtrack),
    sfx: volume(o.sfx, d.sfx),
  };
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** The stored options; the defaults when there are none or the storage is unavailable. */
export function loadOptions(store: Store | null): Options {
  try {
    return parseOptions(store?.getItem(OPTIONS_KEY) ?? null);
  } catch {
    return { ...DEFAULT_OPTIONS };
  }
}

/** Stores the options; a storage that refuses is ignored. */
export function saveOptions(store: Store | null, options: Options): void {
  try {
    store?.setItem(OPTIONS_KEY, JSON.stringify(options));
  } catch {
    // The options still hold for this session.
  }
}

/** The options with `row` moved one step (`dir` 1 or -1): volumes stop at 0 and 10, choices wrap around. */
export function stepOption(options: Options, row: OptionRow, dir: 1 | -1): Options {
  if (row === 'music' || row === 'sfx') {
    return { ...options, [row]: Math.min(MAX_VOLUME, Math.max(0, options[row] + dir)) };
  }
  const list = CHOICES[row] as readonly (number | string)[];
  const next = list[(list.indexOf(options[row]) + dir + list.length) % list.length];
  return { ...options, [row]: next };
}
