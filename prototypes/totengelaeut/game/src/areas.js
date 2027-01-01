// Which assets, builder, backdrop, cues and music belong to an area, and the change from one area to the next.
// models, planes: the files an area needs on top of those loaded before the title (view/manifest.js), fetched on entry.
// build(k, A, L, fg, live) fills the static list k and gives { flames, lamps, roofs, glows }. live: what a rule adds later
// (the angel's ruler) is left to view.js. glows: further lights of the area. backdrop: the names of the painted pictures
// (view/backdrop.js) that stand behind the area, or null for all. music: its track in audio.js (view.ears hands it on; a
// boss fight takes the Splint's track instead). cues: what the rules mean for the sound there.
import { cues, hush, worksCues, carried } from './cues.js';
import { createKit } from './render/kit.js';
import { LEVELS } from './sim/levels/index.js';
import { enter } from './sim/sim.js';
import { stamp } from './sim/keep.js';
import { setGod } from './sim/spot.js';
import { buildWorld, buildForeground } from './view/world.js';
import { buildVault } from './view/vault.js';
import { buildQuarter } from './view/quarter.js';
import { buildWorks } from './view/works.js';
import { createBackdrop } from './view/backdrop.js';

function buildCemetery(k, A, L, fg) {
  const world = buildWorld(k, A, L); k.put(A.ids.blank, 115.75, 9.85, -1.38, 2.6, 2.6, 2.6, [1.25, 1.22, 1.15], 10, undefined, 0, .18); if (fg) buildForeground(k, L);
  if (L.MARKS.vault) { const v = buildVault(k, A, L); world.flames.push(...v.flames); world.lamps.push(...v.lamps); }
  // The vault has a roof like the sunken graves, but it is dressed for candles and a cold blue, not for their moss.
  return { flames: world.flames, lamps: world.lamps, hollow: world.hollow, roofs: [...L.BELOW.map(b => ({ x0: b.x0, x1: b.x1, y0: b.y0, y1: b.y1 })), ...L.ROOFS.filter(r => (r.x1 < 34 || r.x0 > 38) && r.y1 > -10), ...(L.CABIN ? [L.CABIN.room] : [])] }; // a stretch below keeps sky and rain out
}

export const AREA_KIT = {
  cemetery: { models: [], planes: [], build: buildCemetery, backdrop: null, music: 'music', cues },
  quarter: {
    models: ['tacker', 'hearse', 'horse', 'splint', 'nib', 'stall', 'rulerangel', 'nightcap', 'horseshoe', 'peg', 'awning', 'laundrypole', 'workbench', 'shelf', 'collector', 'widow', 'widowsit', 'husband'],
    planes: ['quarter-far', 'quarter-hill', 'quarter-shops', 'quarter-laundry'],
    build: buildQuarter, backdrop: ['mountains', 'city-cathedral', 'city-low', 'quarter-far', 'quarter-hill'], music: 'daecher', cues: hush },
  works: { // nib: he comes along from the quarter.
    models: ['polisher', 'windkey', 'bonewheel', 'shelf', 'press', 'stamp', 'chute', 'hatch2d', 'chicken', 'ghost', 'plinth', 'hook', 'beltroller', 'nib'],
    planes: ['works-far', 'works-racks', 'works-fore'],
    build: buildWorks, backdrop: ['works-far', 'works-racks', 'works-fore'], music: 'werke', cues: worksCues }, // the chase: 'jagd' (view.ears)
};
for (const kit of Object.values(AREA_KIT)) { const own = kit.cues; kit.cues = G => ({ ...own(G), ...carried(G) }); }
export const kitOf = id => AREA_KIT[id] || AREA_KIT.cemetery; // the test level is dressed as the cemetery is

// load(id): a promise for the area's own files. dress(id): its scenery takes the place of the last one's on the card; the
// painted pictures are hung once and shared, so that going on costs no memory.
export function createAreas(R, A, { fg = true } = {}) {
  let back = null;
  return {
    load: id => A.more(kitOf(id).models, kitOf(id).planes),
    dress(id, live) {
      const kit = kitOf(id), k = createKit(5, A.ids), { flames, lamps, roofs, glows = [], hollow = null, fronts = [] } = kit.build(k, A, LEVELS[id], fg, live);
      R.setStatic(k.list); R.setRoofs(roofs);
      back ||= createBackdrop(R, A); back.dress(kit.backdrop);
      return { flames, lamps, glows, roofs, back, hollow, fronts };
    },
  };
}

// ---- the change. Where an exit names an area (`to`), its `end` is no end card: the game goes on there.
export const onward = G => G.phase === 'end' && G.L.MARKS.exit?.to || null;
// Seconds: the picture takes FADE to get dark, and nobody waits longer than LIMIT for files; what is still missing then is
// drawn plainly, as everywhere. move: { t: seconds since the end, ready: the files are there }.
export const FADE = .6, LIMIT = 5;
export const due = move => move.t >= FADE && (move.ready || move.t >= LIMIT);
// The game on the other side (sim.js enter). In god mode what the tester has goes along in a copy of its own, and the real
// keep stays as it was (spot.js).
export function moveOn(G, to) {
  if (!G.god) return enter(stamp(G), to);
  const H = enter(Object.assign(structuredClone(G.keep), { t: G.t, deaths: G.deaths }), to);
  H.own = G.own; setGod(H, true); Object.assign(H, { held: G.held, untimed: G.untimed }); H.god.t = G.god.t; return H;
}
