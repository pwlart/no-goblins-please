/**
 * The one place that owns the audio context and its graph:
 *
 *   music, sfx, ambience -> master -> speakers
 *
 * Each bus has a volume from 0 to 10 (defaults: master 8, music 7, sfx 8, ambience 6), mapped to a
 * gain by a perceptual curve (`volumeGain`). The players connect to their bus and know nothing else.
 *
 * Browsers keep audio locked until a user gesture: a key press, a pointer press or a touch on the
 * window creates the context (the listeners exist from page load, so the first press anywhere counts,
 * the loading screen included). A gamepad press is not a user activation in browsers, so it must not
 * create the context (Chrome logs an autoplay warning, and the context would stay suspended); the
 * game calls `resume` for it, which only wakes a context that a key, pointer or touch press made. So
 * a player who has only touched the gamepad hears nothing until the first key or pointer press. The
 * context also resumes when the window gets focus or the page becomes visible again.
 *
 * Disabled (`?mute`, lab mode) or without Web Audio there is no graph and every call is a no-op;
 * nothing here throws into the game.
 */

export type BusName = 'master' | 'music' | 'sfx' | 'ambience';

export const BUS_NAMES: readonly BusName[] = ['master', 'music', 'sfx', 'ambience'];

export const DEFAULT_VOLUMES: Readonly<Record<BusName, number>> = { master: 8, music: 7, sfx: 8, ambience: 6 };

export const MAX_VOLUME = 10;

/** Exponent of the volume curve: steps are about equally loud to the ear, 0 is silent. */
const CURVE = 1.5;

/** Gain for a volume setting; out of range or non-numeric settings are clamped to 0 to 10. */
export function volumeGain(volume: number): number {
  if (!Number.isFinite(volume)) return 0;
  const v = Math.min(MAX_VOLUME, Math.max(0, volume));
  return Math.pow(v / MAX_VOLUME, CURVE);
}

/** For the e2e and debugging: whether the page has unlocked audio, and which buses exist. Only with `debug`, and not when muted. */
export interface AudioDebug {
  unlocked: boolean;
  buses: BusName[];
}

declare global {
  interface Window {
    __audio?: AudioDebug;
  }
}

export interface Mixer {
  /** Creates the context and the buses, or resumes a suspended context. Call on a user gesture. */
  unlock(): void;
  /** Resumes a suspended context; does nothing before one exists, so it is safe without a user gesture. */
  resume(): void;
  /** Calls `fn` with the context once it exists (at once when it already does). */
  onUnlock(fn: (ctx: AudioContext) => void): void;
  /** The audio context once it exists. */
  context(): AudioContext | null;
  /** The node a player connects its output to; null before the context exists. */
  bus(name: BusName): AudioNode | null;
  setVolume(name: BusName, volume: number): void;
  volume(name: BusName): number;
}

const SILENT: Mixer = {
  unlock() {},
  resume() {},
  onUnlock() {},
  context: () => null,
  bus: () => null,
  setVolume() {},
  volume: (name) => DEFAULT_VOLUMES[name],
};

/**
 * `target` hears the gestures. With `enabled` false or without Web Audio the mixer is silent and leaves no trace.
 * With `debug` it publishes `window.__audio`.
 */
export function createMixer(target: Window, opts: { enabled: boolean; debug?: boolean }): Mixer {
  if (!opts.enabled || typeof AudioContext !== 'function') return SILENT;

  const volumes: Record<BusName, number> = { ...DEFAULT_VOLUMES };
  const gains = new Map<BusName, GainNode>();
  const waiting: ((ctx: AudioContext) => void)[] = [];
  let ctx: AudioContext | null = null;
  let failed = false;
  const debug: AudioDebug = { unlocked: false, buses: [] };
  if (opts.debug === true) target.__audio = debug;

  const apply = (name: BusName): void => {
    const g = gains.get(name);
    if (g === undefined || ctx === null) return;
    try {
      g.gain.setTargetAtTime(volumeGain(volumes[name]), ctx.currentTime, 0.02);
    } catch {
      g.gain.value = volumeGain(volumes[name]);
    }
  };

  const unlock = (): void => {
    if (failed) return;
    try {
      if (ctx === null) {
        const c = new AudioContext();
        const master = c.createGain();
        master.gain.value = volumeGain(volumes.master);
        master.connect(c.destination);
        gains.set('master', master);
        for (const name of BUS_NAMES) {
          if (name === 'master') continue;
          const g = c.createGain();
          g.gain.value = volumeGain(volumes[name]);
          g.connect(master);
          gains.set(name, g);
        }
        ctx = c;
        debug.unlocked = true;
        debug.buses = [...gains.keys()];
        for (const fn of waiting.splice(0)) fn(c);
      }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    } catch {
      failed = true;
      ctx = null;
      gains.clear();
      debug.unlocked = false;
      debug.buses = [];
    }
  };

  const resume = (): void => {
    if (ctx !== null && ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume().catch(() => {});
  };

  for (const type of ['keydown', 'pointerdown', 'touchend']) target.addEventListener(type, unlock, { capture: true });
  target.addEventListener('focus', resume);
  target.document.addEventListener('visibilitychange', () => {
    if (!target.document.hidden) resume();
  });

  return {
    unlock,
    resume,
    onUnlock(fn) {
      if (ctx !== null) fn(ctx);
      else waiting.push(fn);
    },
    context: () => ctx,
    bus: (name) => gains.get(name) ?? null,
    setVolume(name, volume) {
      volumes[name] = Math.min(MAX_VOLUME, Math.max(0, Number.isFinite(volume) ? volume : DEFAULT_VOLUMES[name]));
      apply(name);
    },
    volume: (name) => volumes[name],
  };
}
