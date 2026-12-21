// Dresses the plain collision boxes of the rules with stones, trees, graves and a skyline.
function buildWorld(solids) {
  let sd = 5; const R = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; }, rr = (a, b) => a + (b - a) * R();
  const out = [], I = [0, 0, 0, 1];
  const put = (m, x, y, z, sx, sy, sz, c, mat, q = I, bev = .06, em = 0) => out.push({ m, d: [x, y, z, mat, ...q, sx, sy, sz, bev, ...c, em] });
  const seg = (a, b, d0, d1, c, mat) => { const d = V.sub(b, a), l = V.len(d); put(CYL, ...V.mul(V.add(a, b), .5), d0, l, d0, c, mat, Q.fromY(V.mul(d, 1 / l)), d1 / d0); };
  const tint = (c, k) => { const v = 1 - k + 2 * k * R(); return [c[0] * v, c[1] * v, c[2] * v * rr(.95, 1.08)]; };
  const STONE = [.33, .35, .42], WARM = [.4, .37, .36], EARTH = [.17, .15, .14], WOOD = [.2, .15, .12], IRON = [.2, .21, .25];
  const tilt = k => Q.mul(Q.axis(0, 0, 1, rr(-k, k)), Q.axis(0, 1, 0, rr(-k, k)));

  function wall(x0, x1, y0, y1, z, rh, col, dep = .6) {
    put(BOX, (x0 + x1) / 2, (y0 + y1) / 2, z - dep * .9, x1 - x0, y1 - y0, dep, V.mul(col, .25), 1);
    const n = Math.max(1, Math.round((y1 - y0) / rh)), h = (y1 - y0) / n;
    for (let j = 0; j < n; j++) for (let x = x0; x < x1 - .05;) { let w = rh * rr(1.3, 2.5); if (x1 - x - w < rh * .7) w = x1 - x; put(BOX, x + w / 2, y0 + (j + .5) * h, z - dep / 2 + rr(-.07, .05), w - .05, h - .05, dep, tint(col, .22), 1, tilt(.012), .07); x += w; }
  }
  function slabs(x0, x1, y, z0, z1, col, sz = 1.3) {
    for (let z = z1; z > z0 + .1; z -= sz) for (let x = x0; x < x1 - .05;) { let w = rr(1, 1.9); if (x1 - x - w < .6) w = x1 - x; put(BOX, x + w / 2, y - .2 + (z < z1 - .1 ? rr(-.03, .03) : 0), z - sz / 2, w - .04, .4, sz - .04, tint(col, .18), 1, I, .06); x += w; }
  }
  const grass = (x, y, z, h) => put(CYL, x, y + h / 2 - .03, z, .05, h, .02, [rr(.05, .11), rr(.14, .23), rr(.06, .1)], 7, Q.axis(0, 0, 1, rr(-.3, .3)), .05);
  function tree(x, y, z, s) {
    (function br(p, d, l, w, n) { const e = V.add(p, V.mul(d, l)); seg(p, e, w, w * .68, [.1, .085, .09], 6); if (!n) return; for (let i = 0, k = n > 3 ? 2 : 2 + (R() > .5); i < k; i++) br(e, V.norm([d[0] + rr(-.95, .95), d[1] + rr(-.25, .5), d[2] + rr(-.5, .5)]), l * rr(.62, .85), w * .66, n - 1); })([x, y - .2, z], V.norm([rr(-.2, .2), 1, 0]), 1.5 * s, .42 * s, 5);
  }
  function grave(x, y, z, s) {
    const q = tilt(.17), c = tint(STONE, .2), k = R(), up = Q.rot(q, [0, 1, 0]), at = h => V.add([x, y, z], V.mul(up, h));
    if (k < .55) { put(BOX, ...at(.5 * s), .8 * s, 1.1 * s, .24, c, 1, q); put(CYL, ...at(1.05 * s), .8 * s, .23, .8 * s, c, 1, Q.mul(q, Q.axis(1, 0, 0, Math.PI / 2)), 1); }
    else { put(BOX, ...at(.75 * s), .24, 1.7 * s, .22, c, 1, q); put(BOX, ...at(1.12 * s), .95 * s, .24, .22, c, 1, q); if (k > .8) put(TOR, ...at(1.12 * s), .75 * s, .75 * s, .75 * s, c, 1, Q.mul(q, Q.axis(1, 0, 0, Math.PI / 2)), .09); }
    put(BOX, x, y + .08, z, 1.1 * s, .22, .55, c, 1);
  }
  function skullPile(x, y, z, n) { for (let i = 0; i < n; i++) { const a = x + rr(-.6, .6), b = y + .13 + (i > n / 2 ? .22 : 0), c = z + rr(-.25, .25), q = Q.axis(0, 1, 0, rr(-.7, .7)); put(SPH, a, b, c, .3, .29, .32, [.42, .39, .32], 3, q); for (const e of [-1, 1]) put(SPH, ...V.add([a, b, c], Q.rot(q, [e * .07, 0, .13])), .09, .1, .07, [.02, .02, .02], 0); } }

  for (const s of solids) {
    const w = s.x1 - s.x0, cx = (s.x0 + s.x1) / 2;
    if (s.kind === 'earth') {
      put(BOX, cx, s.y1 - .35, -4.1, w, .7, 10, EARTH, 2, I, .25); wall(s.x0, s.x1, s.y0, s.y1 - .25, .75, .8, [.2, .18, .18], .7);
      for (let i = 0; i < w * 26; i++) { const z = R() < .4 ? rr(.55, .88) : -rr(.4, 1) * rr(.5, 8); grass(rr(s.x0 + .05, s.x1 - .05), s.y1, z, rr(.16, z < -1 || z > .5 ? .55 : .3)); }
      for (let x = s.x0 + rr(.8, 2); x < s.x1 - .6; x += rr(1.7, 3.2)) grave(x, s.y1, rr(-3, -1.3), rr(.75, 1.15));
      for (let x = s.x0 + 1; x < s.x1 - 1; x += rr(2.2, 4)) grave(x, s.y1, rr(-7.5, -4.5), rr(.8, 1.3));
      for (let x = s.x0 + rr(2, 5); x < s.x1 - 1; x += rr(6, 10)) tree(x, s.y1, rr(-7, -3.5), rr(.9, 1.35));
      for (let x = s.x0 + .3; x < s.x1; x += .42) { const h = rr(1.5, 1.7); put(CYL, x, s.y1 + h / 2, -8.4, .07, h, .07, IRON, 4, tilt(.04), 1); put(CYL, x, s.y1 + h + .1, -8.4, .14, .24, .14, IRON, 4, I, 0); }
      put(BOX, cx, s.y1 + 1.25, -8.4, w, .08, .06, IRON, 4);
    } else if (s.kind === 'stone' || s.kind === 'tower') {
      wall(s.x0, s.x1, s.y0, s.y1 - .38, .8, s.kind === 'tower' ? .8 : .62, s.kind === 'tower' ? WARM : STONE); slabs(s.x0, s.x1, s.y1, -5.5, .9, WARM);
      if (s.kind === 'stone' && w > 5) for (let x = s.x0 + 1; x < s.x1 - 1; x += rr(3, 6)) skullPile(x, s.y1, rr(-4.6, -3), 3 + R() * 6 | 0);
    } else if (s.kind === 'tomb') {
      put(BOX, cx, (s.y0 + s.y1) / 2 - .1, -.3, w - .15, s.y1 - s.y0 - .2, 1.8, tint(STONE, .1), 1, I, .1); put(BOX, cx, s.y1 - .11, -.3, w, .22, 2.1, V.mul(STONE, 1.2), 1, I, .08);
      for (let i = 0; i < 3; i++) put(BOX, s.x0 + w * (i + .5) / 3, (s.y0 + s.y1) / 2 - .1, .62, w / 4.4, (s.y1 - s.y0) * .5, .08, V.mul(STONE, .7), 1);
    } else if (s.kind === 'ledge') {
      for (let x = s.x0; x < s.x1 - .1; x += .5) put(BOX, x + .25, s.y1 - .1, 0, .46, .2, 1.7, tint(WOOD, .3), 6, tilt(.02), .04);
      for (const x of [s.x0 + .4, s.x1 - .4]) { put(BOX, x, s.y1 / 2 + .1, -.6, .2, s.y1, .2, WOOD, 6); seg([x, s.y1 - 1, -.6], [x + (x < cx ? .8 : -.8), s.y1 - .2, -.6], .12, .12, WOOD, 6); }
    } else if (s.kind === 'ceil') {
      put(BOX, cx, 2.85, -4.9, w, 2.5, 9.6, V.mul(STONE, .4), 1); wall(s.x0, s.x1, s.y0 + .5, s.y1, .9, .8, STONE);
      for (let x = s.x0; x < s.x1 - .1;) { const k = Math.min(rr(.5, .8), s.x1 - x); put(BOX, x + k / 2, s.y0 + .26, .5, k - .05, .52, 1, tint(WARM, .2), 1); x += k; }
      for (let i = 0; i < w * 9; i++) grass(rr(s.x0, s.x1), s.y1, rr(-.5, .8), rr(.2, .5));
      for (let x = s.x0 + 1; x < s.x1; x += rr(2, 5)) { const h = rr(.6, 1.8); put(CYL, x, s.y0 - h / 2, rr(-4.5, -2.5), rr(.2, .5), h, .4, V.mul(STONE, .8), 1, Q.axis(1, 0, 0, Math.PI), 0); }
    }
  }
  // Crypt: back wall, pillars, arches, spikes, glowing mushrooms
  wall(60, 153, -12.5, 1.5, -5.5, 1, V.mul(STONE, .85), .8);
  for (let x = 65; x < 150; x += 6) {
    put(CYL, x, -1.8, -4.6, .9, 6.4, .9, tint(WARM, .1), 1, I, .9); put(BOX, x, 1.1, -4.6, 1.5, .7, 1.4, WARM, 1); put(BOX, x, -4.8, -4.6, 1.4, .7, 1.4, WARM, 1);
    if (x % 12 === 5) { put(BOX, x + 3, -3.5, -5, 1.7, 2.7, .5, [.1, .1, .12], 1); put(BOX, x + 3, -3.6, -4.8, 1.15, 2.3, .35, WOOD, 6, tilt(.08), .1); put(BOX, x + 3, -3.2, -4.58, .5, .09, .05, [.5, .4, .15], 4); put(BOX, x + 3, -3.3, -4.58, .09, .8, .05, [.5, .4, .15], 4); }
    else for (let i = 0; i < 9; i++) put(TOR, x + 3, 1.3 - i * .27, -4.4, .2, .2, .3, IRON, 4, Q.mul(Q.axis(0, 1, 0, i % 2 * 1.57), Q.axis(1, 0, 0, 1.57)), .16);
  }
  for (const [a, b, y] of Sim.SPIKES) { put(BOX, (a + b) / 2, -8.2, -2.3, b - a, .8, 6.4, [.12, .12, .14], 1); for (let x = a + .2; x < b; x += .34) for (const z of [.4, -.3, -1.1, -2]) put(CYL, x + rr(-.05, .05), y - .1 + rr(-.1, .1), z, .2, 1.1, .2, [.4, .41, .46], 4, tilt(.09), 0); }
  const shrooms = [];
  for (const x of [70, 82.7, 90.5, 97, 105.5, 113.5, 124.5, 131, 144]) { shrooms.push([x, -4.4, -2.3]); for (let i = 0; i < 6; i++) { const a = x + rr(-.6, .6), h = rr(.2, .6), z = rr(-3.1, -2); put(CYL, a, -5 + h / 2, z, .07, h, .07, [.3, .4, .4], 0); put(SPH, a, -5 + h, z, h * .6, h * .34, h * .6, [.12, .75, .8], 5, I, 0, 1.5); } }
  put(CYL, 104, -4.6, -.9, .8, .8, .8, WARM, 1, I, .8);
  // Mausoleum in front of the stairs
  for (const x of [59.2, 61.2]) put(CYL, x, 1.9, -2.6, .55, 4, .55, WARM, 1, I, .85); put(BOX, 60.2, 4, -2.6, 3.2, .5, 1.4, WARM, 1); put(CYL, 60.2, 4.8, -2.6, 3.6, 1.2, 1.3, WARM, 1, I, .05);
  // Tower top: parapet, arches with bells, broken pillars
  for (let x = 153.4; x < 178; x += 1.5) put(BOX, x, 16.5, -5.2, .95, 1, .6, tint(WARM, .2), 1); 
  for (let x = 157; x <= 177; x += 5) { put(CYL, x, 19, -4.2, .8, 6, .8, tint(WARM, .1), 1, I, .88); put(BOX, x, 22.1, -4.2, 1.3, .5, 1.3, WARM, 1); if (x < 177) { if (x !== 167) for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI; put(BOX, x + 2.5 - Math.cos(a) * 2.5, 22.2 + Math.sin(a) * 2, -4.2, .95, .6, .9, tint(WARM, .2), 1, Q.axis(0, 0, 1, Math.PI / 2 - a), .08); } if (x !== 167) { seg([x + 2.5, 24, -4.2], [x + 2.5, 22.2, -4.2], .07, .07, IRON, 4); put(BELL, x + 2.5, 21.4, -4.2, 1.5, 1.6, 1.5, [.42, .27, .13], 4); } } }
  for (let y = -3; y < 34; y += 5) put(BOX, 152.6, y, -3.4, .4, 5, .4, WOOD, 6), put(BOX, 157.2, y < 14 ? y : 14, -3.4, .4, 5, .4, WOOD, 6);
  // Backdrop
  for (let i = 0; i < 46; i++) { const z = -rr(26, 80), h = rr(6, 20) * (-z / 50); put(CYL, rr(-60, 260), -9 + h / 2, z, h * rr(3, 5), h, h * 1.5, [.05, .065, .1], 0, tilt(.09), .06); if (i % 2) put(SPH, rr(-60, 260), -7, z + 4, h * 3.5, h * .8, h, [.05, .065, .1], 0); }
  for (const [cx, z, k] of [[34, -34, 1], [96, -48, 1.3], [178, -40, 1.5]]) for (let i = 0; i < 15; i++) { const x = cx + rr(-11, 11) * k, h = (rr(6, 13) + (i === 3 ? 7 : 0)) * k, w = rr(1.3, 3) * k; put(R() < .5 ? CYL : BOX, x, h / 2 - 4, z, w, h, w, [.05, .06, .09], 0, I, 1); put(CYL, x, h - 4 + w * .8, z, w * 1.35, w * 1.7, w * 1.35, [.035, .04, .07], 0, I, 0); for (let j = 0; j < 3; j++) if (R() < .6) put(BOX, x + rr(-.25, .25) * w, h * rr(.4, .9) - 4, z + w * .52, .2 * k, .42 * k, .1, [1, .6, .2], 5, I, 0, 1.6); }
  for (let x = -20; x < 210; x += rr(3, 6)) { const z = -rr(12.5, 20), s = rr(1, 1.8); (function br(p, d, l, w, n) { const e = V.add(p, V.mul(d, l)); seg(p, e, w, w * .6, [.03, .035, .05], 0); if (n) for (let i = 0; i < 2; i++) br(e, V.norm([d[0] + rr(-.9, .9), d[1] + rr(-.2, .5), 0]), l * .75, w * .6, n - 1); })([x, -4, z], [0, 1, 0], 2.2 * s, .4 * s, 4); }
  put(BOX, 90, -9.5, -82, 700, 11, 140, [.03, .04, .05], 0);
  return { list: out, shrooms };
}
