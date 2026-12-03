import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { padToActions } from '../../src/app/gamepad';
import { trackKeyboard } from '../../src/app/keyboard';
import { decodeInputs, type Replay } from '../../src/replay/replay';
import { A } from '../../src/sim/input';
import { parseLevel } from '../../src/sim/level';
import { createWorld, step, type World } from '../../src/sim/world';

const ROOM = readFileSync(new URL('../../levels/test-room.txt', import.meta.url), 'utf8');
const BOTH = A.Jump | A.Throw;

function keyboard() {
  const target = new EventTarget();
  const keys = trackKeyboard(target as Window);
  const key = (type: 'keydown' | 'keyup', code: string, repeat = false) => {
    target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { code, repeat }));
  };
  return { target, key, sample: () => keys.sample() };
}

function room() {
  return createWorld(parseLevel(ROOM), 1, { jumpMode: 'fixed' });
}

function actions(world: World, input: number) {
  step(world, input);
  return world.events.map((e) => e.type).filter((type) => type === 'jump' || type === 'throw');
}

describe('jump and throw in one simulation tick', () => {
  it('pins the reference take-off, spear impact and landing for the C++ test room', () => {
    const url = new URL('../../replays/running-jump-throw.json', import.meta.url);
    const replay: Replay = JSON.parse(readFileSync(url, 'utf8'));
    const world = createWorld(parseLevel(ROOM), replay.seed, replay.options);
    const events = [];
    for (const mask of decodeInputs(replay.inputs)) {
      step(world, mask);
      for (const event of world.events) events.push([world.tick, event.type]);
    }
    expect(world.tick).toBe(48);
    expect(events).toEqual([[3, 'jump'], [3, 'throw'], [31, 'spearStick'], [38, 'land']]);
  });

  it.each([
    ['standing, jump first', '', 'KeyZ', 'KeyX'],
    ['standing, throw first', '', 'KeyX', 'KeyZ'],
    ['moving, jump first', 'ArrowRight', 'Space', 'KeyJ'],
    ['moving, throw first', 'ArrowRight', 'KeyJ', 'Space'],
  ])('%s', (_name, direction, first, second) => {
    const world = room();
    const keys = keyboard();
    if (direction) keys.key('keydown', direction);
    step(world, keys.sample());
    const x = world.hero.body.x;
    keys.key('keydown', first);
    keys.key('keydown', second);
    const input = keys.sample();
    expect(input).toBe(BOTH | (direction ? A.Right : 0));
    expect(actions(world, input)).toEqual(['jump', 'throw']);
    expect(world.hero.body.onGround).toBe(false);
    expect(world.projectiles.map(p => p.kind)).toEqual(['spear']);
    if (direction) expect(world.hero.body.x).toBeGreaterThan(x);
  });

  it('delivers taps between ticks together, exactly once', () => {
    const keys = keyboard();
    const world = room();
    for (const code of ['Space', 'KeyJ']) {
      keys.key('keydown', code);
      keys.key('keyup', code);
    }
    const first = keys.sample();
    expect(first).toBe(BOTH);
    expect(actions(world, first)).toEqual(['jump', 'throw']);
    expect(keys.sample()).toBe(0);
  });

  it.each([['KeyZ', A.Throw], ['KeyX', A.Jump]] as const)(
    'releasing %s keeps the other action held without firing it again',
    (released, held) => {
      const keys = keyboard();
      const world = room();
      keys.key('keydown', 'KeyZ');
      keys.key('keydown', 'KeyX');
      expect(actions(world, keys.sample())).toEqual(['jump', 'throw']);
      keys.key('keyup', released);
      // Exercise the held action beyond both the throw cooldown and the next landing.
      for (let tick = 0; tick < 90; tick++) {
        const input = keys.sample();
        expect(input).toBe(held);
        expect(actions(world, input)).toEqual([]);
      }
    },
  );

  it('maps C onto the same two action bits while moving', () => {
    const keys = keyboard();
    const world = room();
    keys.key('keydown', 'KeyD');
    keys.key('keydown', 'KeyC');
    keys.key('keyup', 'KeyC');
    const input = keys.sample();
    expect(input).toBe(A.Right | BOTH);
    expect(actions(world, input)).toEqual(['jump', 'throw']);
    expect(keys.sample()).toBe(A.Right);
  });

  it('keeps K as weapon swap when tapped between ticks alongside C', () => {
    const keys = keyboard();
    for (const code of ['KeyK', 'KeyC']) {
      keys.key('keydown', code);
      keys.key('keyup', code);
    }
    expect(keys.sample()).toBe(A.Swap | BOTH);
    expect(keys.sample()).toBe(0);
  });

  it('drops held and pending actions on blur and ignores an auto-repeat', () => {
    const keys = keyboard();
    keys.key('keydown', 'ArrowRight');
    keys.key('keydown', 'KeyC');
    keys.key('keyup', 'KeyC');
    keys.target.dispatchEvent(new Event('blur'));
    keys.key('keydown', 'KeyC', true);
    expect(keys.sample()).toBe(0);
    keys.key('keydown', 'KeyC');
    expect(keys.sample()).toBe(BOTH);
  });

  it('feeds standard gamepad A+B through the same simulation input', () => {
    const input = padToActions({ buttons: [{ pressed: true }, { pressed: true }], axes: [0, 0] });
    expect(input).toBe(BOTH);
    expect(actions(room(), input)).toEqual(['jump', 'throw']);
  });
});
