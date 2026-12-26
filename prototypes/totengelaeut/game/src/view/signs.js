// What the flat boards show: carved stone, painted signs and a sheet of paper. See lettering() in manifest.js.
import { lettering, carve } from './manifest.js';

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
