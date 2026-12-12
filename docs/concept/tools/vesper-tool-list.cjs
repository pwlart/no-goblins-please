// The one list of what is a development tool on the Vesper page: its scripts (in the order the loader runs them) and the globals
// they publish. The boundary test checks the game files against it, the pack script checks the game-only page against it.
const toolScripts = ['reach.js', 'level-file.js', 'minimap.js', 'builder.js', 'enhance.js', 'builder-ui.js', 'frame-meter.js',
  'frame-hud.js', 'imguiwasm.js', 'panel.js', 'dev-studies.js', 'dev-kit.js'];
// The globals a tool publishes, and the one debugging handle the builder leaves on `globalThis`.
const toolGlobals = ['VesperBuilder', 'VesperBuilderUI', 'VesperReach', 'VesperLevelFile', 'VesperMinimap', 'VesperEnhance',
  'VesperFrameHUD', 'VesperFrameMeter', 'mountVesperPanel', 'createVesperImGui', '__builder'];
module.exports = { toolScripts, toolGlobals };
