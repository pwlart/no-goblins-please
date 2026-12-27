// The bot's way through the Ossuary Works. Reads everything from G and keeps no memory, like ways.js.
import { floorAt } from './core.js';
import { turned } from './wheel.js';
import { POL } from './polisher.js';
import { keys, dir, approach, keeps, off, flying } from './ways.js';
const sgn = v => (v < 0 ? -1 : 1), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), OPEN = ['ledge', 'crumble', 'lift', 'void', 'ceil'];
const step = (G, d) => { const p = G.p, x = p.x + d * .9; return p.ground && G.solids.some(s => !s.off && !OPEN.includes(s.kind) && x > s.x0 && x < s.x1 && s.y1 > p.y + .2 && s.y1 < p.y + 2.4 && s.y0 < p.y + 1); };
// Walks; jumps before a drop deeper than he could climb and before a step; in the air he keeps going.
const go = (G, d, o) => { const p = G.p, jump = p.ground ? (floorAt(G, p.x + d * .8, p.y) < p.y - 2.3 || step(G, d)) && !p.jHeld : p.jHeld && p.vy > 0; return keys({ ...dir(d), jump, ...o }); };
const to = (G, x, tol = .4) => go(G, Math.abs(x - G.p.x) < tol ? 0 : sgn(x - G.p.x));

// The two places a fall leaves him below the way, and the boards back up: the cellar under the hatch, the pit under the first wheel.
const BACK = [
  { x0: 44, x1: 49.6, top: -.1, up: [{ x0: 46.6, x1: 49.4, y: -2.1 }, { x0: 49.5, x1: 56, y: 0 }] },
  { x0: 152.6, x1: 177.5, top: 9.9, up: [{ x0: 152.6, x1: 154.6, y: 5.1 }, { x0: 152.6, x1: 154.6, y: 7.2 }, { x0: 152.6, x1: 154.6, y: 9 }, { x0: 148, x1: 152.6, y: 10 }] },
];
// Up to the next board above him: under or beside it, jump, steer onto it. In the air the board is told by the one left.
function back(G, b) {
  const p = G.p, f = b.up.find(f => f.y > p.base + .2) ?? b.up.at(-1), away = clamp(p.x, f.x0 + .5, f.x1 - .5) - p.x;
  return keys({ ...dir(Math.abs(away) < .1 ? 0 : sgn(away)), jump: Math.abs(away) < 1.4 && (p.ground ? !p.jHeld : p.vy > 0) });
}

// Out of reach while he spins, a flat throw from three to six away while he winds.
function polisherWay(G, e) {
  const p = G.p, s = G.s, d = sgn(e.x - p.x), far = Math.abs(e.x - p.x), back = floorAt(G, p.x - d * 1.2, p.y) > p.y - 1.5, open = e.act === 'wind';
  if (s.st === 'fly') return keys({ ...dir(far < 4.5 && back && !open ? -d : 0), throw: s.idle > .45 && !p.tHeld });
  if (s.st !== 'home' || !open) return keys(dir(far < 5.2 && back ? -d : 0));
  if (far > 6) return go(G, d); if (far < 2.8 && back) return go(G, -d);
  return p.f !== d ? keys(dir(d)) : keys({ throw: !p.tHeld });
}
function lineWay(G) {
  const p = G.p, s = G.s, two = G.en.filter(e => e.line && e.live), on = two.find(e => e.act === 'spin'), t = two.find(e => e !== on);
  const flee = on && Math.abs(on.x - p.x) < 9 ? -sgn(on.x - p.x) : 0;
  if (G.form.st === 'enter' || (s.st !== 'home' && s.st !== 'fly') || !t) return keys(dir(flee));
  // The one just hit keeps his brush up and is the next to spin: away from him.
  if (t.safe && s.st === 'home') return keys(dir(on && Math.abs(on.x - p.x) < 4.5 ? flee : Math.abs(t.x - p.x) < 8 ? -sgn(t.x - p.x) : flee));
  if (s.st === 'fly') return keys({ ...dir(flee), throw: s.idle > .5 && !p.tHeld });
  const d = sgn(t.x - p.x), far = Math.abs(t.x - p.x);
  if (far > 6.2) return keys(dir(d)); if (far < 2.2) return keys(dir(-d));
  return p.f !== d ? keys(dir(d)) : keys({ ...dir(on ? d : 0), throw: !p.tHeld });
}
function chaseWay(G) {
  const p = G.p, c = G.chase, L = G.L.CHASE, x = !c.hen && !p.tHeld;
  if (c.r === 1) { if (c.st === 'roll') return go(G, 1); const dx = c.nib.x - p.x; return go(G, Math.abs(dx) < .5 ? 0 : sgn(dx), { throw: x && Math.abs(dx) < 8.5 && c.nib.inv <= 0 && p.f === sgn(dx) }); }
  if (c.r === 3) { if (c.st !== 'run') return keys(); const at = L.press.x0 - 5; return Math.abs(p.x - at) > .8 ? go(G, sgn(at - p.x)) : p.f < 0 ? keys(dir(1)) : x && !c.press.on ? keys({ throw: true }) : keys(dir(p.on?.belt && p.x > at ? -1 : 0)); }
  if (c.st === 'end') return go(G, c.open || p.x < L.enter[2] + 2 ? 1 : 0); if (c.st !== 'hide') return keys();
  if (!c.known) return go(G, p.x > 363 ? -1 : p.x < 346 ? 1 : p.f, { throw: x });
  // Told by his laugh: up to him, over the lower shelf beside his if need be.
  const at = L.spots[c.spot], shelf = G.L.SOLIDS.filter(s => s.kind === 'ledge' && s.x0 > L.enter[2] && s.x1 < L.enter[3]), his = shelf.find(s => Math.abs(s.y1 - at.y) < .01 && at.x > s.x0 && at.x < s.x1);
  const next = !his || p.base > his.y1 - .1 || his.y1 - p.base < 2.3 ? his : shelf.filter(s => s.y1 < his.y1).sort((a, b) => Math.abs(a.x0 - his.x0) - Math.abs(b.x0 - his.x0))[0];
  if (!next || (p.ground && Math.abs(p.y - at.y) < .05)) return to(G, at.x);
  const x1 = clamp(p.x, next.x0 + .5, next.x1 - .5), off = x1 - p.x; return keys({ ...dir(Math.abs(off) < .1 ? 0 : sgn(off)), jump: Math.abs(off) < 2.4 && (p.ground ? !p.jHeld : p.vy > 0) });
}
// From a floor to the ring of a wheel: walk to at, throw up when the wheel w will stand long enough. x: where the ring hangs.
const SITES = [{ w: 'w1', x0: 148, x1: 152.6, y: 10, at: 151.8, x: 156 }, { w: 'w2', x0: 177.5, x1: 188, y: 14, at: 187.5, x: 192 }];
function onRing(G) {
  const p = G.p, s = G.s, w = s.ring.wheel, stay = keeps(G), up = keys({ throw: stay, u: s.fresh || p.tHeld && G.t % .5 > .05 });
  if (w) {
    const { left } = turned(w, G.t), there = Math.abs(s.x - w.x - w.r) < .3 && Math.abs(s.y - w.y) < .3 && left > .05;
    if (there && p.onSkull) return keys({ throw: stay, r: true, jump: !p.jHeld });
    if (s.free && !p.onSkull && !p.hang) return { ...off(G), r: true, jump: p.vy > 0 };
    // The first wheel's teeth: over the ones on the way up, under the ones on the way down.
    if (w.id === 'w1' && s.x > w.x - 2 && !there) return p.onSkull ? keys({ throw: stay, d: true }) : keys({ throw: stay, u: s.len > 1.05 });
    return p.onSkull ? keys({ throw: stay }) : up;
  }
  return off(G);
}
export function worksWay(G) {
  if (G.L.id !== 'works') return null;
  const p = G.p, s = G.s; if (G.chase) return s.st === 'bite' ? off(G) : chaseWay(G);
  if (G.form.st === 'enter' || G.form.st === 'fight') return lineWay(G);
  if (s.st === 'bite') return onRing(G);
  const b = BACK.find(b => p.x > b.x0 && p.x < b.x1 && p.base < b.top);
  if (b && !p.onSkull) return back(G, b);
  // In the air he keeps going; also one who jumped from a standstill against something that he is now above, and one off a
  // wheel: with the game's way the head came home with that jump, and s.last (sim.js) says what he left.
  if (!p.ground) return keys({ ...dir(s.last && G.rings?.some(r => r.wheel && r.id === s.last) || p.fling || p.vx > 1 ? 1 : p.vx < -1 ? -1 : floorAt(G, p.x + p.f * .9, p.y) > p.base + .5 ? p.f : 0), jump: p.vy > 0 });
  // Past the chicken without having taken it (over it): back, or the gate behind the plinth's chase never opens.
  const C = G.L.CHASE; if (!G.keep.eggs.includes('hen') && !G.keep.eggs.includes('chase') && p.x > C.hen.x && p.x < C.pipe.x) return go(G, -1);
  if (p.x > G.L.MARKS.exit.x) return go(G, -1);
  const e = G.en.find(e => e.live && e.k === 'polisher' && e.x > p.x - 3 && e.x - p.x < POL.sight - .5 && Math.abs(e.y - p.y) < 2); if (e) return polisherWay(G, e);
  const k = SITES.find(k => Math.abs(p.y - k.y) < .1 && p.x > k.x0 - .3 && p.x < k.x1 + .3);
  if (k) {
    if (s.st === 'fly') return flying(G); if (s.st !== 'home') return keys();
    const walk = approach(G, k.at, sgn(k.x - k.at)); if (walk) return Math.abs(p.x - k.at) > 1 ? go(G, sgn(k.at - p.x)) : walk;
    if (!p.tHeld && turned(G.L.WHEELS.find(w => w.id === k.w), G.t).left < .8) return keys();
    return keys({ u: true, throw: !p.tHeld });
  }
  if (s.st === 'fly' && s.idle > .6) return keys({ throw: !p.tHeld });
  // Too close to a drop to get up speed for it: a step back first.
  const drop = x => [x, x + .05].every(x => floorAt(G, p.x + x, p.y) < p.y - 2.3), slow = p.vx < 2 && drop(.5), backing = p.vx < -.5 && drop(1.4);
  return slow || backing ? keys(dir(-1)) : go(G, 1);
}
