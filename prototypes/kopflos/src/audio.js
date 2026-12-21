// Every sound is synthesised here. The music runs through a low-pass that closes when the head is away.
function Sound() {
  let A = null, out, mus, lp, rainG, noise, next = 0, stp = 0, rev;
  const S = { boss: false, away: false, rain: 0, on: true, start, tick, play, mute() { S.on = !S.on; if (A) out.gain.setTargetAtTime(S.on ? .75 : 0, A.currentTime, .05); } };
  function start() {
    if (A) { A.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; A = new C();
    const comp = A.createDynamicsCompressor(); comp.connect(A.destination); out = A.createGain(); out.gain.value = S.on ? .75 : 0; out.connect(comp);
    noise = A.createBuffer(1, A.sampleRate * 2, A.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ir = A.createBuffer(2, A.sampleRate * 2.6, A.sampleRate); for (let c = 0; c < 2; c++) { const x = ir.getChannelData(c); for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / x.length, 3.2); }
    rev = A.createConvolver(); rev.buffer = ir; const rg = A.createGain(); rg.gain.value = .5; rev.connect(rg).connect(out);
    lp = A.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 9000; mus = A.createGain(); mus.gain.value = .5; mus.connect(lp); lp.connect(out); lp.connect(rev);
    const n = A.createBufferSource(); n.buffer = noise; n.loop = true; const f = A.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = .3; rainG = A.createGain(); rainG.gain.value = 0; n.connect(f).connect(rainG).connect(out); n.start(); next = A.currentTime + .1;
  }
  const hz = m => 440 * 2 ** ((m - 69) / 12);
  function tone(t, f, dur, v, type = 'sine', to = out, f2 = 0, att = .004) { const o = A.createOscillator(), g = A.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + att); g.gain.exponentialRampToValueAtTime(.0004, t + dur); o.connect(g).connect(to); o.start(t); o.stop(t + dur + .02); return g; }
  function hiss(t, dur, v, f, q = 1, type = 'bandpass', to = out, f2 = 0) { const n = A.createBufferSource(), b = A.createBiquadFilter(), g = A.createGain(); n.buffer = noise; b.type = type; b.frequency.setValueAtTime(f, t); if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + dur); b.Q.value = q; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0004, t + dur); n.connect(b).connect(g).connect(to); n.start(t, Math.random()); n.stop(t + dur); }
  const bell = (t, f, v, d, to = rev) => { for (const [k, a, l] of [[.5, .6, 1], [1, 1, .8], [1.19, .55, .6], [1.5, .4, .5], [2, .5, .45], [2.74, .25, .3], [3.76, .15, .2]]) { tone(t, f * k, d * l, v * a, 'sine', to); tone(t, f * k * 1.003, d * l, v * a * .5, 'sine', out); } };
  const xylo = (t, m, v) => { tone(t, hz(m), .22, v, 'triangle', mus); tone(t, hz(m) * 3.9, .05, v * .5, 'sine', mus); };
  const pluck = (t, m, v) => { tone(t, hz(m), .5, v, 'sawtooth', mus); tone(t, hz(m) * 2, .25, v * .5, 'square', mus); };
  // Eight bars of 6/8: root, third, fifth per bar, plus a bone-xylophone line (0 = rest)
  const CH = [[38, 53, 57], [34, 53, 58], [31, 50, 55], [33, 49, 52], [38, 53, 57], [29, 48, 57], [39, 55, 58], [33, 49, 55]];
  const ME = [74, 0, 77, 76, 0, 69, 70, 0, 74, 0, 72, 70, 67, 0, 70, 74, 0, 79, 76, 0, 0, 73, 0, 69, 74, 77, 81, 0, 80, 81, 77, 0, 72, 0, 69, 0, 75, 0, 79, 82, 0, 79, 76, 73, 69, 0, 0, 0];
  const LO = [62, 65, 64, 62, 0, 57, 58, 62, 65, 0, 62, 0, 55, 58, 62, 67, 0, 65, 64, 61, 57, 0, 0, 0, 62, 0, 69, 0, 68, 69, 65, 64, 65, 0, 60, 0, 63, 67, 70, 0, 67, 63, 61, 0, 64, 0, 67, 0];
  function tick() {
    if (!A) return; const now = A.currentTime; lp.frequency.setTargetAtTime(S.away ? 380 : 9000, now, S.away ? .12 : .05); rainG.gain.setTargetAtTime(S.rain * .075, now, .4);
    if (next < now - .5) next = now + .05;
    while (next < now + .15) {
      const bar = Math.floor(stp / 6) % 8, i = stp % 6, c = CH[bar], ph = Math.floor(stp / 48) % 4, t = next, b = S.boss;
      if (i === 0) { tone(t, hz(c[0]), .7, .3, 'triangle', mus); tone(t, hz(c[0] + 12), .4, .1, 'sawtooth', mus); } if (i === 3) tone(t, hz(c[0] + 7), .4, .18, 'triangle', mus);
      pluck(t, [c[1], c[2], c[1] + 12, c[2], c[1] + 12, c[2] + (b ? 1 : 0)][i], b ? .05 : .035);
      const m = (ph % 2 ? LO : ME)[stp % 48]; if (m && (ph || b)) xylo(t, m, .15);
      if (b) { if (i === 0 || i === 4) tone(t, 110, .22, .5, 'sine', mus, 38); if (i === 3) hiss(t, .16, .22, 1700, .7, 'bandpass', mus); hiss(t, .03, .06, 8000, 1, 'highpass', mus); if (i === 0 && bar % 2 === 0) for (const n of c) tone(t, hz(n), 2.1, .05, 'square', mus, 0, .2); }
      else if (i === 0 && bar % 4 === 0) bell(t, hz(50), .05, 4);
      stp++; next += b ? .148 : .19;
    }
  }
  function play(k, o = {}) {
    if (!A || !S.on) return; const t = A.currentTime, v = Math.min(1, (o.v || 8) / 14);
    const clack = (n, a, g = .035) => { for (let i = 0; i < n; i++) { const q = t + i * g * (1 + Math.random()); tone(q, 500 + Math.random() * 1300, .06, a, 'triangle'); hiss(q, .02, a * .6, 3000, 2); } };
    ({ step: () => clack(1, .035), jump: () => { clack(2, .05); tone(t, 190, .14, .12, 'triangle', out, 420); }, land: () => { clack(4, .07); tone(t, 90, .12, .25, 'sine', out, 45); },
      throw: () => { hiss(t, .22, .25, 700, 2, 'bandpass', out, 2600); tone(t, 420, .2, .1, 'triangle', out, 780); }, knock: () => { tone(t, 330 + v * 300, .09, .3 * v, 'triangle'); hiss(t, .04, .25 * v, 1300, 2); },
      recall: () => hiss(t, .4, .2, 2400, 3, 'bandpass', out, 600), home: () => { tone(t, 240, .1, .3, 'triangle', out, 120); tone(t + .05, 620, .16, .12); tone(t + .11, 930, .22, .12); },
      kill: () => { hiss(t, .35, .3, 900, .8, 'bandpass', out, 200); clack(4, .1); tone(t, 520, .3, .13, 'square', rev, 90); }, armour: () => { for (const f of [310, 517, 843, 1290]) tone(t, f * (1 + Math.random() * .1), .5, .13, 'square', rev); hiss(t, .2, .4, 3000, .6); },
      die: () => { clack(20, .12, .045); tone(t, 330, .8, .22, 'sawtooth', out, 55); }, respawn: () => { clack(14, .06, .03); tone(t, 90, .7, .14, 'triangle', out, 480); }, check: () => [62, 65, 69, 74].forEach((m, i) => tone(t + i * .08, hz(m), .7, .14, 'triangle', rev)),
      steal: () => [70, 74, 71, 75, 78].forEach((m, i) => tone(t + .25 + i * .09, hz(m), .1, .15, 'square', out, hz(m + 5))), catch: () => tone(t, 900, .25, .2, 'square', out, 350),
      hen: () => play('squeak'), squeak: () => { tone(t, 680, .13, .25, 'sawtooth', out, 1250); tone(t + .13, 1250, .2, .22, 'sawtooth', out, 520); }, gothen: () => { play('squeak'); play('check'); }, screech: () => tone(t, 2300, .2, .07, 'sawtooth', out, 1400),
      crumble: () => hiss(t, .5, .25, 400, 1), crash: () => { hiss(t, .5, .6, 300, .5, 'lowpass'); tone(t, 80, .3, .5, 'sine', out, 30); }, slam: () => { tone(t, 75, .7, .8, 'sine', out, 25); hiss(t, .5, .6, 500, .5, 'lowpass', rev); }, shard: () => { tone(t, 1700, .25, .12, 'triangle', rev); hiss(t, .1, .3, 4000, 1); },
      tell: () => tone(t, 95, .6, .25, 'sawtooth', rev, 150), toll: () => bell(t, 98, .3, 5), dong: () => bell(t, 196 + Math.random() * 14, .22, 2.6), clank: () => tone(t, 240, .16, .25, 'square', rev, 160), bossin: () => bell(t, 73, .4, 6), bossdie: () => { for (let i = 0; i < 6; i++) bell(t + i * .4, 98 - i * 6, .2, 3); },
      win: () => { [50, 57, 62, 66, 69, 74, 78].forEach((m, i) => { tone(t + i * .14, hz(m), 4, .11, 'triangle', rev); }); bell(t + 1, hz(62), .16, 6); }, lift: () => { hiss(t, 6, .05, 200, 1); clack(10, .07, .3); }, thunder: () => { hiss(t, 3.4, .7, 260, .4, 'lowpass', out, 50); hiss(t + .2, 2, .4, 120, .5, 'lowpass', rev); } }[k] || (() => {}))();
  }
  return S;
}
