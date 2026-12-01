/** Every music track, by id. */
import type { Score } from '../score';
import { boss } from './boss';
import { gameover } from './gameover';
import { monastery } from './monastery';
import { storm } from './storm';
import { title } from './title';
import { victory } from './victory';

/**
 * The rate the game renders its music at, below the sound effects' 48 kHz: it keeps everything up to
 * 16 kHz, enough for these instruments, and saves a third of the render time and of the memory the
 * buffers take (about 4.6 minutes of stereo music, 35 MB). Web Audio resamples on playback.
 */
export const MUSIC_SAMPLE_RATE = 32000;

/** Track ids in the order they render: the title first, then the level as it is played. */
export const TRACK_IDS = ['title', 'monastery', 'storm', 'boss', 'gameover', 'victory'] as const;
export type TrackId = (typeof TRACK_IDS)[number];

export const TRACKS: Readonly<Record<TrackId, Score>> = { title, monastery, storm, boss, gameover, victory };
