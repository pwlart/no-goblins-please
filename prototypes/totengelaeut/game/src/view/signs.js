// What the flat boards show: carved stone, painted signs and a sheet of paper. See lettering() in manifest.js.
import { lettering, carve } from './manifest.js';
import { T } from '../texts.js';

export const carveSign = (R, name, w, lines, px) => lettering(R, name, w, (g, W, H) => carve(g, W, H, lines), px);
const SERIF = '"Palatino Linotype", Palatino, Georgia, serif';
// The largest size at which the line fits w, up to most.
const fit = (g, text, w, most, style = 'bold') => { g.font = `${style} 100px ${SERIF}`; const s = Math.min(most, w / g.measureText(text).width * 100); g.font = `${style} ${s}px ${SERIF}`; return s; };

export function paintBoard(g, w, h, lines, ground, ink) {
  g.fillStyle = ground; g.fillRect(0, 0, w, h); g.strokeStyle = ink; g.lineWidth = h * .035; g.strokeRect(h * .07, h * .07, w - h * .14, h - h * .14);
  g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach((t, i) => { fit(g, t, w * .86, h / (lines.length + .7)); g.fillText(t, w / 2, h * (i + .5 + .2) / (lines.length + .4)); });
}
// The bill: a head, the item, a signature and a red stamp over the lot.
export function paintBill(g, w, h, [head, ...rest]) {
  g.fillStyle = '#e9dfc4'; g.fillRect(0, 0, w, h); g.fillStyle = '#d8cba9'; for (let i = 0; i < 40; i++) g.fillRect((i * 97) % w, (i * 53) % h, w * .03, h * .008);
  g.fillStyle = '#1c140c'; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, head, w * .86, h * .15); g.fillText(head, w / 2, h * .13); g.fillRect(w * .1, h * .22, w * .8, h * .012);
  const who = rest.pop(); rest.forEach((t, i) => { fit(g, t, w * .82, h * .085, 'normal'); g.fillText(t, w / 2, h * (.33 + i * .12)); });
  g.textAlign = 'right'; fit(g, who, w * .6, h * .11, 'italic bold'); g.fillText(who, w * .9, h * .88);
  g.save(); g.translate(w * .3, h * .8); g.rotate(-.32); g.strokeStyle = '#a3261b'; g.lineWidth = w * .022; g.beginPath(); g.arc(0, 0, w * .17, 0, 7); g.stroke(); g.beginPath(); g.arc(0, 0, w * .12, 0, 7); g.stroke(); g.fillStyle = '#a3261b'; g.textAlign = 'center'; fit(g, '§', w * .2, w * .18); g.fillText('§', 0, 0); g.restore();
}
// An arrow board with a picture and no words: a hand-painted pointer, to the right.
export function paintPointer(g, w, h, what) {
  g.fillStyle = '#4a3320'; g.fillRect(0, 0, w, h); g.strokeStyle = '#1d130b'; g.lineWidth = h * .09; g.strokeRect(h * .045, h * .045, w - h * .09, h - h * .09);
  g.fillStyle = g.strokeStyle = '#f0d9a2'; g.lineWidth = h * .11; g.lineCap = g.lineJoin = 'round';
  g.beginPath(); g.moveTo(w * .5, h * .5); g.lineTo(w * .88, h * .5); g.moveTo(w * .76, h * .24); g.lineTo(w * .9, h * .5); g.lineTo(w * .76, h * .76); g.stroke();
  const x = w * .26, y = h * .5, r = h * .24;
  if (what === 'skull') { g.beginPath(); g.arc(x, y - r * .2, r, 0, 7); g.fill(); g.fillRect(x - r * .55, y + r * .4, r * 1.1, r * .8); g.fillStyle = '#4a3320'; for (const s of [-1, 1]) { g.beginPath(); g.arc(x + s * r * .42, y - r * .15, r * .28, 0, 7); g.fill(); } }
  else { g.beginPath(); [[-1.6, -.35], [-.8, -1.15], [1.7, -.55], [1.7, .55], [-.8, 1.15], [-1.6, .35]].forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](x + a * r, y + b * r)); g.closePath(); g.fill(); g.fillStyle = '#4a3320'; g.fillRect(x - r * .7, y - r * .1, r * 1.5, r * .2); g.fillRect(x - r * .25, y - r * .55, r * .2, r * 1.1); }
}

// The boards at the cemetery's secrets: [name, text, width to height, middle x, foot y of the board, z, height, the floor its
// legs stand on (null: it is fixed to what is behind it), the egg that has to be found before it hangs].
// Boards that tell him what to do stay out of the game: the player wants to find it out. true brings all of them back
// (here, in below.js, roofs.js, office.js and liftsign.js); boards that comment on what has been found always hang.
export const HINT_SIGNS = false;
export const SECRET_SIGNS = [
  ['sign_tomb', 'sign_tomb', 3.2, 75.35, 1.45, -.75, .62, 0],
  ['sign_bell', 'sign_bell', 2.7, 91.75, 14.46, .62, .48, null],
  ['sign_water', 'sign_water', 3.2, 127.4, 1.45, -.75, .62, 0],
  ['sign_still', 'sign_still', 3.8, 127.6, 12.96, .62, .46, null, 'still'],
  ['sign_blinds', 'sign_blinds', 3.2, 330.1, 16.62, 2.66, .6, null, 'blinds'],
];
// The boards that the views of the roofs, the office and the cabin draw themselves (board and posts, at their own places):
// only their lettering is made here, [name and text, width to height as those views size them].
export const LETTERS = [['sign_basket', 2.5 / .62], ['sign_tiles', 2.6 / .62], ['sign_door', 2.35 / .62], ['sign_cabin', 1.7 / .42], ['sign_file', 2.5 / .44], ['sign_privy', 1.2 / .36]];
// Once, and again when the language changes.
export function secretLetters(R, A) {
  for (const [n, key, aspect] of [...SECRET_SIGNS, ...LETTERS.map(([n, aspect]) => [n, n, aspect])]) A.ids[n] = lettering(R, n, aspect, (g, W, H) => paintBoard(g, W, H, T(key), '#2a170b', '#ffe3a8'), 768);
}
// Every picture: o has view.js' box(x0, x1, y0, y1, z0, z1, colour, mat, bevel), late() and near(x). Nothing outside the cemetery.
export function drawSecretSigns(G, { box, late, near }, A, hints = HINT_SIGNS) {
  if (G.L.id !== 'cemetery') return;
  for (const [n, , aspect, x, y, z, h, floor, egg] of SECRET_SIGNS) {
    if (A.ids[n] === undefined || !egg && !hints || !near(x) || egg && !G.keep.eggs.includes(egg)) continue;
    const w = aspect * h;
    if (floor !== null) for (const s of [-.34, .34]) box(x + s * w - .035, x + s * w + .035, floor, y + .05, z - .13, z - .06, [.07, .07, .08], 4, .01);
    box(x - w / 2 - .06, x + w / 2 + .06, y - .06, y + h + .06, z - .12, z - .02, [.16, .10, .05], 6, .02);
    late(A.ids[n], [x, y, z, 10, 0, 0, 0, 1, h, h, h, 0, 1.15, 1.08, .95, .42]);
  }
}
