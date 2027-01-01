// What the rules mean for the sound: how near the singing procession is, and how far the countdown to the great bell
// has come. Pure, so that the tests can walk through the whole game without a sound system.

import { GHOST } from './sim/below.js';
import { CLOSE_AT, WINDOWS } from './view/blinds.js';
import { turned } from './sim/wheel.js';
import { SHATTER } from './sim/shatter.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), FROM = 300;

// Paying at the offering box, in seconds from the throw that pays: the coins leave him `apart` from each other and fly for
// `flight`; the box answers; a new armour takes `plates` to close round him, gold `motes` to reach him and `sweep` to run up.
// The picture (view/offering.js) and the sound (audio.js) both go by these.
export const PAY = { flight: .32, apart: .042, answer: .95, plates: .36, motes: .26, sweep: .65 };

// An area with nothing to sing and nothing to count (areas.js). In the quarter's two flats whoever is there is heard while
// he has him: mumble, the collector's counting, sob, the widow's; each says where from (audio.js).
export const VOICES = { collector: ['mumble', 192.25], wake: ['sob', 236.45] };
export function hush(G) {
  const out = { choir: 0, knell: 0, hush: 0 }, v = G?.phase === 'play' && !G.p.dead && VOICES[G.flat?.id];
  if (v) out[v[0]] = v[1];
  return out;
}

// What is said in the flats (texts.js; main.js puts it up, behind a line that is still up), each once a visit of the area:
// on landing where the egg is still to be had, when the skull is taken back and when the lid shuts. flatLines() returns
// step(G): the keys that have just come due.
const LANDED = { collector: 'flatCount', wake: 'flatRestless' }, AFTER = { mine: 'flatLoan', lid: 'flatStay' };
export function flatLines() {
  let game, told;
  return G => {
    if (G !== game) { game = G; told = new Set(); }
    const due = [];
    for (const e of G.ev) {
      const key = e.type === 'indoors' ? !G.keep.eggs.includes(e.id) && LANDED[e.id] : AFTER[e.type];
      if (key && !told.has(key)) { told.add(key); due.push(key); }
    }
    return due;
  };
}

// The Ossuary Works: what sounds there without an event in the rules, read from this very state. belt and spin 0..1: how
// near a running belt and a spinning brush are (*X: where); spins, winds: the Polishers spinning and in their pause; wheel: the nearest one, at
// rest, groaning (the last half second of its rest) or turning; gates: those of the chase, shut or not.
export function worksCues(G) {
  const p = G.p, out = hush();
  if (G.phase !== 'play' || p.dead) return out;
  const near = (x, y, full, gone) => clamp((gone - Math.hypot(p.x - x, (p.y - y) * 1.5)) / (gone - full), 0, 1);
  out.belt = out.spin = 0; out.winds = []; out.spins = [];
  for (const s of G.solids) if (s.kind === 'belt' && s.belt && !s.off) { const x = clamp(p.x, s.x0, s.x1), k = near(x, s.y1, 2, 12); if (k > out.belt) { out.belt = k; out.beltX = x; } }
  for (const [i, e] of G.en.entries()) {
    if (e.k !== 'polisher' || !e.live) continue;
    const k = near(e.x, e.y, 4, 18);
    if (e.act === 'spin' && k) { out.spins.push(i); if (k > out.spin) { out.spin = k; out.spinX = e.x; } }
    if (e.act === 'wind' && k) out.winds.push({ i, x: e.x, y: e.y + 1 });
  }
  const w = (G.L.WHEELS ?? []).map(w => ({ w, d: Math.hypot(p.x - w.x, p.y - w.y) })).sort((a, b) => a.d - b.d)[0];
  if (w && w.d < 24) { const { left } = turned(w.w, G.t); out.wheel = { st: left > .5 ? 'rest' : left > 0 ? 'groan' : 'turn', x: w.w.x, y: w.w.y }; }
  out.gates = G.solids.filter(s => s.chase && Math.abs(s.x0 - p.x) < 24).map(s => ({ x: s.x0, y: s.y0, shut: !s.off }));
  return out;
}

// The open pits that drip, by the stretch below them, and from how far one hears it. A pit not named here stays silent.
const DRIPS = ['trial', 'catacombs', 'sewer'], DRIP = 9;
// What sounds at the rim of an open pit and in the dark under it. Only what is there is named, and it is read from this very
// state, so that nothing outlives a death, a new game or the way out. drip 0..1, stones: 1 = they stand, less: they sink,
// snore 0..1, roll: the head's speed on the floor, bubble: it lies in water, wade: the body is in still water. *X: where from.
function under(G) {
  const p = G.p, s = G.s;
  if (G.phase !== 'play' || p.dead) return {};
  const g = G.below, b = g && G.L.BELOW.find(o => o.id === g.id);
  if (!b) {
    for (const o of G.L.BELOW ?? []) {
      if (!DRIPS.includes(o.id)) continue;
      const x = (o.pit.x0 + o.pit.x1) / 2, drip = clamp((DRIP - Math.hypot(p.x - x, p.y - o.pit.y - 3)) / (DRIP - 1.3), 0, 1);
      if (drip) return { drip, dripX: x };
    }
    return {};
  }
  const out = { below: true, heart: 1 }, o = b.gaze;
  if (g.glow) out.stones = clamp(g.glow / GHOST.fade, 0, 1); else out.drip = .6;
  if (o && !G.keep.eggs.includes(o.id)) { out.snore = clamp(1 - (Math.hypot(p.x - o.x, p.y + 1.3 - o.y) - 2) / 18, .1, 1); out.snoreX = o.x; }
  if (s.st === 'fly' && s.wet) out.bubble = true;
  else if (s.st === 'fly' && s.vy === 0 && Math.abs(s.vx) > .6) { out.roll = clamp(Math.abs(s.vx) / 8, 0, 1); out.rollX = s.x; }
  if (G.L.WATERS.some(w => !w.back && p.x > w.x0 && p.x < w.x1 && p.y < w.y && p.y > w.bed - .5)) out.wade = true;
  return out;
}

// The cemetery's. choir: 0 silent to 1 right there. The far hill at the beginning is barely heard; the second one swells until the
// bearers stand before him, and breaks off the moment they do.
// knell: 0 silent, else how far the countdown is, 1 at the end of the ride. hush: the tower top waits without music.
// What lasts in the secrets of N2 and with the bailiff: bailiff while he is there; aloft above the clouds; row, the seconds of the ferry; strut and strutX, the step of the
// stone figure in his cloak; shut, the blinds closed along the lift while it moves. Nothing of it is there from a save.
// What he carries into every area (areas.js): the splinter of the bell rings with each hit.
export const carried = G => G.keep.eggs.includes('shatter') ? { splinter: 1 } : {};
function lasting(G) {
  const out = {}, h = G.half, c = h?.cloak, l = G.lifts.find(l => l.ride);
  if (h?.roof) out.aloft = 1;
  if (h?.peal?.t !== undefined) { out.peal = 1; if (h.peal.t < SHATTER.end) out.hush = 1; if (h.peal.t > SHATTER.hit + .5 && h.peal.t < SHATTER.town) out.breath = 1; } // the fall of the bell
  if (G.due) out.bailiff = G.due.st === 'fight' ? 'fight' : 'over'; // his music while he fights, his sounds until he is gone
  if (G.phase === 'ferry' && h?.ferry) out.row = h.ferry.t;
  if (c?.st === 'taken' && c.ground && Math.abs(c.vx) > .5) { out.strut = Math.floor(c.run * 2.75 / Math.PI); out.strutX = c.x; }
  if (G.L.BLINDS && l && l.y1 > l.low + .05 && l.y1 < l.high - .05) {
    const last = G.keep.eggs.includes('blinds'); // that one hangs open
    out.shut = WINDOWS.x.reduce((n, x, i) => n + CLOSE_AT.filter((y, j) => !(last && !i && j === 2) && l.y1 >= y + i * .35).length, 0);
  }
  return out;
}

export function cues(G) {
  const p = G.p, play = G.phase === 'play', l = G.lifts.find(l => l.ride), after = G.form.st === 'done';
  // Once the great bell is struck, and anywhere under the ground, there is nothing left to sing or to count.
  if (p.y < -10 || G.bell.st !== 'wait') return { choir: 0, knell: 0, hush: 0, ...under(G), ...lasting(G) };
  // The procession and the countdown belong to a level that has them.
  let choir = 0, knell = 0, hush = 0;
  if (play && G.L.FORM && !G.L.FORM.who && G.form.st === 'wait') choir = p.x < 60 ? .16 * clamp((60 - p.x) / 25, 0, 1) : clamp((p.x - 205) / 53, 0, 1) ** 1.4;
  // (Not in the places above y 40: they lie beside the tower only in numbers.)
  if (play && after && l && p.y < 40 && p.y > (G.L.MARKS.vault?.y ?? -Infinity) && p.x > FROM) {
    if (p.x > l.x1 + .5 && p.y > l.high - 2 || l.st === 'top') hush = 1;
    else knell = l.y1 > l.low + .05 && p.on === l ? .4 + .6 * (l.y1 - l.low) / (l.high - l.low) : .04 + .36 * clamp((p.x - FROM) / (l.x0 - FROM), 0, 1);
  }
  return { choir, knell, hush, ...under(G), ...lasting(G) };
}
