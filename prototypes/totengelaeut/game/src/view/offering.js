// The offering box in the picture. From afar: warm light in its slot, a slow glint and a coin that turns above it and drops
// in. Paying: the coins fly from him into the slot one by one, the box answers, and either a new armour comes out of it and
// closes round him or gold runs up over the one he wears. The rules have paid and armoured him in the tick of the throw; this
// only says how much of it is to be seen yet (worn, gild). Times in cues.js, which the sound goes by too.
import { Q } from '../math.js';
import { BOX, CYL } from '../render/renderer.js';
import { purse, PRICE } from '../sim/collect.js';
import { PAY } from '../cues.js';

const PI = Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = k => k * k * (3 - 2 * k), mix = (a, b, k) => a + (b - a) * k, YAW = a => Q.axis(0, 1, 0, a), ROLL = a => Q.axis(0, 0, 1, a), PITCH = a => Q.axis(1, 0, 0, a);
const COIN = [2.1, 1.6, .6], PLATE = [.55, .56, .62], GILT = [.95, .66, .16];
// Where the slot is, from the box's place; how near he has to come for it to glow up.
export const SLOT = { dx: -.02, y: 1.6, z: -.45 };
const SEEN = 7;
const landed = a => a.gold ? PAY.answer + PAY.motes : PAY.answer + PAY.plates; // when what was paid for is on him
const over = a => landed(a) + (a.gold ? PAY.sweep : .45);

export function createOffering() {
  let anims = [], shed = false, keen = 0, was = 0;
  // Where the light's breath, the coin's turn and the glint are. Their pace follows keen, so each is summed up step by step:
  // pace times view time would jump with every change of pace, the more the longer the game has run.
  let pulse = 0, spin = 0, gleam = 0, open = 0, asked = -1; // open: how far the box shows that it asks, and which one
  // The coin of the box that asks is pinned where it hangs. sink and shrink are what it still was on its way down and short
  // of its size when the question came: both run out, so it rises from there and does not jump.
  let pinned = false, sink = 0, shrink = 0;
  const phase = x => ((was + x) % 2.6) / 2.6, fallen = p => clamp((p - .72) / .22, 0, 1) ** 2, size = p => (p < .94 ? Math.min(1, p * 8) : 0);
  const reset = () => { anims = []; shed = false; keen = 0; open = 0; pinned = false; sink = shrink = 0; };
  const slot = b => [b.x + SLOT.dx, b.y + SLOT.y, SLOT.z];

  // fx: puff, sparks, say(key), toss(name, x, y, n)
  function event(G, e, fx) {
    switch (e.type) {
      case 'offer': if (e.ok) anims.push({ t: 0, gold: !!e.gold, b: { x: e.x, y: e.y }, fx, from: [], live: true, step: 0, god: !!G.god }); else fx.say('offer_' + e.why, 3, false, { p: PRICE }); break;
      // A blow: what is still on its way never arrives, the coins fly on. Gold leaves in pieces.
      case 'armour': for (const a of anims) a.live = false; if (e.gold) { shed = true; fx.toss('gild', e.x, e.y + .8, 16); fx.sparks(e.x, e.y + .9, 34, 6, [2.6, 1.8, .5]); fx.say('gold_lost', 2.2); } break;
      case 'die': case 'respawn': case 'post': if (e.type !== 'post' || e.ok) reset(); break;
    }
  }

  function update(dt, G) {
    was += dt; if (shed && G.p.inv <= 0) shed = false;
    for (const a of anims) {
      const t0 = a.t; a.t += dt; const at = v => t0 < v && a.t >= v, [x, y] = slot(a.b);
      for (let i = 0; i < PRICE; i++) if (at(PAY.flight + i * PAY.apart)) a.fx.puff(x, y, .1, 2, [1.8, 1.3, .4], { v: .9, up: 1.2, size: .045, life: .3, g: 5, add: true });
      if (at(PAY.answer)) a.fx.sparks(x, y, 26, 4, a.gold ? [2.6, 1.9, .6] : [2.2, 1.7, 1.1]);
      if (a.live && at(landed(a))) { a.fx.sparks(G.p.x, G.p.y + .85, a.gold ? 12 : 16, 3.5, a.gold ? [2.6, 1.9, .6] : [1.5, 1.5, 1.7]); if (a.gold) a.fx.say('offer_gilded', 2.6); }
    }
    anims = anims.filter(a => a.t < over(a) && a.god === !!G.god); // the test mode takes its trial with it
    // How keen the box is: he is near and has something to gain.
    const want = G.p.armour < 2 && purse(G.keep) >= PRICE ? Math.max(0, ...G.L.BOXES.map(b => clamp((SEEN - Math.hypot(G.p.x - b.x, G.p.y - b.y)) / 3, 0, 1))) : 0;
    keen += (want - keen) * Math.min(1, dt * 4);
    pulse = (pulse + dt * (2 + keen * 2)) % (2 * PI); spin = (spin + dt * (2.6 + keen * 4)) % (2 * PI); gleam = (gleam + dt / mix(3.6, 1.5, keen)) % 1;
    const rest = Math.max(0, 1 - dt * 8); sink *= rest; shrink *= rest;
    if (G.ask) { // its coin waits, and drops on from there once the box closes
      const x = G.L.BOXES[asked = G.ask.i].x;
      if (!pinned) { const p = phase(x); sink = Math.min(1, fallen(p) + sink); shrink = 1 - Math.max(0, size(p) - shrink); }
      was = 26.78 - x % 2.6;
    }
    pinned = !!G.ask;
    open += ((G.ask ? 1 : 0) - open) * Math.min(1, dt * 6);
  }

  // How much armour to draw on him: what the rules have, less what is still on its way.
  const worn = armour => Math.max(0, armour - anims.filter(a => a.live && a.t < landed(a)).length);
  // How far up the gold has run, 1 once it is all on.
  const gild = () => { const a = anims.find(a => a.live && a.gold && a.t >= landed(a)); return a ? ease(clamp((a.t - landed(a)) / PAY.sweep, 0, 1)) : 1; };
  // How hard a box shakes: a tick for every coin, a jolt when it answers.
  const shake = b => anims.reduce((s, a) => { if (a.b.x !== b.x || a.b.y !== b.y) return s; const u = a.t - PAY.flight, coin = u >= 0 && u < PRICE * PAY.apart ? .3 * (1 - (u % PAY.apart) / PAY.apart) : 0, jolt = a.t >= PAY.answer ? Math.max(0, 1 - (a.t - PAY.answer) * 2.5) * 1.2 : 0; return Math.max(s, coin, jolt); }, 0);

  const coin = ({ add, model }, x, y, z, h, turn, em) => model('coin', x, y - h / 2, z, h, YAW(turn), COIN, em) || add(CYL, [x, y, z, 4, ...PITCH(PI / 2), h * .9, h * .22, h * .9, 1, .9, .65, .2, em]);

  // What draws the eye: called for every box in view. star: finds.js's glint.
  function beacon(G, b, c, star) {
    const { t, P, lights } = c, [x, y, z] = slot(b), here = keen * clamp((SEEN - Math.hypot(G.p.x - b.x, G.p.y - b.y)) / 3, 0, 1), breathe = .5 + .5 * Math.sin(pulse + b.x), ask = G.L.BOXES[asked] === b ? open : 0;
    const answer = anims.reduce((s, a) => a.b.x === b.x && a.b.y === b.y && a.t >= PAY.answer ? Math.max(s, 1 - (a.t - PAY.answer) * 2) : s, 0);
    const k = .55 + .2 * breathe + here * (.55 + .35 * breathe) + answer * 2 + ask * .9;
    // The light in the slot, a halo round it and a wide faint one behind the box, which is what carries from far off.
    P.push(x, y, z + .06, .19 + ask * .07, 1.7 * k, .95 * k, .25 * k, 0, x, y, z + .02, .8 + here * .3 + answer * .8, .13 * k, .072 * k, .017 * k, 0, x, y - .35, -1.05, 2.3 + here * .4, .085 * k, .052 * k, .016 * k, 0);
    lights.push({ x, y: y + .35, z: .55, r: 3 + here + answer * 2, c: [.8 * k, .46 * k, .17 * k] });
    // A glint every few seconds, oftener when he can pay.
    const u = ((gleam + b.x * .1) % 1) * mix(3.6, 1.5, keen) / .45; if (u < 1) star(x + .26, y + .14, .05, .55, Math.sin(PI * u), [1, .9, .6]);
    // The coin above: it turns, waits, and drops into the slot. While the box asks it hangs just over it and stays.
    if (!anims.some(a => a.b.x === b.x && a.b.y === b.y)) {
      const p = phase(b.x), mine = G.L.BOXES[asked] === b, grow = Math.max(0, size(p) - (mine ? shrink : 0));
      const up = y + .62 - ask * .12 + Math.sin(t * 2.2) * .04, cy = mix(up, y, Math.min(1, fallen(p) + (mine ? sink : 0)));
      if (grow > 0) { coin(c, x, cy, z + .06, (.3 + ask * .1) * grow, spin, .35 + here * .35 + ask * .3); P.push(x, cy, z + .1, .3, .10 + here * .12, .07 + here * .08, .02, 0); }
      else P.push(x, y + .03, z + .1, .34, .9, .6, .18, 0);
    }
  }

  // The coins on their way, the plates or the gold on theirs.
  function draw(G, c) {
    const { t, add, P, lights, model } = c, p = G.p;
    for (const a of anims) {
      const [sx, sy, sz] = slot(a.b);
      for (let i = 0; i < PRICE; i++) {
        const f = (a.t - i * PAY.apart) / PAY.flight; if (f < 0 || f >= 1) continue;
        const o = a.from[i] ||= [p.x + p.f * .22, p.y + .85], x = mix(o[0], sx, f), y = mix(o[1], sy, f) + Math.sin(PI * f) * (.55 + Math.abs(sx - o[0]) * .1);
        coin(c, x, y, mix(.45, sz + .05, f), .27, t * 14 + i, .5); P.push(x, y, mix(.5, sz + .1, f), .22, .34, .23, .06, 0);
      }
      if (!a.live || a.t < PAY.answer) continue;
      const span = a.gold ? PAY.motes : PAY.plates, f = (a.t - PAY.answer) / span, cx = p.x + p.f * .08, cy = p.y + .8;
      if (f < 1) {
        if (a.gold) for (let i = 0; i < 14; i++) { // gold on the wing
          const g = clamp(f * 1.5 - i * .036, 0, 1), e = ease(g), r = Math.sin(PI * g) * (.3 + (i % 3) * .12), x = mix(sx, cx, e) + Math.cos(i * 2.4 + t * 9) * r * .5, y = mix(sy, cy - .2, e) + Math.sin(i * 2.4 + t * 9) * r;
          if (g <= 0) continue; add(BOX, [x, y, .4, 4, ...Q.mul(YAW(t * 11 + i), ROLL(i + t * 8)), .1, .075, .025, .008, ...GILT, .9]); P.push(x, y, .45, .2, .6, .42, .1, 0);
        } else { // the plates of a new armour: the big one and six small ones
          const e = ease(f), x = mix(sx, p.x + p.f * .03, e), y = mix(sy, p.y + .42, e) + Math.sin(PI * f) * .6, z = mix(sz, .3, e), turn = (1 - e) * 7;
          model('breastplate', x, y, z, mix(.3, .55, e), Q.mul(ROLL(turn), YAW(p.f > 0 ? PI / 2 - .5 : -PI / 2 + .5)), [1.9, 1.75, 1.6], .5) || add(BOX, [x, y + .2, z, 4, ...ROLL(turn), .4, .4, .2, .08, ...PLATE, .5]);
          for (let i = 0; i < 6; i++) {
            const g = clamp(f * 1.25 - i * .05, 0, 1), h = ease(g), an = i * PI / 3 + (1 - h) * 5, r = (.62 * Math.sin(PI * g) + .17);
            if (g <= 0) continue; const px = mix(sx, cx, h) + Math.cos(an) * r * g, py = mix(sy, cy, h) + Math.sin(an) * r * g;
            add(BOX, [px, py, .45, 4, ...Q.mul(YAW(an + t * 6), ROLL(an * 2)), .2, .15, .045, .016, ...PLATE, .35]); P.push(px, py, .5, .09, .2, .2, .26, 0);
          }
          P.push(x, y + .2, z + .1, .35, .14, .13, .15, 0);
        }
        continue;
      }
      // Arrived: a flash on the plates; gold runs up as a band of light.
      const u = a.t - landed(a);
      if (a.gold) {
        const k = clamp(u / PAY.sweep, 0, 1), y = p.y + .42 + ease(k) * .66, b = Math.sin(PI * Math.min(1, k * 1.05)) ;
        if (k < 1) { for (let i = -2; i <= 2; i++) P.push(p.x + i * .1, y, .5, .13, .8 * b, .56 * b, .16 * b, 0); add(BOX, [p.x, y, .42, 5, 0, 0, 0, 1, .66, .022, .022, .006, 1, .86, .45, 5 * b]); lights.push({ x: p.x, y, z: 1.1, r: 3, c: [1.4 * b, .95 * b, .25 * b] }); }
      } else if (u < .4) {
        const b = 1 - u / .4; P.push(cx, cy, .55, .25 + u * 1.3, .5 * b * b, .47 * b * b, .42 * b * b, 0); lights.push({ x: p.x, y: cy + .2, z: 1.3, r: 3.5, c: [1.7 * b, 1.55 * b, 1.3 * b] });
      }
    }
  }

  return { event, update, draw, beacon, reset, worn, gild, shake, get shed() { return shed; }, get busy() { return anims.length > 0; } };
}
