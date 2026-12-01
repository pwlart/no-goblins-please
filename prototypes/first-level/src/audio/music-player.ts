/**
 * Plays the music through Web Audio: one track at a time, crossfaded when the screen or the
 * hero's place in the level asks for another.
 *
 * - The title screen plays `title`. In the level: `monastery`; from the `cliff` zone on, `storm`;
 *   from the boss's roar (`bossIntro` data 2) on, `boss`; silence once the boss dies, so its death
 *   rings out. The ending plays `victory` (the fanfare, then the credits loop), game over the
 *   `gameover` sting.
 * - The music ducks by 9 dB during the boss intro, and while the game is paused.
 * - After a respawn the level track starts again from its beginning.
 *
 * The tracks render in the render worker, in `TRACK_IDS` order, while the title screen shows; a
 * track that is not ready yet starts when it is. The music plays through the sound effects' audio
 * context, so it starts with the first key press like they do. Disabled (`?mute`, lab mode, no Web
 * Audio), every call is a no-op. Nothing here throws into the game loop: after an error the music
 * stays silent.
 */
import type { Screen } from '../app/flow';
import { zoneAt } from '../sim/level';
import { TILE } from '../sim/physics';
import { BOSS_INTRO_ROAR } from '../sim/tuning';
import type { World } from '../sim/world';
import type { RenderedTrack } from './music/score';
import { MUSIC_SAMPLE_RATE, TRACK_IDS, type TrackId } from './music/tracks';

/** Zones where the storm has begun. */
const STORM_ZONES: ReadonlySet<string> = new Set(['cliff', 'bridge', 'arena']);
/** Tracks of the level itself; a respawn restarts them. */
const LEVEL_TRACKS: ReadonlySet<TrackId> = new Set(['monastery', 'storm', 'boss']);
/** The ducked level: -9 dB. */
export const DUCK_GAIN = Math.pow(10, -9 / 20);
/** Time constant of ducking in and out, seconds. */
const DUCK_TIME = 0.15;
/** Music level under the sound effects. */
const MUSIC_GAIN = 0.7;
/** Crossfade into a track, seconds: how fast it comes in, and how fast the one before it goes. */
const FADES: Record<TrackId, { in: number; out: number }> = {
  title: { in: 1, out: 1 },
  monastery: { in: 1.5, out: 1.5 },
  storm: { in: 2.5, out: 2.5 },
  boss: { in: 0.3, out: 0.6 },
  gameover: { in: 0.02, out: 0.4 },
  victory: { in: 0.02, out: 0.4 },
};
/** A track that starts again after a respawn. */
const RESTART_FADE = { in: 0.5, out: 0.5 };
/** The boss music fading out under its death. */
const SILENCE_FADE = { in: 0, out: 2 };

/** What should play this tick. */
export interface MusicCue {
  /** The track, or null for silence. */
  track: TrackId | null;
  /** 9 dB quieter. */
  duck: boolean;
  /** The hero has respawned: a level track starts again from its beginning. */
  restart: boolean;
}

/** The parts of the world the music reads. */
export type MusicView = Pick<World, 'level' | 'hero' | 'boss'>;

/**
 * Returns a function to call once per loop tick with the screen and the world; it returns the cue.
 * The storm, once reached, holds until a respawn or a new game, so walking back and forth at the
 * zone border does not toggle the music. A respawn shows as a new hero in the same world.
 */
export function createMusicDirector(): (screen: Screen, w: MusicView) => MusicCue {
  let world: MusicView | null = null;
  let hero: MusicView['hero'] | null = null;
  let storm = false;
  return (screen, w) => {
    let restart = false;
    if (w !== world) {
      world = w;
      hero = w.hero;
      storm = false;
    } else if (w.hero !== hero) {
      hero = w.hero;
      storm = false;
      restart = true;
    }
    const body = w.hero.body;
    if (STORM_ZONES.has(zoneAt(w.level, Math.floor((body.x + (body.w >> 1)) / TILE)))) storm = true;

    const boss = w.boss;
    const intro = boss?.state === 'intro';
    const gone = boss?.state === 'dying' || boss?.state === 'dead';
    const fighting = boss !== null && boss.state !== 'dormant' && !gone && !(intro && boss.timer < BOSS_INTRO_ROAR);
    let track: TrackId | null;
    switch (screen) {
      case 'title':
        track = 'title';
        break;
      case 'gameover':
        track = 'gameover';
        break;
      case 'ending':
        track = 'victory';
        break;
      default:
        track = gone ? null : fighting ? 'boss' : storm ? 'storm' : 'monastery';
    }
    return { track, duck: screen === 'pause' || (screen === 'play' && intro), restart };
  };
}

export interface MusicPlayer {
  /** Follows the screen and the world. Call once per loop tick, after the SFX player's tick. */
  tick(w: MusicView, screen: Screen): void;
}

const SILENT: MusicPlayer = { tick() {} };

interface Playing {
  id: TrackId;
  gain: GainNode;
  src: AudioBufferSourceNode | null;
  fadeIn: number;
}

/**
 * With `enabled` false, without a `render` function or without Web Audio the player is silent.
 * Otherwise it asks `render` for every track at once and plays through `context()`.
 */
export function createMusicPlayer(opts: {
  enabled: boolean;
  render?: (id: TrackId) => Promise<RenderedTrack>;
  context: () => AudioContext | null;
}): MusicPlayer {
  if (!opts.enabled || opts.render === undefined || typeof AudioContext !== 'function') return SILENT;

  const samples = new Map<TrackId, RenderedTrack>();
  const buffers = new Map<TrackId, { buffer: AudioBuffer; loopStart: number | null }>();
  for (const id of TRACK_IDS) {
    opts.render(id).then(
      (t) => samples.set(id, t),
      () => {}, // a track that cannot render stays silent
    );
  }
  const direct = createMusicDirector();
  let bus: { ctx: AudioContext; duck: GainNode } | null = null;
  let playing: Playing | null = null;
  let ducked = false;
  let failed = false;

  /** The buffer of a track, made from its samples on first use. */
  const bufferOf = (c: AudioContext, id: TrackId): { buffer: AudioBuffer; loopStart: number | null } | undefined => {
    const made = buffers.get(id);
    if (made !== undefined) return made;
    const s = samples.get(id);
    if (s === undefined) return undefined;
    const buffer = c.createBuffer(2, Math.max(1, s.left.length), MUSIC_SAMPLE_RATE);
    buffer.copyToChannel(s.left, 0);
    buffer.copyToChannel(s.right, 1);
    const entry = { buffer, loopStart: s.loopStart };
    buffers.set(id, entry);
    samples.delete(id);
    return entry;
  };

  /** Starts the track with its fade-in, if it has rendered. */
  const start = (c: AudioContext, p: Playing): void => {
    const made = bufferOf(c, p.id);
    if (made === undefined) return;
    const src = c.createBufferSource();
    src.buffer = made.buffer;
    if (made.loopStart !== null) {
      src.loop = true;
      src.loopStart = made.loopStart / MUSIC_SAMPLE_RATE;
      src.loopEnd = made.buffer.duration;
    }
    src.connect(p.gain);
    const now = c.currentTime;
    p.gain.gain.setValueAtTime(0, now);
    p.gain.gain.linearRampToValueAtTime(1, now + p.fadeIn);
    src.start(now);
    p.src = src;
  };

  const fadeOut = (c: AudioContext, p: Playing, seconds: number): void => {
    const now = c.currentTime;
    const g = p.gain.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(0, now + seconds);
    if (p.src === null) {
      p.gain.disconnect();
      return;
    }
    p.src.onended = () => p.gain.disconnect();
    p.src.stop(now + seconds + 0.05);
  };

  const switchTo = (c: AudioContext, duck: GainNode, id: TrackId | null, fade: { in: number; out: number }): void => {
    if (playing !== null) fadeOut(c, playing, fade.out);
    playing = null;
    if (id === null) return;
    const gain = c.createGain();
    gain.gain.value = 0;
    gain.connect(duck);
    playing = { id, gain, src: null, fadeIn: fade.in };
    start(c, playing);
  };

  return {
    tick(w, screen) {
      if (failed) return;
      try {
        const cue = direct(screen, w);
        const c = opts.context();
        if (c === null || c.state === 'closed') return;
        if (bus === null || bus.ctx !== c) {
          const master = c.createGain();
          master.gain.value = MUSIC_GAIN;
          master.connect(c.destination);
          const duck = c.createGain();
          duck.connect(master);
          bus = { ctx: c, duck };
          playing = null;
          ducked = false;
        }
        const current = playing?.id ?? null;
        const restart = cue.restart && cue.track !== null && LEVEL_TRACKS.has(cue.track);
        if (cue.track !== current || restart) {
          const fade = cue.track === null ? SILENCE_FADE : cue.track === current ? RESTART_FADE : FADES[cue.track];
          switchTo(c, bus.duck, cue.track, fade);
        } else if (playing !== null && playing.src === null) {
          start(c, playing);
        }
        if (cue.duck !== ducked) {
          ducked = cue.duck;
          bus.duck.gain.setTargetAtTime(ducked ? DUCK_GAIN : 1, c.currentTime, DUCK_TIME);
        }
      } catch {
        failed = true;
        try {
          bus?.duck.disconnect();
        } catch {
          // Already gone.
        }
      }
    },
  };
}
