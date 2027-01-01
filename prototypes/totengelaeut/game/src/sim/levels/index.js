// The areas of the game. A level may leave out what it has not got: a missing list is empty, and a missing object in
// MARKS or DOORS, or a missing FORM or SECRET, switches its rule off. chain: whoever is in the area has the chain.
import { cemetery } from './cemetery.js';
import { dig, trial } from './below.js';
import { hide, high, deep, others, staff, rooftops, billing, weights } from './secrets.js';
import { quarter } from './quarter.js';
import { flats } from './flats.js';
import { works } from './works.js';
import { test } from './test.js';
import { trainer } from './trainer.js';

// Coffin lifts, crumbling steps and the reach of a bell, for a level that names no numbers of its own.
export const LIFT = { rest: 1.4, move: 2, speed: 2.6 }, CRUMBLE = { shake: .5, back: 2.5 }, BELL_R = 1.2;
const LISTS = ['SOLIDS', 'SPIKES', 'SPAWN', 'CHECK', 'LIFTS', 'CRUMBLES', 'HOPS', 'ROOFS', 'RINGS', 'SHUTTERS', 'COINS', 'GOODS', 'GRAVES', 'SAFES', 'BOXES', 'WARES', 'POSTS', 'EGGS', 'AREAS', 'CROSSINGS', 'HOOPS', 'WHEELS', 'TEETH', 'BELOW', 'WATERS', 'DRAUGHTS', 'PULLS', 'DRILLS', 'NETS'];

// deathY: who falls below it is dead.
export const level = data => ({
  id: 'unnamed', ...Object.fromEntries(LISTS.map(n => [n, []])), MARKS: {}, DOORS: {}, SECRET: null, FORM: null, HIGH: null, DEEP: null, FIGURE: null, CABIN: null, OFFICE: null, BLINDS: null, ROOFTOPS: null, DUE: null, WEIGHTS: null, chain: false, LIFT, CRUMBLE, BELL_R, deathY: -40, ...data,
});

export const LEVELS = { cemetery: level(hide(dig(cemetery, [trial]), high, deep, others, staff, rooftops, billing, weights)), quarter: level(hide(quarter, flats)), works: level(works), test: level(test), trainer: level(trainer) };

// An area is named by its id, or handed over as it is.
export function levelOf(area) {
  if (typeof area !== 'string') return level(area);
  if (!Object.hasOwn(LEVELS, area)) throw new Error(`Unknown area: ${area}`);
  return LEVELS[area];
}
