// Every file the picture asks for, in one place. What is missing at build time gets a stand-in; the game never waits for it.
/* global __ASSETS__ */
import { loadModels, loadImage, greyBox } from '../render/glb.js';
import { standIns } from '../render/standin.js';
import { LEVELS } from '../render/tune.js';
import { cutPolisher } from './polisher.js';
import { cutBell } from './shatter.js';

export const MODELS = ['skull', 'jaw', 'ribcage', 'breastplate', 'boot', 'femur', 'fist', 'candle', 'beetle', 'bat', 'pallbearer', 'coffin', 'gargoyle', 'angel', 'grave_a', 'celtic', 'mausoleum', 'tree', 'bell', 'giant', 'chapel', 'tooth', 'lychgate', 'ring', 'link', 'coin', 'dentures', 'glasseye', 'offerbox', 'postcoffin', 'weathercock', 'coffeeskeleton', 'ironboot'];
export const PLANES = ['mountains', 'city-cathedral', 'city-low', 'hill-ruins', 'hill-path', 'treeline'];
export const TILES = ['stone', 'slab', 'earth', 'wood'];
// What only the vault needs waits until the vault comes near: A.vault() fetches it once, in the background. Everything
// else is loaded before the title shows.
export const VAULT = { models: ['safe'], planes: ['vault-far', 'vault-fore'] };
// What the secrets of the cemetery show: fetched once, in the background, after the title shows (view.js asks).
export const SECRETS = ['knight', 'knightarm', 'visor', 'goldframe', 'curtain', 'belfry', 'tenant', 'bucket', 'gutter', 'chimney_stout', 'chimney_pots', 'chimney_crooked', 'basket', 'ferry', 'bailiff', 'bailiffhead', 'cuckoo', 'duestamp', 'magnet', 'clapper'];
export const SECRET_PLANES = ['clouds-far', 'clouds-near', 'officewall', 'file', 'cabin', 'seal']; // they land in plane[name], null if missing
const FULL = ['visor']; // its slits close up in the light file

// The light files are for a picture below the high tier, whether it began so or the tuner has lowered it since.
export const lightly = (level, names, light) => LEVELS[level].tier !== 'high' && names.every(n => light.includes(n + '.glb'));

// size[name] = [w, 1, d]; has(name) is false for stand-ins, so every use can draw something plain instead.
export async function loadAssets(R) {
  const have = __ASSETS__, gone = [...[...MODELS, ...VAULT.models, ...SECRETS].filter(n => !have.models.includes(n)), ...[...PLANES, ...VAULT.planes, ...SECRET_PLANES].filter(n => !have.planes.includes(n + '.webp')), ...TILES.filter(n => !have.textures.includes(n + '.webp'))];
  const [models, planes, tiles] = await Promise.all([
    loadModels(MODELS.filter(n => have.models.includes(n))),
    Promise.all(PLANES.map(async n => have.planes.includes(n + '.webp') ? loadImage(`assets/planes/${n}.webp`) : null)),
    Promise.all(TILES.map(async n => have.textures.includes(n + '.webp') ? loadImage(`assets/textures/${n}.webp`) : null)),
  ]);
  if (gone.length) console.warn(`Not made yet, drawn plainly: ${gone.join(', ')}`);
  const ids = {}, size = {}, cut = {}; const add = (n, m) => {
    if (!m || m.missing) return; ids[n] = R.addModel(n, m); cutPolisher(n, m, ids, R); cutTenant(n, m, ids, R); cutBell(n, m, ids, R, cut);
    const e = [0, 0, 0]; for (let i = 0; i < m.position.length; i++) e[i % 3] = Math.max(e[i % 3], Math.abs(m.position[i])); size[n] = [e[0] * 2, e[1], e[2] * 2];
  };
  for (const n of MODELS) add(n, models[n]);
  const light = MODELS.filter(n => ids[n] !== undefined && have.light.includes(n + '.glb')); await R.setSimple(() => light.length ? loadModels(light, 'assets/models/light') : {});
  R.setTiles(Object.fromEntries(TILES.map((n, i) => [n, tiles[i]])));
  const plane = Object.fromEntries(PLANES.map((n, i) => [n, planes[i] || standIns[n]()]));
  // Fetching and decoding happen beside the game; only handing a model to the card costs a moment, one model a turn.
  // A card that runs a lower tier gets the light file. The vault planes land in plane[name], null if missing.
  let later = null; const vault = () => later ||= (async () => {
    const names = VAULT.models.filter(n => have.models.includes(n)), dir = lightly(R.at, names, have.light) ? 'assets/models/light' : 'assets/models';
    const [late, pics] = await Promise.all([loadModels(names, dir), Promise.all(VAULT.planes.map(n => have.planes.includes(n + '.webp') ? loadImage(`assets/planes/${n}.webp`) : null))]);
    VAULT.planes.forEach((n, i) => { plane[n] = pics[i]; });
    for (const n of names) { await new Promise(requestAnimationFrame); add(n, late[n]); }
  })().catch(e => console.warn(`Vault assets: ${e.message}`));
  let hidden = null; const secrets = () => hidden ||= (async () => {
    const names = SECRETS.filter(n => have.models.includes(n)), low = names.filter(n => !FULL.includes(n) && lightly(R.at, [n], have.light));
    const late = { ...await loadModels(names.filter(n => !low.includes(n))), ...(low.length ? await loadModels(low, 'assets/models/light') : {}) };
    for (const n of names) { await new Promise(requestAnimationFrame); add(n, late[n]); }
    for (const n of SECRET_PLANES) if (have.planes.includes(n + '.webp')) plane[n] = await loadImage(`assets/planes/${n}.webp`);
  })().catch(e => console.warn(`Secret assets: ${e.message}`));
  // What an area asks for on top of that (areas.js), on entry: each file once; one that fails is asked for again next time.
  // The loaders never reject (a grey box, null), so what did not come is thrown here.
  const asked = new Map(), once = (file, get) => asked.get(file) || asked.set(file, get().catch(e => { asked.delete(file); console.warn(`${file}: ${e.message}`); })).get(file);
  const more = (models, planes) => Promise.all([
    ...models.filter(n => ids[n] === undefined && have.models.includes(n)).map(n => once(n, async () => { const m = (await loadModels([n], lightly(R.at, [n], have.light) ? 'assets/models/light' : 'assets/models'))[n]; if (m.missing) throw Error('not loaded'); add(n, m); })),
    ...planes.filter(n => !plane[n] && have.planes.includes(n + '.webp')).map(n => once(`${n}.webp`, async () => { const pic = await loadImage(`assets/planes/${n}.webp`); if (!pic) throw Error('not loaded'); plane[n] = pic; })),
  ]);
  return { ids, size, has: n => ids[n] !== undefined, plane, vault, secrets, more, get shards() { return cut.shards; } };
}

// The lodger's cap gets a mesh of its own, so that it can be tinted (manifest.js, when the file has come).
export function cutTenant(n, m, ids, R) {
  if (n !== 'tenant' || !R.addPart) return; const p = m.position, ix = m.index, body = [], cap = [], trim = []; // trim: the cap's brim and tassel, which take white
  for (let t = 0; t < ix.length; t += 3) {
    let x = 0, y = 0; for (let i = 0; i < 3; i++) { x += p[ix[t + i] * 3] / 3; y += p[ix[t + i] * 3 + 1] / 3; }
    (x < -.19 && y > .46 ? y < .56 ? trim : cap : y > .755 ? y < .79 ? trim : cap : body).push(ix[t], ix[t + 1], ix[t + 2]);
  }
  if (cap.length && body.length) { ids['tenant-body'] = R.addPart('tenant-body', ids[n], body); ids['tenant-cap'] = R.addPart('tenant-cap', ids[n], cap); if (trim.length) ids['tenant-trim'] = R.addPart('tenant-trim', ids[n], trim); }
}

// A flat board with drawn lettering, used like a model: front to +z, w wide, 1 high, standing on y = 0.
export function lettering(R, name, w, paint, px = 1024) {
  const c = document.createElement('canvas'); c.width = px; c.height = Math.round(px / w); paint(c.getContext('2d'), c.width, c.height);
  const g = greyBox(), p = g.position; for (let i = 0; i < p.length; i += 3) { p[i] *= w; p[i + 2] *= .08; if (g.normal[i + 2] <= 0) { g.uv[i / 3 * 2] = .01; g.uv[i / 3 * 2 + 1] = .01; } else { g.uv[i / 3 * 2] = p[i] / w + .5; g.uv[i / 3 * 2 + 1] = 1 - p[i + 1]; } }
  return R.addModel(name, { ...g, bitmaps: { base: c }, missing: false });
}
export function carve(g, w, h, lines, tone = '#a09889') { // chiselled letters: black cut, bright lower lip
  let s = 9; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; g.fillStyle = tone; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 5200; i++) { g.fillStyle = `rgba(${R() < .5 ? '40,36,32' : '205,198,182'},${R() * .08})`; const r = 2 + R() * R() * 46; g.beginPath(); g.ellipse(R() * w, R() * h, r, r * (.3 + R() * .6), R() * 3, 0, 7); g.fill(); }
  for (let i = 0; i < 7; i++) { g.strokeStyle = 'rgba(30,27,24,.35)'; g.lineWidth = 1 + R() * 2; g.beginPath(); let x = R() * w, y = R() * h; g.moveTo(x, y); for (let k = 0; k < 9; k++) g.lineTo(x += (R() - .5) * 70, y += (R() - .3) * 50); g.stroke(); }
  g.strokeStyle = '#2c2925'; g.lineWidth = w * .008; g.strokeRect(w * .035, w * .035, w * .93, h - w * .07); g.textAlign = 'center'; g.textBaseline = 'middle';
  const fit = (t, small) => { g.font = `${small ? 'italic ' : 'bold '}100px "Palatino Linotype", Palatino, Georgia, serif`; return Math.min(h / (lines.length + .35), w * .87 / g.measureText(t).width * 100); };
  lines.forEach((t, i) => { const small = t === t.toLowerCase(), f = fit(t, small) * (small ? .80 : .98); g.font = `${small ? 'italic ' : 'bold '}${f}px "Palatino Linotype", Palatino, Georgia, serif`; const y = h * (i + .5 + .25) / (lines.length + .5), d = f * .035; g.lineJoin = 'round'; g.lineWidth = f * .035; g.fillStyle = g.strokeStyle = '#fff3d6'; g.fillText(t, w / 2 + d * .6, y + d * 1.5); g.strokeText(t, w / 2 + d * .6, y + d * 1.5); g.fillStyle = g.strokeStyle = '#070504'; g.fillText(t, w / 2, y); g.strokeText(t, w / 2, y); });
}
