import { afterEach, describe, expect, test, vi } from 'vitest';
import { DEFAULT_VOLUMES, createMixer, volumeGain } from '../../src/audio/mixer';

describe('volume curve', () => {
  test('0 is silent, 10 is full, and every step is louder than the one below', () => {
    expect(volumeGain(0)).toBe(0);
    expect(volumeGain(10)).toBe(1);
    for (let v = 1; v <= 10; v++) expect(volumeGain(v)).toBeGreaterThan(volumeGain(v - 1));
    // Perceptual: the middle of the dial is well under half the gain.
    expect(volumeGain(5)).toBeLessThan(0.5);
    expect(volumeGain(5)).toBeGreaterThan(0.2);
  });

  test('out of range and broken settings are clamped', () => {
    expect(volumeGain(-3)).toBe(0);
    expect(volumeGain(99)).toBe(1);
    expect(volumeGain(NaN)).toBe(0);
  });

  test('the defaults are master 8, music 7, sfx 8, ambience 6', () => {
    expect(DEFAULT_VOLUMES).toEqual({ master: 8, music: 7, sfx: 8, ambience: 6 });
  });
});

class FakeParam {
  value = 1;
  setTargetAtTime(v: number): void {
    this.value = v;
  }
}
class FakeNode {
  outputs: FakeNode[] = [];
  gain = new FakeParam();
  connect<T extends FakeNode>(n: T): T {
    this.outputs.push(n);
    return n;
  }
}
class FakeContext {
  static created = 0;
  state = 'suspended';
  currentTime = 0;
  destination = new FakeNode();
  constructor() {
    FakeContext.created++;
  }
  createGain(): FakeNode {
    return new FakeNode();
  }
  resume(): Promise<void> {
    this.state = 'running';
    return Promise.resolve();
  }
}

/** A window that records its listeners. */
function fakeWindow() {
  const listeners = new Map<string, () => void>();
  const doc = { hidden: false, addEventListener: () => {} };
  const win = {
    document: doc,
    addEventListener: (type: string, fn: () => void) => listeners.set(type, fn),
  } as unknown as Window;
  return { win, press: (type: string) => listeners.get(type)!() };
}

describe('mixer', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    FakeContext.created = 0;
  });

  test('disabled, or without Web Audio, there is no graph and no trace on the window', () => {
    vi.stubGlobal('AudioContext', FakeContext);
    const off = fakeWindow();
    const m = createMixer(off.win, { enabled: false });
    m.unlock();
    expect(m.context()).toBeNull();
    expect(m.bus('sfx')).toBeNull();
    expect(FakeContext.created).toBe(0);
    expect(off.win.__audio).toBeUndefined();

    vi.stubGlobal('AudioContext', undefined);
    const none = fakeWindow();
    expect(() => createMixer(none.win, { enabled: true }).unlock()).not.toThrow();
    expect(none.win.__audio).toBeUndefined();
  });

  test('a key press creates the graph once: buses into master, volumes through the curve', () => {
    vi.stubGlobal('AudioContext', FakeContext);
    const { win, press } = fakeWindow();
    const m = createMixer(win, { enabled: true, debug: true });
    const seen: unknown[] = [];
    m.onUnlock((c) => seen.push(c));
    expect(win.__audio).toEqual({ unlocked: false, buses: [] });
    expect(m.bus('music')).toBeNull();

    press('keydown');
    press('pointerdown');
    expect(FakeContext.created).toBe(1);
    expect(seen).toHaveLength(1);
    expect(win.__audio).toEqual({ unlocked: true, buses: ['master', 'music', 'sfx', 'ambience'] });

    const ctx = m.context() as unknown as FakeContext;
    const master = m.bus('master') as unknown as FakeNode;
    expect(master.outputs).toEqual([ctx.destination]);
    for (const name of ['music', 'sfx', 'ambience'] as const) {
      expect((m.bus(name) as unknown as FakeNode).outputs).toEqual([master]);
    }
    expect(master.gain.value).toBe(volumeGain(8));
    expect((m.bus('ambience') as unknown as FakeNode).gain.value).toBe(volumeGain(6));

    m.setVolume('sfx', 3);
    expect((m.bus('sfx') as unknown as FakeNode).gain.value).toBe(volumeGain(3));
    expect(m.volume('sfx')).toBe(3);
    m.setVolume('sfx', 50);
    expect(m.volume('sfx')).toBe(10);

    // A listener added after the unlock hears it at once.
    let late = false;
    m.onUnlock(() => (late = true));
    expect(late).toBe(true);
  });

  test('a context that fails to start leaves silence, not an error', () => {
    vi.stubGlobal(
      'AudioContext',
      class {
        constructor() {
          throw new Error('no device');
        }
      },
    );
    const { win, press } = fakeWindow();
    const m = createMixer(win, { enabled: true, debug: true });
    expect(() => press('keydown')).not.toThrow();
    expect(m.context()).toBeNull();
    expect(win.__audio).toEqual({ unlocked: false, buses: [] });
  });

  test('window.__audio exists only with the debug option', () => {
    vi.stubGlobal('AudioContext', FakeContext);
    const { win, press } = fakeWindow();
    createMixer(win, { enabled: true });
    press('keydown');
    expect(win.__audio).toBeUndefined();
  });

  test('resume (the gamepad path) never creates the context, but wakes one a key press made', () => {
    vi.stubGlobal('AudioContext', FakeContext);
    const { win, press } = fakeWindow();
    const m = createMixer(win, { enabled: true, debug: true });
    m.resume();
    expect(FakeContext.created).toBe(0);
    expect(m.context()).toBeNull();
    expect(win.__audio).toEqual({ unlocked: false, buses: [] });

    press('keydown');
    const ctx = m.context() as unknown as FakeContext;
    ctx.state = 'suspended';
    m.resume();
    expect(ctx.state).toBe('running');
    expect(FakeContext.created).toBe(1);
  });

  test('focus resumes a suspended context', () => {
    vi.stubGlobal('AudioContext', FakeContext);
    const { win, press } = fakeWindow();
    const m = createMixer(win, { enabled: true });
    press('keydown');
    const ctx = m.context() as unknown as FakeContext;
    ctx.state = 'suspended';
    press('focus');
    expect(ctx.state).toBe('running');
  });
});
