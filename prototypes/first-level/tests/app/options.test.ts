import { describe, expect, it } from 'vitest';
import { DEFAULT_OPTIONS, loadOptions, OPTIONS_KEY, parseOptions, saveOptions, stepOption } from '../../src/app/options';

function store(initial?: string) {
  const data = new Map<string, string>(initial === undefined ? [] : [[OPTIONS_KEY, initial]]);
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
}

describe('options', () => {
  it('round trips through storage', () => {
    const s = store();
    const o = { grid: 640, jumpMode: 'air', quality: 'low', music: 3, soundtrack: 'mam', sfx: 0 } as const;
    saveOptions(s, o);
    expect(loadOptions(s)).toEqual(o);
  });

  it('gives the defaults for no, broken or foreign storage', () => {
    expect(loadOptions(store())).toEqual(DEFAULT_OPTIONS);
    expect(loadOptions(store('{nope'))).toEqual(DEFAULT_OPTIONS);
    expect(loadOptions(store('42'))).toEqual(DEFAULT_OPTIONS);
    expect(loadOptions(store('null'))).toEqual(DEFAULT_OPTIONS);
    expect(loadOptions(null)).toEqual(DEFAULT_OPTIONS);
    const throwing = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    expect(loadOptions(throwing)).toEqual(DEFAULT_OPTIONS);
    expect(() => saveOptions(throwing, DEFAULT_OPTIONS)).not.toThrow();
  });

  it('replaces only the fields that are invalid', () => {
    const o = parseOptions('{"grid":640,"jumpMode":"moon","quality":"high","music":99,"sfx":4.5}');
    expect(o).toEqual({ ...DEFAULT_OPTIONS, grid: 640, quality: 'high' });
  });

  it('steps choices around and volumes within 0 to 10', () => {
    expect(stepOption(DEFAULT_OPTIONS, 'grid', 1).grid).toBe(640);
    expect(stepOption(DEFAULT_OPTIONS, 'grid', -1).grid).toBe(640);
    expect(stepOption(DEFAULT_OPTIONS, 'quality', -1).quality).toBe('low');
    expect(stepOption({ ...DEFAULT_OPTIONS, music: 10 }, 'music', 1).music).toBe(10);
    expect(stepOption({ ...DEFAULT_OPTIONS, sfx: 0 }, 'sfx', -1).sfx).toBe(0);
    expect(stepOption(DEFAULT_OPTIONS, 'sfx', 1).sfx).toBe(9);
  });

  it('the option defaults to own and survives old stored options', () => {
    expect(DEFAULT_OPTIONS.soundtrack).toBe('own');
    // Stored by 1.0 and early 1.1 builds: no soundtrack field.
    const old = parseOptions('{"grid":640,"jumpMode":"air","quality":"low","music":3,"sfx":0}');
    expect(old).toEqual({ grid: 640, jumpMode: 'air', quality: 'low', music: 3, soundtrack: 'own', sfx: 0 });
    expect(parseOptions('{"soundtrack":"loud"}').soundtrack).toBe('own');
    expect(parseOptions('{"soundtrack":"mam"}').soundtrack).toBe('mam');
  });

  it('steps the soundtrack between own and mam', () => {
    const mam = stepOption(DEFAULT_OPTIONS, 'soundtrack', 1);
    expect(mam.soundtrack).toBe('mam');
    expect(stepOption(mam, 'soundtrack', 1).soundtrack).toBe('own');
    expect(stepOption(DEFAULT_OPTIONS, 'soundtrack', -1).soundtrack).toBe('mam');
  });
});
