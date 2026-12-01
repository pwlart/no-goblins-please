import { describe, expect, it } from 'vitest';
import { parseLevel, tileAt, T } from '../../src/sim/level';

const FIXTURE = ['name: Fixture', 'author: test', '---', '#..#', '#P=#', '#H##'].join('\n');

describe('parseLevel', () => {
  const level = parseLevel(FIXTURE);

  it('reads size, header and tile codes', () => {
    expect(level.w).toBe(4);
    expect(level.h).toBe(3);
    expect(level.name).toBe('Fixture');
    expect(level.meta.author).toBe('test');
    expect(Array.from(level.tiles)).toEqual([
      T.Solid, T.Empty, T.Empty, T.Solid,
      T.Solid, T.Empty, T.OneWay, T.Solid,
      T.Solid, T.Ladder, T.Solid, T.Solid,
    ]);
  });

  it('stores entities at their position with an empty tile', () => {
    expect(level.entities).toEqual([{ kind: 'P', tx: 1, ty: 1 }]);
  });

  it('keeps an unlisted letter as an entity and sends only the render-only letters to decor', () => {
    const l = parseLevel(['---', '#iugnX#'].join('\n'));
    expect(l.entities.map((e) => e.kind)).toEqual(['X']);
    expect(l.decor.map((d) => d.kind)).toEqual(['i', 'u', 'g', 'n']);
  });

  it('throws naming the row of unequal length', () => {
    expect(() => parseLevel('---\n####\n###\n####')).toThrow(/Row 2/);
  });
});

describe('tileAt', () => {
  const level = parseLevel(FIXTURE);

  it('treats left, right and top outside as solid, below as empty', () => {
    expect(tileAt(level, -1, 1)).toBe(T.Solid);
    expect(tileAt(level, 4, 1)).toBe(T.Solid);
    expect(tileAt(level, 1, -1)).toBe(T.Solid);
    expect(tileAt(level, 1, 3)).toBe(T.Empty);
    expect(tileAt(level, -1, 3)).toBe(T.Solid);
  });
});
