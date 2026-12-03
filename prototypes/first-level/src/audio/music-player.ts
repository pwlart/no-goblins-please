/**
 * Plays the music through Web Audio: one track at a time, crossfaded when the screen or the
 * hero's place in the level asks for another.
 *
 * - The title screen plays `title`. In the level: `monastery`; from the `cliff` zone on, `storm`;
 *   from the boss's roar (`bossIntro` data 2) on, `boss`; silence once the boss dies, so its death
 *   rings out. The ending plays `victory` (the fanfare, then the credits loop), game over the
 *   `gameover` sting.
 * - With the option `soundtrack: 'mam'` the level pieces change: `mam-vespers` plays where `monastery`
 *   would, `mam-span` where `storm` would. Title, boss, game over and victory stay. The two pieces are
 *   files (FLAC) that are downloaded and decoded with `decodeAudioData` when one is first wanted, and
 *   they loop whole. A file that cannot be fetched or decoded (a browser without FLAC) is given up
 *   with one `console.info` line, and the own track plays in its place. The option is read at every
 *   tick, so a switch during play crossfades to the other soundtrack at once.
 * - The music ducks by 9 dB during the boss intro, and while the game is paused.
 * - After a respawn the level track starts again from its beginning.
 *
 * The tracks render in the render worker, in `TRACK_IDS` order, while the title screen shows. A
 * track that is wanted before it has rendered moves to the front of the render queue and starts
 * when it arrives. The music plays through the mixer's audio context and music bus, so it starts with the
 * first key press like the sound effects do. Disabled (`?mute`, lab mode, no Web Audio), every call is a no-op.
 * Nothing here throws into the game loop: a track that fails to render or to start stays silent,
 * the others play on.
 *
 * Memory: an AudioBuffer is made only when its track is about to play, and the rendered arrays are
 * dropped as soon as the buffer holds them; a track that has not played stays as its arrays. So
 * every track is held once: about 71 MB once all have rendered (276 s of 32 kHz stereo 32-bit
 * float), plus, until the garbage collector frees them, the arrays of the track just turned into a
 * buffer (at most 20 MB, the monastery).
 */
import type { Screen } from '../app/flow';
import { zoneAt } from '../sim/level';
import { TILE } from '../sim/physics';
import { BOSS_INTRO_ROAR } from '../sim/tuning';
import type { World } from '../sim/world';
import type { RenderedTrack } from './music/score';
import { MUSIC_SAMPLE_RATE, TRACK_IDS, type TrackId } from './music/tracks';
import type { RenderService } from './render-service';

/** Zones where the storm has begun. */
const STORM_ZONES: ReadonlySet<string> = new Set(['cliff', 'bridge', 'arena']);
/** The two pieces of the MAM soundtrack, played from files. They are not synthesized, so they are not in `TRACK_IDS`. */
export type FileTrackId = 'mam-vespers' | 'mam-span';
/** Everything the player can play. */
export type PlayTrackId = TrackId | FileTrackId;
/** The own track each MAM piece stands in for: its fades, and what plays when the file fails. */
const OWN_FOR: Readonly<Record<FileTrackId, TrackId>> = { 'mam-vespers': 'monastery', 'mam-span': 'storm' };
const isFile = (id: PlayTrackId): id is FileTrackId => id in OWN_FOR;
/** Tracks of the level itself; a respawn restarts them. */
const LEVEL_TRACKS: ReadonlySet<PlayTrackId> = new Set(['monastery', 'storm', 'boss', 'mam-vespers', 'mam-span']);
/** The ducked level: -9 dB. */
export const DUCK_GAIN = Math.pow(10, -9 / 20);
/** Time constant of ducking in and out, seconds. */
const DUCK_TIME = 0.15;
/** Crossfade into a track, seconds: how fast it comes in, and how fast the one before it goes. */
const FADES: Record<PlayTrackId, { in: number; out: number }> = {
  title: { in: 1, out: 1 },
  monastery: { in: 1.5, out: 1.5 },
  storm: { in: 2.5, out: 2.5 },
  boss: { in: 0.3, out: 0.6 },
  gameover: { in: 0.02, out: 0.4 },
  victory: { in: 0.02, out: 0.4 },
  'mam-vespers': { in: 1.5, out: 1.5 },
  'mam-span': { in: 2.5, out: 2.5 },
};
/** A track that starts again after a respawn. */
const RESTART_FADE = { in: 0.5, out: 0.5 };
/** The boss music fading out under its death. */
const SILENCE_FADE = { in: 0, out: 2 };

/** What should play this tick. */
export interface MusicCue {
  /** The track, or null for silence. */
  track: PlayTrackId | null;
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
export function createMusicDirector(soundtrack: () => 'own' | 'mam'): (screen: Screen, w: MusicView) => MusicCue {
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
    const mam = soundtrack() === 'mam';
    let track: PlayTrackId | null;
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
        track = gone
          ? null
          : fighting
            ? 'boss'
            : storm
              ? mam
                ? 'mam-span'
                : 'storm'
              : mam
                ? 'mam-vespers'
                : 'monastery';
    }
    return { track, duck: screen === 'pause' || (screen === 'play' && intro), restart };
  };
}

export interface MusicPlayer {
  /** Follows the screen and the world. Call once per loop tick, after the SFX player's tick. */
  tick(w: MusicView, screen: Screen): void;
  /** The track that sounds now, or null: for the e2e (`window.__ui`), which has no other way to hear which piece plays. */
  current(): PlayTrackId | null;
}

const SILENT: MusicPlayer = { tick() {}, current: () => null };

interface Playing {
  id: PlayTrackId;
  gain: GainNode;
  src: AudioBufferSourceNode | null;
  fadeIn: number;
}


/**
 * With `enabled` false or without `render` the player is silent. Otherwise it asks `render` for
 * every track at once and plays through `context()` once that returns an audio context. The MAM
 * pieces come from `files` (their addresses), fetched with `fetchBytes` (default `fetch`); without
 * `files` the own tracks always play.
 */
export function createMusicPlayer(opts: {
  enabled: boolean;
  render?: Pick<RenderService, 'track' | 'hurry'>;
  context: () => AudioContext | null;
  /** The mixer's music bus, once it exists. */
  output: () => AudioNode | null;
  /** The player's choice, read at every tick. */
  soundtrack: () => 'own' | 'mam';
  /** Where the MAM pieces are. */
  files?: Readonly<Record<FileTrackId, string>>;
  fetchBytes?: (url: string) => Promise<ArrayBuffer>;
}): MusicPlayer {
  const render = opts.render;
  if (!opts.enabled || render === undefined) return SILENT;

  /** Rendered tracks that have not played yet. */
  const samples = new Map<TrackId, RenderedTrack>();
  /** Tracks that have played, as buffers. */
  const buffers = new Map<PlayTrackId, { buffer: AudioBuffer; loopStart: number | null }>();
  /** Tracks that failed to render or to start; they stay silent. */
  const failed = new Set<PlayTrackId>();
  /** MAM pieces being fetched and decoded. */
  const loading = new Set<FileTrackId>();
  for (const id of TRACK_IDS) {
    render.track(id).then(
      (t) => samples.set(id, t),
      () => failed.add(id),
    );
  }
  const direct = createMusicDirector(opts.soundtrack);
  let bus: { ctx: AudioContext; duck: GainNode } | null = null;
  let playing: Playing | null = null;
  let wanted: PlayTrackId | null = null;
  let ducked = false;

  /** What plays for a cue: a MAM piece that cannot play gives way to its own track. */
  const playable = (id: PlayTrackId | null): PlayTrackId | null =>
    id !== null && isFile(id) && (failed.has(id) || opts.files === undefined) ? OWN_FOR[id] : id;

  /** Fetches and decodes a MAM piece once; a failure at either step gives the piece up. */
  const load = (c: AudioContext, id: FileTrackId): void => {
    if (loading.has(id) || buffers.has(id) || failed.has(id) || opts.files === undefined) return;
    loading.add(id);
    const giveUp = (why: unknown): void => {
      loading.delete(id);
      failed.add(id);
      console.info(`MAM music ${id} is not available (${why instanceof Error ? why.message : String(why)}); the own track plays.`);
    };
    try {
      const get = opts.fetchBytes ?? ((url: string) => fetch(url).then((r) => r.arrayBuffer()));
      get(opts.files[id])
        .then((bytes) => c.decodeAudioData(bytes))
        .then(
          (buffer) => {
            loading.delete(id);
            // The files loop on the downbeat: the whole file is the loop.
            buffers.set(id, { buffer, loopStart: 0 });
          },
          giveUp,
        );
    } catch (e) {
      giveUp(e);
    }
  };

  /** The buffer of a track, made on first use; the rendered arrays go as soon as it holds them. */
  const bufferOf = (c: AudioContext, id: PlayTrackId): { buffer: AudioBuffer; loopStart: number | null } | undefined => {
    const made = buffers.get(id);
    if (made !== undefined || isFile(id)) return made;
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

  /** Starts the track with its fade-in once it has rendered. A track that cannot start is given up. */
  const start = (c: AudioContext, p: Playing): void => {
    if (failed.has(p.id)) return;
    try {
      const made = bufferOf(c, p.id);
      if (made === undefined) return;
      const src = c.createBufferSource();
      src.buffer = made.buffer;
      if (made.loopStart !== null) {
        src.loop = true;
        src.loopStart = isFile(p.id) ? made.loopStart : made.loopStart / MUSIC_SAMPLE_RATE;
        src.loopEnd = made.buffer.duration;
      }
      src.connect(p.gain);
      const now = c.currentTime;
      p.gain.gain.setValueAtTime(0, now);
      p.gain.gain.linearRampToValueAtTime(1, now + p.fadeIn);
      src.start(now);
      p.src = src;
    } catch {
      failed.add(p.id);
      if (!isFile(p.id)) samples.delete(p.id);
      buffers.delete(p.id);
    }
  };

  const fadeOut = (c: AudioContext, p: Playing, seconds: number): void => {
    try {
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
    } catch {
      p.gain.disconnect();
    }
  };

  const switchTo = (c: AudioContext, duck: GainNode, id: PlayTrackId | null, fade: { in: number; out: number }): void => {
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
    current: () => (playing !== null && playing.src !== null ? playing.id : null),
    tick(w, screen) {
      try {
        const cue = direct(screen, w);
        const c = opts.context();
        const out = opts.output();
        if (c !== null && c.state !== 'closed' && cue.track !== null && isFile(cue.track)) load(c, cue.track);
        const track = playable(cue.track);
        if (track !== wanted) {
          wanted = track;
          // Wanted before it has rendered: render it next. (A piece from a file needs no render.)
          if (wanted !== null && !isFile(wanted) && !samples.has(wanted) && !buffers.has(wanted) && !failed.has(wanted)) {
            render.hurry({ kind: 'track', id: wanted });
          }
        }
        if (c === null || out === null || c.state === 'closed') return;
        if (bus === null || bus.ctx !== c) {
          const duck = c.createGain();
          duck.connect(out);
          bus = { ctx: c, duck };
          playing = null;
          ducked = false;
        }
        const current = playing?.id ?? null;
        const restart = cue.restart && track !== null && LEVEL_TRACKS.has(track);
        if (track !== current || restart) {
          const fade = track === null ? SILENCE_FADE : track === current ? RESTART_FADE : FADES[track];
          switchTo(c, bus.duck, track, fade);
        } else if (playing !== null && playing.src === null) {
          start(c, playing);
        }
        if (cue.duck !== ducked) {
          ducked = cue.duck;
          bus.duck.gain.setTargetAtTime(ducked ? DUCK_GAIN : 1, c.currentTime, DUCK_TIME);
        }
      } catch {
        // A broken tick is skipped; the next one tries again.
      }
    },
  };
}
