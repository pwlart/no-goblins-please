// Fixed design coordinates, seconds and colour are the only inputs needed to redraw a frame.
(() => {
  'use strict';
  const duration = 24, defaults = Object.freeze({starDensity:.65, orbit:.55, decalLimit:24, critterDensity:.5});
  function bounded(value, max, fallback) {
    return Number.isFinite(value) ? Math.min(max, Math.max(0, value)) : fallback;
  }
  const normaliseDecalLimit = n => Math.round(bounded(n, 96, defaults.decalLimit));
  function normaliseSettings(input) {
    if (!input || input === defaults) return defaults;
    return {
      starDensity:bounded(input.starDensity, 1, defaults.starDensity),
      orbit:bounded(input.orbit, 1, defaults.orbit),
      decalLimit:normaliseDecalLimit(input.decalLimit),
      critterDensity:bounded(input.critterDensity, 1, defaults.critterDensity)
    };
  }
  // `tint` colours the layers of the playable level: path blue, back grey, front violet.
  // `cameraY` is the height of the top of the view in the level: the page passes its eased value, a bare view takes the courier's target.
  function viewAt(seconds, {depth = true, glow = true, mode = 'greeting', settings, playState, tint = false, cameraY} = {}) {
    const t = seconds - Math.floor(seconds / duration) * duration, phase = t / duration;
    const travel = mode === 'play' ? VesperPlay.cameraX(playState) : 150 * (1 - Math.cos(phase * 2 * Math.PI));
    // Each layer takes the same share of the vertical camera as of the horizontal one. The sky pass takes none. Only a playable level has any.
    const lift = mode === 'play' ? cameraY ?? VesperPlay.cameraY(playState) : 0;
    return {t, phase, depth, glow, tint:!!tint, mode, playState, settings:normaliseSettings(settings), offset: factor => travel * (depth ? factor : 1),
      cameraY: lift, offsetY: factor => lift * (depth ? factor : 1)};
  }
  function render(draw, view) {
    if (view.mode === 'play') return globalThis.VesperPlayArt.draw(draw, view);
    globalThis.VesperScenery(draw, view);
    if (view.mode === 'action') return globalThis.VesperAction.draw(draw, view);
    globalThis.VesperCast(draw, view);
    return 0;
  }
  globalThis.VesperScene = {duration, defaults, normaliseSettings, normaliseDecalLimit, viewAt, render};
})();
