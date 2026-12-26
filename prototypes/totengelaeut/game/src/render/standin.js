// Drawn replacements for painted planes that are missing. Same contract as the pictures: 16:9, subject over the full
// width in the lower part, transparent above. Cold colours, windows warm so that `glow` finds them.
const W = 2048, H = 1152;
function sheet(seed) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); let s = seed; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return { c, g, R, rr: (a, b) => a + (b - a) * R() };
}
function ridge(R, rough, base, amp) { // midpoint displacement over the full width
  let p = [base - R() * amp, base - R() * amp]; for (let d = amp; p.length < 1025; d *= rough) { const q = []; for (let i = 0; i + 1 < p.length; i++) q.push(p[i], (p[i] + p[i + 1]) / 2 + (R() - .5) * d); q.push(p[p.length - 1]); p = q; } return p;
}
const under = (g, p, fill) => { g.fillStyle = fill; g.beginPath(); g.moveTo(0, H); p.forEach((y, i) => g.lineTo(i / (p.length - 1) * W, y)); g.lineTo(W, H); g.fill(); };

function mountains() {
  const { c, g, R } = sheet(91);
  for (const [base, amp, dark, snow] of [[820, 380, '#33415e', 1], [960, 260, '#26324b', .5]]) {
    const p = ridge(R, .52, base, amp), gr = g.createLinearGradient(0, base - amp, 0, H); gr.addColorStop(0, dark); gr.addColorStop(1, '#1b2740'); under(g, p, gr);
    for (let i = 2; i < p.length - 2; i++) { const x = i / 1024 * W, right = p[i + 2] > p[i - 2], len = (H - p[i]) * .5; g.strokeStyle = right ? `rgba(150,175,215,${.10 * snow})` : 'rgba(10,16,32,.35)'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(x, p[i]); let a = x, b = p[i]; while (b < p[i] + len * R()) { a += (right ? 1 : -1) * R() * 14; b += 8 + R() * 14; g.lineTo(a, b); } g.stroke(); }
  }
  return c;
}
function spire(g, x, y, w, h, col, R) {
  g.fillStyle = col; g.fillRect(x - w / 2, y - h, w, h + 400); g.beginPath(); g.moveTo(x - w * .62, y - h); g.lineTo(x, y - h - w * (1.6 + R())); g.lineTo(x + w * .62, y - h); g.fill();
  for (const e of [-1, 1]) { g.beginPath(); g.moveTo(x + e * w * .5 - w * .09, y - h + 4); g.lineTo(x + e * w * .5, y - h - w * .7); g.lineTo(x + e * w * .5 + w * .09, y - h + 4); g.fill(); }
}
function pane(g, x, y, w, h) { const r = g.createRadialGradient(x, y, 0, x, y, h * 1.6); r.addColorStop(0, 'rgba(255,150,50,.35)'); r.addColorStop(1, 'rgba(255,120,30,0)'); g.globalCompositeOperation = 'source-atop'; g.fillStyle = r; g.fillRect(x - h * 2, y - h * 2, h * 4, h * 4); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#ffb04a'; g.beginPath(); g.moveTo(x - w / 2, y + h / 2); g.lineTo(x - w / 2, y - h * .15); g.quadraticCurveTo(x - w / 2, y - h * .4, x, y - h * .6); g.quadraticCurveTo(x + w / 2, y - h * .4, x + w / 2, y - h * .15); g.lineTo(x + w / 2, y + h / 2); g.fill(); }
function city(cathedral) {
  const { c, g, R, rr } = sheet(cathedral ? 37 : 53);
  for (const [n, col, y0, h0, h1] of [[150, '#2b3a58', 900, 20, 120], [130, '#212e49', 1000, 20, 110], [90, '#18223a', 1100, 20, 100]]) for (let i = 0; i < n; i++) { const x = rr(0, W), w = rr(9, 34), h = rr(h0, h1); spire(g, x, y0, w, h, col, R); if (R() < .6) for (let k = 0; k < 3; k++) pane(g, x + rr(-.25, .25) * w, y0 - h * rr(.1, .8), rr(2, 5), rr(5, 10)); }
  if (cathedral) {
    const X = W * .62, Y = 900; for (const [dx, w, h] of [[-300, 54, 170], [300, 54, 170], [-220, 70, 260], [220, 70, 260], [-130, 76, 400], [130, 76, 400], [-70, 50, 560], [70, 50, 560]]) spire(g, X + dx, Y, w, h, '#1c2740', R);
    g.fillStyle = '#1c2740'; g.fillRect(X - 95, Y - 520, 190, 900); g.fillRect(X - 260, Y - 160, 520, 500);
    for (const e of [-1, 1]) { pane(g, X + e * 42, Y - 420, 46, 110); g.fillStyle = '#231a18'; g.beginPath(); g.moveTo(X + e * 42 - 16, Y - 395); g.quadraticCurveTo(X + e * 42 - 9, Y - 440, X + e * 42, Y - 446); g.quadraticCurveTo(X + e * 42 + 9, Y - 440, X + e * 42 + 16, Y - 395); g.fill(); for (let k = 0; k < 4; k++) pane(g, X + e * (130 + k * 38), Y - 70, 14, 46); }
    pane(g, X, Y - 200, 90, 90); g.strokeStyle = '#2a1c18'; g.lineWidth = 4; for (let i = 0; i < 12; i++) { g.beginPath(); g.moveTo(X, Y - 200); g.lineTo(X + Math.cos(i * .5236) * 48, Y - 200 + Math.sin(i * .5236) * 48); g.stroke(); }
  }
  return c;
}
function hills(path) {
  const { c, g, R, rr } = sheet(path ? 71 : 19), p = ridge(R, .42, 850, 240), gr = g.createLinearGradient(0, 600, 0, H); gr.addColorStop(0, '#22304a'); gr.addColorStop(1, '#0f1728'); under(g, p, gr);
  for (let i = 0; i < 90; i++) { const x = rr(10, W - 10), y = p[Math.round(x / W * 1024)] + (R() < .5 ? 0 : rr(10, 200)), h = rr(14, 46), w = h * .5; g.fillStyle = '#141d31'; if (R() < .5) { g.fillRect(x - w / 2, y - h, w, h + 8); g.beginPath(); g.arc(x, y - h, w / 2, 0, 7); g.fill(); } else { g.fillRect(x - 3, y - h * 1.4, 6, h * 1.5); g.fillRect(x - h * .35, y - h * 1.05, h * .7, 6); } }
  if (path) { g.strokeStyle = 'rgba(120,130,150,.55)'; g.lineWidth = 9; g.beginPath(); for (let i = 0; i <= 60; i++) { const k = i / 60, x = W * (.2 + .6 * k + .1 * Math.sin(k * 9)), y = p[Math.round(x / W * 1024)] + 20 + k * 190; g.lineTo(x, y); } g.stroke(); }
  return c;
}
function treeline() {
  const { c, g, R, rr } = sheet(29), p = ridge(R, .45, 1040, 70); under(g, p, '#0c1322'); g.strokeStyle = '#0c1322'; g.lineCap = 'round';
  const limb = (x, y, a, l, w) => { if (w < .8) return; const b = x + Math.cos(a) * l, d = y - Math.sin(a) * l; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo((x + b) / 2 + rr(-6, 6), (y + d) / 2, b, d); g.stroke(); for (let i = 0; i < 3; i++) limb(b, d, a + rr(-.7, .7), l * rr(.6, .85), w * .62); };
  for (let x = 40; x < W; x += rr(90, 210)) limb(x, p[Math.min(1024, Math.round(x / W * 1024))] + 8, 1.57 + rr(-.15, .15), rr(60, 110), rr(13, 22)); return c;
}
export const standIns = { mountains, 'city-cathedral': () => city(true), 'city-low': () => city(false), 'hill-path': () => hills(true), 'hill-ruins': () => hills(false), treeline };
