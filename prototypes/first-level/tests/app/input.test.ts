import { describe, expect, it } from 'vitest';
import { padToActions } from '../../src/app/gamepad';
import { keysToActions } from '../../src/app/keyboard';
import { A } from '../../src/sim/input';

const keys = (...codes: string[]) => keysToActions(new Set(codes));

describe('keysToActions', () => {
  it('maps each key', () => {
    const table: [string, number][] = [
      ['ArrowLeft', A.Left], ['KeyA', A.Left],
      ['ArrowRight', A.Right], ['KeyD', A.Right],
      ['ArrowUp', A.Up], ['KeyW', A.Up],
      ['ArrowDown', A.Down], ['KeyS', A.Down],
      ['KeyZ', A.Jump], ['Space', A.Jump], ['KeyK', A.Swap],
      ['KeyX', A.Throw], ['KeyJ', A.Throw],
      ['Escape', A.Pause], ['KeyP', A.Pause],
    ];
    for (const [code, bit] of table) expect(keys(code), code).toBe(bit);
  });

  it('passes Left and Right through together', () => {
    expect(keys('ArrowLeft', 'ArrowRight')).toBe(A.Left | A.Right);
  });

  it('ignores unknown keys and gives 0 for none', () => {
    expect(keys('KeyQ')).toBe(0);
    expect(keys()).toBe(0);
  });
});

function pad(pressed: number[] = [], axes: number[] = [0, 0]) {
  const buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i) }));
  return { buttons, axes };
}

describe('padToActions', () => {
  it('is 0 without a pad', () => {
    expect(padToActions(null)).toBe(0);
  });

  it('maps the d-pad and buttons', () => {
    expect(padToActions(pad([12]))).toBe(A.Up);
    expect(padToActions(pad([13]))).toBe(A.Down);
    expect(padToActions(pad([14]))).toBe(A.Left);
    expect(padToActions(pad([15]))).toBe(A.Right);
    expect(padToActions(pad([0]))).toBe(A.Jump);
    expect(padToActions(pad([2]))).toBe(A.Throw);
    expect(padToActions(pad([1]))).toBe(A.Throw);
    expect(padToActions(pad([3]))).toBe(A.Swap);
    expect(padToActions(pad([9]))).toBe(A.Pause);
  });

  it('applies a dead zone of 0.5 to the left stick', () => {
    expect(padToActions(pad([], [0.4, 0]))).toBe(0);
    expect(padToActions(pad([], [0.6, 0]))).toBe(A.Right);
    expect(padToActions(pad([], [-0.6, 0]))).toBe(A.Left);
    expect(padToActions(pad([], [0, -0.6]))).toBe(A.Up);
    expect(padToActions(pad([], [0, 0.6]))).toBe(A.Down);
  });
});
