// A hint at the coffin lift beside the cabin of the lift attendant (view/cabin.js): an enamel sign on its right post, and
// until the boards are found a little of the cabin's warm light on the upper end of the chains. Picture and words only:
// nothing in sim/ knows of it. To take it out: this file, its lines in view.js and sign_lift in texts.js.
import { lettering } from './manifest.js';
import { HINT_SIGNS } from './signs.js';
import { T } from '../texts.js';
import { Q } from '../math.js';
import { BOX, SPH } from '../render/renderer.js';

// nail: where it hangs, on the right post of the lift (x 220.3). The board reaches .25 further right, clear of the chains.
export const LIFT_SIGN = { nail: 220.3, x: 220.55, y: 4.95, z: -1.5, w: 2.4, h: 1.2, lean: -.17 };
const SERIF = '"Palatino Linotype", Palatino, Georgia, serif', BLUE = '#16325a', WHITE = '#f3ead2';

// Blue enamel: a bony hand that points up and to the left, and three lines: who says it, where, what one needs.
export function paintLiftSign(g, w, h, [who, where, need]) {
  g.fillStyle = BLUE; g.fillRect(0, 0, w, h); g.strokeStyle = WHITE; g.lineWidth = h * .025; g.strokeRect(h * .05, h * .05, w - h * .1, h - h * .1);
  g.fillStyle = '#201008'; for (const [x, y, r] of [[.012, .9, .05], [.985, .12, .04], [.93, .97, .03]]) { g.beginPath(); g.arc(w * x, h * y, h * r, 0, 7); g.fill(); } // chips
  g.save(); g.translate(h * .41, h * .4); g.rotate(-.8); g.scale(h * .0085, h * .0085); // the hand, drawn pointing up
  g.strokeStyle = g.fillStyle = WHITE; g.lineCap = 'round';
  const bone = (x0, y0, x1, y1, t) => { g.lineWidth = t; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); for (const [x, y] of [[x0, y0], [x1, y1]]) { g.beginPath(); g.arc(x, y, t * .7, 0, 7); g.fill(); } };
  bone(-9, -3, -9, -13, 5); bone(-9, -20, -9, -27, 4.5); bone(-9, -33, -9, -38, 4); // the pointing finger
  for (const [x, y] of [[0, 0], [8, 3], [15, 7]]) bone(x, y - 1, x + 1, y - 7, 5); // the curled ones
  bone(-15, 14, -23, 3, 5); bone(-23, 3, -22, -3, 4); // thumb
  for (const x of [-9, 0, 7, 13]) bone(x * .5, 24, x, 7, 3.5); // palm
  bone(-5, 31, -5, 37, 5); bone(6, 31, 7, 37, 4); // the two of the arm
  g.restore();
  g.fillStyle = WHITE; g.textAlign = 'center'; g.textBaseline = 'middle';
  const line = (t, x, y, wide, most, style) => { g.font = `${style} 100px ${SERIF}`; g.font = `${style} ${Math.min(most, wide / g.measureText(t).width * 100)}px ${SERIF}`; g.fillText(t, x, y); };
  line(who, w * .63, h * .22, w * .62, h * .17, 'italic bold'); line(where, w * .66, h * .5, w * .58, h * .24, 'bold'); line(need, w * .5, h * .82, w * .9, h * .18, 'bold');
}
// Once, and again when the language changes.
export function liftSignLetters(R, A) { A.ids.sign_lift = lettering(R, 'sign_lift', LIFT_SIGN.w / LIFT_SIGN.h, (g, W, H) => paintLiftSign(g, W, H, T('sign_lift')), 768); }

export function drawLiftSign(G, { add, late, P, lights, near, t }, A, hints = HINT_SIGNS) {
  const S = LIFT_SIGN;
  if (G.L.id !== 'cemetery' || !near(S.x)) return;
  const found = G.keep.eggs.includes('boards'); if (hints) hang(G, { add, late }, A, found);
  if (found) return;
  // the cabin's lamp, up left, reaches the chains where they run out of the picture
  const flick = .9 + .1 * Math.sin(t * 13) * Math.sin(t * 5.1);
  for (const [x, y, r, k] of [[216.5, 8, 3, 1], [219, 8.4, 2.4, .7]]) { lights.push({ x, y, z: 1.2, r, c: [1.7 * k * flick, .97 * k * flick, .35 * k * flick] }); P.push(x + .2, y, .95, .9, .075 * k * flick, .042 * k * flick, .012 * k * flick, 0); }
}
function hang(G, { add, late }, A, found) {
  const S = LIFT_SIGN, lean = found ? S.lean : 0, q = Q.axis(0, 0, 1, lean), c = Math.cos(lean), s = Math.sin(lean);
  // turned about the nail: a point dx beside and dy below it
  const at = (dx, dy) => [S.nail + dx * c - dy * s, S.y + S.h + dx * s + dy * c], off = S.x - S.nail;
  add(BOX, [...at(off, -S.h / 2), S.z - .045, 6, ...q, S.w + .1, S.h + .1, .05, .015, .55, .52, .46, 0]);
  if (A.ids.sign_lift !== undefined) late(A.ids.sign_lift, [...at(off, -S.h), S.z, 10, ...q, S.h, S.h, S.h, 0, 1.15, 1.08, .95, .42]);
  for (const dx of found ? [0] : [0, off * 2]) add(SPH, [...at(dx, -.07), S.z + .07, 4, 0, 0, 0, 1, .1, .1, .06, 0, .5, .45, .35, 0]); // once found, one screw has let go
}
