// The ways by chain, for the bot: walk to the mark, throw up, climb onto the own skull and jump off it, or swing across. A way
// is a link of the level (LINKS). Everything is read from G; the player keeps no memory. The button goes as the grip says:
// way 1 holds it while the chain is to stay, the game's way presses once to throw and once more to call the head back.
import { GRAV, RUN, JUMP } from './core.js';
import { CHAIN } from './chain.js';
import { inVault } from './below.js';

const sgn = v => (v < 0 ? -1 : 1), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const keys = o => ({ l: false, r: false, u: false, d: false, jump: false, throw: false, ...o });
export const dir = d => ({ l: d < 0, r: d > 0 });
// The throw button while a biting head is to stay.
export const keeps = G => !G.grip.sticky;
// What brings a biting head home by the button.
export const off = G => keys({ throw: G.grip.sticky && !G.p.tHeld });
// While the head flies to its ring: left alone, and after `after` seconds without a bite a press calls it back.
export const flying = (G, after = 1, o) => keys({ ...o, throw: G.grip.sticky ? G.s.idle >= after && !G.p.tHeld : G.s.idle < after || !G.p.tHeld });

// Buttons that bring him to rest at x, looking that way. Nothing once he is there.
export function approach(G, x, face, tol = .2) {
  const p = G.p, off = x - p.x, left = off - p.vx * Math.abs(p.vx) / 120;
  if (Math.abs(off) > tol || Math.abs(p.vx) > 1) return keys(dir(Math.abs(left) < tol / 2 ? 0 : sgn(left)));
  return p.f === face ? null : keys(dir(face));
}

// Where the feet would come down to height y after a leap now towards d, with the soft brake of one who keeps his swing.
function landing(p, y, d) {
  const vy = Math.max(p.vy, 0) + JUMP * CHAIN.leap, under = vy * vy - 2 * GRAV * (y - p.y), v = p.vx * d;
  if (under < 0) return p.x - d * 99;
  const t = (vy + Math.sqrt(under)) / GRAV, b = clamp((v - RUN) / 6, 0, t);
  return p.x + d * (b ? v * b - 3 * b * b + RUN * (t - b) : v * t);
}

// The skull bites: to the far side.
export function onChain(G, k) {
  const p = G.p, s = G.s, to = k.to, face = sgn(s.ring.x - k.at);
  // There: let go.
  if (p.ground && p.on?.kind !== 'skull' && Math.abs(p.y - to.y) < .1 && p.x > to.x0 && p.x < to.x1) return off(G);
  if (k.swing) {
    // Out over the pit, a little shorter so that the feet stay up, pumping with the swing, and off when the leap carries.
    const x = p.hang && p.vx * face > 0 ? landing(p, to.y, face) : NaN;
    const good = face > 0 ? x > to.x0 + .8 && x < to.x1 : x > to.x0 && x < to.x1 - .8;
    return keys({ throw: keeps(G), u: s.fresh && s.len > 4, jump: good && !p.jHeld, ...dir(!p.hang || Math.abs(p.vx) < .5 ? face : sgn(p.vx)) });
  }
  if (p.onSkull) return keys({ throw: keeps(G), jump: !p.jHeld, ...dir(sgn((to.x0 + to.x1) / 2 - p.x)) });
  if (s.free) {
    // In the air off the skull. Landed somewhere else: let go and try again.
    if (p.ground) return off(G);
    const x = clamp(p.x, to.x0 + .6, to.x1 - .6), go = dir(Math.abs(x - p.x) < .2 ? 0 : sgn(x - p.x));
    // Down to a floor well below the ring: let go before the chain swings him back.
    const loose = p.vy < 0 && p.y + 1.3 < s.y + .3 && to.y < s.y - 1.5;
    return keys({ ...(loose ? off(G) : { throw: keeps(G) }), jump: p.vy > 0, ...go });
  }
  return keys({ throw: keeps(G), u: s.fresh });
}

// Off the skull and in the air: on to the link's floor. With the game's way the jump has brought the head home, and the ring
// he left is told by s.last, which smart aim keeps until he stands (sim.js). A swing's leap carries by itself. Null: none.
export function across(G, links) {
  const p = G.p, k = !p.ground && G.s.st !== 'bite' && links.find(k => k.ring === G.s.last && !k.swing);
  if (!k) return null;
  const x = clamp(p.x, k.to.x0 + .6, k.to.x1 - .6);
  return keys({ jump: p.vy > 0, ...dir(Math.abs(x - p.x) < .2 ? 0 : sgn(x - p.x)) });
}

// From a floor: up to the mark, then up and away (flat, if the way says so) with the throw held.
export function viaLink(G, k) {
  const p = G.p, s = G.s, ring = G.L.RINGS.find(r => r.id === k.ring);
  if (s.st === 'bite') return s.ring.id === k.ring ? onChain(G, k) : off(G);
  // It flew by: call it back with a press.
  if (s.st === 'fly') return flying(G);
  if (s.st !== 'home' || !p.ground) return keys();
  return approach(G, k.at, sgn(ring.x - k.at)) ?? keys({ u: !k.flat, throw: !p.tHeld });
}

// The safe: as many knocks with flat throws as it wants, then silence.
function knock(G) {
  const p = G.p, s = G.s, f = G.L.SAFES[0];
  if (!f || p.x > G.L.MARKS.vault.hall) return null;
  const face = p.x < (f.x0 + f.x1) / 2 ? 1 : -1;
  if (s.st === 'fly') return keys({ throw: s.idle > .4 && !p.tHeld });
  if (s.st !== 'home' || !p.ground) return null;
  const go = approach(G, face > 0 ? f.x0 - 3 : f.x1 + 3, face);
  if (go) return go;
  return keys({ throw: (G.knocking?.n ?? 0) < f.knocks && !p.tHeld });
}

// What the bot does down in the vault beyond walking to the right and throwing at what comes. Null: nothing special.
export function vaultWay(G) {
  const p = G.p, s = G.s, L = G.L, v = L.MARKS.vault;
  if (!v || !(p.x > v.x || inVault(L, p))) return null;
  if (s.st === 'bite') { const k = L.LINKS.find(k => k.ring === s.ring.id); return k ? onChain(G, k) : off(G); }
  if (!G.keep.chain) return knock(G);
  const air = across(G, L.LINKS);
  if (air) return air;
  if (!p.ground || G.en.some(e => e.live && e.k === 'bat' && Math.abs(e.x - p.x) < 7 && Math.abs(e.y - p.y) < 5)) return null;
  const k = L.LINKS.find(k => Math.abs(p.y - k.y) < .1 && p.x > k.x0 && p.x < k.x1);
  return k ? viaLink(G, k) : null;
}

// The second area's main way from hoop to hoop (HOOPS): on the floor of a way he goes to its mark and throws up at the first
// ring; from each ring up onto the skull, a jump towards the next, the head along (way 1 lets go of the button for it), and
// 14 ticks after the jump the head is kicked low after it (way 1 holds on). Off the last one onto the floor beyond. No memory: the time since the jump is read off
// its speed, and the next ring is the first that still lies ahead. Null: nothing for him to do here.
const LET = JUMP - 3 * GRAV / 60, KICK = JUMP - 14 * GRAV / 60;

export function hoopWay(G, hoops = G.L.HOOPS) {
  const p = G.p, s = G.s, L = G.L;
  if (!hoops?.length) return null;
  const ring = id => L.RINGS.find(r => r.id === id), bitten = s.st === 'bite' && s.ring.id;
  const from = w => p.ground && !p.onSkull && Math.abs(p.y - w.y) < .05 && p.x > w.x0 && p.x < w.x1;
  // Over the street between the two floors: only one who left the floor of the way, or a head of it, not one climbing back up.
  const left = w => Math.abs(p.base - w.y) < .05 || w.rings.some(id => Math.abs(p.base - ring(id).y - s.r) < .05);
  const over = w => !p.ground && p.x > w.x1 - .3 && p.x < w.to.x0 + .9 && p.y > Math.min(w.y, w.to.y) - 1 && left(w);
  const w = bitten ? hoops.find(w => w.rings.includes(bitten)) : hoops.find(w => from(w) || over(w));
  if (!w) return null;
  const d = sgn(ring(w.rings.at(-1)).x - w.at), ahead = (after, min) => w.rings.slice(after).map(ring).find(r => (r.x - p.x) * d > min);
  if (bitten) {
    const next = ahead(w.rings.indexOf(bitten) + 1, 0), f = next ? sgn(next.x - p.x) : d;
    if (p.onSkull) return keys({ throw: keeps(G), jump: !p.jHeld, ...dir(f) });
    // Just off the skull: the head stays a moment longer, then goes.
    if (s.free && !p.ground) return keys({ ...(G.grip.sticky ? off(G) : { throw: p.vy > LET }), jump: p.vy > 0, ...dir(f) });
    return keys({ throw: keeps(G), u: s.fresh });
  }
  if (from(w)) {
    // Somebody in the way on this floor is the ordinary bot's business first.
    if (s.st === 'home' && G.en.some(e => e.live && !e.ride && Math.abs(e.y - p.y) < 2.5 && (e.x - p.x) * d > -2 && (e.x - p.x) * d < 7)) return null;
    if (s.st === 'fly') return flying(G, 1, { u: true });
    if (s.st !== 'home') return keys();
    return approach(G, w.at, d) ?? keys({ u: true, throw: !p.tHeld });
  }
  const next = ahead(0, 1.5);
  if (next) {
    if (s.st === 'fly') return keys({ ...dir(d), d: s.low, throw: keeps(G) });
    if (s.st === 'home' && p.vy <= KICK) return keys({ ...dir(d), d: true, throw: !p.tHeld });
    return keys({ ...dir(d), jump: p.vy > 0 });
  }
  const x = clamp(p.x, w.to.x0 + .9, w.to.x1 - .6);
  return keys({ ...dir(Math.abs(x - p.x) < .2 ? 0 : sgn(x - p.x)), jump: p.vy > 0 });
}
