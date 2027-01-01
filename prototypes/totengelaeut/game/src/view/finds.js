// What parts 2a and 2b add to the picture of any level: rings and the chain, what lies about, the graves that want something, the
// offering box, Nib's stall and its wares, the nails of the Tackers, the safe, the coffin posts, low masonry and two pieces of decor. It reads the level's lists (G.L) and the
// keep, and remembers only how things move: a shake, a spin, a door swinging open.
import { V, Q } from '../math.js';
import { BOX, SPH, CYL, TOR } from '../render/renderer.js';
import { COL } from '../render/kit.js';
import { lying, safeOpen, QUIET } from '../sim/collect.js';
import { floorAt } from '../sim/sim.js';
import { LEVELS } from '../sim/levels/index.js';
import { TX, T } from '../texts.js';
import { lettering } from './manifest.js';
import { paintBoard } from './signs.js';
import { drawNail, TACK_H, TIP } from './actors.js';
import { drawHobnails } from './chase.js';
import { createOffering } from './offering.js';
import { TACKER } from '../sim/tacker.js';

const PI = Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = k => k * k * (3 - 2 * k), YAW = a => Q.axis(0, 1, 0, a), ROLL = a => Q.axis(0, 0, 1, a), PITCH = a => Q.axis(1, 0, 0, a), ID = [0, 0, 0, 1];
const GOLD = [1.9, 1.5, .62], IRONY = [1.55, 1.45, 1.3], SAFE = [.17, .20, .19], BRICK = [.36, .2, .15], DUST = [.035, .033, .030], COUGH = [.20, .165, .12]; // the safe has stood a long time: its dust is pale
const STALL_H = 3.4; // how tall the coffin of the stall stands
const GIVE = .7; // seconds a grave good is on its way from his hands to the grave
// The clock on the safe stands at four, the number of knocks it wants. Knocked, its hour hand counts: one, two, three, four.
// REST: that hour; HOLD: seconds the count can still be read after the safe has given its verdict (QUIET after the last knock).
const REST = 4, HOLD = 1.5, FACE = [.60, .50, .31], INK = [.035, .024, .016];
const PULL = .18, GLINT = .34; // seconds a coin the magnet has caught is on its way to the head, and the glint where it lay
const TIMBER = ['board', 'crate', 'trap', 'bench', 'hatch', 'bridge', 'ledge']; // what a nail knocks into rather than rings off
const STUCK = 30, HELD = 25; // nails that stay in the walls at most, and for how many seconds
const WOOD = [.30, .19, .10], CLOTH = [.30, .05, .07], WHITE = [.75, .72, .66], PEG = [.62, .45, .24];

// The boards of the stall, lettered again with every change of language: its sign and one price tag for each ware.
export function stallBoards(R, A) {
  const board = (name, w, text) => { A.ids[name] = lettering(R, name, w, (g, W, H) => paintBoard(g, W, H, [text], '#2b1a0e', '#f4dca6'), 768); };
  board('stallsign', 7, T('stall'));
  for (const w of LEVELS.quarter.WARES) board('price_' + w.id, 5, T('ware_' + w.id, { p: w.price }));
}

// One link of the chain: how long it is, and how far apart the centres of two stand.
export const LINK = .22, PITCHED = .15;
// The link at c that runs along u, the i-th of its chain: every other one stands across. sink(mesh, data).
export function drawLink(sink, A, c, u, i) {
  const q = Q.mul(Q.fromY(u), Q.axis(0, 1, 0, i % 2 ? Math.PI / 2 + .25 : .25)), o = V.sub(c, V.mul(u, LINK / 2));
  if (A.has('link')) sink(A.ids.link, [...o, 10, ...q, LINK, LINK, LINK, 0, 1.75, 1.62, 1.45, .06]);
  else sink(TOR, [...c, 4, ...Q.mul(q, Q.axis(1, 0, 0, Math.PI / 2)), .13, .5, .2, .15, .5, .48, .44, 0]);
}

// Points along the chain from a to b, one every PITCHED units. It hangs len long: straight when stretched, else it bellies
// out: downwards where it runs level, to the side `side` (-1 or 1) where it runs steeply, never under floor. bend: [x, y, z]
// pulls the middle that way instead (he stands on his own skull and the slack goes behind him). tip: where the rules measure
// len to, when the drawing ends short of it (the skull's middle): only what is slack there is slack here.
export function chainPoints(a, b, len, { bend = null, side = -1, floor = -Infinity, tip = null } = {}) {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (tip) len = d + Math.max(0, len - Math.hypot(tip[0] - a[0], tip[1] - a[1]));
  const sag = Math.min(1.6, Math.sqrt(Math.max(0, len - d) * d * .375)), level = d ? Math.abs(b[0] - a[0]) / d : 1;
  const pull = bend || [side * sag * (1 - level) * .7, -sag * (.25 + .75 * level), 0];
  const at = f => { const k = 4 * f * (1 - f); return [a[0] + (b[0] - a[0]) * f + pull[0] * k, Math.max(floor, a[1] + (b[1] - a[1]) * f + pull[1] * k), a[2] + (b[2] - a[2]) * f + pull[2] * k]; };
  const out = [], N = 64; let prev = at(0), left = PITCHED / 2;
  for (let i = 1; i <= N; i++) {
    const q = at(i / N), l = V.len(V.sub(q, prev)); let used = 0;
    while (l - used >= left) { used += left; left = PITCHED; const p = [0, 1, 2].map(c => prev[c] + (q[c] - prev[c]) * used / l); out.push({ p, t: V.norm(V.sub(q, prev)) }); }
    left -= l - used; prev = q;
  }
  return out;
}

export function createFinds(A) {
  let shake = 0, door = -1, rattle = 0, cock = 0, spin = 0, give = null, opened = false, count = null, hand = REST * PI / 6, pulled = [], stuck = [], nib = { mood: null, t: 9 };
  const offering = createOffering();
  const reset = () => { offering.reset(); stuck = []; nib = { mood: null, t: 9 }; shake = 0; door = -1; rattle = 0; cock = 0; spin = 0; give = null; opened = false; count = null; hand = REST * PI / 6; pulled = []; };
  const hour = () => count ? count.n % 12 : REST;

  // fx: puff, sparks, say(key)
  function event(G, e, fx) {
    const { x, y } = e;
    offering.event(G, e, fx);
    switch (e.type) {
      // What the sound has to know and the event does not say is noted on it here, before it is played (main.js).
      case 'nailstick': {
        const s = G.solids.find(q => !q.off && x > q.x0 - .01 && x < q.x1 + .01 && y > q.y0 && y < q.y1), face = s ? (e.d > 0 ? s.x0 : s.x1) : x;
        e.wood = !!s && TIMBER.includes(s.kind); stuck.push({ x: face, y, d: e.d, t: 0, lean: Math.sin(x * 91 + stuck.length * 7) * .09 }); if (stuck.length > STUCK) stuck.shift();
        if (e.wood) fx.puff(face - e.d * .1, y, .3, 5, [.09, .06, .03], { v: 1.3, size: .1, life: .5, dir: -e.d * .5 }); else fx.sparks(face - e.d * .05, y, 9, 4.5);
        break;
      }
      case 'respawn': stuck = []; break;
      case 'bite': if (G.L.id === 'quarter' && x < 262) e.cloth = true; break; // the rings up to here are the widow's washing lines
      case 'coin': if (e.pull) pulled.push({ x, y, t: 0 }); fx.puff(x, y, .3, 9, [1.6, 1.15, .35], { v: 2.2, up: 1.6, size: .06, life: .45, g: 5, add: true }); break;
      case 'valuation': nib = { mood: 'eye', t: 0 }; fx.say('valuation_' + e.rank, 3); break;
      case 'sale': nib = { mood: e.ok ? 'sold' : 'no', t: 0 }; if (e.ok) { fx.sparks(x, y, 22, 3.5, [2, 1.4, .5]); fx.say('sold_' + e.id, 3); } else if (e.why !== 'owned') fx.say('sale_' + e.why, 3); break;
      // A checkpoint that gives no armour back says so.
      case 'check': if (G.L.CHECK?.[e.i]?.bare) fx.say('check_bare', 3.4, true); break;
      case 'good': fx.sparks(x, y, 18, 3, [2.2, 1.9, 1.1]); break;
      case 'plea': fx.say('plea_' + e.id, 3.4); break;
      case 'thanks': fx.say(TX['thanks_' + e.id] ? 'thanks_' + e.id : 'thanks', 4); give = { id: e.id, x0: G.p.x + G.p.f * .4, y0: G.p.y + .8, x1: x, y1: y + .4, t: 0 }; fx.sparks(x, y + .5, 22, 3, [2.2, 1.6, .7]); break;
      case 'knocksafe': shake = 1; count = { n: e.n, t: QUIET + HOLD }; for (const f of G.L.SAFES) if (Math.abs((f.x0 + f.x1) / 2 - x) < 3) fx.puff((f.x0 + f.x1) / 2, f.y0 + (f.y1 - f.y0) * .45, .9, 6 + e.n * 2, COUGH, { v: 2.4, up: .6, size: .24, life: .9, a: .45 }); break;
      case 'safe':
        shake = e.open ? .5 : .8;
        for (const f of G.L.SAFES) { fx.puff((f.x0 + f.x1) / 2, f.y0 + (f.y1 - f.y0) * .7, .9, e.open ? G.gift ? 9 : 26 : 16, COUGH, { v: e.open ? 2.6 : 1.8, size: G.gift ? .26 : .45, life: G.gift ? .8 : 1.4, dir: e.open ? 0 : -.3, a: G.gift ? .35 : .6 }); /* little for the gift: nothing may stand before it */ if (e.open) fx.sparks((f.x0 + f.x1) / 2, f.y0 + 1, 20, 3, [1.8, 1.4, .7]); }
        if (e.open) { door = 0; opened = true; }
        break;
      case 'offer': if (!e.ok) { rattle = 1; fx.puff(x, y + 1.3, .2, 7, DUST, { v: 1.2, size: .24 }); } break; // a paid one: offering.js
      case 'egg': if (e.id === 'cock') { cock = 1; fx.sparks(x, y, 20, 5); } else if (e.id === 'quiet') fx.say('quiet', 2.6); break;
      case 'post': if (!e.ok) fx.say('parcel', 2.8); break;
      case 'crumble': if (!e.smash && G.L.id === 'quarter') e.awning = true; if (e.smash) { fx.puff(x, y, .5, 22, DUST, { v: 3, size: .55 }); fx.toss('stone', x, y, 9); } break;
    }
  }

  function update(dt, G) {
    if (G) offering.update(dt, G);
    shake = Math.max(0, shake - dt * 2.2); rattle = Math.max(0, rattle - dt * 2); cock = Math.max(0, cock - dt * .45); spin += cock * cock * dt * 22;
    if (door >= 0) door += dt; if (give && (give.t += dt) > GIVE) give = null;
    pulled = pulled.filter(c => (c.t += dt) < GLINT); stuck = stuck.filter(n => (n.t += dt) < HELD); nib.t += dt;
    if (count && (count.t -= dt) <= 0) count = null;
    // The hand only ever goes forward, quickly: a jump that is seen.
    const to = hour() * PI / 6, ahead = (to - hand + 4 * PI) % (2 * PI);
    hand = ahead < .005 || ahead > 2 * PI - .005 ? to : (hand + ahead * Math.min(1, dt * 14)) % (2 * PI);
  }

  // c: { t, add, late, P, lights, near(x, y), box, seg, model, flame, warm }
  function draw(G, c) {
    const { t, add, late, P, lights, near, box, seg, model, flame } = c, k = G.keep, p = G.p, L = G.L;
    const glow = (x, y, z, s, r, g, b) => P.push(x, y, z, s, r, g, b, 0);
    const flash = (x, y, speed, sharp) => Math.pow(Math.max(0, Math.sin(t * speed + x * 3.7 + y)), sharp);
    // A glint: two thin gleaming needles crossed, gone as quickly as it came. s is its length, k how far it is open.
    const star = (x, y, z, s, k, tone = [1, .86, .52]) => { const a = .25 + k * .5; for (const [turn, len] of [[0, 1], [PI / 2, .72]]) add(BOX, [x, y, z, 5, ...ROLL(a + turn), s * len * k, .016 * k, .016 * k, .006 * k, ...tone, 4 * k]); glow(x, y, z + .02, .07, .5 * k, .38 * k, .18 * k); };

    // Nails: one in the air leaves the muzzle and is soon at the height the rules give it; one that found a wall stays in it.
    for (const n of G.nails || []) if (near(n.x, n.y)) {
      const y = n.y - (TACKER.y - TACK_H * TIP[1]) * Math.max(0, 1 - n.go / 1.5), q = n.d > 0 ? ID : YAW(PI);
      drawNail(add, [n.x, y, .12], q, .55, .5); glow(n.x + n.d * .3, y, .2, .16, .34, .26, .17); for (let i = 1; i < 6; i++) glow(n.x - n.d * (.2 + i * .2), y, .14, .12 - i * .014, .20 / i, .16 / i, .13 / i);
    }
    for (const n of stuck) if (near(n.x, n.y)) drawNail(add, [n.x - n.d * .17, n.y, .12], Q.mul(n.d > 0 ? ID : YAW(PI), ROLL(n.lean + Math.sin(n.t * 60) * .12 * Math.max(0, 1 - n.t * 3))), .5, .12);

    // Rings. With the chain in hand they catch the light now and then, so that old ground shows new ways.
    for (const r of L.RINGS) if (near(r.x, r.y)) {
      const mine = k.chain && !(G.s.st === 'bite' && G.s.ring === r), a = mine ? flash(r.x, r.y, 1.7, 14) : 0, em = mine ? .05 + .035 * Math.sin(t * 2.2 + r.x) + a * .12 : 0;
      const off = c.jolt?.ring === r ? c.jolt : null, x = r.x + (off?.dx ?? 0), y = r.y + (off?.dy ?? 0) - (c.sag?.(r.id) ?? 0); // jerking with what it holds, giving under his weight
      if (!model('ring', x, y - .34, -.12, 1, ID, IRONY, em)) { add(TOR, [x, y, -.1, 4, ...PITCH(PI / 2), .62, .8, .62, .15, .62, .56, .40, 0]); box(r.x - .05, r.x + .05, r.y + .28, r.y + .7, -.15, -.05, COL.iron, 4, .02); }
      if (mine && a > .05) { const an = .8 + Math.floor((t * 1.7 + r.x * 3.7 + r.y) / (PI * 2)) * 2.4; star(r.x + Math.cos(an) * .27, r.y + Math.sin(an) * .27, .08, .34, a); } // one point of the rim catches the light, each time another
    }

    const lie = lying(G);
    for (const o of lie.coins) if (near(o.x, o.y)) {
      const y = o.y + Math.sin(t * 2.3 + o.x * 1.9) * .025, a = flash(o.x, o.y, 2.1, 16);
      if (!model('coin', o.x, y - .18, .02, .36, YAW(t * 2.2 + o.x * 1.7), GOLD, .16)) add(CYL, [o.x, y, .02, 4, ...PITCH(PI / 2), .34, .08, .34, 1, .9, .65, .2, .3]);
      glow(o.x, y, -.1, .45, .045, .032, .009); if (a > .05) star(o.x + .09, y + .1, .14, .3, a);
    }
    for (const o of pulled) { // on its way to the head, wherever that has got to; where it lay, a glint
      if (o.t < GLINT) star(o.x, o.y + .06, .2, .5, Math.sin(PI * o.t / GLINT), [.75, .88, 1]); if (o.t >= PULL) continue;
      const f = ease(o.t / PULL), x = o.x + (G.s.x - o.x) * f, y = o.y + (G.s.y - o.y) * f;
      if (!model('coin', x, y - .18, .08, .36, YAW(o.t * 30), GOLD, .3)) add(CYL, [x, y, .08, 4, ...PITCH(PI / 2), .34, .08, .34, 1, .9, .65, .2, .3]);
      glow(x, y, .1, .4, .12, .085, .025);
    }
    for (const o of lie.teeth) if (near(o.x, o.y)) { const y = o.y + Math.sin(t * 2) * .06; model('tooth', o.x, y - .22, .1, .42, YAW(t * 1.2), [1.3, 1.25, 1.05], .08) || late(SPH, [o.x, y, .1, 3, ...ID, .3, .45, .3, 0, .95, .9, .75, .3]); glow(o.x, y, .2, .5, .06, .048, .018); const a = flash(o.x, o.y, 2.3, 12); if (a > .05) star(o.x + .1, y + .14, .34, .36, a, [1, .95, .8]); }
    for (const o of lie.goods) if (near(o.x, o.y)) {
      const y = o.y + Math.sin(t * 1.9 + o.x) * .04, a = flash(o.x, o.y, 2.6, 10); good(o.id, o.x, y - .18, .05, 1, c, YAW(Math.sin(t * .8 + o.x) * .5 - .2));
      glow(o.x, y, -.1, .7, .045, .038, .02); if (a > .05) star(o.x + .17, y + .24, .42, .4, a, [1, .94, .78]);
    }

    // Graves of those who miss something. The dead one looks out; once served he wears it, and candles burn.
    for (const g of L.GRAVES) if (near(g.x, g.y)) {
      const served = k.given.includes(g.wants) && !(give && give.id === g.wants), side = p.x < g.x ? -1 : 1, hx = g.x + .12, hy = g.y + .34, hz = -.55;
      model('grave_a', g.x - .12, g.y - .05, -1.25, 1.55, YAW(.06), [1.1, 1.08, 1.05]) || box(g.x - .5, g.x + .3, g.y, g.y + 1.4, -1.4, -1.15, COL.stone, 1, .2);
      add(SPH, [g.x + .05, g.y - .02, -.5, 2, ...ID, 1.7, .42, .9, 0, ...COL.earth, 0]);
      const q = Q.mul(YAW(side < 0 ? -PI + 1.0 : -1.0), ROLL(served ? .1 + .04 * Math.sin(t * 1.4) : -.22)), head = (lx, ly, lz) => V.add([hx, hy, hz], Q.rot(q, [lx, ly, lz]));
      model('skull', ...head(0, -.21, 0), .44, Q.mul(q, YAW(PI / 2)), [1.1, 1.08, 1]) || add(SPH, [hx, hy, hz, 3, ...q, .42, .38, .4, 0, .8, .75, .64, 0]);
      for (const z of [-1, 1]) { const e = head(.16, -.02, z * .09); if (served && z > 0 && g.wants === 'eye') { good('eye', e[0] + side * .04, e[1] - .09, e[2] + .05, .42, c, YAW(side * .4)); continue; } late(SPH, [...e, 5, ...ID, .05, .05, .05, 0, 1, .55, .2, served ? 4 : 1.4]); glow(e[0], e[1], e[2] + .05, .14, served ? .2 : .06, served ? .08 : .025, .006); }
      if (served) {
        if (g.wants === 'dentures') good('dentures', ...head(.14, -.24, 0), .55, c, Q.mul(q, YAW(PI / 2)));
        if (g.wants === 'shoe') good('shoe', g.x + .72, g.y - .02, -.3, .95, c, YAW(PI / 2 - .5));
        if (g.wants === 'peg') good('peg', ...head(.02, .1, .04), .7, c, q); // clipped on, so that nothing slips
        if (g.wants === 'horseshoe') good('horseshoe', g.x - .12, g.y + .82, -1.02, 1.3, c, ID); // nailed to the stone
        if (g.wants === 'hobnails') good('hobnails', g.x + .72, g.y - .02, -.3, 1.05, c, YAW(-.3));
        for (const s of [-.72, -.5]) { const h = s < -.6 ? .3 : .2; add(CYL, [g.x + s, g.y + h / 2, -.2, 15, ...ID, .09, h, .09, .92, .75, .62, .42, 1]); flame(g.x + s, g.y + h + .06, -.2, .13); }
        lights.push({ x: g.x - .5, y: g.y + .8, z: .3, r: 3.4, c: [1.3, .6, .2] });
      } else glow(g.x, g.y + .5 + ((t * .25 + g.x) % 1) * .8, -.3, .35, .030, .040, .052); // something of him is still missing
    }
    if (give) { const f = ease(give.t / GIVE), x = give.x0 + (give.x1 - give.x0) * f, y = give.y0 + (give.y1 - give.y0) * f + Math.sin(f * PI) * .9; good(give.id, x, y - .15, .4, 1, c, YAW(t * 6)); glow(x, y, .5, .34, .2, .15, .055); }

    // The offering box: a throw at it pays. It rattles whatever comes of it. What shows it from afar: offering.js.
    for (const b of L.BOXES) if (near(b.x, b.y)) {
      const s = Math.sin(t * 55) * Math.max(rattle, offering.shake(b)) * .09;
      model('offerbox', b.x, b.y, -.62, 1.65, Q.mul(ROLL(s), YAW(-.12)), [1.5, 1.4, 1.25], .03) || box(b.x - .45, b.x + .45, b.y, b.y + 1.6, -.9, -.4, COL.wood, 6, .06, ROLL(s));
      offering.beacon(G, b, c, star);
    }
    offering.draw(G, c);

    if (L.MARKS?.stall && near((L.MARKS.stall.x0 + L.MARKS.stall.x1) / 2, L.MARKS.stall.y)) stall(G, L.MARKS.stall, c);

    for (const f of L.SAFES) if (near((f.x0 + f.x1) / 2, f.y0)) safe(G, f, c);

    // Coffin posts. A shut one stays dull until the one down in the vault has been used; taking him, it shakes and glows.
    for (const o of L.POSTS) if (near(o.x, o.y)) {
      const open = !!o.home || k.eggs.includes('post'), b = G.boarding?.id === o.id && G.boarding.t < .5 && p.build <= 0 ? G.boarding.t / .5 : 0, s = Math.sin(t * 48) * .05 * b;
      model('postcoffin', o.x, o.y, -.78, 2.25, Q.mul(ROLL(s + .02), YAW(-.18)), open ? [1.5, 1.4, 1.3] : [.62, .62, .66], open ? .03 + b * .35 : 0) || box(o.x - .55, o.x + .55, o.y, o.y + 2.2, -1, -.6, COL.wood, 6, .1, ROLL(s));
      if (open) { glow(o.x, o.y + 1.2, -.4, 2.2, .030 + b * .09, .042 + b * .16, .022 + b * .08); lights.push({ x: o.x, y: o.y + 2.4, z: .6, r: 3.2, c: [.55 + b, .62 + b * 1.4, .4 + b * .8] }); }
    }

    // Low masonry (the iron boot breaks it): a patched wall of small bricks, then a heap.
    for (const w of G.solids) if (w.low && !w.hid && near(w.x0, w.y0)) {
      const wd = w.x1 - w.x0, mx = (w.x0 + w.x1) / 2;
      if (!w.off) {
        box(w.x0 + .06, w.x1 - .06, w.y0, w.y1 - .04, -1.5, .7, [.05, .035, .03], 1, .03);
        const rows = Math.max(1, Math.round((w.y1 - w.y0) / .34)), h = (w.y1 - w.y0) / rows;
        for (let j = 0; j < rows; j++) { const cut = wd * (j % 2 ? .38 : .66) + Math.sin(j * 5.3) * .07; for (const [a, b] of [[0, cut], [cut, wd]]) { const v = .8 + .3 * Math.abs(Math.sin(j * 12.7 + a * 9)); box(w.x0 + a + .015, w.x0 + b - .015, w.y0 + j * h + .015, w.y0 + (j + 1) * h - .015, -1.4, .84 + Math.sin(j * 3.1 + a * 7) * .06, V.mul(BRICK, v), 1, .045, ROLL(Math.sin(j * 7.7 + a * 5) * .025)); } }
      } else for (let i = 0; i < 11; i++) { const v = Math.sin(i * 12.9 + w.x0) * .5 + .5, u = Math.sin(i * 4.7) * .5 + .5, s = .18 + v * .2; box(mx - .9 + u * 1.8 - s / 2, mx - .9 + u * 1.8 + s / 2, w.y0 + (i > 7 ? .14 : 0), w.y0 + (i > 7 ? .14 : 0) + s * .6, -1.2 + v * 1.8, -1.2 + v * 1.8 + s, V.mul(BRICK, .7 + u * .4), 1, .05, Q.mul(ROLL((v - .5) * .9), YAW(u * 3))); }
    }

    for (const e of L.EGGS) if (near(e.x, e.y)) {
      if (e.id === 'cock') { // a tin rooster on its rod, spinning when it has been struck
        // It stands on a mast that reaches whatever is below, however far: a little behind him, clamped with two collars.
        const base = e.y - .5, f = floorAt(G, e.x, base), foot = Math.max(-6, f > -1e3 ? f : -6);
        if (base - foot > .05) { seg(add, [e.x, foot, -.7], [e.x, base + .08, -.1], .2, .08, COL.iron, 4); for (const k of [.55, .86]) add(SPH, [e.x, foot + (base - foot) * k, -.7 + .6 * k, 4, ...ID, .3, .12, .3, 0, ...COL.iron, 0]); }
        add(SPH, [e.x, base + .03, -.1, 4, ...ID, .2, .2, .2, 0, ...COL.iron, 0]);
        model('weathercock', e.x, base, -.1, 1.05, YAW(spin + Math.sin(t * .6) * .12), [1.6, 1.5, 1.3], .05 + cock * .2) || box(e.x - .35, e.x + .35, base + .2, base + .7, -.14, -.06, COL.iron, 4, .05);
        lights.push({ x: e.x - .6, y: e.y + .5, z: 1.2, r: 2.8, c: [.55, .65, .9] });
      } else if (e.id === 'riser') { // the early riser and his coffee
        const x = e.x + .55, y = e.y, sway = Math.sin(t * 1.1) * .02;
        model('coffeeskeleton', x, y, -.72, 1.5, Q.mul(ROLL(sway), YAW(-.55)), [1.3, 1.25, 1.15], .04) || box(x - .25, x + .25, y, y + 1.4, -.9, -.6, [.8, .75, .64], 3, .1);
        for (let i = 0; i < 4; i++) { const u = (t * .35 + i * .25) % 1; glow(x - .28 + Math.sin(t * 1.7 + i * 2) * .05 * u, y + .86 + u * .55, -.3, .09 + u * .12, .06 * (1 - u), .06 * (1 - u), .065 * (1 - u)); }
        lights.push({ x: x - .9, y: y + 1.3, z: .4, r: 2.8, c: [1.1, .62, .28] });
      }
    }
  }

  // One grave good, standing on (x, y, z); s scales it against its size where it lies.
  function good(id, x, y, z, s, c, q) {
    if (id === 'dentures') { c.model('dentures', x, y, z, .3 * s, q, [1.35, 1.25, 1.15], .1) || c.add(BOX, [x, y + .15 * s, z, 3, ...q, .4 * s, .2 * s, .3 * s, .08, .9, .5, .45, .1]); return; }
    if (id === 'eye') { c.model('glasseye', x, y, z, .42 * s, q, [1.4, 1.35, 1.3], .14) || c.add(SPH, [x, y + .2 * s, z, 3, ...q, .26 * s, .26 * s, .26 * s, 0, .8, .85, .9, .3]); return; }
    if (id === 'peg') { // two wooden legs crossed under an iron spring
      if (c.model('peg', x, y, z, .5 * s, q, [1.8, 1.6, 1.35], .2)) return;
      for (const d of [-1, 1]) c.add(BOX, [...V.add([x, y + .2 * s, z], Q.rot(q, [d * .045 * s, 0, 0])), 6, ...Q.mul(q, ROLL(d * .13)), .065 * s, .42 * s, .09 * s, .015, ...PEG, .12]);
      c.add(TOR, [x, y + .23 * s, z, 4, ...Q.mul(q, PITCH(PI / 2)), .15 * s, .4 * s, .15 * s, .2, ...IRONY, .08]);
      return;
    }
    if (id === 'horseshoe') { // open downwards: seven pieces of iron in a bow
      if (c.model('horseshoe', x, y, z, .4 * s, q, [1.4, 1.35, 1.3], .14)) return;
      for (let i = 0; i < 7; i++) { const a = -.55 + i * (PI + 1.1) / 6; c.add(BOX, [...V.add([x, y + .2 * s, z], Q.rot(q, [Math.cos(a) * .15 * s, Math.sin(a) * .16 * s, 0])), 4, ...Q.mul(q, ROLL(a)), .075 * s, .13 * s, .07 * s, .012, .62, .64, .70, .18]); }
      return;
    }
    if (id === 'hobnails') return drawHobnails(x, y, z, s, c, q); // chase.js
    c.model('boot', x, y, z, .34 * s, q, [2.1, 1.1, .8], .12) || c.add(BOX, [x, y + .12 * s, z, 6, ...q, .4 * s, .24 * s, .22 * s, .05, .35, .16, .1, .1]);
  }

  // Nib stands beside his counter and turns after the customer. Valuing, he leans in and the loupe gleams; a sale makes him
  // hop; refusing, he shakes his head.
  function keeper(G, x, y, z, c) {
    const { t, add, model } = c, { mood, t: s } = nib, turn = clamp((G.p.x - x) * .16, -.35, .75), eye = mood === 'eye' && s < 2.4 ? Math.sin(PI * Math.min(1, s / 2.4)) : 0;
    const hop = mood === 'sold' && s < .9 ? Math.abs(Math.sin(s * 10.5)) * .18 * (1 - s / .9) : 0, no = mood === 'no' && s < 1.1 ? Math.sin(s * 17) * .4 * (1 - s / 1.1) : 0;
    const q = Q.mul(YAW(turn + no), Q.mul(PITCH(eye * .2), ROLL(Math.sin(t * 1.7) * .022 - eye * .05))), h = 1.25;
    model('nib', x, y + hop, z, h, q, [1.5, 1.4, 1.28], .06) || (model('skull', x, y + .85 + hop, z, .5, Q.mul(q, YAW(PI / 2)), [1.1, 1.08, 1]) || add(SPH, [x, y + 1.1 + hop, z, 3, ...ID, .45, .42, .4, 0, .8, .75, .64, 0]), add(BOX, [x, y + .42, z, 6, ...q, .5, .84, .3, .1, ...WOOD, 0]));
    // The loupe, held before his eye.
    const l = V.add([x, y + hop, z], Q.rot(q, [-.11 * h, .74 * h, .3 * h])), flashes = Math.pow(Math.max(0, Math.sin(t * 1.3 + 1)), 30), g = Math.max(eye, flashes);
    if (g > .05) { for (const [a, len] of [[0, 1], [PI / 2, .7]]) add(BOX, [l[0], l[1], l[2] + .05, 5, ...ROLL(.5 + a), .42 * g * len, .016 * g, .016 * g, .006 * g, .85, .93, 1, 4 * g]); c.P.push(l[0], l[1], l[2] + .1, .2, .22 * g, .28 * g, .36 * g, 0); }
  }

  // Nib's stall: a coffin stood up as a shop window behind the counter, the armour on it, the nightcap on a hook above, each
  // with its price. Sold, the cap is gone and its price with it.
  function stall(G, m, c) {
    const { t, add, box, seg, model, lights } = c, mid = (m.x0 + m.x1) / 2, y = m.y, wd = m.x1 - m.x0;
    const real = A.has('stall');
    if (!model('stall', mid - .42, y, -1.55, STALL_H, ID, [1.35, 1.25, 1.15], .04)) {
      box(mid - wd * .36, mid + wd * .36, y, y + 4.6, -1.6, -1.35, WOOD, 6, .08);
      box(mid - wd * .5, mid + wd * .5, y + 2.7, y + 3.6, -1.62, -1.37, WOOD, 6, .12); // the shoulders
      for (const d of [-1, 1]) box(mid + d * wd * .5 - .08, mid + d * wd * .5 + .08, y, y + 4.5, -1.4, -1.05, COL.wood, 6, .03);
      box(mid - wd * .42, mid + wd * .42, y, y + .66, -.75, -.3, COL.wood, 6, .05); // the counter
      box(mid - wd * .44, mid + wd * .44, y + .62, y + .72, -.8, -.24, CLOTH, 6, .02);
    }
    keeper(G, mid - 1.85, y, -.45, c);
    model('stallsign', mid, y + .1, -.2, .4, ID, [1, 1, 1], .22); // on the front of the counter: higher up it would leave the picture
    // The lamp on the counter and the one over the door of the shop.
    const top = y + (real ? .35 * STALL_H : .72), lx = mid + (real ? .5 : .9); c.flame(lx, top + .42, -.42, .12);
    lights.push({ x: lx, y: top + .7, z: .1, r: 2.6, c: [1.5, .8, .28] }, { x: mid - 1.1, y: y + 3, z: 1.4, r: 4.5, c: [1.15, .72, .34] });
    for (const w of G.L.WARES) {
      const sold = w.id === 'cap' && G.keep.perks.includes('cap');
      if (w.id === 'repair') model('breastplate', w.x - .25, top - .02, -.45, .72, YAW(Math.sin(t * .7) * .18), [1.4, 1.35, 1.25], .08) || box(w.x - .55, w.x + .05, top, top + .72, -.6, -.35, [.55, .56, .6], 4, .14);
      else { // the hook on its arm, and the cap on it while it is for sale
        seg(add, [w.x, w.y + 1.05, -.2], [w.x, w.y + .72, -.2], .045, .045, COL.iron, 4); seg(add, [w.x, w.y + 1.05, -.2], [w.x, w.y + 1.05, -1.35], .06, .06, COL.iron, 4);
        if (real) seg(add, [w.x, y + STALL_H - .15, -1.35], [w.x, w.y + 1.08, -1.35], .08, .08, COL.iron, 4); // the coffin ends lower than the arm: a rod holds it
        add(TOR, [w.x, w.y + .66, -.2, 4, ...PITCH(PI / 2), .14, .4, .14, .2, ...IRONY, 0]);
        if (!sold) {
          const sway = Math.sin(t * 1.3) * .06;
          if (!model('nightcap', w.x, w.y - .12, -.2, .75, ROLL(sway), [1.4, 1.25, 1.2], .1)) {
            seg(add, [w.x, w.y + .02, -.2], [w.x + sway, w.y + .62, -.2], .52, .06, CLOTH, 6, .08); add(TOR, [w.x, w.y + .02, -.2, 6, ...ID, .5, .7, .5, .12, ...WHITE, .05]);
            add(SPH, [w.x + sway, w.y + .64, -.2, 6, ...ID, .15, .15, .15, 0, ...WHITE, .08]);
          }
        }
      }
      if (!sold) model('price_' + w.id, w.x + 1.95, w.y - .2, -.2, .4, ID, [1, 1, 1], .25);
    }
  }

  // The face and hands of the clock on top, drawn over the painted ones so that the hour hand can move.
  function clock({ add, seg }, x, y, z) {
    const at = (a, k, dz = .012) => [x + Math.sin(a) * .33 * k, y + Math.cos(a) * .24 * k, z + dz];
    add(CYL, [x, y, z - .01, 8, ...PITCH(PI / 2), .65, .02, .47, 1, ...FACE, .2]);
    for (let i = 0; i < 12; i++) add(SPH, [...at(i * PI / 6, .84, .004), 8, ...ID, .03, .03, .012, 0, ...INK, 0]);
    seg(add, at(0, 0), at(0, .78), .032, .02, INK, 8); seg(add, at(0, 0, .02), at(hand, .70, .02), .075, .035, INK, 8);
    add(SPH, [...at(0, 0, .025), 8, ...ID, .09, .09, .03, 0, ...INK, 0]);
  }

  // The safe with its stopped clock. Knocks shake it; open, its door stands out to the left and stays so.
  function safe(G, f, c) {
    const { t, add, box, model, lights } = c, open = safeOpen(G.keep, f), w = f.x1 - f.x0, h = f.y1 - f.y0, sx = Math.sin(t * 57) * shake * shake * .07, x = (f.x0 + f.x1) / 2 + sx, front = .34;
    if (A.has('safe')) { const z = A.size.safe; add(A.ids.safe, [x, f.y0, front - .5, 10, ...ROLL(sx * .12), h * .96 * (w / h) / z[0], h, 1 / z[2], 0, 1.3, 1.28, 1.2, .02]); }
    else box(x - w / 2, x + w / 2, f.y0, f.y1, -.7, front, SAFE, 4, .1);
    lights.push({ x: x - .4, y: f.y1 + .7, z: 1.9, r: 4.6, c: [1.0, .72, .42] });
    clock(c, x, f.y0 + h * .855, A.has('safe') ? -.05 : front + .02);
    if (!open) return;
    // Open: a black inside with an empty hook where the chain hung, and the door swung out.
    const a = ease(clamp(!opened || door < 0 ? 1 : door / 1.1, 0, 1)), dw = w * .56, dh = h * .6, cy = f.y0 + h * .42;
    box(x - dw / 2, x + dw / 2, cy - dh / 2, cy + dh / 2, front - .02, front + .015, [.006, .005, .004], 1, .02);
    box(x - dw / 2 + .05, x + dw / 2 - .05, cy - .03, cy + .03, front, front + .06, SAFE, 4, .01);
    add(TOR, [x, cy + dh * .28, front + .06, 4, ...PITCH(PI / 2), .2, .4, .2, .2, .5, .42, .25, 0]);
    const q = YAW(-a * 1.9), hinge = [x - dw / 2, cy, front + .05], mid = V.add(hinge, Q.rot(q, [dw / 2, 0, 0]));
    add(BOX, [...mid, 4, ...q, dw, dh, .12, .03, ...SAFE, 0]);
    for (const [u, s] of [[.0, 1], [-.32, .35], [.32, .35]]) add(TOR, [...V.add(mid, Q.rot(q, [u * dw, u * dh * .9, .09])), 4, ...Q.mul(q, PITCH(PI / 2)), .34 * s, .5, .34 * s, .2, .55, .5, .38, 0]);
  }

  return { event, update, draw, reset, offering, get hour() { return hour(); } };
}
