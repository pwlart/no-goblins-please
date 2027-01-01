// The picture of what the bell costs (rules: sim/bill.js): the price board at the left column of the tower, the rope with the bill pinned
// to it, the golden clapper, and the counter in the office. Read from G, nothing here writes to G; only motion is remembered.
import { Q } from '../math.js';
import { BOX, SPH, CYL, TOR } from '../render/renderer.js';
import { has } from '../sim/secrets.js';
import { T } from '../texts.js';
import { lettering } from './manifest.js';
import { paintBoard } from './signs.js';
import { inOffice } from './office.js';
import { fallen, cheap } from '../sim/shatter.js';
import { BELL } from './shatter.js';

const PI = Math.PI, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k;
const ID = [0, 0, 0, 1], ROLL = a => Q.axis(0, 0, 1, a), PITCH = a => Q.axis(1, 0, 0, a), YAW = a => Q.axis(0, 1, 0, a);
const IRON = [.10, .10, .115], WOOD = [.20, .12, .065], DARK = [.07, .045, .03], ROPE = [.62, .48, .27], BRASS = [.95, .68, .26], GOLD = [2.4, 1.8, .6], PAPER = [.92, .86, .68], RED = [.75, .06, .03];
const FALL = 5; // the bill rocks down (view.js, case 'bill'); after that it is found pinned to the rope
const words = key => [].concat(T(key)).flatMap(s => s.split(/(?<=[.?!])\s+/)); // a sentence a line

// ---- what the faces show: the number and a pile of five coins say the price without a word; on credit a red seal stands where the pile was
const SERIF = '"Palatino Linotype", Palatino, Georgia, serif';
// five coins in a pile: one disc beside the 5 reads as a nought from across the tower, a pile does not
function pile(g, x, y, r) {
  const ry = r * .34, edge = r * .2, step = r * .34;
  for (let i = 0; i < 5; i++) {
    const cx = x + [0, .07, -.05, .06, 0][i] * r, cy = y + r * .72 - i * step, oval = (dy, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(cx, cy + dy, r, ry, 0, 0, 7); g.fill(); };
    oval(edge, '#3d2806'); oval(edge * .7, '#a8761c'); oval(0, '#f0c04a'); g.lineWidth = r * .06; g.strokeStyle = '#7a520f'; g.beginPath(); g.ellipse(cx, cy, r * .68, ry * .66, 0, 0, 7); g.stroke();
  }
}
function seal(g, x, y, r) {
  g.fillStyle = '#b21f12'; g.beginPath(); for (let i = 0; i < 24; i++) { const a = i / 24 * PI * 2, k = r * (i % 2 ? 1 : .9); g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * k, y + Math.sin(a) * k); } g.fill();
  g.lineWidth = r * .1; g.strokeStyle = '#6d0f07'; g.beginPath(); g.arc(x, y, r * .62, 0, 7); g.stroke(); g.fillStyle = '#6d0f07'; g.fillRect(x - r * .35, y - r * .09, r * .7, r * .18);
}
function price(g, w, h, lines, ground, ink, credit, crossed) {
  g.fillStyle = ground; g.fillRect(0, 0, w, h); g.strokeStyle = ink; g.lineWidth = h * .025; g.strokeRect(h * .045, h * .045, w - h * .09, h - h * .09);
  const big = lines[0] ? .56 : .72, cy = h * (big / 2 + .07);
  g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `bold ${h * big}px ${SERIF}`; g.fillText('5', w * .3, cy + h * .02);
  (credit ? seal : pile)(g, w * .7, cy, h * big * .4);
  if (crossed) { g.strokeStyle = '#c4281a'; g.lineWidth = h * .08; g.lineCap = 'round'; g.beginPath(); g.moveTo(w * .12, h * .84); g.lineTo(w * .88, h * .16); g.stroke(); }
  if (!lines[0]) return;
  const room = h * .34 / lines.length; g.fillStyle = ink;
  lines.forEach((t, i) => { g.font = `bold 100px ${SERIF}`; const s = Math.min(room * .92, w * .88 / g.measureText(t).width * 100); g.font = `bold ${s}px ${SERIF}`; g.fillText(t, w / 2, h * .62 + room * (i + .5)); });
}

export function createBill(A) {
  let t = 0, face = 'idle', flip = 1, coins = null, gold = 99, fallT = -1, torn = -1, stampT = 99, shut = 0, hoist = 0, made = '', madeAt = -1;
  const reset = () => { face = 'idle'; flip = 1; coins = null; gold = 99; fallT = torn = -1; stampT = 99; shut = 0; hoist = 0; };
  function update(dt, G) {
    t += dt; gold += dt; stampT += dt; if (fallT >= 0) fallT += dt; if (torn >= 0) torn += dt; if (coins) { coins.t += dt; if (coins.t > 1.4) coins = null; }
    const want = G.tab ? (G.tab.credit ? 'credit' : 'ask') : 'idle';
    if (want !== face && flip >= 1) flip = 0;
    if (flip < 1) { const was = flip; flip = Math.min(1, flip + dt / .36); if (was < .5 && flip >= .5) face = want; }
    shut = clamp(shut + (G.half?.short ? dt * 3.5 : -dt * 2.5));
    hoist = clamp(hoist + (G.due?.st === 'fight' ? dt * 2.2 : -dt * 1.6)); // while the bailiff is at work, rope, bill and board are gone
  }
  function events(G, fx) {
    let jolt = 0;
    for (const e of G.ev) {
      if (e.type === 'encore' && e.paid) coins = { t: 0, x: G.p.x, y: G.p.y + 1.1 };
      else if (e.type === 'egg' && e.id === 'clapper') { gold = 0; const B = G.L.MARKS.bell; fx.sparks(B.x, 27.4, 36, 6, GOLD); }
      else if (e.type === 'bill') fallT = 0;
      else if (e.type === 'bailiff' && e.st === 'won') torn = 0;
      else if (e.type === 'settled') { stampT = 0; jolt = .06; }
    }
    return jolt;
  }

  // Lettered faces: made with the first picture that can, shown from the next on (a model made during a picture has no list in it).
  function faces(G, c) {
    const R = c.R; if (!R?.addModel || typeof document === 'undefined') return false;
    const sig = JSON.stringify([words('price'), words('credit'), words('sign_counter'), has(G, 'bailiff')]);
    if (sig !== made) {
      made = sig; madeAt = t; const free = has(G, 'bailiff');
      A.ids.price_idle = lettering(R, 'price_idle', 1.25, (g, w, h) => price(g, w, h, [''], '#4a3018', '#f2d68f', false, free), 384);
      A.ids.price_ask = lettering(R, 'price_ask', 1.25, (g, w, h) => price(g, w, h, words('price'), '#efe3c2', '#24170c', false), 640);
      A.ids.price_credit = lettering(R, 'price_credit', 1.25, (g, w, h) => price(g, w, h, words('credit'), '#1c2429', '#e8ecec', true), 640);
      A.ids.sign_counter = lettering(R, 'sign_counter', 2.9, (g, w, h) => paintBoard(g, w, h, words('sign_counter'), '#2b1a0e', '#f4dca6'), 640);
    }
    return t > madeAt;
  }

  function rod(put, a, b, d, col, mat = 4, em = 0) {
    const x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y) || .01;
    put(CYL, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, mat, ...ROLL(Math.atan2(-x, y)), d, l, d, 1, ...col, em]);
  }
  const box = (put, p, size, col, mat = 6, q = ID, bev = .02, em = 0) => put(BOX, [...p, mat, ...q, ...size, bev, ...col, em]);

  // From the moment the yoke gives, rope, board and golden clapper are drawn where they fall (shatter.js).
  const down = G => fallen(G) && G.half.peal.t >= BELL.give;

  // ---- the tower
  function tower(G, c, lettered) {
    const B = G.L.MARKS.bell, sway = (A.bellSway || 0) * 4 + Math.sin(c.t * .7) * .03, z = -1.5;
    if (hoist > .98 || down(G)) return; // drawn up right out of the picture, or come down with the bell (shatter.js)
    const up = 11 * hoist * hoist * (3 - 2 * hoist), rx = B.x - 3, foot = 24.25 + up, at = y => [rx + sway * clamp((31.55 - y) / (31.55 - foot)), y, z];
    // the bell's rope
    for (let i = 0; i < 8; i++) rod(c.add, at(mix(31.55, foot, i / 8)), at(mix(31.55, foot, (i + 1) / 8)), .1, ROPE, 6, .12);
    c.add(SPH, [...at(foot), 6, ...ID, .24, .24, .24, 0, ...ROPE, .15]); c.add(CYL, [...at(foot - .2), 6, ...ID, .26, .3, .26, .45, ...ROPE, .1]);
    if (!has(G, 'toll')) return;
    // the price board, on two short chains from an iron arm at the column
    const bx = B.x - 4.6, top = 26.15 + up, k = Math.abs(Math.cos(flip * PI)), bob = coins && coins.t > .75 ? Math.sin((coins.t - .75) * 26) * .08 * Math.max(0, 1 - (coins.t - .75) * 2) : 0;
    const h = 1.36, w = 1.7 * Math.max(.06, k), y = top - h + bob;
    rod(c.add, [B.x - 6.2, top + .42, z], [bx + .85, top + .42, z], .09, IRON);
    for (const s of [-.6, .6]) rod(c.add, [bx + s, top + .42, z], [bx + s * Math.max(.06, k), top + bob, z], .04, IRON);
    box(c.add, [bx, y + h / 2, z - .08], [w + .12, h + .12, .1], WOOD, 6, ID, .03, .1);
    const id = lettered && A.ids['price_' + face];
    if (id !== false && id !== undefined) c.late(id, [bx, y, z, 10, ...ID, h * Math.max(.06, k), h, h, 0, 1.15, 1.08, .95, face === 'idle' ? .34 : .5 + .08 * Math.sin(c.t * 7)]);
    else box(c.late, [bx, y + h / 2, z], [w, h, .06], face === 'ask' ? PAPER : face === 'credit' ? [.12, .15, .17] : [.3, .2, .1], 6, ID, .02, .3);
    if (face !== 'idle') { c.lights.push({ x: bx, y: y + h / 2, z: .4, r: 2.6, c: face === 'credit' ? [.5, .12, .08] : [.6, .45, .2] }); c.P.push(bx, y + h / 2, z - .2, 2.2, face === 'credit' ? .09 : .08, .025, .012, 0); }
    // five coins on their way from him to the board
    if (coins) for (let i = 0; i < 5; i++) {
      const u = clamp((coins.t - i * .09) / .62); if (u <= 0 || u >= 1) continue;
      const x = mix(coins.x, bx, u), cy = mix(coins.y, top - h / 2, u) + Math.sin(u * PI) * 1.4, q = YAW(c.t * 14 + i);
      const id2 = A.ids.coin; if (id2 !== undefined) c.late(id2, [x, cy - .24, .1, 10, ...q, .48, .48, .48, 0, ...GOLD, .35]); else c.late(CYL, [x, cy, .1, 4, ...PITCH(PI / 2), .46, .1, .46, 1, 1, .72, .2, .6]);
      c.P.push(x, cy, .3, .8, .34, .24, .07, 0);
    }
    // the bill, pinned to the rope until it is paid or void
    if (!has(G, 'settled') && !has(G, 'bailiff') && G.phase !== 'toll' && (fallT < 0 || fallT >= FALL)) {
      const p = at(24.5 + up), q = ROLL(.04 + Math.sin(c.t * 1.3) * .045 + sway * .2);
      if (A.ids.bill !== undefined) c.late(A.ids.bill, [p[0], p[1], z + .16, 10, ...q, 1.3, 1.3, 1.3, 0, 1.2, 1.15, 1.05, .34]); else box(c.late, [p[0], p[1] + .65, z + .16], [.93, 1.3, .05], PAPER, 6, q, .02, .35);
      c.late(SPH, [p[0], p[1] + 1.29, z + .3, 4, ...ID, .15, .15, .15, 0, ...RED, .9]);
    }
    // beaten: the bill is torn in two
    if (torn >= 0 && torn < 3.5) for (const s of [-1, 1]) {
      const u = torn, p = at(25.1 + up), x = p[0] + s * (.24 + .7 * u) + Math.sin(u * 5 + s) * .2, yy = p[1] - .2 - u * u * .34, q = ROLL(s * (.15 + u * .9));
      box(c.late, [x, yy, z + .3], [.42, 1.25, .04], PAPER, 6, q, .02, .4); box(c.late, [x - s * .08, yy - .2, z + .34], [.22, .22, .03], RED, 6, q, .1, .7);
    }
  }

  // The golden clapper: from the moment all is found, hanging out of the bell for good.
  function clapper(G, c) {
    if (!has(G, 'clapper') || down(G)) return;
    const B = G.L.MARKS.bell, sw = A.bellSway || 0, swing = sw * 1.8 + Math.sin(c.t * 1.9) * .03, q = ROLL(swing), s = 1.75;
    const loop = [B.x + Math.sin(sw) * 3.3, 31.75 - Math.cos(sw) * 3.3 + (cheap(G) ? .3 : 0), .18] /* the cheap bell is shorter */, at = d => [loop[0] + Math.sin(swing) * d, loop[1] - Math.cos(swing) * d, loop[2]];
    const id = A.ids.clapper;
    if (id !== undefined) c.late(id, [...at(s), 10, ...q, s, s, s, 0, ...GOLD, .42]);
    else { rod(c.late, loop, at(s * .7), .1, BRASS, 4, .5); c.late(SPH, [...at(s * .82), 4, ...ID, .42, .46, .42, 0, 1.0, .74, .22, .7]); }
    const ball = at(s * .82), flash = clamp(1 - gold / 2.8);
    c.P.push(ball[0], ball[1], .5, 1.1 + .1 * Math.sin(c.t * 3), .2, .15, .05, 0);
    for (let i = 0; i < 3; i++) { const u = (c.t * .45 + i / 3) % 1; c.P.push(ball[0] + Math.sin(i * 4.1) * .45, ball[1] + .35 - u * .9, .6, .14 * Math.sin(u * PI), 1, .8, .3, 0); }
    c.lights.push({ x: ball[0], y: ball[1] - .4, z: 1.1, r: 2.4 + 6 * flash, c: [.6 + 2.4 * flash, .42 + 1.7 * flash, .12 + .4 * flash] });
    if (flash > 0) { c.P.push(ball[0], ball[1], .7, 3 + 6 * (1 - flash), .55 * flash, .4 * flash, .1 * flash, 0); }
  }

  // ---- the counter in the office: a wicket with a desk, a grille, a bell, a lamp of its own and its sign
  function counter(G, c, lettered) {
    const C = G.L.DUE.counter, x = C.x - .7, y = C.y, z = -1.35, w = .7, top = y + .82;
    box(c.add, [x, y + .4, z], [w, .8, .34], WOOD, 6, ID, .03, .08);
    for (const s of [-1, 1]) box(c.add, [x + s * w * .22, y + .4, z + .18], [w * .3, .52, .03], DARK, 6, ID, .02);
    box(c.add, [x, top, z + .06], [w + .14, .09, .46], [.34, .2, .1], 6, ID, .02, .16);
    // the window: dark behind, a lamp, brass bars in front
    box(c.add, [x, top + .6, z - .22], [w - .06, 1.14, .05], [.025, .018, .014], 0, ID, .01);
    for (const s of [-1, 1]) box(c.add, [x + s * w / 2, top + .6, z], [.09, 1.2, .2], WOOD, 6, ID, .02, .1);
    box(c.add, [x, top + 1.2, z], [w + .18, .14, .24], WOOD, 6, ID, .02, .14);
    c.add(SPH, [x, top + .95, z - .12, 5, ...ID, .16, .14, .16, 0, 1.0, .72, .3, 1.5]); c.P.push(x, top + .9, z + .1, .9, .12, .07, .02, 0);
    c.lights.push({ x, y: top + .7, z: z + .5, r: 2.2, c: [.45, .28, .1] });
    for (let i = 0; i < 4; i++) { const bx = x + (i - 1.5) * .15; rod(c.late, [bx, top + .42, z + .08], [bx, top + 1.14, z + .08], .032, BRASS, 4, .34); }
    rod(c.late, [x - w / 2, top + .42, z + .08], [x + w / 2, top + .42, z + .08], .045, BRASS, 4, .34);
    // too poor: a shutter of iron comes down over the whole window
    if (shut > .01) {
      const h = 1.1 * shut, yy = top + 1.14 - h / 2;
      box(c.late, [x, yy, z + .14], [w - .06, h, .05], [.14, .14, .16], 4, ID, .01, .22);
      for (let i = 1; i <= 7; i++) { const ly = top + 1.14 - i * .15; if (ly > top + 1.14 - h) box(c.late, [x, ly, z + .18], [w - .08, .028, .02], IRON, 4, ID, .006); }
      box(c.late, [x, top + 1.14 - h + .03, z + .2], [w - .02, .07, .05], BRASS, 4, ID, .01, .4);
    }
    // the little bell to ring for service
    const bx = x + .2, ring = stampT < .6 ? Math.sin(stampT * 50) * .03 : 0;
    c.late(SPH, [bx + ring, top + .06, z + .18, 4, ...ID, .24, .2, .24, 0, 1.0, .74, .28, .4]); box(c.late, [bx, top + .05, z + .18], [.3, .04, .26], DARK, 4); c.late(SPH, [bx + ring, top + .18, z + .18, 4, ...ID, .07, .07, .07, 0, 1.0, .8, .35, .5]);
    // its sign
    box(c.add, [x, y + 2.3, z - .05], [1.26, .48, .08], WOOD, 6, ID, .02, .1);
    if (lettered && A.ids.sign_counter !== undefined) c.late(A.ids.sign_counter, [x, y + 2.09, z + .01, 10, ...ID, .42, .42, .42, 0, 1.15, 1.08, .95, .42]);
    // paid: the stamp comes down, and the receipt stays
    const done = has(G, 'settled');
    if (stampT < 1.1) {
      const down = stampT < .22 ? (stampT / .22) ** 2 : stampT < .5 ? 1 : 1 - (stampT - .5) / .6, sy = top + .12 + (1 - down) * .8, sx = x - .14;
      box(c.late, [sx, sy + .06, z + .24], [.32, .1, .22], [.12, .06, .04], 6, ID, .02, .2); rod(c.late, [sx, sy + .1, z + .24], [sx, sy + .34, z + .24], .09, [.3, .17, .09], 6, .2); c.late(SPH, [sx, sy + .4, z + .24, 6, ...ID, .2, .2, .2, 0, .34, .19, .1, .25]);
      if (stampT > .2 && stampT < .5) c.P.push(sx, top + .1, z + .5, .6, .2, .03, .015, 0);
    }
    if (done && stampT > .45) {
      const q = ROLL(-.09), p = [x - .1, top + .76, z + .2];
      box(c.late, p, [.34, .42, .025], PAPER.map(v => v * .55), 6, q, .01, 0); // under the lamp: full white would burn out
      for (let i = 0; i < 3; i++) box(c.late, [p[0], p[1] + .11 - i * .07, p[2] + .016], [.24, .018, .008], DARK, 6, q, .002);
      c.late(SPH, [p[0] + .06, p[1] - .09, p[2] + .03, 6, ...ID, .16, .16, .05, 0, ...RED, .25]);
    }
  }

  function draw(G, c) {
    if (!G.L.DUE || !G.L.MARKS?.bell) return;
    const B = G.L.MARKS.bell, office = inOffice(G.p); if (!office && !c.near(B.x, B.y)) return;
    const lettered = faces(G, c);
    if (office) return counter(G, c, lettered);
    tower(G, c, lettered); clapper(G, c);
  }

  return { reset, update, events, draw };
}
