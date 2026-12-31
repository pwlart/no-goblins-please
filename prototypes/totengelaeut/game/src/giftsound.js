// The sound of the chain moment (sim/gift.js): one maker per `gift` event, (to, t) => void, `to` being the moment's own bus. The
// instruments are audio.js's; the files are the three rattles, the plate, the safe's knock and the bite, each with a stand-in.
const CEIL = .47;
export const giftSounds = kit => {
  const { ctx, gain, filter, tone, hiss, sample, slice, clack, boom, metal, chime, knockWood, breath, hz } = kit;
  // The loud beats: everything into one compressor, so that many layers stand dense; then `out`, the level, and a soft ceiling
  // worked out four times as fine, so that nothing reaches the moment's own knee hard enough to overshoot between two samples.
  function press(to, out) {
    const c = ctx().createDynamicsCompressor(), top = ctx().createWaveShaper(), after = gain(out, top);
    const curve = new Float32Array(2049); for (let i = 0; i < curve.length; i++) curve[i] = CEIL * Math.tanh((i / 1024 - 1) / CEIL);
    top.curve = curve; top.oversample = '4x'; top.connect(to);
    c.threshold.value = -20; c.knee.value = 8; c.ratio.value = 6; c.attack.value = .004; c.release.value = .12; c.connect(after);
    return { into: gain(1, c), after };
  }
  // A held note: there in `up` seconds, level until `hold`, died away at `dur`. tone() only dies away.
  function held(to, t, type, f, f2, v, up, hold, dur) {
    const o = ctx().createOscillator(), g = gain(0, to); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + up); g.gain.setValueAtTime(v, t + hold); g.gain.exponentialRampToValueAtTime(.0004, t + dur); o.connect(g); o.start(t); o.stop(t + dur + .02);
  }
  // A short piece of one of the rattles, at its own pitch.
  const links = (to, key, v, t, rate, offset, dur) => slice(key, to, v, t, rate, offset, dur, at => clack(to, at, 3, v * .25, .02));
  // Rattles over one another for dur seconds, each pitch in turn, closer and louder towards the end.
  function storm(to, t, dur, gap, v, rates, climb) {
    for (let i = 0, at = 0; at < dur; i++) {
      const k = at / dur, key = ['rattle3', 'rattle2', 'rattle3', 'rattle1'][i % 4];
      links(to, key, (v[0] + (v[1] - v[0]) * k) * (key === 'rattle1' ? 1.5 : 1), t + at, rates[i % rates.length] * (1 + climb * k), key === 'rattle1' ? .02 : .17 + (i % 3) * .09, .2);
      at += gap[0] + (gap[1] - gap[0]) * k;
    }
  }

  return {
    klonk: (to, t) => { // the deepest clank in the vault
      sample('plate', to, .8, { t, rate: .4 }, at => metal(to, at, .05, .9, [92, 139, 213]));
      sample('safeKnock', to, .8, { t, rate: .42 }, at => hiss(at, .1, .3, 500, 1, 'bandpass', to));
      boom(to, t, .34, 58, 1.3); metal(to, t, .02, 1.1, [73, 110.5, 181]);
    },
    burst: (to, t) => { // the chain erupts: a big rattling in many pitches over iron weight, .9 s
      const { into, after } = press(to, 1);
      after.gain.setValueAtTime(.95, t); after.gain.linearRampToValueAtTime(1.4, t + .9);
      sample('plate', into, .8, { t, rate: .55 }, at => metal(into, at, .05, .6, [110, 167, 251])); hiss(t, .3, .35, 1800, .6, 'highpass', into);
      storm(into, t, .82, [.05, .024], [.55, .95], [.62, 1, 1.35, .8, 1.7], .2);
      breath(into, t, .9, .5, 170, .8, 'lowpass', 110); breath(into, t, .9, .16, 3000, .9, 'bandpass', 4200);
      for (const at of [0, .28, .52, .72]) { boom(into, t + at, .45, 58 + at * 20, .4); metal(into, t + at, .025, .35, [61.7, 92.5, 138]); }
    },
    rise: (to, t) => { // the ring whips up: quicker, higher, louder, and then a breath of nothing before the crown
      const { into, after } = press(to, 1);
      after.gain.setValueAtTime(1.1, t); after.gain.linearRampToValueAtTime(1.85, t + .8); after.gain.setValueAtTime(1.85, t + .84); after.gain.linearRampToValueAtTime(0, t + .88);
      storm(into, t, .8, [.04, .016], [.55, 1], [.9, 1.3, 1.1, 1.6], .7);
      storm(into, t + .02, .78, [.13, .08], [.6, .9], [.5, .58], .3);
      breath(into, t, .9, .35, 500, 2, 'bandpass', 3600);
      held(filter('lowpass', 420, 1, into), t, 'sawtooth', 41, 98, .22, .3, .8, .9); held(into, t, 'sine', 55, 110, .3, .3, .8, .9);
      for (const [f, at] of [[587, 0], [880, .2], [1175, .4]]) held(into, t + at, 'sine', f, f * 2, .05, .2, .84 - at, .9 - at);
    },
    crown: (to, t) => { // a huge iron blow, the church bell and a broad major chord that rings out
      const { into, after } = press(to, 2.9);
      after.gain.setValueAtTime(1.3, t); after.gain.linearRampToValueAtTime(2.9, t + .09); // the first crest of all the blows at once, taken down
      sample('plate', into, 1, { t, rate: .36 }, at => metal(into, at, .06, 1.2, [92, 139, 213])); sample('plate', into, .9, { t, rate: .72 }, at => metal(into, at, .04, .7, [233, 377, 612]));
      sample('safeKnock', into, 1, { t, rate: .36 }, at => hiss(at, .15, .4, 500, 1, 'bandpass', into)); sample('bite', into, .8, { t, rate: .7 }, at => clack(into, at, 2, .2));
      hiss(t, .18, .5, 2200, .5, 'highpass', into); boom(into, t, .7, 55, 1.4); metal(into, t, .035, 1.5, [73.4, 110, 181]);
      chime(t, hz(50), .11, 2.8, into); chime(t + .01, hz(62), .06, 2.2, into);
      const soft = filter('lowpass', 2600, .7, into);
      for (const [m, v] of [[38, .14], [45, .11], [50, .11], [54, .085], [57, .085], [62, .08], [66, .065], [69, .06], [74, .05]]) {
        held(into, t, 'triangle', hz(m), 0, v, .015, .9, 2.4); held(soft, t, 'sawtooth', hz(m) * 1.004, 0, v * .4, .02, .9, 2.2);
      }
      for (const [m, at] of [[86, .02], [90, .09], [93, .17], [98, .27]]) tone(t + at, hz(m), .7, .04, 'sine', into);
    },
    bind: (to, t) => { // link by link into him, quicker and higher, and a glint at both ends
      for (let i = 0, at = 0; at < .44; i++, at += .075 - .11 * at) {
        links(to, i % 2 ? 'rattle3' : 'rattle2', .55 + at * .6, t + at, 1.3 + at * 2.2, .2 + (i % 3) * .08, .055);
        tone(t + at, 900 + at * 3600, .045, .09, 'triangle', to); hiss(t + at, .015, .12, 3200, 1.5, 'bandpass', to);
      }
      tone(t + .46, hz(91), .35, .09, 'sine', to); tone(t + .48, hz(98), .3, .06, 'sine', to);
    },
    throw: (to, t) => { // a zip, the chain paying out behind it
      hiss(t, .32, .55, 600, 3, 'bandpass', to, 6000); tone(t, 180, .28, .14, 'sawtooth', filter('lowpass', 2400, 1, to), 1500, .03);
      for (let i = 0; i < 6; i++) links(to, 'rattle1', .9 - i * .09, t + i * .05, 2.4 - i * .12, .02, .07);
    },
    taut: (into, t) => { // snapped straight: a hard clang, and the chain hums low
      const to = gain(.7, into);
      sample('bite', to, .9, { t, rate: .85 }, at => clack(to, at, 2, .25)); sample('plate', to, .9, { t, rate: 1.1 }, at => metal(to, at, .05, .5, [220, 333, 517]));
      metal(to, t, .045, .45, [247, 401, 655]); hiss(t, .04, .4, 3000, 1, 'highpass', to); boom(to, t, .3, 70, .4);
      tone(t + .02, 98, .7, .3, 'triangle', to, 72); tone(t + .02, 147.5, .55, .1, 'sawtooth', filter('lowpass', 700, 2, to), 108);
    },
    home: (to, t) => { // nothing, and then the skull lands: a small dry klonk
      slice('floorKnock', to, .6, t + .2, 1.5, 0, .1, at => knockWood(to, at, .6, 1.5)); tone(t + .2, 430, .09, .3, 'triangle', to, 260); hiss(t + .2, .025, .15, 1600, 2, 'bandpass', to);
    },
    done: (to, t) => { // the last links slip into the collar
      sample('rattle1', to, .3, { t, rate: .8 }, at => clack(to, at, 3, .06, .08));
      [[.05, 2900], [.19, 2350], [.4, 2050]].forEach(([at, f], i) => tone(t + at, f, .09, .045 - i * .01, 'triangle', to));
    },
  };
};
