/**
 * The ambience: wind and rain loops, thunder after each lightning strike, a distant bell.
 *
 * - Wind plays in every zone, stronger at the cliff and the bridge. Rain follows the level's `rain`
 *   column (and its fade-in), like the drawn rain.
 * - Thunder follows the render-side lightning schedule (`render/weather.ts`): each strike the
 *   screen flashes for is answered 0.3 to 1.5 s later (a delay hashed from the strike's tick, so a
 *   strike always sounds the same and a farther one is a little quieter). The forced strike of the
 *   boss intro is not answered: the intro has its own thunder cue.
 * - In the monastery zones a bell rings far away every 20 to 40 s (gap hashed from the tick).
 * - The sounds themselves are rendered once by `ambience-sounds.ts`, in the render worker (on the
 *   main thread when there is no worker).
 *
 * The scheduling is pure (`createAmbienceDirector`, tested in Node); the player plays the cue on the
 * mixer's ambience bus. Disabled (`?mute`, lab mode, no Web Audio) every call is a no-op, and nothing
 * here throws into the game loop. Each loop starts on its own as soon as its sound is rendered.
 */
import type { Screen } from '../app/flow';
import { rainAmount, type Lightning } from '../render/weather';
import { zoneAt } from '../sim/level';
import { SUB } from '../sim/fixed';
import { TILE } from '../sim/physics';
import type { World } from '../sim/world';
import { hash32 } from '../util/hash';
import { AMBIENCE_SOUND_IDS, renderAmbience, type AmbienceSoundId, type Rendered } from './ambience-sounds';
import type { Mixer } from './mixer';

/** The parts of the world the ambience reads. */
export type AmbienceView = Pick<World, 'level' | 'hero' | 'tick'>;

// ---------------------------------------------------------------------------
// Scheduling (pure)

const TICKS_PER_SECOND = 60;
/** Thunder follows a strike by 0.3 to 1.5 s. */
export const THUNDER_DELAY_MIN = 18;
export const THUNDER_DELAY_MAX = 90;
/** At most this many thunders wait at once; a strike that finds them waiting is not answered. */
export const MAX_PENDING_THUNDER = 2;
/** The bell rings every 20 to 40 s. */
export const BELL_GAP_MIN = 20 * TICKS_PER_SECOND;
export const BELL_GAP_MAX = 40 * TICKS_PER_SECOND;

/** Ticks from the strike at `strikeTick` to its thunder. */
export function thunderDelay(strikeTick: number): number {
  return THUNDER_DELAY_MIN + (hash32(strikeTick ^ 0x7a31c5e9) % (THUNDER_DELAY_MAX - THUNDER_DELAY_MIN + 1));
}

/** Ticks from the bell (or from the hero entering the monastery) at `tick` to the next bell. */
export function bellGap(tick: number): number {
  return BELL_GAP_MIN + (hash32(tick ^ 0x3b9d2e71) % (BELL_GAP_MAX - BELL_GAP_MIN + 1));
}

/** Zones where the bell rings. */
const MONASTERY_ZONES: ReadonlySet<string> = new Set(['gate', 'cloister', 'shrine']);
/** Wind level by zone (0 to 1); the cliff and the bridge are the most exposed. */
const WIND: Readonly<Record<string, number>> = { gate: 0.3, cloister: 0.3, shrine: 0.4, cliff: 0.85, bridge: 1, arena: 0.8 };
const DEFAULT_WIND = 0.3;

export interface AmbienceCue {
  /** Wind and rain loop levels, 0 to 1. */
  wind: number;
  rain: number;
  /** Thunder starts now, with the delay (in ticks) its strike had; null for none. */
  thunder: number | null;
  /** The bell rings now. */
  bell: boolean;
}

/**
 * Returns a function to call once per loop tick with the world, the lightning schedule the renderer
 * runs, and the screen. A tick that goes backwards (a new game) forgets the schedule, and the strike
 * the lightning still shows at that moment.
 */
export function createAmbienceDirector(): (w: AmbienceView, lightning: Lightning, screen: Screen) => AmbienceCue {
  let lastTick = -1;
  let seenStrike: number | null = null;
  /** Thunders still to sound, in the order their strikes came. */
  let pending: { at: number; delay: number }[] = [];
  let bellNext: number | null = null;
  return (w, lightning, screen) => {
    const tick = w.tick;
    if (tick < lastTick) {
      seenStrike = lightning.strike;
      pending = [];
      bellNext = null;
    }
    lastTick = tick;

    const body = w.hero.body;
    const cx = body.x + (body.w >> 1);
    const zone = zoneAt(w.level, Math.floor(cx / TILE));

    if (lightning.strike !== null && lightning.strike !== seenStrike) {
      seenStrike = lightning.strike;
      if (!lightning.forced && pending.length < MAX_PENDING_THUNDER) {
        const delay = thunderDelay(seenStrike);
        pending.push({ at: seenStrike + delay, delay });
      }
    }
    let thunder: number | null = null;
    const due = pending.findIndex((p) => tick >= p.at);
    if (due >= 0) thunder = pending.splice(due, 1)[0].delay;

    let bell = false;
    if (screen === 'play' && MONASTERY_ZONES.has(zone)) {
      if (bellNext === null) bellNext = tick + bellGap(tick);
      else if (tick >= bellNext) {
        bell = true;
        bellNext = tick + bellGap(tick);
      }
    } else {
      bellNext = null;
    }

    const silent = screen === 'ending';
    return {
      wind: silent ? 0 : (WIND[zone] ?? DEFAULT_WIND),
      rain: silent ? 0 : rainAmount(w.level, cx / SUB),
      thunder: silent ? null : thunder,
      bell: silent ? false : bell,
    };
  };
}

// ---------------------------------------------------------------------------
// Player

export interface AmbiencePlayer {
  /** Follows the world and the lightning schedule. Call once per loop tick, after the atmosphere's update. */
  tick(w: AmbienceView, lightning: Lightning, screen: Screen): void;
}

const SILENT: AmbiencePlayer = { tick() {} };

/** Time constant of the loops' level changes (and so of their fade-in), seconds. */
const LEVEL_TIME = 0.8;
/** Thunder's level: the farthest strike (the longest delay) is this much quieter than the nearest. */
const FAR_THUNDER = 0.55;
const BELL_GAIN = 0.7;

type LoopId = 'wind' | 'rain';
const LOOP_IDS: readonly LoopId[] = ['wind', 'rain'];

/**
 * With `enabled` false or without a mixer context the player is silent; it starts rendering when the
 * mixer unlocks. `render` renders a sound off the main thread (the render service); without it the
 * sounds render here, one per timer task, so no frame waits for all of them.
 */
export function createAmbiencePlayer(opts: {
  enabled: boolean;
  mixer: Mixer;
  render?: (id: AmbienceSoundId) => Promise<Rendered>;
}): AmbiencePlayer {
  if (!opts.enabled) return SILENT;
  const mixer = opts.mixer;
  const direct = createAmbienceDirector();
  const buffers = new Map<AmbienceSoundId, AudioBuffer>();
  const loops = new Map<LoopId, GainNode>();

  const keep = (c: AudioContext, id: AmbienceSoundId, r: Rendered): void => {
    const b = c.createBuffer(2, Math.max(1, r.left.length), r.rate);
    b.copyToChannel(r.left as Float32Array<ArrayBuffer>, 0);
    b.copyToChannel(r.right as Float32Array<ArrayBuffer>, 1);
    buffers.set(id, b);
  };

  const renderHere = (c: AudioContext, queue: AmbienceSoundId[]): void => {
    const id = queue.shift();
    if (id === undefined) return;
    try {
      keep(c, id, renderAmbience(id));
    } catch {
      // This sound stays missing; the others go on.
    }
    setTimeout(() => renderHere(c, queue), 0);
  };

  mixer.onUnlock((c) => {
    const render = opts.render;
    if (render === undefined) {
      setTimeout(() => renderHere(c, [...AMBIENCE_SOUND_IDS]), 0);
      return;
    }
    for (const id of AMBIENCE_SOUND_IDS) {
      render(id).then(
        (r) => {
          try {
            keep(c, id, r);
          } catch {
            // This sound stays missing.
          }
        },
        () => {},
      );
    }
  });

  const startLoop = (c: AudioContext, out: AudioNode, buffer: AudioBuffer): GainNode => {
    const gain = c.createGain();
    gain.gain.value = 0;
    gain.connect(out);
    const src = c.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.connect(gain);
    src.start();
    return gain;
  };

  const playOnce = (c: AudioContext, out: AudioNode, id: 'thunder' | 'bell', level: number): void => {
    const buffer = buffers.get(id);
    if (buffer === undefined) return;
    const gain = c.createGain();
    gain.gain.value = level;
    gain.connect(out);
    const src = c.createBufferSource();
    src.buffer = buffer;
    src.connect(gain);
    src.onended = () => gain.disconnect();
    src.start();
  };

  return {
    tick(w, lightning, screen) {
      try {
        const cue = direct(w, lightning, screen);
        const c = mixer.context();
        const out = mixer.bus('ambience');
        if (c === null || out === null || c.state !== 'running') return;
        for (const id of LOOP_IDS) {
          const buffer = buffers.get(id);
          if (buffer !== undefined && !loops.has(id)) loops.set(id, startLoop(c, out, buffer));
          loops.get(id)?.gain.setTargetAtTime(cue[id], c.currentTime, LEVEL_TIME);
        }
        if (cue.thunder !== null) {
          const far = (cue.thunder - THUNDER_DELAY_MIN) / (THUNDER_DELAY_MAX - THUNDER_DELAY_MIN);
          playOnce(c, out, 'thunder', 1 - far * (1 - FAR_THUNDER));
        }
        if (cue.bell) playOnce(c, out, 'bell', BELL_GAIN);
      } catch {
        // A broken tick is skipped; the next one tries again.
      }
    },
  };
}
