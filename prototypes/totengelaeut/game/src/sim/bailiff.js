// The bailiff (package N3): comes only to whoever orders a blow on credit, and takes nothing that lasts. G.due is there only while he
// is; the keep hears of him once he is beaten. Three rounds, each with a tool that has to be spoilt with what lies about up there: the
// stamp that sticks, the magnet that chokes on a coin, the dunning call that the bell drowns. A spoilt tool leaves him open; a head on
// him then counts, a round without one is played again. What he hits he seals: three seals and the fight is over, one comes off with every
// count. Same law as sim.js, and nothing here draws from rnd().
import { DT, clamp, sgn, emit, hitBox } from './core.js';
import { find } from './secrets.js';
import { bootOn } from './boot.js';
import { letGo } from './chain.js';
import { peal } from './shatter.js';

// Seconds, units, units a second. shift: after so long he gives up the next time he rests; else someone who neither wins nor loses (the
// test mode, or always in the air) would never be rid of him. With the longest that can still come before that rest (test/bailiff.test.mjs
// adds it up: 28.8) the bars are never shut for more than 75. leap: how high he jumps, his hat just below the rim of the bell.
export const DUE = {
  hp: 3, seals: 3, w: .6, h: 2.2, come: 2.2, walk: 4.6, open: { stamp: 2.6, magnet: 4.2, call: 3.4 }, hurt: 1.1, rest: .7, shift: 46,
  stamp: { mark: .95, stuck: 1.7, reach: 1.15, leap: 2.3 }, magnet: { warm: .7, pull: 3.2, v: 5, coin: 15 }, call: { breath: 3.2, wave: 11, high: .75, after: 1.2 },
};
const ROUNDS = ['stamp', 'magnet', 'call'];

export function summonBailiff(G) {
  const A = G.L.DUE.arena; for (const e of G.en) if (e.loose) e.live = false;
  G.due = { st: 'fight', act: 'come', at: 0, x: A.x0 + 1.4, d: 1, hp: DUE.hp, seals: 0, n: 0, coins: G.L.DUE.coins.map(x => ({ x, st: 'on', t: 0 })) };
  G.p.x = clamp(G.p.x, A.x0 + .6, A.x1 - .6); emit(G, 'bailiff', G.due.x, A.y, { st: 'come' });
}
const to = (b, act) => { b.act = act; b.at = 0; };
const open = (G, b, why) => { to(b, 'open'); b.why = why; delete b.wave; emit(G, 'spoilt', b.x, G.L.DUE.arena.y + 1, { why }); };
// The bell has been struck during the fight.
export function helmet(G, bell) { const b = G.due; peal(G, bell, { free: true, fight: true }); if (b.st === 'fight' && b.act === 'breath') open(G, b, 'call'); }

function seal(G, b, dir) {
  const p = G.p; if (G.god || p.inv > 0 || b.st !== 'fight') return;
  letGo(G); b.seals++; p.inv = 1.6; p.vx = dir * 6; p.vy = 7; p.freeze = .15; emit(G, 'seal', p.x, p.y, { n: b.seals, dir });
  if (b.seals >= DUE.seals) { b.st = 'lost'; b.at = 0; delete b.wave; emit(G, 'bailiff', b.x, p.y, { st: 'lost' }); }
}

export function bailiff(G, inp) {
  const b = G.due; if (!b) return;
  const p = G.p, s = G.s, { arena: A, back } = G.L.DUE, D = DUE;
  if (p.dead || G.phase !== 'play') { delete G.due; return; }
  b.at += DT; const dx = p.x - b.x;
  if (b.st !== 'fight') { // over, one way or the other: a moment to take it in
    if (b.at < 2) return;
    const won = b.st === 'won'; delete G.due;
    if (!won) { letGo(G, true); bootOn(G); Object.assign(p, { x: back, y: A.y, base: A.y, vx: 0, vy: 0, ground: true, on: null, inv: 1, build: .8 }); Object.assign(s, { st: 'home', x: back, y: A.y + 1.3, vx: 0, vy: 0 }); }
    return emit(G, 'bailiff', b.x, A.y, { st: won ? 'gone' : 'back' });
  }
  if (G.ev.some(e => e.type === 'throw')) delete s.billed;
  const head = s.st === 'fly' && !s.billed, near = (x, y0, y1, r) => Math.abs(s.x - x) < r + s.r && s.y + s.r > y0 && s.y - s.r < y1, up = A.y + (b.y || 0), body = near(b.x, up, up + D.h, D.w); // in his leap a head rolls through under him
  const mine = p.y < A.y + D.h && Math.abs(dx) < D.w + p.w;
  // The coins under seal: a head rolled low sends one along the floor. It chokes the magnet while he winds as well: the right answer a moment early is right.
  for (const c of b.coins) {
    c.t -= DT;
    if (c.st === 'on' && s.st === 'fly' && s.low && Math.abs(s.x - c.x) < s.r + .3 && s.y < A.y + .8) { c.st = 'go'; c.v = sgn(s.vx) * D.magnet.coin; c.at = c.x; c.t = 1.5; emit(G, 'coinkick', c.x, A.y + .2); }
    else if (c.st === 'go') { c.at += c.v * DT; if ((b.act === 'warm' || b.act === 'pull') && Math.abs(c.at - b.x) < D.w + .3) { c.st = 'off'; c.t = 2.5; open(G, b, 'magnet'); } else if (c.t <= 0 || c.at < A.x0 || c.at > A.x1) { c.st = 'off'; c.t = 1.5; } }
    else if (c.st === 'off' && c.t <= 0) c.st = 'on';
  }
  const bounce = () => { s.billed = true; s.vx *= -.5; s.vy = Math.max(s.vy, 4); };
  const round = ROUNDS[D.hp - b.hp], next = () => to(b, 'walk');
  if ((b.age = (b.age || 0) + DT) > D.shift && b.act === 'rest') { b.st = 'lost'; b.at = 0; b.tired = true; delete b.wave; return emit(G, 'bailiff', b.x, A.y, { st: 'lost', tired: true }); }
  if (b.act === 'come' || b.act === 'rest') { if (b.at > (b.act === 'come' ? D.come : D.rest)) next(); }
  else if (b.act === 'walk') { // to where the next tool wants him
    const far = p.x > (A.x0 + A.x1) / 2 ? A.x0 + 2.4 : A.x1 - 2.4, goal = round === 'stamp' ? p.x - sgn(dx) * 5 : round === 'magnet' ? (b.goal ??= far) : A.call;
    const go = clamp(goal, A.x0 + 1, A.x1 - 1) - b.x; b.x += clamp(go, -D.walk * DT, D.walk * DT) * (round === 'stamp' ? 1 : 1.7); if (Math.abs(go) > .1) b.d = sgn(go);
    if (Math.abs(go) < .2 || round === 'stamp' && b.at > 1.6) { delete b.goal; b.d = sgn(dx); if (round === 'stamp') { b.mark = clamp(p.x, A.x0 + 1, A.x1 - 1); b.from = b.x; to(b, 'mark'); } else to(b, round === 'magnet' ? 'warm' : 'breath'); emit(G, 'tool', b.x, A.y, { k: round }); }
  } else if (b.act === 'mark') { // the red cross lies where he stood; the bailiff leaps onto it
    const k = clamp((b.at - D.stamp.mark * .45) / (D.stamp.mark * .55), 0, 1); b.x = b.from + (b.mark - b.from) * k; b.y = Math.sin(k * Math.PI) * D.stamp.leap;
    if (b.at >= D.stamp.mark) { b.y = 0; b.x = b.mark; to(b, 'stuck'); emit(G, 'slam', b.x, A.y);
      const off = p.x - b.mark; if (Math.abs(off) < D.stamp.reach + p.w && p.y < A.y + 1) seal(G, b, sgn(off)); // from the cross, not from where he was a tick ago
    }
  } else if (b.act === 'stuck') { // he tugs at it with both hands, bent over
    if (head && body) { bounce(); open(G, b, 'stamp'); } else if (b.at > D.stamp.stuck) { b.n++; to(b, 'rest'); }
  } else if (b.act === 'warm') { if (b.at > D.magnet.warm) to(b, 'pull'); }
  else if (b.act === 'pull') {
    // His armour is drawn, at any height; whoever leans against it holds his ground.
    p.x = clamp(p.x - sgn(dx) * D.magnet.v * DT, A.x0 + p.w, A.x1 - p.w); b.d = sgn(dx);
    if (Math.abs(dx) < D.w + p.w + .15 && p.y < A.y + D.h) { seal(G, b, sgn(dx)); to(b, 'rest'); } else if (b.at > D.magnet.pull) to(b, 'rest');
  } else if (b.act === 'breath') { if (b.at > D.call.breath) { to(b, 'shout'); b.wave = 0; emit(G, 'dun', b.x, A.y); } }
  else if (b.act === 'shout') {
    if (b.wave !== undefined) { b.wave += D.call.wave * DT; if (Math.abs(Math.abs(dx) - b.wave) < .35 + p.w && p.y < A.y + D.call.high) seal(G, b, sgn(dx)); if (b.wave > A.x1 - A.x0) delete b.wave; }
    if (b.wave === undefined && b.at > D.call.after) to(b, 'rest');
  } else if (b.act === 'open') {
    if (head && body) { bounce(); b.hp--; b.seals = Math.max(0, b.seals - 1); to(b, 'hurt'); emit(G, 'billhit', s.x, s.y, { hp: b.hp }); if (!b.hp) { b.st = 'won'; find(G, 'bailiff', b.x, A.y); emit(G, 'bailiff', b.x, A.y, { st: 'won' }); } }
    else if (b.at > D.open[b.why]) to(b, 'rest');
  } else if (b.act === 'hurt') { b.x = clamp(b.x - b.d * 3 * DT * (b.at < .4 ? 1 : 0), A.x0 + 1, A.x1 - 1); if (b.at > D.hurt) next(); }
  if (b.st !== 'fight') return;
  // Closed he is iron: the head comes back off him. Walking into him pushes one away, and seals nothing. But he lets one
  // past while he walks to where he winds or shouts, and while he breathes in: else he would shove whoever stands there into the corner,
  // where no coin lies between them, or stand before the bell like a wall.
  if (head && body && b.act !== 'open' && b.act !== 'hurt' && b.act !== 'come' && !s.billed) { bounce(); emit(G, 'block', s.x, s.y); }
  if (mine && !b.y && !(b.act === 'walk' && round !== 'stamp') && p.inv <= 0 && b.act !== 'breath' && b.act !== 'hurt') { const to = b.x + sgn(dx || 1) * (D.w + p.w + .02); p.x = clamp(to, A.x0 + p.w, A.x1 - p.w); }
}
