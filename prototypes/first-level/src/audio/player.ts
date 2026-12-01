/**
 * Plays the sound effects through Web Audio.
 *
 * Rendering starts when the player is created (the title screen). Given a `render` function (the
 * render worker), the recipes render there; without one, a slice of recipes per animation frame on
 * the main thread, because all of them take far longer than a frame (about 0.3 s in Node and 0.6 to
 * 0.9 s in browsers). They render at 48 kHz like the exported WAV files and MAM's reference renders;
 * Web Audio resamples when the device runs at another rate. A sound wanted before it has arrived
 * renders at once on the main thread. The audio context is created on the first user gesture
 * (browsers keep audio locked until then); the MAM renders are fetched and decoded at that moment.
 * Disabled (`?mute`, lab mode, no Web Audio), every call is a no-op. Nothing here throws into the
 * game loop.
 */
import type { Screen } from '../app/flow';
import {
  DEFAULT_DURATION_MS,
  MAM_URLS,
  RECIPES,
  SFX_SAMPLE_RATE as SAMPLE_RATE,
  isPlaceholder,
  renderSfx,
  resolveSound,
  type SfxSamples,
} from './sfx';
import { createCueTracker, type CueView } from './table';

const MAX_VOICES = 3;
const MASTER_GAIN = 0.8;
/** Largest playback-rate change per sound, up or down. */
const PITCH_SPREAD = 0.03;
/** How fast a stolen voice fades out, in seconds. */
const STEAL_FADE = 0.01;
/** Rendering time per animation frame; a slice always renders at least one recipe. */
const RENDER_SLICE_MS = 4;

export interface SfxPlayer {
  /** Creates the audio context and loads the MAM renders, or resumes a suspended context. Call on a user gesture. */
  unlock(): void;
  /** Plays the sounds of the world's latest tick and of a screen just entered. Call once per loop tick. */
  tick(w: CueView, screen: Screen): void;
  /** Plays one sound now, at `rate` times its speed. */
  play(id: string, rate?: number): void;
  /** True unless a MAM render replaces the sound. */
  isPlaceholder(id: string): boolean;
  /** The audio context once it exists, for the music. */
  context(): AudioContext | null;
}

/** Playback rate in [0.97, 1.03] from a hash of (tick, index), so a tick always sounds the same. */
export function pitchRate(tick: number, index: number): number {
  let h = Math.imul(tick ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(index + 1, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  h ^= h >>> 16;
  return 1 + ((h >>> 0) / 0xffffffff - 0.5) * 2 * PITCH_SPREAD;
}

/** The playing voices of each sound id, oldest first, at most `max` per id. */
export class VoicePool<T> {
  private readonly voices = new Map<string, T[]>();

  constructor(private readonly max: number) {}

  /** Adds a voice. Returns the oldest voice of the id when that makes one too many; the caller stops it. */
  add(id: string, voice: T): T | undefined {
    const list = this.voices.get(id) ?? [];
    list.push(voice);
    this.voices.set(id, list);
    return list.length > this.max ? list.shift() : undefined;
  }

  remove(id: string, voice: T): void {
    const list = this.voices.get(id);
    const i = list?.indexOf(voice) ?? -1;
    if (i >= 0) list!.splice(i, 1);
  }

  count(id: string): number {
    return this.voices.get(id)?.length ?? 0;
  }
}

interface Voice {
  src: AudioBufferSourceNode;
  gain: GainNode;
}

const SILENT: SfxPlayer = {
  unlock() {},
  tick() {},
  play() {},
  isPlaceholder: (id) => isPlaceholder(id),
  context: () => null,
};

/**
 * With `enabled` false or without Web Audio the player is silent. Otherwise it starts rendering the
 * recipes at once (through `render` when given), and key, pointer and touch events on `target`
 * unlock it; a gamepad press has no such event, so the game calls `unlock` for it.
 */
export function createSfxPlayer(
  target: Window,
  opts: { enabled: boolean; render?: (id: string) => Promise<SfxSamples> },
): SfxPlayer {
  if (!opts.enabled || typeof AudioContext !== 'function') return SILENT;

  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let failed = false;
  /** Rendered recipes until their first use; then the buffers that play. */
  const samples = new Map<string, SfxSamples>();
  const buffers = new Map<string, AudioBuffer>();
  const pool = new VoicePool<Voice>(MAX_VOICES);
  const cues = createCueTracker();

  // Recipes still to render, shortest (the small, frequent sounds) first, and the time spent so far.
  const length = (id: string): number => RECIPES[id].durationMs ?? DEFAULT_DURATION_MS;
  const pending = Object.keys(RECIPES)
    .filter((id) => resolveSound(id)?.kind === 'recipe')
    .sort((a, b) => length(a) - length(b));
  let renderMs = 0;
  let rendered = 0;

  const render = (id: string): void => {
    const t0 = performance.now();
    try {
      samples.set(id, renderSfx(RECIPES[id], SAMPLE_RATE));
      rendered++;
    } catch {
      // A recipe that cannot render stays silent.
    }
    renderMs += performance.now() - t0;
  };

  /**
   * Renders the recipes a few milliseconds per animation frame. Done, it records a `sfx-render`
   * performance measure: wall time since the player was created, with the time spent rendering and
   * the number of recipes rendered in `detail`.
   */
  const renderInSlices = (start: number): void => {
    const until = performance.now() + RENDER_SLICE_MS;
    while (pending.length > 0) {
      render(pending.shift()!);
      if (performance.now() >= until) break;
    }
    if (pending.length > 0) {
      requestAnimationFrame(() => renderInSlices(start));
      return;
    }
    try {
      const detail = { renderMs: Math.round(renderMs), sounds: rendered };
      performance.measure('sfx-render', { start, end: performance.now(), detail });
    } catch {
      // Older browsers lack measure options; the measure is only informative.
    }
  };

  /** The buffer of a sound, made from its samples on first use; a recipe whose turn has not come renders now. */
  const bufferOf = (c: AudioContext, id: string): AudioBuffer | undefined => {
    const made = buffers.get(id);
    if (made !== undefined) return made;
    const i = pending.indexOf(id);
    if (i >= 0) {
      pending.splice(i, 1);
      render(id);
    }
    const s = samples.get(id);
    if (s === undefined) return undefined;
    const buffer = c.createBuffer(2, Math.max(1, s.left.length), SAMPLE_RATE);
    buffer.copyToChannel(s.left, 0);
    buffer.copyToChannel(s.right, 1);
    buffers.set(id, buffer);
    samples.delete(id);
    return buffer;
  };

  /** Fetches and decodes the MAM renders. One that cannot be loaded falls back to its recipe. */
  const loadMam = (c: AudioContext): void => {
    for (const [id, url] of Object.entries(MAM_URLS)) {
      fetch(url)
        .then((r) => r.arrayBuffer())
        .then((data) => c.decodeAudioData(data))
        .then((buffer) => buffers.set(id, buffer))
        .catch(() => {
          if (RECIPES[id] !== undefined) render(id);
        });
    }
  };

  const unlock = (): void => {
    if (failed) return;
    try {
      if (ctx === null) {
        const c = new AudioContext();
        master = c.createGain();
        master.gain.value = MASTER_GAIN;
        master.connect(c.destination);
        ctx = c;
        loadMam(c);
      }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    } catch {
      failed = true;
      ctx = null;
    }
  };

  const play = (id: string, rate = 1): void => {
    const c = ctx;
    if (c === null || master === null || c.state !== 'running') return;
    try {
      const buffer = bufferOf(c, id);
      if (buffer === undefined) return;
      const src = c.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.value = rate;
      const gain = c.createGain();
      src.connect(gain).connect(master);
      const voice: Voice = { src, gain };
      src.onended = () => {
        pool.remove(id, voice);
        gain.disconnect();
      };
      const stolen = pool.add(id, voice);
      if (stolen !== undefined) {
        stolen.gain.gain.setTargetAtTime(0, c.currentTime, STEAL_FADE / 3);
        stolen.src.stop(c.currentTime + STEAL_FADE);
      }
      src.start();
    } catch {
      // A sound that cannot play is skipped.
    }
  };

  for (const type of ['keydown', 'pointerdown', 'touchend']) target.addEventListener(type, unlock, { capture: true });
  if (opts.render !== undefined) {
    // Each recipe arrives from the worker, unless it was wanted earlier and rendered here.
    for (const id of [...pending]) {
      opts.render(id).then(
        (s) => {
          const i = pending.indexOf(id);
          if (i < 0) return;
          pending.splice(i, 1);
          samples.set(id, s);
          rendered++;
        },
        () => {}, // stays pending and renders here when wanted
      );
    }
  } else {
    const created = performance.now();
    requestAnimationFrame(() => renderInSlices(created));
  }

  return {
    unlock,
    tick(w, screen) {
      const ids = cues(w, screen);
      for (let i = 0; i < ids.length; i++) play(ids[i], pitchRate(w.tick, i));
    },
    play,
    isPlaceholder: (id) => isPlaceholder(id),
    context: () => ctx,
  };
}
