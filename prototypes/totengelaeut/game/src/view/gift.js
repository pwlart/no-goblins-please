// The chain moment as a picture. G.gift.t (sim/gift.js, 4.8 s) is the only clock: where every link, the skull and the
// hands are follows from it. Remembered: the links as they fall away afterwards, and the first ring's glow.
import { V, Q } from '../math.js';
import { BOX, SPH, TOR } from '../render/renderer.js';
import { drawLink, PITCHED } from './finds.js';
import { GIFT } from '../sim/gift.js';

const PI = Math.PI, ID = [0, 0, 0, 1], clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, k) => a + (b - a) * k, ease = k => k * k * (3 - 2 * k);
const span = (t, a, b) => ease(clamp((t - a) / (b - a), 0, 1));
const hash = n => { const s = Math.sin(n * 91.7 + 3.1) * 23421.631; return s - Math.floor(s); };
const AT = Object.fromEntries(GIFT), DUST = [.075, .068, .055];
export const LINKS = 84; // 12.6 long: far too long, as it should be
const HEAD = 1.29; // where the worn skull sits above his feet

// ---- what the hero and the camera do, from the state alone
export const giftCamera = G => G.gift ? { k: span(G.gift.t, 0, .55), x: G.p.x + G.gift.f * .3, y: G.p.y } : null;

// The skull, moved away from where it is worn: dragged off backwards by the weight, snapped back crooked, set straight.
export function giftSkull(G) {
  const g = G.gift; if (!g) return null;
  const t = g.t, f = G.p.f, off = span(t, AT.drag + .08, AT.drag + .38), back = span(t, AT.home, AT.home + .2), crook = 1 - span(t, AT.home + .3, AT.home + .55);
  if (off <= 0 && t < AT.home) { const up = span(t, AT.snap, AT.snap + .16); return up > 0 ? { dx: -f * .07 * up, dy: .04 * up, roll: f * .5 * up } : null; } // head back, chin up
  if (t < AT.home) { const hop = off >= 1 ? Math.abs(Math.sin((t - AT.drag - .38) * 14)) * .07 * Math.max(0, 1 - (t - AT.drag - .38) * 2.6) : 0; return { dx: -f * mix(.07, .62, off), dy: .04 * (1 - off) - (HEAD - .3) * off * off + Math.sin(off * PI) * .22 + hop, roll: f * mix(.5, 2.1, off) }; }
  return { dx: -f * .62 * (1 - back), dy: -(HEAD - .3) * (1 - back) + Math.sin(back * PI) * .34, roll: f * mix(2.1, .6 * crook, back) };
}

// Where his hands go (from the chest; near one first), how much of that counts, and how he stands.
export function giftPose(G) {
  const g = G.gift; if (!g) return null;
  const t = g.t, s = Math.sin(t * 24);
  let k = span(t, 0, .25), at = [[.2, .06, .34], [.14, .02, -.34]], wide = 0, lean = 0;
  // Each pose flows out of the one before.
  const to = (from, secs, hands, legs, back) => { const u = span(t, from, from + secs); if (u <= 0) return; at = at.map((h, i) => V.mix(h, hands[i], u)); wide = mix(wide, legs, u); lean = mix(lean, back, u); };
  to(AT.whirl, .3, [[.34, .24, .4], [-.26, .3, -.4]], 1, -.03);
  to(AT.snap, .16, [[-.62, .5, .46], [.66, .5, -.34]], 1, -.22); // the hero: both arms flung wide and up, clear of his face, chest out, held until the weight pulls
  to(AT.drag + .06, .12, [[.16 + s * .05, .46 + s * .03, .2], [-.12 - s * .05, .44 - s * .03, -.2]], .8, .12); // where was it?
  to(AT.home, .1, [[.12, .34, .3], [-.12, .34, -.3]], .5, 0);
  const w = Math.sin(clamp((t - AT.home - .28) / .28, 0, 1) * PI * 2) * .06;
  to(AT.home + .22, .1, [[.14 + w, .4 - w, .36], [-.38 + w, .54 + w, -.24]], .5, 0); // both on the skull: at the cheek and behind
  if (t > AT.done - .15) k *= 1 - span(t, AT.done - .15, AT.done);
  return { k, at, wide, lean };
}
// The scarf in the whirl: a wind to add, and how much it is lifted.
export function giftWind(G) {
  const g = G.gift; if (!g) return { wind: 0, lift: 0 };
  const k = span(g.t, AT.whirl, AT.whirl + .25) * (1 - span(g.t, AT.snap, AT.snap + .5));
  return { wind: Math.sin(g.t * 9) * 2.2 * k, lift: 11 * k };
}

// ---- the chain
const bez = (a, b, c, u) => [0, 1, 2].map(i => mix(mix(a[i], b[i], u), mix(b[i], c[i], u), u));
// A heap laid as one continuous coil, so that it reads as chain: s counts links from the bottom.
const coil = (s, c, floor, n, rise) => { const a = s * .47, r = .29 + .15 * Math.sin(s * .17), u = s / n; return [c[0] + Math.cos(a) * r * 1.3, floor + .035 + rise * u * (1.25 - r * 1.9) + .018 * Math.sin(s * 1.3), c[2] + Math.sin(a) * r * .7]; };

// Where the links are at t. ctx: hx, hy (his feet), f (his facing, to the safe), mouth (the safe's opening), pile.
function whirlAt(i, t, m) {
  const R = .93 + .11 * Math.sin(i * .21), a = -m.f * (t * 6.4) + m.f * i * PITCHED / R, h = .56 + .8 * i / LINKS;
  return [m.hx + Math.cos(a) * R, m.hy + h - .55 * Math.sin(a), Math.sin(a) * R * .68]; // tilted rings: in front it stays below his chin
}
function boundAt(i, m, skull) { // one end at the breastbone, the other at the back of the skull, the weight on the floor behind
  const { hx, hy, f } = m, chest = [hx + f * .12, hy + .8, .22], down = [hx + f * .5, hy + .05, .42], heap = [hx - f * 1.0, hy, -.05], nape = [skull[0] - f * .18, skull[1] - .02, -.16];
  const A = 7, B = 21, C = LINKS - 11;
  if (i < A) return bez(chest, [hx + f * .58, hy + .52, .38], down, i / A);
  if (i < B) { const u = (i - A) / (B - A); return [mix(down[0], heap[0] + f * .4, u), hy + .045 + .02 * Math.sin(i * 1.7), .42 + Math.sin(u * PI) * .1 + .03 * Math.sin(i * .9)]; }
  if (i < C) return coil(i - B, heap, hy, C - B, .36);
  return bez(coil(C - B, heap, hy, C - B, .36), [mix(heap[0], nape[0], .25), mix(hy + .4, nape[1], .8), -.3], nape, (i - C) / (LINKS - 1 - C));
}
function linkAt(i, t, m, skull) {
  const u = i / LINKS;
  if (t < AT.whirl) { // out of the safe and into the heap
    const out = AT.pile + i * .0083; if (t < out) return null;
    const k = clamp((t - out) / .2, 0, 1), spot = coil(i, m.pile, m.hy, LINKS, .52);
    if (k >= 1) { const since = t - out - .2; spot[1] += Math.abs(Math.sin(since * 16)) * .1 * Math.max(0, 1 - since * 3.5); return spot; }
    return bez(m.mouth, [mix(m.mouth[0], spot[0], .45), Math.max(m.mouth[1], m.hy + 1.25) + .3, .55], spot, k);
  }
  if (t < AT.snap) { const k = span(t, AT.whirl + u * .25, AT.whirl + .32 + u * .25), to = whirlAt(i, t, m); return k >= 1 ? to : V.mix(coil(i, m.pile, m.hy, LINKS, .52), to, k); }
  const to = boundAt(i, m, skull), k = span(t, AT.snap + u * .07, AT.snap + .17 + u * .07);
  return k >= 1 ? to : V.mix(whirlAt(i, t, m), to, k);
}
// Every link of the moment: [{ i, p, u }] (u: the way it lies). Never one across his face: there it passes behind.
export function giftLinks(G, t, floor = G.p.y) {
  const g = G.gift, f = g.f, hx = G.p.x, hy = floor, safe = G.L.SAFES[0], near = Math.abs(g.x - hx);
  const m = { hx, hy, f, mouth: [g.x, (safe?.y0 ?? hy) + .84, .42], pile: [hx + f * clamp(near * .6, .7, 1.05), hy, .38] };
  const sk = giftSkull({ gift: { ...g, t }, p: G.p }) || { dx: 0, dy: 0 }, skull = [hx + G.p.f * .06 + sk.dx, hy + HEAD + sk.dy, 0];
  const at = []; for (let i = 0; i < LINKS; i++) { const p = linkAt(i, t, m, skull); if (p) at.push({ i, p }); }
  for (const l of at) if (Math.abs(l.p[0] - skull[0]) < .4 && Math.abs(l.p[1] - skull[1]) < .38 && l.p[2] > -.3) l.p[2] = -.34;
  at.forEach((l, n) => { const a = at[n - 1]?.i === l.i - 1 ? at[n - 1].p : l.p, b = at[n + 1]?.i === l.i + 1 ? at[n + 1].p : l.p, d = V.sub(b, a); l.u = V.len(d) > 1e-4 ? V.norm(d) : [1, 0, 0]; });
  return { links: at, skull, chest: [hx + f * .12, hy + .8, .22], m };
}

export function createGiftShow(A) {
  let last = null, fallen = null, pending = false, glow = 0, time = 0;
  const reset = () => { last = fallen = null; pending = false; glow = 0; };
  function update(dt, G) {
    time += dt; glow = Math.max(0, glow - dt);
    if (fallen && (fallen.t += dt) > 1.1) fallen = null;
    if (!G.gift && last) { fallen = { t: 0, links: last.links, floor: last.floor }; last = null; pending = true; } // done, or a key ended it
  }
  function events(G, fx) {
    let jolt = 0;
    for (const e of G.ev) if (e.type === 'gift' && G.gift) {
      const x = G.gift.x, f = G.gift.f, y = G.L.SAFES[0]?.y0 ?? G.p.y;
      if (e.k === 'klonk') { jolt = .28; fx.puff(x - .6, y + 1.2, .6, 7, DUST, { v: 2, size: .26, life: .6 }); fx.puff(x, y + .1, .7, 10, DUST, { v: 2.4, size: .3, life: .7 }); fx.sparks(x, y + .9, 22, 5, [2.6, 1.9, .6]); }
      else if (e.k === 'whirl') fx.sparks(G.p.x + f * .8, G.p.y + .3, 14, 4, [2.6, 1.9, .6]);
      else if (e.k === 'snap') { jolt = .12; fx.sparks(G.p.x + f * .12, G.p.y + .8, 12, 3, [2.8, 2.6, 2]); }
      else if (e.k === 'drag') fx.puff(G.p.x - G.p.f * .7, G.p.y + .15, .3, 10, DUST, { v: 1.4, size: .3 });
      else if (e.k === 'home') { jolt = .08; fx.sparks(G.p.x, G.p.y + HEAD, 8, 2.5, [2.2, 2, 1.4]); }
    }
    return jolt;
  }

  const star = (c, p, s, k, tone) => { if (k <= .02) return; for (const [turn, len] of [[0, 1], [PI / 2, .72], [PI / 4, .4], [-PI / 4, .4]]) c.late(BOX, [...p, 5, ...Q.axis(0, 0, 1, turn + .2), s * len * k, .022 * k, .022 * k, .008, ...tone, 4.5 * k]); };
  // One link, shining as much as em says.
  const link = (c, p, u, i, em, gold = 0) => drawLink((m, d) => { d[12] = mix(d[12], 1.5, gold); d[13] = mix(d[13], 1.0, gold); d[14] = mix(d[14], .34, gold); d[15] = em; c.add(m, d); }, A, p, u, i);

  function ring(G, c) { // the first ring the chain can hold on to
    const safe = G.L.SAFES[0], r = safe && G.L.RINGS?.filter(o => Math.abs(o.y - safe.y0) < 12 && o.x > safe.x1).sort((a, b) => a.x - b.x)[0]; if (!r) return;
    if (pending && c.cam && Math.abs(r.x - c.cam.x) < c.cam.z * .8 && Math.abs(r.y - c.cam.y) < c.cam.z * .6) { pending = false; glow = 2; }
    if (glow <= 0) return;
    const k = Math.min(1, glow * 2, (2 - glow) * 4) * (.82 + .18 * Math.sin(time * 7)), at = [r.x, r.y - .12, .05];
    c.late(TOR, [at[0], at[1] - .2, at[2] - .2, 5, ...Q.axis(1, 0, 0, PI / 2), .56, .34, .56, .07, 1, .74, .28, 2.6 * k]);
    star(c, [r.x + .2, r.y + .02, .2], .8, k, [1, .86, .5]);
    c.P.push(r.x, r.y - .3, .1, 1.9, .2 * k, .14 * k, .045 * k, 0); c.lights.push({ x: r.x, y: r.y - .3, z: .9, r: 4, c: V.mul([1.8, 1.25, .45], k), keep: true });
  }

  function draw(G, c) {
    ring(G, c);
    if (fallen) { // the links drop, lie, and go one after the other
      for (const l of fallen.links) {
        if (fallen.t > .55 + l.i / LINKS * .5) continue;
        const y = Math.max(fallen.floor + .04, l.p[1] - 9 * fallen.t * fallen.t * (.8 + .4 * hash(l.i)));
        link(c, [l.p[0], y, l.p[2]], y > fallen.floor + .05 ? l.u : [l.u[0] || 1, 0, l.u[2]], l.i, .06 + .9 * Math.max(0, 1 - fallen.t * 2.5));
      }
    }
    const g = G.gift; if (!g || G.p.ground === false) return;
    const t = clamp(g.t + ((c.a ?? 1) - 1) / 60, 0, AT.done), { links, skull, chest, m } = giftLinks(G, t), whirling = t >= AT.whirl && t < AT.snap + .2;
    for (const l of links) {
      // Gold light runs along them while they whirl, a slow sheen afterwards.
      const run = Math.max(0, Math.cos(l.i * .23 - t * 13)) ** 5, em = .12 + (whirling ? 3.2 * run : .3 * run + .1);
      link(c, l.p, l.u, l.i, em, whirling ? run : .3 * run);
      if (whirling && run > .3) c.P.push(l.p[0], l.p[1], l.p[2] + .08, .2, .2 * run, .13 * run, .032 * run, 0);
    }
    last = { links, floor: G.p.y };
    // Gold light out of the safe, and on him while it lasts.
    const out = span(t, 0, .18) * (1 - span(t, AT.snap - .4, AT.snap + .4));
    if (out > 0) {
      const [mx, my] = m.mouth;
      c.lights.push({ x: mx - g.f * .3, y: my + .2, z: 1.1, r: 5, c: V.mul([1.25, .85, .3], out), keep: true });
      c.P.push(mx, my, .55, 2.2 * (.9 + .1 * Math.sin(t * 17)), .09 * out, .06 * out, .016 * out, 0); c.P.push(mx, my, .6, .8, .22 * out, .15 * out, .045 * out, 0);
      for (let i = 0; i < 16; i++) { const u = (t * 1.4 + hash(i)) % 1, a = hash(i + 7) * PI * 2; c.P.push(mx + Math.cos(a) * u * 1.5, my + Math.sin(a) * u * 1.1 + u * .3, .7, .07, (1 - u) * out, .7 * (1 - u) * out, .22 * (1 - u) * out, 0); }
    }
    c.lights.push({ x: G.p.x + g.f * .3, y: G.p.y + 1.1, z: 1.5, r: 4.2, c: V.mul([1.3, .95, .45], span(t, AT.pile, AT.whirl)), keep: true });
    // The snap: a short white glint at both ends.
    const flash = span(t, AT.snap + .15, AT.snap + .24) * (1 - span(t, AT.snap + .36, AT.snap + .62));
    star(c, [chest[0], chest[1], .42], .95, flash, [.95, .97, 1]); star(c, [skull[0] - G.p.f * .3, skull[1], .3], .75, flash, [.95, .97, 1]);
    if (flash > .05) { c.P.push(chest[0], chest[1], .45, 1.5 * flash, .4 * flash, .42 * flash, .5 * flash, 0); c.lights.push({ x: chest[0], y: chest[1] + .3, z: 1.2, r: 4, c: V.mul([1.8, 1.9, 2.2], flash), keep: true }); }
    // The links at his breastbone and skull: a clasp each, so that one sees where it holds.
    if (t >= AT.snap + .2) for (const p of [chest, [skull[0] - g.f * .2, skull[1] - .02, -.14]]) { c.add(TOR, [p[0], p[1], p[2], 4, ...Q.axis(1, 0, 0, PI / 2), .13, .34, .13, .14, 1.1, .85, .35, .4]); c.add(SPH, [p[0], p[1], p[2] + .03, 4, ...ID, .06, .06, .05, 0, 1.2, .95, .4, .6]); }
  }

  return { reset, update, events, draw };
}
