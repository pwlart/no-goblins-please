// Prepares tiling pictures: linear colour, height from brightness, normal from height. Also draws stand-ins.
const NAMES = ['stone', 'slab', 'earth', 'wood'], SCALE = [.45, .28, .3, .5]; // repeats per unit
export const TILE_SIZE = 1024;

function canvas(n) { const c = document.createElement('canvas'); c.width = c.height = n; return c; }

// Tiling value noise for the stand-ins.
function noise(n, cells, seed) {
  let s = seed; const R = () => (s = (s * 16807) % 2147483647) / 2147483647, g = Float32Array.from({ length: cells * cells }, R), o = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / n * cells, v = y / n * cells, i = u | 0, j = v | 0, a = u - i, b = v - j, p = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b), I = (i + 1) % cells, J = (j + 1) % cells; o[y * n + x] = (g[j * cells + i] * (1 - p) + g[j * cells + I] * p) * (1 - q) + (g[J * cells + i] * (1 - p) + g[J * cells + I] * p) * q; }
  return o;
}
function standIn(kind) {
  const n = 512, c = canvas(n), g = c.getContext('2d'), im = g.createImageData(n, n), a = noise(n, 5, 3 + kind), b = noise(n, 17, 9 + kind), d = noise(n, 61, 27 + kind), e = noise(n, 180, 5 + kind);
  let s = 77 + kind; const R = () => (s = (s * 16807) % 2147483647) / 2147483647, joint = new Float32Array(n * n).fill(1), tone = new Float32Array(n * n).fill(1);
  if (kind === 1) { // worn paving: rows of slabs with uneven widths
    const rows = 4, rh = n / rows; for (let r = 0; r < rows; r++) { const cuts = [0]; let x = 0; while (x < n - 150) { x += 95 + R() * 90; cuts.push(Math.min(n, x)); } cuts[cuts.length - 1] = n; const shift = R() * 90 | 0;
      for (let k = 0; k + 1 < cuts.length; k++) { const t = .8 + R() * .4, w = cuts[k + 1] - cuts[k]; for (let y = 0; y < rh; y++) for (let q = 0; q < w; q++) { const X = (cuts[k] + q + shift | 0) % n, Y = r * rh + y | 0, i = Y * n + X, wob = (b[i] - .5) * 10, m = Math.min(q, w - q, y, rh - y) + wob; joint[i] = Math.min(1, Math.max(0, (m - 2) / 7)); tone[i] = t; } } }
  }
  for (let i = 0; i < n * n; i++) {
    let v = a[i] * .35 + b[i] * .3 + d[i] * .25 + e[i] * .15;
    if (kind === 3) { const y = i / n | 0, x = i % n; v = .35 * noiseLine(y, x, a[i]) + .3 * e[(y * n + (x >> 4)) % (n * n)] + .35 * d[(y * n + (x >> 3)) % (n * n)]; }
    const crack = Math.abs(b[i] - .5) < .012 && a[i] > .45 && kind < 2 ? .45 : 1, k = (60 + 150 * v) * (.25 + .75 * joint[i]) * tone[i] * crack;
    im.data.set([k, k * .98, k * .95, 255], i * 4);
  }
  g.putImageData(im, 0, 0); return c;
}
const noiseLine = (y, x, w) => .5 + .5 * Math.sin((y + w * 22) * .45);

// Returns { color: Uint8 RGBA (srgb, height in a), normal: Uint8 RGBA, mean: [r,g,b] linear, scale } for one tile.
function bake(image, height, scale) {
  const n = TILE_SIZE, c = canvas(n), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(image, 0, 0, n, n);
  const px = g.getImageData(0, 0, n, n).data, h = new Float32Array(n * n), lin = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2), mean = [0, 0, 0];
  let hp = px; if (height) { g.drawImage(height, 0, 0, n, n); hp = g.getImageData(0, 0, n, n).data; }
  const hist = new Uint32Array(256);
  for (let i = 0; i < n * n; i++) { const k = i * 4; for (let q = 0; q < 3; q++) mean[q] += lin[px[k + q]]; const l = hp[k] * .3 + hp[k + 1] * .59 + hp[k + 2] * .11; h[i] = l; hist[l | 0]++; }
  // Stretch the brightness between its 2 % and 98 % marks, so dark and bright pictures give the same relief.
  let lo = 0, hi = 255; for (let s = 0; s < n * n * .02; lo++) s += hist[lo]; for (let s = 0; s < n * n * .02; hi--) s += hist[hi];
  const color = new Uint8Array(n * n * 4), normal = new Uint8Array(n * n * 4), at = (x, y) => h[(y & n - 1) * n + (x & n - 1)];
  for (let i = 0; i < n * n; i++) h[i] = Math.min(1, Math.max(0, (h[i] - lo) / Math.max(1, hi - lo)));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, k = i * 4; color[k] = px[k]; color[k + 1] = px[k + 1]; color[k + 2] = px[k + 2]; color[k + 3] = h[i] * 255;
    // Two widths: fine grain plus the larger shape of stones and joints.
    const dx = (at(x - 1, y) - at(x + 1, y)) * 1.1 + (at(x - 4, y) - at(x + 4, y)) * .9, dy = (at(x, y - 1) - at(x, y + 1)) * 1.1 + (at(x, y - 4) - at(x, y + 4)) * .9;
    normal[k] = 127.5 + Math.max(-1, Math.min(1, dx)) * 127.5; normal[k + 1] = 127.5 + Math.max(-1, Math.min(1, dy)) * 127.5; normal[k + 2] = 255; normal[k + 3] = 255;
  }
  return { color, normal, mean: mean.map(m => m / (n * n)), scale };
}

// set: { stone, slab, earth, wood }, each a picture or { image, height, scale }. Missing ones become stand-ins.
export function bakeTiles(set) {
  return NAMES.map((k, i) => { const e = set[k], o = e && e.image !== undefined ? e : { image: e }; return bake(o.image || standIn(i), o.height, o.scale || SCALE[i]); });
}
