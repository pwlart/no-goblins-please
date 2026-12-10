// The same world-space snapshots drive playback and inspection while the timeline is paused.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = path.resolve(__dirname, '../../demos/vesper-lines/action.js');
const box = vm.createContext({});
vm.runInContext(fs.readFileSync(source, 'utf8'), box, { filename: 'action.js' });
const { sample, cues } = box.VesperAction;
const duration = 24;
const hz = 60;
const frames = Array.from({ length: duration * hz }, (_, i) => structuredClone(sample(i / hz)));
const finite = n => Number.isFinite(n);

test('the same action frame can be revisited after arbitrary scrubbing and across the loop', () => {
  for (const t of [0, .125, 6, 12.5, 23.875, ...cues.map(c => c.time)]) {
    // Use binary fractions for exact comparisons across the modulo operation.
    const q = Math.round(t * 128) / 128;
    const saved = structuredClone(sample(q));
    sample(q + 7);
    for (const repeated of [q, q - duration, q + 2 * duration]) {
      assert.deepEqual(structuredClone(sample(repeated)), saved);
    }
  }
});

test('each labelled cue shows the action it promises', () => {
  for (const kind of ['run', 'knife', 'spear', 'grenade', 'burst']) {
    const cue = cues.find(c => c.kind === kind);
    assert.ok(cue && finite(cue.time) && cue.time >= 0 && cue.time < duration, kind);
    const frame = sample(cue.time);
    if (kind === 'run') assert.notEqual(frame.runner.phase, sample(cue.time + 1 / hz).runner.phase);
    else if (kind === 'burst') assert.ok(frame.bursts.filter(b => b.particles.length > 0).length >= 2, 'the grenade cue shows the chain reaction');
    else assert.ok(frame.shots.some(s => s.kind === kind), kind + ' in flight');
  }
});

test('the courier travels, cycles through a stride and changes the throwing pose', () => {
  const values = fields => new Set(frames.map(f => JSON.stringify(fields(f.runner))));
  for (const { runner: r } of frames) {
    assert.ok([r.x, r.y, r.phase].every(finite));
    assert.ok(Array.isArray(r.hand) && r.hand.length === 2 && r.hand.every(finite));
    assert.ok(r.phase >= 0 && r.phase < 1, 'stride phase in turns');
    assert.ok([null, 'knife', 'spear', 'grenade'].includes(r.weapon) && finite(r.throwPose));
  }
  assert.ok(values(r => r.x).size > 10, 'runner covers ground');
  assert.ok(values(r => r.phase).size > 6, 'stride has intermediate poses');
  assert.ok(frames.some(f => f.runner.throwPose < 0) && frames.some(f => f.runner.throwPose > 0),
    'the throwing arm winds up and follows through');
  assert.ok(values(r => [r.hand[0] - r.x, r.hand[1] - r.y]).size > 6, 'hand moves relative to body');
});

test('the drawn weapon and wrist stay together while the camera scrolls', () => {
  const grip = [];
  const cast = vm.createContext({ VesperAction: { weapon: (_, ...args) => grip.push(args) } });
  vm.runInContext(fs.readFileSync(path.join(path.dirname(source), 'cast.js'), 'utf8'), cast);
  for (const kind of ['knife', 'spear', 'grenade']) {
    const index = frames.findIndex(f => f.runner.weapon === kind);
    const { runner: r } = frames[index];
    const dots = [], draw = { poly() {}, line() {}, beam() {}, disc: (x, y) => dots.push([x, y]) };
    const camera = 127;
    cast.VesperRunner(draw, r, { t: index / hz, offset: k => k * camera });
    const pos = [r.hand[0] - camera, r.hand[1]];
    assert.deepEqual(grip.pop(), [kind, ...pos, r.angle]);
    assert.ok(dots.some(([x, y]) => x === pos[0] && y === pos[1]), 'wrist at the grip');
  }
});

test('knives and spears fly, and the grenade rises above its flight chord', () => {
  for (const kind of ['knife', 'spear', 'grenade']) {
    const cue = cues.find(c => c.kind === kind);
    const shot = i => frames[i]?.shots.find(s => s.kind === kind);
    const i = Math.round(cue.time * hz);
    let start = i, end = i;
    while (start > 0 && shot(start - 1)) --start;
    while (end + 1 < frames.length && shot(end + 1)) ++end;
    assert.ok(end - start >= 2, 'visible flight for ' + kind);
    const points = Array.from({ length: end - start + 1 }, (_, j) => shot(start + j));
    for (const p of points) assert.ok(p && [p.x, p.y, p.angle].every(finite));
    const a = points[0], b = points.at(-1), span = b.x - a.x;
    const hand = frames[start].runner.hand;
    const firstStep = Math.hypot(points[1].x - a.x, points[1].y - a.y);
    assert.ok(Math.hypot(a.x - hand[0], a.y - hand[1]) <= 2 * firstStep + 4,
      kind + ' leaves from the throwing hand');
    assert.ok(Math.abs(span) > 10, kind + ' travels across the scene');
    const impacts = frames.slice(end, end + 4).flatMap(f => f.bursts);
    const lastStep = Math.hypot(b.x - points.at(-2).x, b.y - points.at(-2).y);
    // The sample is anchored at the grip. A spear's head reaches the enemy first.
    const silhouette = [[b.x, b.y]], collect = path => silhouette.push(...path);
    box.VesperAction.weapon({poly: collect, line: collect, beam: collect,
      disc: (x, y) => silhouette.push([x, y])}, kind, b.x, b.y, b.angle);
    assert.ok(impacts.some(hit => silhouette.some(([x,y]) =>
      Math.hypot(x - hit.x, y - hit.y) <= lastStep * 2 + 12)), kind + ' ends at the impact');
    if (kind === 'grenade') {
      const height = p => a.y + (p.x - a.x) / span * (b.y - a.y) - p.y;
      assert.ok(Math.max(...points.map(height)) > 4, 'grenade arcs upwards in screen coordinates');
    }
  }
});

test('defeated enemies disappear into nearby finite, fading bursts', () => {
  const defeated = new Set();
  let peak = 0, fades = false, clean = false;
  for (const [i, f] of frames.entries()) {
    const ids = new Set(f.enemies.map(e => e.id));
    assert.equal(ids.size, f.enemies.length, 'distinct active targets');
    for (const e of f.enemies) {
      assert.ok(e.id != null && e.kind && [e.x, e.y].every(finite));
      assert.ok(!defeated.has(e.id), 'a defeated enemy stays gone for the rest of the loop');
    }
    for (const b of f.bursts) {
      assert.ok([b.x, b.y, b.age].every(finite) && b.age >= 0);
      for (const p of b.particles) {
        assert.ok([p.x, p.y, p.alpha].every(finite));
        assert.ok(p.alpha >= 0 && p.alpha <= 1);
      }
      const prior = i && frames[i - 1].bursts.find(other =>
        other.x === b.x && other.y === b.y && other.age < b.age);
      if (prior && b.particles.length && prior.particles.length === b.particles.length) {
        const brightness = burst => burst.particles.reduce((n, p) => n + p.alpha, 0);
        if (brightness(b) < brightness(prior) - .001) fades = true;
      }
    }
    const count = f.bursts.reduce((n, b) => n + b.particles.length, 0);
    peak = Math.max(peak, count);
    if (peak && count === 0) clean = true;
    if (i === 0) continue;
    for (const e of frames[i - 1].enemies.filter(e => !ids.has(e.id))) {
      // The hit can be at the edge of a silhouette rather than its centre.
      const impacts = f.bursts.filter(b => b.age < 2 / hz && Math.hypot(b.x - e.x, b.y - e.y) < 80);
      assert.ok(impacts.length, 'enemy ' + e.id + ' disappears at an impact');
      defeated.add(e.id);
    }
  }
  assert.ok(defeated.size >= 2, 'multiple enemies break apart');
  assert.ok(peak >= 3 && peak < 4096, 'bursts have a bounded particle budget');
  assert.ok(fades && clean, 'sparks fade and expire');
});
