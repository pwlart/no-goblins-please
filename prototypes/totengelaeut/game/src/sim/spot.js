// For testing the game: which area a place is in, safe ground near it, a run that starts there. Pure, like the rules.
import { forgetHalf } from './secrets.js';
import { forgetFlat, unshut, CATCH } from './flats.js';
import { needsChain } from './keep.js';
import { reboard } from './cabin.js';
import { LEVELS, levelOf } from './levels/index.js';
import { create, past, reset, standing, sync } from './sim.js';
import { inVault, stretchAt } from './below.js';
import { layers } from './collect.js';
import { gates } from './chase.js';
import { rewind } from './pull.js';

export const areaOf = (x, L = LEVELS.cemetery) => 'ABCDEFG'[L.AREAS.filter(a => x >= a).length - 1] ?? '';

// "x,y" from the address; anything else, or a place outside the level (its solids, and down to where a fall kills), is null.
export function parseAt(text, L = LEVELS.cemetery) {
  const m = /^\s*(-?\d{1,3}(?:\.\d+)?)\s*,\s*(-?\d{1,2}(?:\.\d+)?)\s*$/.exec(text ?? ''); if (!m) return null;
  const x = +m[1], y = +m[2], built = L.SOLIDS.filter(s => s.kind !== 'void'), end = (f, k) => f(...built.map(s => s[k]));
  return x >= end(Math.min, 'x0') && x <= end(Math.max, 'x1') && y >= L.deathY && y <= end(Math.max, 'y1') ? { x, y } : null;
}

// The place itself if he can stand there, the floor below if it is in the air, on top if it is inside masonry, else the nearest
// such floor to the side. Lifts and crumbling steps do not count, nor the top of a gate of the chase, which would leave him
// on the wrong side of it.
export function safeGround(G, x, y) {
  const on = G.solids.filter(s => !s.off), walls = on.filter(s => !['ledge', 'crumble', 'lift'].includes(s.kind)), floors = on.filter(s => !s.tile && !['void', 'ceil', 'lift', 'crumble', 'shutter', 'shutgate'].includes(s.kind));
  const inside = (x, y) => walls.some(s => x + .3 > s.x0 && x - .3 < s.x1 && y + 1.5 > s.y0 && y < s.y1 - .001), buried = inside(x, y), dark = !!stretchAt(G.L, { x, y });
  for (let i = 0; i <= 400; i++) {
    const X = Math.round((x + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * .1) * 1000) / 1000;
    const tops = floors.filter(s => X >= s.x0 + .3 && X <= s.x1 - .3).map(s => s.y1).filter(t => (!buried || !!stretchAt(G.L, { x: X, y: t }) === dark) && !inside(X, t) && !G.L.SPIKES.some(k => X > k.x0 && X < k.x1 && t < k.y + .9) && !G.L.NETS.some(n => X > n.x0 && X < n.x1 && t < n.y && y > n.y - CATCH)).sort((a, b) => b - a);
    const top = tops.find(t => t <= y + .05) ?? (buried ? tops.at(-1) : undefined);
    if (top !== undefined) return { x: X, y: top };
  }
  return null;
}

// A run that begins at a spot, with the checkpoint behind it and what one must have done to get there.
export function startAt({ x, y }, area = 'cemetery', keep) {
  const { CHECK, MARKS, DOORS, SECRET } = levelOf(area), v = MARKS.vault, down = c => inVault({ MARKS }, { x, ...c });
  // The last checkpoint passed on the same storey: the vault lies under the tower, so x alone does not tell.
  const last = CHECK.findLastIndex(c => x >= c.x - .8 && down(c) === down({ y }));
  // A room of the chase begins at the gate that shuts behind it, a few steps before the run that starts its round: who starts
  // past that gate starts that round (past the last one, the chase is over), or he would stand behind it for good.
  const room = levelOf(area).SOLIDS.filter(s => s.kind === 'shutgate' && x >= (s.x0 + s.x1) / 2).length;
  const past = room > 1 ? CHECK.findIndex(c => c.chase === (room > 3 ? 'over' : room)) : -1;
  const G = create({ area, keep, check: last >= 0 ? Math.max(last, past) : Math.max(0, CHECK.findIndex(c => down(c) === down({ y }))) });
  if (DOORS.gate && x > DOORS.gate.x1) Object.assign(G.gate, { lever: true, open: 1 });
  if (DOORS.wall && SECRET && x > DOORS.wall.x0 && x < 125 && y >= SECRET.top - .05) Object.assign(G.wall, { hits: 3, open: 1 });
  if (MARKS.arena && x > MARKS.arena.x1) G.form.st = 'done';
  if (MARKS.splint && x > MARKS.splint.x1) Object.assign(G.boss, { st: 'done', phase: 3, act: 'fall', x: MARKS.splint.grave, d: 1, hp: 0 });
  sync(G);
  const spot = safeGround(G, x, y);
  if (spot) { Object.assign(G.p, { x: spot.x, y: spot.y, base: spot.y }); Object.assign(G.s, { x: spot.x, y: spot.y + 1.3 }); }
  // Past the step of the chain hall nobody gets without the chain.
  if (spot && down(spot) && spot.x > v.hall && !G.keep.chain) { G.keep.chain = true; Object.assign(G.p, { hang: false, onSkull: false, fling: false }); }
  return G;
}

export { needsChain };

// The test mode ends here, by the switch or because the way is left (main.js). Where he, or the checkpoint a death leads back
// to, needs the chain, the real keep gets it and nothing else of the trial; only lent (keep.js) unless that checkpoint needs
// it itself, and the one the save holds (G.held, in another area) as well. True if it just did.
export function bequeath(G) {
  const k = G.own;
  const back = G.held?.area === G.L.id ? G.held.check : G.check; // with the mode on, the checkpoint is the real one
  const away = G.god ? G.god.away : G.away, death = needsChain(G.L, (away || G.L.CHECK[back]).x), held = G.held && LEVELS[G.held.area];
  if (!k || k.chain || !death && !needsChain(G.L, G.p.x, G.p.y)) return false;
  if (!death || held && !needsChain(held, held.CHECK[G.held.check].x)) k.lent = true;
  return k.chain = true;
}

// The same on loading: a keep whose checkpoint needs the chain has it from here on. True if it did not before.
export function owed(keep) {
  const L = LEVELS[keep.area];
  if (keep.chain || !needsChain(L, L.CHECK[keep.check].x)) return false;
  return keep.chain = true;
}

// Back with the real keep, the gold is as that keep says: the trial's comes off, a real one is on again.
const worn = G => { if (layers(G.keep) > 1) G.p.armour = 2; else if (G.p.armour > 1) G.p.armour = 1; };

// The trial's checkpoints and seconds do not count: the checkpoint is the real one again (in an area only the trial has been
// to, the way in), so is the coffin a death leads to, and what the trial lit and he still stands past waits until he has been behind it (G.stale, sim.js).
function forget(G) {
  const lit = G.check, here = G.held.area === G.L.id;
  G.check = G.drill ? G.drill.at : here ? G.held.check : 0; if (here) delete G.held; // in the trainer it is always that of the station
  if (G.away !== undefined) G.away = G.god.away ?? null;
  if (G.t > G.god.t) G.untimed = (G.untimed || 0) + G.t - G.god.t;
  const stale = G.L.CHECK.map((c, i) => i).filter(i => i > G.check && i <= lit && past(G.p, G.L.CHECK[i])); // in the air too
  if (stale.length) G.stale = stale;
}

// Part 2c's, after it, for who has not won the chase for real: a round still going on simply goes on. With none, who is past
// its start starts the round of his real checkpoint again, or he would stand behind shut gates: the first round if he had
// really come as far as the checkpoint before it, else it is back to the real one. Who is not past it stays where he is, with
// the gates as they were and, past the plinth, the chicken. The head is the right way round again.
function unwon(G) {
  const { CHECK, CHASE } = G.L, eggs = G.keep.eggs, first = CHECK.findIndex(c => c.chase === 1);
  if (!CHASE || eggs.includes('chase')) return;
  if (!G.chase && (G.check >= first || G.p.x > CHASE.enter[1])) { if (G.check >= first - 1) G.check = Math.max(G.check, first); return reset(G); }
  if ((G.chase || G.p.x > CHASE.hen.x) && !eggs.includes('hen')) eggs.push('hen');
  delete G.s.turned;
  gates(G);
}

// On: G.god is the last safe ground, which the rules keep up to date, and finds go into a copy of the keep, so that a
// tester's run never reaches the save. Off: no trace of it in the state, the armour is the one from before, and the old keep
// (G.own) is back, with the chain where bequeath() says so, which is also what is returned; what was half counted (knocks on
// the safe, an egg) starts over, or its end would be written into that keep.
export function setGod(G, on, spot) {
  forgetHalf(G); forgetFlat(G); delete G.ask; // a question of the box does not cross over, either way
  if (!on) {
    const tried = !!G.god; if (tried) forget(G);
    if (G.below) G.below.gaze = 0; // a look half counted, like the knocks below
    const got = bequeath(G);
    if (G.own) { G.keep = G.own; G.teeth = G.keep.teeth; G.own = null; delete G.knocking; delete G.tally; }
    if (got) Object.assign(G.p, { hang: false, onSkull: false, fling: false });
    if (G.god) { G.p.armour = G.god.armour; worn(G); }
    // Without the chain, what came down while the mode was on hangs again; what he pulled down before stays down (G.downed).
    if (tried && G.pulls && !G.keep.chain && !G.drill) { const up = G.pulls.filter(o => !G.downed?.includes(o.id)); if (up.includes(G.p.on)) G.p.on = null; rewind(G, up.map(o => o.id)); }
    delete G.god; delete G.downed; if (tried) unwon(G); reboard(G); sync(G); unshut(G); const w = safeGround(G, G.p.x, G.p.y); if (w && G.solids.some(s => !s.off && !['ledge', 'crumble', 'lift', 'shutter'].includes(s.kind) && G.p.x + .3 > s.x0 && G.p.x - .3 < s.x1 && G.p.y + 1.5 > s.y0 && G.p.y < s.y1 - .05)) Object.assign(G.p, w, { base: w.y, vx: 0, vy: 0 }); return got;
  }
  if (!G.own) {
    G.own = G.keep; G.keep = structuredClone(G.own); G.teeth = G.keep.teeth; G.held ||= { area: G.L.id, check: G.check };
    const down = G.pulls?.filter(o => o.st !== 'up'); if (down?.length) G.downed = down.map(o => o.id); // his own, from before the mode
  }
  const { x, y } = spot || standing(G) || safeGround(G, G.p.x, G.p.base) || G.L.CHECK[G.check];
  G.god = { x, y, armour: G.god?.armour ?? G.p.armour, t: G.god?.t ?? G.t, away: G.god ? G.god.away : G.away };
}
