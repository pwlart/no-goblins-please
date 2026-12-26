// Built-in shapes. Every vertex is position 3, normal 3, extra 3 (bevel offset, tube normal or uv).
// Ids are the index in the list the renderer keeps; loaded models follow behind them.
export const BOX = 0, SPH = 1, CYL = 2, BELL = 3, TOR = 4, TUFT = 5, IVY = 6;

const TAU = Math.PI * 2;
function rng(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }

function grid(nu, nv, f) {
  const v = [], ix = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) v.push(f(i / nu, j / nv));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, c = a + nu + 1; ix.push(a, a + 1, c, c, a + 1, c + 1); }
  return [v, ix];
}

function box() { // bevelled: 8 corners x 3 face normals; the shader moves the corners by the bevel width
  const v = [], ix = [], id = (c, a) => c * 3 + a;
  for (let c = 0; c < 8; c++) { const s = [c & 1 ? 1 : -1, c & 2 ? 1 : -1, c & 4 ? 1 : -1]; for (let a = 0; a < 3; a++) { const o = [0, 0, 0]; o[a] = s[a]; v.push([...s, ...o, ...o]); } ix.push(id(c, 0), id(c, 1), id(c, 2)); }
  for (let a = 0; a < 3; a++) {
    const u = 1 << (a + 1) % 3, w = 1 << (a + 2) % 3, A = 1 << a;
    for (const s of [0, A]) ix.push(id(s, a), id(s + u, a), id(s + w, a), id(s + w, a), id(s + u, a), id(s + u + w, a));
    for (const i of [0, u]) for (const j of [0, w]) { const c = i + j, x = (a + 1) % 3, y = (a + 2) % 3; ix.push(id(c, x), id(c, y), id(c + A, x), id(c + A, x), id(c, y), id(c + A, y)); }
  }
  return [v, ix];
}

const sphere = lite => grid(lite ? 11 : 24, lite ? 6 : 14, (u, t) => { const a = u * TAU, b = (t - .5) * Math.PI, n = [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)]; return [...n.map(x => x / 2), ...n, 0, 0, 0]; });

function cylinder(lite) {
  const n = lite ? 8 : 12, [v, ix] = grid(n, 1, (u, t) => { const a = u * TAU; return [Math.cos(a) / 2, t - .5, Math.sin(a) / 2, Math.cos(a), 0, Math.sin(a), 0, 0, 0]; });
  for (const s of [-1, 1]) { const c = v.length; v.push([0, s / 2, 0, 0, s, 0, 0, 0, 0]); for (let i = 0; i <= n; i++) { const a = i / n * TAU; v.push([Math.cos(a) / 2, s / 2, Math.sin(a) / 2, 0, s, 0, 0, 0, 0]); if (i) ix.push(c, c + i, c + i + 1); } }
  return [v, ix];
}

function bell(lite) {
  const pr = [[.02, .5], [.14, .49], [.21, .43], [.24, .3], [.27, .08], [.32, -.15], [.4, -.34], [.5, -.46], [.5, -.5], [.44, -.5], [.36, -.34], [.26, -.1], [.18, .36], [.01, .42]];
  return grid(lite ? 14 : 28, pr.length - 1, (u, t) => { const i = Math.round(t * (pr.length - 1)), A = pr[Math.max(0, i - 1)], B = pr[Math.min(pr.length - 1, i + 1)], a = u * TAU, dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy) || 1; return [pr[i][0] * Math.cos(a), pr[i][1], pr[i][0] * Math.sin(a), -dy / l * Math.cos(a), dx / l, -dy / l * Math.sin(a), 0, 0, 0]; });
}

const torus = lite => grid(lite ? 14 : 22, lite ? 4 : 8, (u, t) => { const a = u * TAU, b = t * TAU, d = [Math.cos(a), 0, Math.sin(a)], n = [d[0] * Math.cos(b), Math.sin(b), d[2] * Math.cos(b)]; return [d[0] / 2, 0, d[2] / 2, ...n, ...n]; });

function tuft(lite) { // eleven bent blades, 1 high and about 1 wide, standing on y = 0; uv.y is the height along a blade
  const v = [], ix = [], R = rng(11), k5 = lite ? 2 : 5; // pieces per blade
  for (let b = 0; b < (lite ? 7 : 11); b++) {
    const a = R() * TAU, r = R() * .16, x0 = Math.cos(a) * r, z0 = Math.sin(a) * r, h = .55 + R() * .45, lean = .12 + R() * .42, w = (.022 + R() * .02) * (lite ? 1.5 : 1), f = a + (R() - .5) * 1.4, c = Math.cos(f), s = Math.sin(f), o = v.length;
    const side = R() * TAU, sx = Math.cos(side), sz = Math.sin(side) * .5; // blades mostly show their flat side to the camera
    for (let i = 0; i <= k5; i++) { const t = i / k5, y = h * (t - .22 * t * t * lean * 2), out = lean * t * t, k = w * (1 - t * t * .96); for (const e of [-1, 1]) v.push([x0 + c * out + sx * k * e, y, z0 + s * out + sz * k * e, -sz * .8 + e * sx * .3, .35, Math.abs(sx) * .8 + .2, .5 + e * .4, t, 0]); }
    for (let i = 0; i < k5; i++) { const q = o + i * 2; ix.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); }
  }
  return [v, ix];
}

function ivy(lite) { // a flat bush of folded leaves in a 1 x 1 x .3 box around the origin, facing +z
  const v = [], ix = [], R = rng(23);
  for (let i = 0; i < (lite ? 30 : 90); i++) {
    const a = R() * TAU, r = Math.sqrt(R()) * .5, x = Math.cos(a) * r, y = Math.sin(a) * r, z = (R() - .3) * .3 * (1 - r), s = (.036 + R() * .034) * (lite ? 1.7 : 1), t = -Math.PI / 2 + (R() - .5) * 1.8, tilt = (R() - .5) * .9, c = Math.cos(t), d = Math.sin(t), o = v.length;
    // stem, tip, left and right lobe; the fold along the middle catches the light on one half only
    const P = (l, w, up) => [x + (c * l - d * w) * s, y + (d * l + c * w) * s, z + up * s + tilt * l * s];
    const nl = [d * .5 + tilt * .3, -c * .5 + .15, .85], nr = [-d * .5 + tilt * .3, c * .5 + .15, .85];
    for (const [q, n] of [[P(-1, 0, 0), nl], [P(1.2, 0, 0), nl], [P(-.35, 1, .35), nl], [P(-1, 0, 0), nr], [P(1.2, 0, 0), nr], [P(-.35, -1, .35), nr]]) v.push([...q, ...n, 0, 0, 0]);
    ix.push(o, o + 1, o + 2, o + 3, o + 5, o + 4);
  }
  return [v, ix];
}

// lite: the same shapes with fewer triangles, for weak graphics cards
export const buildShapes = lite => [box(), sphere(lite), cylinder(lite), bell(lite), torus(lite), tuft(lite), ivy(lite)];
