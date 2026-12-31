// The lettering of the chain moment (view/gift.js): the chain's name over the line that says what it is, hit in at the crown
// and gone by the throw. A card in the DOM like the neighbours', but with no transition of its own: every frame follows from
// the moment's clock alone, so it stands still when the game does.
import { T } from '../texts.js';

const CSS = `#giftcard{position:fixed;left:0;right:0;top:max(2.2vh,env(safe-area-inset-top));text-align:center;pointer-events:none;white-space:nowrap;font-family:"Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif;line-height:1.05}
#giftcard b{display:block;font-size:clamp(34px,min(10.4vw,10.2vh),200px);font-weight:700;letter-spacing:.09em;text-indent:.09em;color:#fdf0cc;text-shadow:0 0 .5em #ff9a2a8c,0 .04em 0 #7a4a18,0 .075em 0 #2c1606,0 .1em .2em #000,0 0 .1em #000}
#giftcard u{display:block;height:max(2px,.45vh);width:min(62vw,70vh);margin:.8vh auto .5vh;background:linear-gradient(90deg,#f6d9a000,#f6d9a0 30%,#fff6dc 50%,#f6d9a0 70%,#f6d9a000);box-shadow:0 2px 8px #000}
#giftcard i{display:block;font-size:clamp(17px,min(5.1vw,4.7vh),92px);color:#efe6d0;text-shadow:0 .06em 0 #000,0 .1em .4em #000,0 0 .2em #000}
body:not([data-mode=play]) #giftcard{display:none}`;

const clamp = v => v < 0 ? 0 : v > 1 ? 1 : v, lin = (t, a, b) => clamp((t - a) / (b - a)), out = k => 1 - (1 - k) ** 3;

// Returns show(t, from, to): t the moment's seconds (null: none), shown from `from` until it is gone at `to`.
export function createGiftCard() {
  if (typeof document === 'undefined') return () => {};
  let el = null, name, rule, line, on = false;
  const make = () => {
    const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
    el = document.createElement('div'); el.id = 'giftcard'; el.setAttribute('role', 'status');
    [name, rule, line] = ['b', 'u', 'i'].map(n => document.createElement(n)); el.append(name, rule, line);
    (document.getElementById('ui') || document.body).append(el);
  };
  return (t, from, to) => {
    const show = t !== null && t >= from - 1e-6 && t < to;
    if (!show) { if (on) { on = false; el.style.opacity = 0; name.textContent = line.textContent = ''; } return; }
    if (!el) make();
    if (!on) { on = true; name.textContent = T(['DIE KETTE', 'THE CHAIN']); line.textContent = T('bound'); }
    const hit = out(lin(t, from, from + .13)), ring = Math.max(0, t - from - .13), gone = lin(t, to - .22, to);
    el.style.opacity = lin(t, from - .02, from + .05) * (1 - gone);
    name.style.transform = `scale(${(1 + .7 * (1 - hit) - .045 * Math.exp(-ring * 9) * Math.sin(ring * 26) + .05 * gone).toFixed(4)})`;
    rule.style.transform = `scaleX(${out(lin(t, from + .08, from + .45)).toFixed(3)})`;
    const k = lin(t, from + .2, from + .42); line.style.opacity = k; line.style.transform = `translateY(${((1 - out(k)) * .5).toFixed(3)}em)`;
  };
}
