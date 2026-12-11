// The builder's minimap: the whole level squeezed onto a small strip, as a list of boxes to draw. Pure; no DOM.
// `model(level, state, {width, height, camera, viewWidth})` -> {scale, levelWidth, width, height, items}, where an item is
// {kind: 'path'|'monster'|'marker'|'bell'|'courier'|'view', x, y, w, h} in strip pixels. `toWorldX(model, px)` is the way back.
// `state` is the running state: only `player` and the living `monsters` are read. Dead monsters (hp 0) are left out.
(() => {
  'use strict';
  const clamp = (n, lo, hi) => Math.min(Math.max(n, lo), hi);
  const finite = (n, fallback = 0) => Number.isFinite(n) ? n : fallback;
  const pathParts = level => [...(level.platforms ?? []), ...(level.shelves ?? []), ...(level.watch?.gallery ? [level.watch.gallery] : []),
    ...(level.belfry?.gallery ?? []), ...(level.niche ? [level.niche] : [])].filter(part => (part.layer ?? 'path') === 'path');
  function model(level, state, {width, height, camera = 0, viewWidth = 1280}) {
    width = Math.max(1, finite(width, 1)); height = Math.max(1, finite(height, 1));
    const levelWidth = Math.max(1, finite(level.width, 1)), scale = width / levelWidth, items = [];
    const put = (kind, x, y, w, h) => {
      const x1 = clamp(x, 0, width), x2 = clamp(x + w, 0, width), y1 = clamp(y, 0, height), y2 = clamp(y + h, 0, height);
      items.push({kind, x: x1, y: y1, w: x2 - x1, h: y2 - y1});
    };
    // Heights use the stage's own height range (it ends at 630, where the courier is lost), stretched over the strip.
    const vy = y => clamp(y / 630, 0, 1) * height;
    for (const part of pathParts(level)) put('path', part.x1 * scale, vy(part.y), (part.x2 - part.x1) * scale, 3);
    for (const e of level.entities ?? []) {
      if (e.type === 'lantern' || e.type === 'badge') put('marker', e.x * scale - 1.5, vy(e.y) - 6, 3, 6);
      else if (e.type === 'bell') put('bell', e.x * scale - 2, vy(e.y) - 8, 4, 8);
    }
    for (const m of state?.monsters ?? []) if (m.hp > 0) put('monster', m.x * scale - 2, vy(m.y) - 4, 4, 4);
    if (state?.player) put('courier', state.player.x * scale - 2, vy(state.player.y) - 7, 4, 7);
    const w = Math.min(width, viewWidth * scale);
    put('view', clamp(finite(camera) * scale, 0, width - w), 0, w, height);
    return {scale, levelWidth, width, height, items};
  }
  // A pixel on the strip to a world x, kept inside the level.
  const toWorldX = (m, px) => m.scale > 0 && Number.isFinite(px) ? clamp(px / m.scale, 0, m.levelWidth) : 0;
  globalThis.VesperMinimap = Object.freeze({model, toWorldX});
})();
