import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_BOT_OPTIONS, runBot } from '../../src/bot/bot';
import { runReplay } from '../../src/replay/replay';
import { START_LIVES } from '../../src/sim/tuning';

const LEVEL = readFileSync(new URL('../../levels/greybox-gate.txt', import.meta.url), 'utf8');
const OPTIONS = { jumpMode: 'fixed' } as const;
const RUN_TIMEOUT = 60_000;

describe('runBot on the greybox gate, seed 1', () => {
  let first: ReturnType<typeof runBot>;
  let second: ReturnType<typeof runBot>;

  beforeAll(() => {
    first = runBot(LEVEL, 1, OPTIONS);
    second = runBot(LEVEL, 1, OPTIONS);
  }, RUN_TIMEOUT);

  it('wins within maxTicks without losing a life', () => {
    expect(first.result).toBe('won');
    expect(first.ticks).toBeLessThanOrEqual(DEFAULT_BOT_OPTIONS.maxTicks);
    const { world, events } = runReplay(LEVEL, first.replay);
    expect(world.lives).toBe(START_LIVES);
    expect(events.filter((e) => e.type === 'death')).toEqual([]);
  });

  it('gives byte-identical replay JSON when run twice', () => {
    expect(JSON.stringify(second.replay)).toBe(JSON.stringify(first.replay));
  });

  it('produces a replay that ends in won with the same tick count', () => {
    const { world } = runReplay(LEVEL, first.replay);
    expect(world.mode).toBe('won');
    expect(world.tick).toBe(first.ticks);
  });
});
