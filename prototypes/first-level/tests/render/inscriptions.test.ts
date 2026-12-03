import { describe, expect, it } from 'vitest';
import {
  createInscriptionMemory,
  drawInscriptions,
  inscriptionAlpha,
  INSCRIPTION_FADE_TICKS,
  updateInscriptions,
  wrapText,
} from '../../src/render/inscriptions';
import type { Renderer } from '../../src/render/gl';
import { px } from '../../src/sim/fixed';
import { parseLevel } from '../../src/sim/level';
import type { Body } from '../../src/sim/physics';
import type { World } from '../../src/sim/world';

const INS = { x: 10, y: 5, text: 'The door remembers' };
const TILE = 16;

/** A 10 x 14 body whose centre is at tile centre (tx, ty) plus a pixel offset. */
function heroAt(tx: number, ty: number, dx = 0, dy = 0): Body {
  const cx = tx * TILE + 8 + dx;
  const cy = ty * TILE + 8 + dy;
  return { x: px(cx - 5), y: px(cy - 7), w: px(10), h: px(14), vx: 0, vy: 0, onGround: true, onLadder: false };
}

describe('inscriptionAlpha', () => {
  it('is 0 when the hero is 2 tiles away horizontally, however long he stands', () => {
    expect(inscriptionAlpha(heroAt(12, 5), INS, 100)).toBe(0);
  });
  it('is 0 when he is more than 2 tiles above or below', () => {
    expect(inscriptionAlpha(heroAt(10, 8), INS, 100)).toBe(0);
    expect(inscriptionAlpha(heroAt(10, 7), INS, 100)).toBe(1);
  });
  it('rises to 1 within 12 ticks on its tile', () => {
    expect(inscriptionAlpha(heroAt(10, 5), INS, 0)).toBe(0);
    expect(inscriptionAlpha(heroAt(10, 5), INS, 6)).toBeCloseTo(0.5);
    expect(inscriptionAlpha(heroAt(10, 5), INS, INSCRIPTION_FADE_TICKS)).toBe(1);
  });
});

describe('inscription memory', () => {
  it('fades in while he stands there and back to 0 when he leaves', () => {
    const mem = createInscriptionMemory();
    const seen = (): number => mem.get('10,5')?.alpha ?? 0;
    let tick = 0;
    updateInscriptions(mem, [INS], heroAt(12, 5), tick++);
    expect(seen()).toBe(0);
    for (let i = 0; i < INSCRIPTION_FADE_TICKS; i++) updateInscriptions(mem, [INS], heroAt(10, 5), tick++);
    expect(seen()).toBe(1);
    for (let i = 0; i < INSCRIPTION_FADE_TICKS; i++) updateInscriptions(mem, [INS], heroAt(13, 5), tick++);
    expect(seen()).toBe(0);
  });

  it('steps once per tick however often it is asked', () => {
    const mem = createInscriptionMemory();
    updateInscriptions(mem, [INS], heroAt(12, 5), 0);
    updateInscriptions(mem, [INS], heroAt(10, 5), 1);
    updateInscriptions(mem, [INS], heroAt(10, 5), 1);
    expect(mem.get('10,5')?.alpha).toBeCloseTo(1 / INSCRIPTION_FADE_TICKS);
  });
});

describe('wrapText', () => {
  it('wraps to the width and never splits a short word', () => {
    const lines = wrapText('The door remembers every hand that ever opened it', 160);
    expect(lines.length).toBeGreaterThan(1);
    for (const l of lines) expect(l.length * 6 - 1).toBeLessThanOrEqual(160);
    expect(lines.join(' ')).toBe('The door remembers every hand that ever opened it');
  });
});

describe('drawInscriptions', () => {
  it('draws nothing while the alpha is 0 and a plate with text once shown', () => {
    const rects: number[][] = [];
    const r = { density: 1, grid: { w: 320, h: 180 }, view: { w: 320, h: 180 }, rect: (...a: number[]) => rects.push(a) } as unknown as Renderer;
    const rows = Array.from({ length: 8 }, () => '.'.repeat(20));
    const level = parseLevel(['inscriptions: 10,5=The door remembers', '---', ...rows].join('\n'));
    const world = (hero: Body, tick: number): World => ({ level, tick, hero: { body: hero } }) as unknown as World;
    const mem = createInscriptionMemory();
    drawInscriptions(r, world(heroAt(14, 5), 0), 0, 0, mem);
    expect(rects).toHaveLength(0);
    for (let i = 1; i <= INSCRIPTION_FADE_TICKS; i++) drawInscriptions(r, world(heroAt(10, 5), i), 0, 0, mem);
    rects.length = 0;
    drawInscriptions(r, world(heroAt(10, 5), INSCRIPTION_FADE_TICKS + 1), 0, 0, mem);
    expect(rects.length).toBeGreaterThan(5);
  });
});
