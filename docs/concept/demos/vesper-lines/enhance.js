// The level enhancer: "Enhance level" in the builder. One pure, deterministic function that dresses a level by fixed rules and
// gives back the new level, one undo record and how many of each thing it added:
//   VesperEnhance.enhance(level) -> {level, undo, added: {lantern, badge, candle, bellbat, thurible, moth}}
// It only adds; it never moves or removes anything, and no random number is used, so the same level always gives the same result.
// Load it after builder.js. Every candidate goes in with VesperBuilder.placeEntity and stays only if the level check says nothing
// new about the level afterwards (the one new line it accepts is the info a badge on a spear-only stone is meant to bring).
// A second press adds nothing: each rule skips what already stands nearby, and returns `undo: null` when nothing was added.
//
// The rules, in this order (the stone is always one the courier can get to on foot, except a badge, which may need a spear step):
//   1  lanterns: one before each monster group, then one on the first stone at least 200 px wide after every 900 px of path without one
//   2  badges: on every stone that needs a spear step, and on the highest stone of every 1200 px of the world; at most six badges in all
//   3  candle guards on flat stretches of at least 320 px with no monster within 400 px; its patrol is bounded to the stretch
//   4  a Bellbat under each path ceiling that hangs 120 to 240 px over a stone, at most one per ceiling
//   5  a Thurible 180 px above a flat stretch of at least 260 px with no ceiling over it; a Moth above each wide gap
// A monster is never within 300 px after the start or a lantern, so a respawn is never an ambush, and always has a light 300 to 900 px
// behind it. A lantern is never put within 300 px of an old monster (a scarab: its leash plus its sight; a Bell Warden: its wake range beyond its
// leash). The Gargoyle is not part of the rules.
(() => {
  'use strict';
  const kinds = ['lantern', 'badge', 'candle', 'bellbat', 'thurible', 'moth'];
  const tune = Object.freeze({
    spacing: 900, wide: 200, edge: 60, ambush: 300, crowd: 400, group: 400, window: 1200, effort: 40, badges: 6, badgeWidth: 40, badgeNear: 300,
    guard: 320, censer: 260, censerHeight: 180, ceilingMin: 120, ceilingMax: 240, ceilingLook: 420, mothGap: 80, mothHeight: 110, headroom: 80, grid: 10,
  });
  const B = () => globalThis.VesperBuilder, P = () => globalThis.VesperPlay, M = () => globalThis.VesperMonsters;
  const snapUp = n => Math.ceil(n / tune.grid) * tune.grid, snapDown = n => Math.floor(n / tune.grid) * tune.grid;
  const entitiesOf = level => [...level.entities, ...(level.niche?.badge ? [level.niche.badge] : [])];
  const isMonster = e => typeof M()[e.type]?.create === 'function';
  const standsOn = (e, f) => e.y === f.y && e.x >= f.x1 && e.x <= f.x2;
  const rank = {info: 0, warn: 1};
  const checked = level => new Map(B().checkLevel(level).map(w => [w.id, w.severity]));

  function enhance(level) {
    const added = Object.fromEntries(kinds.map(k => [k, 0]));
    const nothing = () => ({level, undo: null, added});
    const reach = B().reachOf(level);
    if (!reach) return nothing();
    const {compiled, start: stone} = reach, {x: startX} = level.start;
    const stones = compiled.surfaces.filter(f => reach.foot.has(f)).sort((a, b) => a.x1 - b.x1 || b.y - a.y);
    const bells = entitiesOf(level).filter(e => e.type === 'bell').map(e => e.x);
    const endX = bells.length ? Math.min(...bells) : Math.max(...compiled.surfaces.map(f => f.x2));
    const perch = level.roost && level.shelves.find(f => f.id === level.roost.perch);
    let cur = level, known = checked(level);

    // ---- what stands where ----
    const lanternXs = () => cur.entities.filter(e => e.type === 'lantern').map(e => e.x);
    const lights = () => [startX, ...lanternXs()].sort((a, b) => a - b);
    // What a monster covers: its place, and for a candle with a patrol range (`min`, `max`) the whole range. A candle without a range patrols its whole stone and a
    // Moth flutters up to 520 px from home; those are measured by their place only (a known limit).
    // A third entry is how close a lantern may come: 300 px, or for a scarab its leash plus its sight and a grid cell (it patrols, then sees you from there),
    // or for a monster with a wake range (`wakeX`) at least that range. A monster that wakes and then walks within a leash (the Bell Warden) covers home +- leash.
    const keepOff = e => {
      const t = M()[e.type]?.tuning;
      if (t && Number.isFinite(t.leash) && Number.isFinite(t.sightAhead)) return Math.max(tune.ambush, t.leash + t.sightAhead + tune.grid);
      return t && Number.isFinite(t.wakeX) ? Math.max(tune.ambush, t.wakeX) : tune.ambush;
    };
    const roams = e => { const t = M()[e.type]?.tuning; return t && Number.isFinite(t.wakeX) && Number.isFinite(t.leash) ? [e.x - t.leash, e.x + t.leash] : null; };
    const monsterSpans = () => [...entitiesOf(cur).filter(isMonster).map(e => [...(Number.isFinite(e.min) && Number.isFinite(e.max) ? [Math.min(e.min, e.x), Math.max(e.max, e.x)] : roams(e) ?? [e.x, e.x]), keepOff(e)]),
      ...(perch ? [[(perch.x1 + perch.x2) / 2, (perch.x1 + perch.x2) / 2, tune.ambush]] : [])];
    const badgesOf = () => entitiesOf(cur).filter(e => e.type === 'badge');
    // Room for a thing that stands on stone: no solid within its height over the spot.
    const clear = (x, y) => !compiled.solids.some(s => s.y < y && s.bottom > y - tune.headroom && s.x1 < x + 16 && s.x2 > x - 16);
    // Where a monster may be: after the start, before the bell, never within 300 px after a light, and the nearest light behind it at most 900 px away.
    const seat = x => {
      if (x < startX || x > endX) return false;
      const ls = lights();
      return !ls.some(l => x >= l && x <= l + tune.ambush) && x - Math.max(...ls.filter(l => l <= x)) <= tune.spacing;
    };
    const room = (a, b = a) => monsterSpans().every(([p, q]) => q <= a - tune.crowd || p >= b + tune.crowd);

    // Put one thing in through placeEntity and keep it only if it settles where it was asked and the level check has nothing new to say.
    function put(type, point, {patch, spear = false} = {}) {
      const result = B().placeEntity(cur, type, point);
      if (!result.undo) return false;
      const next = patch ? structuredClone(result.level) : result.level;
      const e = next.entities.find(q => q.id === result.id);
      if (!e || e.x !== point.x || e.y !== point.y) return false;
      if (patch) Object.assign(e, patch);
      const now = checked(next);
      for (const [id, severity] of now) if ((!known.has(id) || rank[severity] > rank[known.get(id)]) && !(spear && severity === 'info' && id.startsWith('spear:'))) return false;
      cur = next; known = now; added[type]++;
      return true;
    }

    // ---- 1: lanterns ----
    const wide = stones.filter(f => f.x2 - f.x1 >= tune.wide);
    const spotOk = (x, f) => !monsterSpans().some(([p, q, k]) => x > p - k && x < q + k) && clear(x, f.y);
    // Try the spots of a stone from `from` towards `to` in steps of one grid cell; the first free spot gets the lantern, whatever the verdict.
    // `covered(x)` may name a lantern that already serves this spot (a number): it counts as the answer, so a second press finds the first one's lantern.
    function lanternOn(f, from, to, step, covered = () => null) {
      for (let x = from; step > 0 ? x <= to : x >= to; x += step * tune.grid) {
        if (spotOk(x, f)) return covered(x) ?? (put('lantern', {x, y: f.y}) ? x : false);
      }
      return false;
    }
    // One before each monster group: a group is monsters less than 400 px apart. When no light stands within 900 px before it, the lantern goes
    // as close as possible to 300 px before its first monster.
    const groups = [];
    for (const [p, q] of monsterSpans().sort((a, b) => a[0] - b[0])) if (!groups.length || p - groups.at(-1).last > tune.group) groups.push({first: p, last: q}); else groups.at(-1).last = Math.max(groups.at(-1).last, q);
    for (const {first} of groups) {
      if (lights().some(l => l >= first - tune.spacing && l <= first)) continue;
      for (const f of [...wide].sort((a, b) => b.x2 - a.x2)) {
        const high = snapDown(Math.min(f.x2 - tune.edge, first - tune.ambush)), low = snapUp(Math.max(f.x1 + tune.edge, first - tune.spacing, startX + tune.grid));
        if (high >= low && lanternOn(f, high, low, -1) !== false) break;
      }
    }
    // And one on the first wide stone after every 900 px without one, as far as the bell.
    for (let cursor = startX; endX - cursor > tune.spacing;) {
      const after = cursor + tune.spacing, covered = lanternXs().filter(l => l > cursor && l <= after);
      if (covered.length) { cursor = Math.max(...covered); continue; }
      let moved = false;
      for (const f of wide) {
        const low = snapUp(Math.max(f.x1 + tune.edge, after)), high = Math.min(f.x2 - tune.edge, endX - tune.wide);
        if (low > high) continue;
        const at = lanternOn(f, low, high, 1, x => { const near = lanternXs().filter(l => l > cursor && l <= x + 150); return near.length ? Math.max(...near) : null; });
        if (at !== false) { cursor = at; moved = true; break; }
      }
      if (!moved) break;
    }

    // ---- 2: badges ----
    const spots = (f, margin) => {
      const mid = snapDown((f.x1 + f.x2) / 2), out = [mid];
      for (let d = tune.grid; mid - d >= f.x1 + margin || mid + d <= f.x2 - margin; d += tune.grid) out.push(mid - d, mid + d);
      return out.filter(x => x >= f.x1 + margin && x <= f.x2 - margin);
    };
    function badgeOn(f) {
      if (badgesOf().length >= tune.badges || f.x2 - f.x1 < tune.badgeWidth) return;
      if (badgesOf().some(b => standsOn(b, f))) return;
      const x = spots(f, 14).find(q => clear(q, f.y) && !badgesOf().some(b => Math.abs(b.x - q) < tune.badgeNear && Math.abs(b.y - f.y) < 200));
      if (x !== undefined) put('badge', {x, y: f.y}, {spear: true});
    }
    for (const f of reach.surfaces.filter(q => reach.spear.has(q) && !reach.foot.has(q) && compiled.surfaces.includes(q)).sort((a, b) => a.x1 - b.x1 || a.y - b.y)) badgeOn(f);
    const reachable = compiled.surfaces.filter(f => reach.spear.has(f)).sort((a, b) => a.x1 - b.x1 || a.y - b.y);
    const windows = [...new Set(reachable.map(f => Math.floor((f.x1 + f.x2) / 2 / tune.window)))].sort((a, b) => a - b);
    for (const w of windows) {
      const inside = reachable.filter(f => Math.floor((f.x1 + f.x2) / 2 / tune.window) === w);
      const high = Math.min(...inside.map(f => f.y)), low = Math.max(...inside.map(f => f.y));
      const top = inside.find(f => f.y === high);
      if (low - high < tune.effort || top === stone || badgesOf().some(b => Math.floor(b.x / tune.window) === w)) continue;
      badgeOn(top);
    }

    // ---- flat stretches: stone at one height, touching stone joined ----
    const stretches = [];
    for (const f of [...stones].sort((a, b) => a.y - b.y || a.x1 - b.x1)) {
      const last = stretches.at(-1);
      if (last && last.y === f.y && f.x1 <= last.x2) last.x2 = Math.max(last.x2, f.x2); else stretches.push({y: f.y, x1: f.x1, x2: f.x2});
    }
    stretches.sort((a, b) => a.x1 - b.x1 || b.y - a.y);
    // The parts of [low, high] where a monster may stand for good: after the start, short of the bell, between 300 and 900 px after a light.
    function seats(low, high) {
      const ls = lights(), out = [];
      ls.forEach((l, i) => {
        const a = Math.max(snapUp(l + tune.ambush + 1), snapUp(low), startX), b = Math.min(snapDown(Math.min(l + tune.spacing, (ls[i + 1] ?? Infinity) - tune.grid)), snapDown(high), endX);
        if (a <= b) out.push([a, b]);
      });
      return out;
    }
    const without = (spans, [a, b]) => spans.flatMap(([x, y]) => b <= x || a >= y ? [[x, y]] : [[x, a], [b, y]].filter(([p, q]) => q > p));

    // ---- 3: candle guards ----
    for (const s of stretches) {
      for (const [low, high] of seats(s.x1 + 20, s.x2 - 20)) {
        if (high - low < tune.guard || !room(low, high)) continue;
        const x = snapDown((low + high) / 2);
        if (seat(x)) put('candle', {x, y: s.y}, {patch: {min: low, max: high}});
      }
    }

    // ---- 4: bellbats under ceilings ----
    const ceilings = P().onPath(P().partsOf(cur)).filter(p => p.kind === 'block').sort((a, b) => a.x1 - b.x1 || a.y - b.y);
    for (const c of ceilings) {
      const bottom = c.bottom ?? c.y + cur.capDepth;
      if (entitiesOf(cur).some(e => e.type === 'bellbat' && Math.abs(e.y - bottom) < 1 && e.x >= c.x1 && e.x <= c.x2)) continue;
      const under = stones.filter(f => f.y - bottom >= tune.ceilingMin && f.y - bottom <= tune.ceilingMax && Math.min(f.x2, c.x2) - Math.max(f.x1, c.x1) > 2 * tune.edge / 3);
      for (const f of under) {
        const x = spots({x1: Math.max(f.x1, c.x1), x2: Math.min(f.x2, c.x2)}, 20).find(q => seat(q) && room(q));
        if (x !== undefined) { put('bellbat', {x, y: bottom}); break; }
      }
    }

    // ---- 5: thuribles over flat stretches without a ceiling, moths over gaps ----
    for (const s of stretches) {
      const above = compiled.surfaces.filter(f => f.y < s.y && f.y >= s.y - tune.ceilingLook);
      const open = above.reduce((spans, f) => without(spans, [f.x1, f.x2]), seats(s.x1 + 20, s.x2 - 20));
      for (const [low, high] of open) {
        if (high - low < tune.censer || !room(low, high)) continue;
        const x = snapDown((low + high) / 2);
        if (seat(x)) put('thurible', {x, y: s.y - tune.censerHeight});
      }
    }
    const sorted = [...compiled.surfaces].sort((a, b) => a.x1 - b.x1);
    let end = sorted[0]?.x2;
    for (const f of sorted) {
      if (f.x1 > end && f.x1 - end >= tune.mothGap) {
        const left = sorted.filter(g => g.x2 === end), right = sorted.filter(g => g.x1 === f.x1);
        if (left.some(g => reach.foot.has(g))) {
          const y = Math.min(...[...left, ...right].map(g => g.y)) - tune.mothHeight;
          const x = spots({x1: end, x2: f.x1}, 20).find(q => seat(q) && room(q));
          if (x !== undefined) put('moth', {x, y});
        }
      }
      end = Math.max(end, f.x2);
    }

    if (cur === level) return nothing();
    return {level: cur, undo: {op: 'enhance', label: 'Enhance level', before: level}, added};
  }

  globalThis.VesperEnhance = Object.freeze({enhance, tune, kinds});
})();
