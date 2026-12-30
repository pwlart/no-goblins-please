// The colour sliders of the tester's mode (key B): the last pass of the picture (render/shaders.js, fsFinal) by hand.
// Nothing is kept; what looks better is copied and becomes the new LOOK in shaders.js.
import { LOOK } from './render/shaders.js';
import { T } from './texts.js';

// name, lowest, highest, step
export const SLIDERS = [['exposure', .6, 2, .02], ['saturation', 0, 1.8, .02], ['bloom', 0, .6, .01], ['vignette', 0, 1.4, .02], ['shadows', -4, 4, .1], ['lights', -4, 4, .1]];
export const text = look => SLIDERS.map(([n]) => `${n}: ${+look[n].toFixed(2)}`).join(', ');

export function createLook(tell = () => {}) {
  let box = null, rows = [], look = null;
  const show = () => { for (const [n, bar, out, name] of rows) { bar.value = look[n]; out.textContent = look[n].toFixed(2); name.textContent = T('look_' + n); } };
  function build() {
    const el = (tag, parent, o = {}) => { const e = Object.assign(document.createElement(tag), o); parent.append(e); return e; };
    box = el('div', document.body, { id: 'look' });
    for (const e of ['pointerdown', 'pointerup']) box.addEventListener(e, v => v.stopPropagation()); // no click in here starts or throws anything
    for (const [n, min, max, step] of SLIDERS) {
      const row = el('label', box), name = el('span', row), bar = el('input', row, { type: 'range', min, max, step }), out = el('b', row);
      bar.addEventListener('input', () => { look[n] = +bar.value; show(); }); bar.addEventListener('change', () => bar.blur()); // the arrow keys belong to him
      rows.push([n, bar, out, name]);
    }
    const foot = el('div', box), button = (key, f) => { const b = el('button', foot, { textContent: T(key) }); b.addEventListener('click', () => { f(); b.blur(); }); };
    button('lookReset', () => { Object.assign(look, LOOK); show(); });
    button('lookCopy', () => { const s = text(look); Promise.resolve().then(() => navigator.clipboard.writeText(s)).then(() => tell(T('lookCopied')), () => tell(s)); });
  }
  return {
    get open() { return !!box && !box.hidden; },
    toggle(of) { look = of; if (!box) build(); else box.hidden = !box.hidden; if (!box.hidden) show(); },
    close() { if (box) box.hidden = true; },
  };
}
