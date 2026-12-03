import { describe, expect, it } from 'vitest';
import { parseChests, parseDark, parseInscriptions, parseLevel, parseLinks, parseSecrets, tileAt, T } from '../../src/sim/level';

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
    const l = parseLevel(['---', '#iugnY#'].join('\n'));
    expect(l.entities.map((e) => e.kind)).toEqual(['Y']);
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

describe('parseLevel: props and chains', () => {
  it('parses every new letter', () => {
    const letters = '+~_%XDpl^t<>BoxNr@bC';
    const l = parseLevel(['---', `#|.${letters.split('').join('.')}.wmqz#`].join('\n'));
    expect(l.entities).toEqual([]);
    expect(l.decor.map((d) => d.kind)).toEqual(['w', 'm', 'q', 'z']);
    expect(l.tiles[1]).toBe(T.Chain);
    expect(l.props.map((p) => p.letter).join('')).toBe(letters);
    expect(l.props.map((p) => p.kind)).toEqual([
      'hiddenLadder', 'breaking', 'crumbling', 'cracked', 'barricade', 'door', 'gate', 'lever', 'spikes', 'slab',
      'shooter', 'shooter', 'barrel', 'rock', 'switch', 'niche', 'rope', 'chandelier', 'bell', 'chest',
    ]);
    // Prop tiles are empty in the level itself.
    for (const p of l.props) for (const i of p.tiles) expect(l.tiles[i]).toBe(T.Empty);
  });

  it('groups equal letters that touch on a side, not on a corner', () => {
    const l = parseLevel(['---', '%%.%.', '.%..%', '....%'].join('\n'));
    expect(l.props.map((p) => p.tiles)).toEqual([[0, 1, 6], [3], [9, 14]]);
    expect(l.props.map((p) => [p.tx, p.ty, p.w, p.h])).toEqual([[0, 0, 2, 2], [3, 0, 1, 1], [4, 1, 1, 2]]);
  });

  it('keeps the other unknown letters as entities', () => {
    const l = parseLevel(['---', '#$*KYMTj#'].join('\n'));
    expect(l.entities.map((e) => e.kind)).toEqual(['$', '*', 'K', 'Y', 'M', 'T', 'j']);
  });
});

describe('header parsers', () => {
  const grid = ['---', '#########', '#.......#', '#########'];
  const withHeader = (...header: string[]) => parseLevel([...header, ...grid].join('\n'));

  it('parses links, chests, secrets and dark areas', () => {
    const l = withHeader(
      'links: 1,1>5,1; 2,1>3,1',
      'chests: 2,1=points:2000; 3,1=armour; 4,1=relic; 5,1=weapon:flask',
      'secrets: 1=1,1,3,2; 13=0,0,1,1',
      'dark: 2,1,4,1; 0,0,1,1',
    );
    expect(parseLinks(l)).toEqual([[1, 1, 5, 1], [2, 1, 3, 1]]);
    expect([...parseChests(l)]).toEqual([
      ['2,1', { kind: 'points', points: 2000 }],
      ['3,1', { kind: 'armour' }],
      ['4,1', { kind: 'relic' }],
      ['5,1', { kind: 'weapon', weapon: 'flask' }],
    ]);
    expect([...parseSecrets(l)]).toEqual([[1, { x: 1, y: 1, w: 3, h: 2 }], [13, { x: 0, y: 0, w: 1, h: 1 }]]);
    expect(parseDark(l)).toEqual([{ x: 2, y: 1, w: 4, h: 1 }, { x: 0, y: 0, w: 1, h: 1 }]);
  });

  it('gives empty results without the keys', () => {
    const l = withHeader('name: plain');
    expect(parseLinks(l)).toEqual([]);
    expect(parseChests(l).size).toBe(0);
    expect(parseSecrets(l).size).toBe(0);
    expect(parseDark(l)).toEqual([]);
  });

  it('throws naming the header line when an entry is malformed', () => {
    expect(() => parseLinks(withHeader('links: 1,1-5,1'))).toThrow(/"links".*1,1-5,1/);
    expect(() => parseLinks(withHeader('links: 1,1>5'))).toThrow(/"links"/);
    expect(() => parseLinks(withHeader('links: 1,1>50,1'))).toThrow(/"links"/);
    expect(() => parseChests(withHeader('chests: 2,1=gold'))).toThrow(/"chests".*gold/);
    expect(() => parseChests(withHeader('chests: 2,1=weapon:axe'))).toThrow(/"chests"/);
    expect(() => parseChests(withHeader('chests: 2,1=points:x'))).toThrow(/"chests"/);
    expect(() => parseChests(withHeader('chests: 2,1=armour; 2,1=relic'))).toThrow(/"chests"/);
    expect(() => parseSecrets(withHeader('secrets: 14=1,1,1,1'))).toThrow(/"secrets"/);
    expect(() => parseSecrets(withHeader('secrets: 0=1,1,1,1'))).toThrow(/"secrets"/);
    expect(() => parseSecrets(withHeader('secrets: 1=1,1,0,1'))).toThrow(/"secrets"/);
    expect(() => parseSecrets(withHeader('secrets: 1=1,1,1'))).toThrow(/"secrets"/);
    expect(() => parseDark(withHeader('dark: 1,1,2'))).toThrow(/"dark"/);
  });
});

describe('inscriptions and the nod letters', () => {
  it('parses inscriptions', () => {
    const rows = ['.'.repeat(12), '.'.repeat(12), '.'.repeat(12), '.'.repeat(12), '.'.repeat(12)];
    const l = parseLevel(['inscriptions: 3,4=The door remembers; 9,2=Seven steps', '---', ...rows].join('\n'));
    expect(parseInscriptions(l)).toEqual([
      { x: 3, y: 4, text: 'The door remembers' },
      { x: 9, y: 2, text: 'Seven steps' },
    ]);
    expect(parseInscriptions(parseLevel(['---', ...rows].join('\n')))).toEqual([]);
  });

  it('rejects an inscription outside the level or without text', () => {
    expect(() => parseInscriptions(parseLevel(['inscriptions: 40,0=Far', '---', '....'].join('\n')))).toThrow();
    expect(() => parseInscriptions(parseLevel(['inscriptions: 1,0=', '---', '....'].join('\n')))).toThrow();
  });

  it('new decor letters stay out of the simulation', () => {
    const base = ['#P.....E#', '#.......#', '#SRh$..k#', '#=======#'];
    const withLetters = base.map((r, i) => (i === 1 ? '#aJdeIUy#' : r));
    const withLetters2 = base.map((r, i) => (i === 1 ? '#QOV....#' : r));
    for (const [rows, letters] of [[withLetters, 'aJdeIUy'], [withLetters2, 'QOV']] as const) {
      const plain = parseLevel(['---', ...base].join('\n'));
      const marked = parseLevel(['---', ...rows].join('\n'));
      expect(Array.from(marked.tiles)).toEqual(Array.from(plain.tiles));
      expect(marked.entities).toEqual(plain.entities);
      expect(marked.props).toEqual(plain.props);
      expect(marked.decor.map((d) => d.kind).join('')).toBe(letters);
    }
  });
});
