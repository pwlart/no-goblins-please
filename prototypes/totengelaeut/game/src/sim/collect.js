// What there is to find and what one gets for it: coins, grave goods, the graves that want them, the safe, the offering box
// and the three rewards. Same law as sim.js. Finds live in G.keep, never in the level, which every game shares; what a visit,
// a row of knocks or a throw leaves in the state (G.grave, G.knocking, G.s.knocked, G.s.paid, an enemy's push) is there only then.
import { DT, GRAV, clamp, sgn, emit, move, floorAt, oneWay, hitBox } from './core.js';
import { giveGift } from './gift.js';

// grab: how near a coin or good must be. near: how near a grave. knock: the speed that makes a blow on the safe one that
// counts. quiet: the silence after which it answers. price: of a new armour at the box. iron: the low throw with the boot.
export const GRAB = .3, NEAR = 1, KNOCK = 6, QUIET = 2.5, PRICE = 15, IRON = 15, MOURN = 3;
// How long the box waits for the yes, once it has asked about gold.
export const ASK = 8, HEAR = .6;
// The magnet armour: coins this near the flying skull come to it.
export const MAGNET = 2.2;
// The bell armour: who is this near when it breaks flies off at v for t seconds.
export const SHOVE = { reach: 4, v: 14, t: .3 };
const BOX = { w: .4, h: 1.5 };

// The hush money of the closet (sim/weights.js) comes with its egg: money back, no coin of the hundred, nothing in the save.
export const HUSH = 10;
export const purse = keep => keep.coins.length - keep.spent + (keep.eggs?.includes('closet') ? HUSH : 0);
const has = (G, perk) => G.keep.perks.includes(perk);
// Gold: the second layer the box lays on armour that is whole (p.armour 2). The perk `gold` is in the keep exactly as long as
// the layer is on, so that it lasts into the save and into every new area; it is no find. layers: what a hero who gets up wears.
export const layers = keep => (keep.perks.includes('gold') ? 2 : 1);
export function ungild(keep) { const i = keep.perks.indexOf('gold'); if (i >= 0) keep.perks.splice(i, 1); }
// What mends gives armour back and never takes a layer off.
export const mend = p => { p.armour = Math.max(p.armour, 1); };
// The safe holds the chain and nothing else so far: who has it, has opened it.
export const safeOpen = (keep, safe) => safe.holds === 'chain' && keep.chain;
export const safeSolids = L => L.SAFES.map(({ x0, x1, y0, y1 }) => ({ x0, x1, y0, y1, kind: 'safe' }));

// What an egg has given lies at its place from then on, like anything else.
const gifts = (G, k) => G.L.EGGS.filter(e => e.gives?.k === k && G.keep.eggs.includes(e.id)).map(e => e.gives);
// All that lies around now, for whoever draws or looks for it.
export const lying = G => ({
  coins: [...G.L.COINS, ...gifts(G, 'coin')].filter(c => !G.keep.coins.includes(c.id)),
  teeth: gifts(G, 'tooth').filter(t => !G.keep.teeth.includes(t.id)),
  goods: G.L.GOODS.filter(g => !G.keep.goods.includes(g.id) && !G.keep.given.includes(g.id)),
});

// The account of one area, for its end card and the line at the top: what has been found there and of how much. The keep holds
// the finds of all areas. Teeth and coins that an egg holds back count too; dead: the graves that have got what they wanted.
export function tally(keep, L) {
  const held = k => L.EGGS.filter(e => e.gives?.k === k).map(e => e.gives.id), found = (ids, list) => ids.filter(id => list.includes(id)).length;
  const teeth = [...(L.SECRET ? [L.SECRET.tooth] : []), ...held('tooth')], coins = [...L.COINS.map(c => c.id), ...held('coin')], dead = L.GRAVES.map(g => g.wants);
  return { teeth: found(teeth, keep.teeth), coins: found(coins, keep.coins), dead: found(dead, keep.given), of: { teeth: teeth.length, coins: coins.length, dead: dead.length } };
}

// The secrets of an area, from its level lists, for the card that will count them: easter eggs (with what they give), the
// hidden tooth of a level that has one outside them, and the goods for a grave. No text says which are missing.
export function secrets(keep, L) {
  const list = [...L.EGGS.map(e => keep.eggs.includes(e.id)), ...(L.SECRET ? [keep.teeth.includes(L.SECRET.tooth)] : []), ...L.GOODS.map(g => keep.goods.includes(g.id) || keep.given.includes(g.id))];
  return { found: list.filter(Boolean).length, of: list.length };
}

// Broken low masonry is whole again after loading, unless all it hid (hides: coin ids) has been taken.
export function rubble(G) { for (const w of G.solids) if (w.low === true && (w.egg && G.keep.eggs.includes(w.egg) || w.hides?.length && w.hides.every(id => G.keep.coins.includes(id)))) w.off = true; }

// Whether nothing solid lies between two points. Planks count too: no coin is seen to pass through anything.
const clear = (G, a, b) => !G.solids.some(o => {
  if (o.off) return false;
  let from = 0, to = 1;
  for (const [p, d, lo, hi] of [[a.x, b.x - a.x, o.x0, o.x1], [a.y, b.y - a.y, o.y0, o.y1]]) {
    if (!d) { if (p <= lo || p >= hi) return false; continue; }
    const u = (lo - p) / d, v = (hi - p) / d; from = Math.max(from, Math.min(u, v)); to = Math.min(to, Math.max(u, v));
  }
  return from < to;
});

// Coins for the hero and the thrown head; a recalled one flies through masonry and would fetch what is behind it.
// Goods and teeth want hands.
function pick(G) {
  const p = G.p, s = G.s, k = G.keep;
  const touched = c => Math.abs(c.x - p.x) < p.w + GRAB && c.y > p.y - GRAB && c.y < p.y + p.h + GRAB;
  const bitten = c => s.st === 'fly' && Math.hypot(c.x - s.x, c.y - s.y) < s.r + GRAB;
  // With the magnet the flying head need not get there: pull says that the coin still has a way to go, for the picture.
  const drawn = c => s.st === 'fly' && has(G, 'magnet') && Math.hypot(c.x - s.x, c.y - s.y) <= MAGNET && clear(G, c, s);
  const coin = c => {
    if (k.coins.includes(c.id) || c.under && !k.eggs.includes(c.under)) return; // under: locked away until that egg is found
    const got = touched(c) || bitten(c);
    if (got || drawn(c)) { k.coins.push(c.id); emit(G, 'coin', c.x, c.y, got ? { id: c.id } : { id: c.id, pull: true }); }
  };
  G.L.COINS.forEach(coin); gifts(G, 'coin').forEach(coin);
  for (const t of gifts(G, 'tooth')) if (touched(t) && !k.teeth.includes(t.id)) { k.teeth.push(t.id); emit(G, 'tooth', t.x, t.y, { id: t.id }); }
  for (const g of G.L.GOODS) if (touched(g) && !k.goods.includes(g.id) && !k.given.includes(g.id)) { k.goods.push(g.id); emit(G, 'good', g.x, g.y, { id: g.id }); }
}

// A grave that gets its good says thanks, once. Until then it says what it misses, once a visit.
function graves(G) {
  const p = G.p, k = G.keep, g = G.L.GRAVES.find(g => Math.hypot(p.x - g.x, p.y - g.y) < NEAR);
  if (!g) { delete G.grave; return; }
  if (k.given.includes(g.wants)) return;
  if (k.goods.includes(g.wants)) {
    k.given.push(g.wants); if (!has(G, g.perk)) k.perks.push(g.perk); mend(p);
    emit(G, 'thanks', g.x, g.y, { id: g.wants, perk: g.perk });
  } else if (G.grave !== g.wants) { G.grave = g.wants; emit(G, 'plea', g.x, g.y, { id: g.wants }); }
}

// Whether the blow e of a head of radius r was on safe f, on a side or on the lid. move() leaves a stopped body exactly .001
// off a side and right on a top; a mere near miss is no contact.
export function onSafe(f, e, r) {
  const at = (v, face) => Math.abs(v - face) < 1e-6;
  const side = (at(e.x + r, f.x0 - .001) || at(e.x - r, f.x1 + .001)) && e.y - r < f.y1 - .02 && e.y + r > f.y0;
  return side || at(e.y - r, f.y1) && e.x + r > f.x0 && e.x - r < f.x1;
}

// Would the blow e of a head of radius r knock at a shut safe? For sim.js's list of what takes a throw.
export const safeAt = (G, e, r) => !!G.L.SAFES?.some(f => !safeOpen(G.keep, f) && e.v >= KNOCK && onSafe(f, e, r));

// Blows of the thrown head (the knock events of this tick) against a shut safe, on a side or on the lid. One throw is one
// knock at the most, however often it comes back off a step or a wall. After a silence the number is right or it is not.
function safes(G) {
  const s = G.s, c = G.knocking;
  if (c && (c.t += DT) >= QUIET - 1e-6) {
    const f = G.L.SAFES[c.i], open = c.n === f.knocks && f.holds === 'chain';
    delete G.knocking;
    if (open) { G.keep.chain = true; Object.assign(G.p, { hang: false, onSkull: false, fling: false }); }
    emit(G, 'safe', (f.x0 + f.x1) / 2, f.y1, { open });
    if (open) giveGift(G, (f.x0 + f.x1) / 2); // in the test mode too
  }
  G.L.SAFES.forEach((f, i) => {
    if (s.knocked || safeOpen(G.keep, f)) return;
    const e = G.ev.find(e => e.type === 'knock' && e.v >= KNOCK && onSafe(f, e, s.r));
    if (!e) return;
    s.knocked = true;
    const n = G.knocking?.i === i ? G.knocking.n + 1 : 1;
    G.knocking = { i, n, t: 0 };
    emit(G, 'knocksafe', e.x, e.y, { n });
  });
}

// The thrown head on an offering box: once a throw. Who can pay gets armour at once if he has none. Gold on it he does not
// need, so the box asks first (why: ask) and only a second throw at the same box, in time, pays: a stray one costs nothing.
// Nor do hammered ones: the throw key must have rested once for HEAR, from the question (or the last knock) on. The press
// that ends such a rest makes G.ask.sure, and the next throw takes that along as the yes (s.yes); any other throw only gets
// the knock again. So he may read, call the head back and throw at once, but keys in quick succession are never a yes.
// The head he calls back is part of that: from far off its way home alone would pass for a rest, so the rest starts over
// when it arrives. G.ask { i: which box, t: how long still, wait: how long the key has still to rest, sure, called } is
// there only while the question stands, and no longer than the armour.
function boxes(G, press) {
  const p = G.p, s = G.s;
  if (G.ask && (p.armour < 1 || (G.ask.t -= DT) <= 1e-6)) delete G.ask;
  const a = G.ask;
  if (a) {
    a.wait -= DT;
    if (a.called && s.st === 'home') { a.called = false; a.wait = HEAR; }
    if (press) { if (a.wait <= 1e-6) a.sure = true; if (s.st === 'back') a.called = true; a.wait = HEAR; }
    if (G.ev.some(e => e.type === 'throw')) { s.yes = !!a.sure; a.sure = false; }
  }
  if (s.st !== 'fly' || s.paid) return;
  const i = boxAt(G, s);
  if (i < 0) return;
  const b = G.L.BOXES[i];
  let why = p.armour > 1 ? 'gold' : purse(G.keep) < PRICE ? 'poor' : null;
  if (!why && p.armour > 0 && (a?.i !== i || !s.yes)) {
    why = 'ask';
    if (a?.i === i) a.wait = HEAR; else G.ask = { i, t: ASK, wait: HEAR };
  }
  const gold = !why && p.armour > 0;
  if (!why) { G.keep.spent += PRICE; p.armour = gold ? 2 : 1; if (gold) G.keep.perks.push('gold'); delete G.ask; }
  s.paid = true; emit(G, 'offer', b.x, b.y, why ? { ok: false, why } : gold ? { ok: true, gold } : { ok: true });
}

// Which offering box a head at s is on, or -1.
export const boxAt = (G, s) => (G.L.BOXES ?? []).findIndex(b => Math.abs(s.x - b.x) < BOX.w + s.r && s.y > b.y - s.r && s.y < b.y + BOX.h + s.r);

// Once per tick, after the hero and the head have moved.
export function collect(G, press) {
  if (G.p.dead) { delete G.knocking; delete G.ask; return; }
  if (G.phase === 'end') return;
  if (G.ev.some(e => e.type === 'throw')) { delete G.s.knocked; delete G.s.paid; }
  pick(G); graves(G); safes(G); boxes(G, press);
}

// The iron boot: a low throw starts faster, and masonry marked low gives way to it (wall: the side move() reported). Where
// the chain is the way (a level with `chain`), a kick in the air flies like any other: the kick from hoop to hoop is timed.
export const iron = (G, v, low) => (low && has(G, 'boot') && !(G.L.chain && !G.p.ground) ? [IRON, v[1]] : v);
export function smash(G, wall) {
  const s = G.s;
  if (!s.low || !has(G, 'boot')) return;
  for (const w of G.solids) if (w.low === true && !w.off && Math.abs(wall > 0 ? s.x + s.r - w.x0 : s.x - s.r - w.x1) < .05 && s.y + s.r > w.y0 && s.y - s.r < w.y1) {
    w.off = true; emit(G, 'crumble', wall > 0 ? w.x0 : w.x1, s.y, { smash: true });
  }
}

// The armour has just broken: the mourning one leaves more time, the bell one clears the room. Coffin bearers are too heavy,
// a candle up on the coffin stays there, a stone is no enemy.
export function broke(G) {
  const p = G.p;
  if (has(G, 'mourn')) p.inv = MOURN;
  if (!has(G, 'bell')) return;
  for (const e of G.en) if (e.live && e.k !== 'pall' && e.k !== 'rock' && !e.ride && Math.hypot(e.x - p.x, e.y + e.h / 2 - p.y - p.h / 2) < SHOVE.reach) {
    const d = sgn(e.x - p.x);
    e.push = { v: d * SHOVE.v, t: SHOVE.t };
    // An escort would be snapped back into step: it goes its own way from here.
    if (e.escort !== undefined && !e.st) { e.st = 1; e.d = -d; }
  }
}

// A shoved one flies back and does nothing else. Walkers stop at walls and edges; bats, which otherwise pass through
// masonry, stop short of it.
export function shoved(G, e) {
  const u = e.push, arena = G.L.MARKS.arena;
  e.vx = u.v;
  if (e.k === 'bat') {
    const b = { x: e.x + u.v * DT, y: e.y, w: e.w, h: e.h };
    if (!G.solids.some(s => !s.off && !oneWay(s) && hitBox(b, s.x0, s.x1, s.y0, s.y1))) e.x = b.x;
  } else {
    if (e.vy === 0 && floorAt(G, e.x + sgn(u.v) * e.w, e.y) < e.y - .3) e.vx = 0;
    e.vy -= GRAV * DT; move(G, e, DT);
  }
  if (e.form && arena) e.x = clamp(e.x, arena.x0 + e.w, arena.x1 - e.w);
  if (e.range) e.x = clamp(e.x, e.range[0], e.range[1]); // a Polisher is not to be had off his stretch
  u.t -= DT;
  if (u.t <= 1e-6) { delete e.push; e.vx = 0; }
}
