export interface Rng {
  s: number;
}

/** Seed 0 would lock xorshift32 at zero, so it becomes 1. */
export function createRng(seed: number): Rng {
  return { s: seed | 0 || 1 };
}

/** xorshift32 (13, 17, 5). Returns an unsigned 32-bit integer. */
export function nextU32(r: Rng): number {
  let x = r.s;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  r.s = x | 0;
  return x >>> 0;
}

export function nextInt(r: Rng, n: number): number {
  return nextU32(r) % n;
}
