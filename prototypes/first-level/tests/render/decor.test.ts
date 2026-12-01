import { describe, expect, it } from 'vitest';
import { noAssets } from '../../src/render/assets';
import { decorFor, drawDecor, type Decor } from '../../src/render/decor';
import type { Renderer, Tex } from '../../src/render/gl';
import { parseLevel, T, zoneAt, type Level } from '../../src/sim/level';

/** A floor of two solid rows under open air, 160 tiles long; the zones change along it. */
function longLevel(zones: string): Level {
  const rows = ['.'.repeat(160), '.'.repeat(160), '.'.repeat(160), '.'.repeat(160), '.'.repeat(160), '#'.repeat(160), '#'.repeat(160)];
  return parseLevel([`zones: ${zones}`, '---', ...rows].join('\n'));
}

describe('crimson ivy and banners', () => {
  const level = longLevel('gate:0, cloister:40, shrine:80, bridge:100, arena:130');
  const decor = decorFor(level);
  const of = (k: string): Decor[] => decor.filter((d) => d.kind === k);
  const solid = (tx: number, ty: number): boolean => tx >= 0 && ty >= 0 && tx < level.w && ty < level.h && level.tiles[ty * level.w + tx] === T.Solid;

  it('is deterministic', () => {
    expect(decorFor(level)).toEqual(decor);
  });

  it('puts ivy over the top of walls in the monastery zones only', () => {
    expect(of('ivy').length).toBeGreaterThan(10);
    for (const d of of('ivy')) {
      expect(['gate', 'cloister', 'shrine']).toContain(zoneAt(level, Math.floor(d.x / 16)));
      expect(d.variant).toBeGreaterThanOrEqual(0);
      expect(d.variant).toBeLessThan(8);
      // Over a wall top: the tile under its edge is solid and the one above is open.
      if (d.variant < 4) {
        expect(solid(Math.floor(d.x / 16), d.y / 16)).toBe(true);
        expect(solid(Math.floor(d.x / 16), d.y / 16 - 1)).toBe(false);
      }
    }
  });

  it('hangs ivy from undersides: the wall above the edge, open air below it', () => {
    const roof = parseLevel(['zones: gate:0', '---', '.'.repeat(60), '#'.repeat(60), '.'.repeat(60), '.'.repeat(60), '#'.repeat(60)].join('\n'));
    const hung = decorFor(roof).filter((d) => d.kind === 'ivy' && d.variant >= 4);
    expect(hung.length).toBeGreaterThan(3);
    for (const d of hung) {
      const tx = Math.floor(d.x / 16);
      expect(roof.tiles[(d.y / 16 - 1) * roof.w + tx]).toBe(T.Solid);
      expect(roof.tiles[(d.y / 16) * roof.w + tx]).toBe(T.Empty);
    }
  });

  it('stands banners on the floor with air around the pole, spaced apart, in the monastery only', () => {
    const banners = of('banner');
    expect(banners.length).toBeGreaterThan(3);
    for (const b of banners) {
      const tx = Math.floor(b.x / 16);
      const floorRow = b.y / 16;
      expect(['gate', 'cloister', 'shrine']).toContain(zoneAt(level, tx));
      expect(solid(tx, floorRow)).toBe(true);
      for (let k = 1; k <= 3; k++) expect(solid(tx, floorRow - 1 - k)).toBe(false);
      expect(b.variant === 0 || b.variant === 1).toBe(true);
    }
    const cols = banners.map((b) => Math.floor(b.x / 16)).sort((a, b) => a - b);
    for (let i = 1; i < cols.length; i++) expect(cols[i] - cols[i - 1]).toBeGreaterThanOrEqual(6);
    expect(of('torch')).toHaveLength(0);
  });

  it('keeps banners away from marked torches', () => {
    const torchRow = '.'.repeat(40) + 'i' + '.'.repeat(39);
    const marked = parseLevel(['zones: gate:0', '---', '.'.repeat(80), '.'.repeat(80), torchRow, '.'.repeat(80), '.'.repeat(80), '#'.repeat(80), '#'.repeat(80)].join('\n'));
    const banners = decorFor(marked).filter((d) => d.kind === 'banner');
    expect(banners.length).toBeGreaterThan(0);
    for (const b of banners) expect(Math.abs(Math.floor(b.x / 16) - 40)).toBeGreaterThan(1);
  });

  it('draws ivy as one cell and a banner as a cloth on a pole of three cells, from inside the sheet', () => {
    for (const d of [1, 2] as const) {
      const sprites: { tex: Tex; sx: number; sy: number; sw: number; sh: number }[] = [];
      const r = {
        density: d,
        grid: { w: 320 * d, h: 180 * d },
        view: { w: 320, h: 180 },
        createTexture: (img: ImageData): Tex => ({ tex: {} as WebGLTexture, w: img.width, h: img.height }),
        sprite: (tex: Tex, sx: number, sy: number, sw: number, sh: number) => sprites.push({ tex, sx, sy, sw, sh }),
        rect: () => undefined,
      } as unknown as Renderer;
      const one: Decor[] = [{ kind: 'banner', x: 100, y: 96, variant: 1, flip: false }];
      drawDecor(r, level, noAssets(d), one, 0, 0, 0);
      // The pole's foot and middle, and the cloth.
      expect(sprites).toHaveLength(3);
      sprites.length = 0;
      const ivy: Decor[] = [{ kind: 'ivy', x: 100, y: 96, variant: 2, flip: true }];
      drawDecor(r, level, noAssets(d), ivy, 0, 0, 0);
      expect(sprites).toHaveLength(1);
      for (const s of sprites) {
        expect(s.sx + s.sw).toBeLessThanOrEqual(s.tex.w);
        expect(s.sy + s.sh).toBeLessThanOrEqual(s.tex.h);
      }
    }
  });
});
