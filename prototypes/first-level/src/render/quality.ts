/** Render quality: scales particle and rain counts and which full-resolution passes run. */
export type Quality = 'high' | 'standard' | 'low';

export const QUALITIES: readonly Quality[] = ['high', 'standard', 'low'];

/** The quality from the `quality` address parameter; anything else is High (the automatic choice comes later). */
export function parseQuality(value: string | null): Quality {
  return QUALITIES.find((q) => q === value) ?? 'high';
}
