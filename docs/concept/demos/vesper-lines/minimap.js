// The builder's minimap: the whole level squeezed onto a small strip, as a list of boxes to draw. Pure; no DOM.
// `model(level, state, {width, height, camera, cameraY, viewWidth, viewHeight})` -> {scale, scaleY, top, levelWidth, levelHeight, width,
// height, items}, where an item is {kind: 'path'|'monster'|'marker'|'bell'|'courier'|'view', x, y, w, h} in strip pixels.
// `toWorldX(model, px)` and `toWorld(model, px, py)` are the way back.
// A level one stage high (no `top`) is stretched over the strip in height: the stage's heights, 0 to 630, fill it. A taller level (`top`
// below 0, the y of its upper edge) is drawn at one scale in both directions, the smaller of width / levelWidth and height / levelHeight
// (that is, set by the larger of the two ratios), with its top at the top of the strip. `cameraY` is the y of the top of the view.
// `state` is the running state: only `player` and the living `monsters` are read. Dead monsters (hp 0) are left out.
(() => {
  'use strict';
  const clamp = (n, lo, hi) => Math.min(Math.max(n, lo), hi);
  const finite = (n, fallback = 0) => Number.isFinite(n) ? n : fallback;
  const pathParts = level => [...(level.platforms ?? []), ...(level.shelves ?? []), ...(level.watch?.gallery ? [level.watch.gallery] : []),
    ...(level.belfry?.gallery ?? []), ...(level.niche ? [level.niche] : [])].filter(part => (part.layer ?? 'path') === 'path');
  const stageBottom = 630, minTop = -2240;
  const topOf = level => Number.isFinite(level?.top) && level.top < 0 ? Math.max(level.top, minTop) : 0;
  function model(level, state, {width, height, camera = 0, cameraY = 0, viewWidth = 1280, viewHeight = 560}) {
    width = Math.max(1, finite(width, 1)); height = Math.max(1, finite(height, 1));
    const levelWidth = Math.max(1, finite(level.width, 1)), top = topOf(level), levelHeight = stageBottom - top;
    const tall = top < 0, scale = tall ? Math.min(width / levelWidth, height / levelHeight) : width / levelWidth;
    const scaleY = tall ? scale : height / stageBottom, items = [];
    const put = (kind, x, y, w, h) => {
      const x1 = clamp(x, 0, width), x2 = clamp(x + w, 0, width), y1 = clamp(y, 0, height), y2 = clamp(y + h, 0, height);
      items.push({kind, x: x1, y: y1, w: x2 - x1, h: y2 - y1});
    };
    // Heights use the stage's own height range (it ends at 630, where the courier is lost), stretched over the strip.
    const vy = tall ? y => (clamp(finite(y), top, stageBottom) - top) * scale : y => clamp(y / 630, 0, 1) * height;
    for (const part of pathParts(level)) put('path', part.x1 * scale, vy(part.y), (part.x2 - part.x1) * scale, 3);
    for (const e of level.entities ?? []) {
      if (e.type === 'lantern' || e.type === 'badge') put('marker', e.x * scale - 1.5, vy(e.y) - 6, 3, 6);
      else if (e.type === 'bell') put('bell', e.x * scale - 2, vy(e.y) - 8, 4, 8);
    }
    for (const m of state?.monsters ?? []) if (m.hp > 0) put('monster', m.x * scale - 2, vy(m.y) - 4, 4, 4);
    if (state?.player) put('courier', state.player.x * scale - 2, vy(state.player.y) - 7, 4, 7);
    const w = Math.min(width, viewWidth * scale);
    // The view box: where the stage is on the strip. A level one stage high is always seen whole in height.
    const h = tall ? Math.min(height, viewHeight * scale) : height;
    put('view', clamp(finite(camera) * scale, 0, width - w), tall ? clamp((clamp(finite(cameraY), top, 0) - top) * scale, 0, height - h) : 0, w, h);
    return {scale, scaleY, top, levelWidth, levelHeight, width, height, items};
  }
  // A pixel on the strip to a world x, kept inside the level.
  const toWorldX = (m, px) => m.scale > 0 && Number.isFinite(px) ? clamp(px / m.scale, 0, m.levelWidth) : 0;
  // A pixel on the strip to a world point, kept inside the level: x from 0 to its width, y from its top to the bottom of the stage.
  const toWorld = (m, px, py) => ({x: toWorldX(m, px), y: m.scaleY > 0 && Number.isFinite(py) ? clamp(m.top + py / m.scaleY, m.top, stageBottom) : (m.top ?? 0)});
  globalThis.VesperMinimap = Object.freeze({model, toWorldX, toWorld});
})();
