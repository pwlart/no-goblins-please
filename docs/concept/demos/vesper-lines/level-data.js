// Levels for the fixed 60 Hz simulation in play.js, as plain JSON-compatible data.
// All coordinates are world pixels with y increasing downwards. Nothing here is code:
// play.js compiles a level into its collision lists, and the art reads the same object.
//
// Parts are the stone the courier stands on, each with a stable id:
//   ground  a platform; stone fills down to the floor of the stage
//   shelf   a thin one-way board; the courier lands on it and may drop through it
//   block   solid on every side from y down to bottom
// Every part has a layer. Only 'path' parts are stone for the simulation (collision and the surfaces monsters
// stand on). 'back' parts are darker scenery behind the path and 'front' parts are partly transparent scenery
// over the courier; both are drawn, and neither blocks anyone. `platforms` may hold ground and block parts,
// `shelves` shelf parts, of any layer.
// Typed features keep the unique set pieces of the crossing. They refer to parts by id. They are optional: a level of
// plain parts and entities, like the practice yard below, has none of them.
//
// Entities are things that stand on the stone, each {id, type, x, y, ...props} with y at the feet:
//   candle   a monster card (see monsters.js); face, and min/max for its patrol (default: the stone it stands on)
//   lantern  a checkpoint. Reaching one makes it the respawn point; they count in order of x.
//            span (optional) is a part id: the courier must stand on that part. look 'bell' draws the tall bell frame.
//   badge    a keepsake the courier collects on foot at its y. look 'pilgrim' (default) or 'ringer'.
//   bell     the finish. The first one rung ends the run.
//   ring     the bronze target ring of the upward throw, hanging in the air at x, y. It is drawn, but nothing simulates it yet.
(() => {
  'use strict';
  const ground = (id, x1, x2, y) => ({id, kind:'ground', layer:'path', x1, x2, y});
  const shelf = (id, x1, x2, y) => ({id, kind:'shelf', layer:'path', x1, x2, y});
  const block = (id, x1, x2, y, bottom, layer = 'path') => ({id, kind:'block', layer, x1, x2, y, bottom});
  const deepFreeze = value => {
    if (value && typeof value === 'object' && !Object.isFrozen(value)) {
      Object.freeze(value);
      for (const key of Object.keys(value)) deepFreeze(value[key]);
    }
    return value;
  };
  const crossing = {
    id:'crossing', width:4860, capDepth:26, bodyHeight:69, crouchHeight:39, bodyHalfWidth:10, rearFloorY:304,
    // The courier falling below this line is lost and respawns.
    fallY:630,
    start:{x:132, y:409},
    platforms:[
      ground('west-bank', 0, 520, 409), ground('raised-span', 614, 1040, 379), ground('watch-span', 1140, 1700, 409),
      ground('toad-span', 1793, 2690, 389), ground('lower-span', 2690, 3060, 389), ground('far-span', 3450, 3835, 389),
      ground('gallery-bank', 3935, 4220, 366), ground('last-bank', 4340, 4860, 389),
    ],
    // Loose shelves. The watch gallery and the belfry gallery belong to their features below.
    shelves:[shelf('first-shelf', 235, 399, 341), shelf('casting-step', 803, 838, 344), shelf('perch', 2168, 2232, 284)],
    entities:[
      // The candle starts on the watch span and patrols between min and max.
      {id:'candle-watch', type:'candle', x:1570, y:409, face:-1, min:1490, max:1655},
      // The first lantern is reached by standing on its span at or beyond x. The second needs no span.
      {id:'lantern-raised', type:'lantern', x:795, y:379, span:'raised-span'},
      {id:'lantern-belfry', type:'lantern', x:2640, y:389, look:'bell'},
      // The ringer's token waits on the top gallery of the belfry.
      {id:'ringer-token', type:'badge', x:3980, y:208, look:'ringer'},
      // The finish bell stands on the last bank.
      {id:'finish-bell', type:'bell', x:4790, y:389},
    ],
    // A cantilevered block with a pilgrim's badge. It is solid like a platform.
    niche:{id:'niche', kind:'block', layer:'path', x1:867, x2:943, y:224, bottom:302,
      badge:{id:'niche-badge', type:'badge', x:905, y:224}},
    // The candle watch practice: a gallery above the candle's lane with a chime over its west end.
    watch:{
      gallery:shelf('watch-gallery', 1320, 1688, 322), start:{x:1326, y:322}, exit:{x:1665, y:322},
      chime:{x:1326, y:176, halfWidth:14, halfHeight:13},
    },
    // The gargoyle sleeps on `perch` and wakes when the courier passes triggerX on `span`.
    roost:{
      perch:'perch', span:'toad-span', triggerX:1840, practiceX:1814,
      wakeTicks:24, windupTicks:54, diveTicks:54, recoverTicks:24, riseTicks:32,
    },
    // The drawbridge unfolds from `bridge.x1` once the chime is struck. Its deck is never a part.
    // `lantern` names the checkpoint where the belfry practice starts and the toad practice ends.
    belfry:{
      lantern:'lantern-belfry', chime:{x:3130, y:343, halfWidth:15, halfHeight:19},
      bridge:{x1:3060, x2:3450, y:389}, openTicks:48,
      gallery:[shelf('bell-gallery-1', 3550, 3650, 314), shelf('bell-gallery-2', 3730, 3840, 245),
        shelf('bell-gallery-3', 3920, 4050, 208)],
    },
  };
  // The practice yard is built from plain parts and entities only: none of the crossing's set pieces (the typed features
  // `roost`, `belfry`, `watch` and `niche`). Everything in it can be moved, resized and deleted in the builder.
  // From west to east it teaches, one lesson to a stretch:
  //   the gate        a shelf to jump up on and drop down through, then a gap to clear with a run and a held jump
  //   the court       the first lantern; a low block that only a crouched courier passes, with a candle behind it that
  //                   a low throw reaches under the block; a back-layer arcade and a front-layer column for the look
  //   the rise        a step up that wants a held jump
  //   the watch       a bronze ring marker above the end of the rise (placement only: nothing reacts to it yet), then a gallery over two candles with
  //                   opposite patrols. Walk the gallery slowly (Sneak) and they never notice
  //   the spear yard  a wall too high to jump: throw the spear from the step, climb it to the pilgrim's badge
  //   the last bank   the finish bell
  const practiceYard = {
    id:'practice-yard', width:3560, capDepth:26, bodyHeight:69, crouchHeight:39, bodyHalfWidth:10, rearFloorY:304,
    fallY:630,
    start:{x:132, y:409},
    platforms:[
      ground('gate', 0, 520, 409), ground('court', 760, 1300, 409),
      block('rise', 1300, 1620, 319, 562), ground('watch-lane', 1620, 2480, 409),
      block('low-block', 1110, 1170, 316, 364),
      ground('spear-yard', 2500, 3030, 379), block('wall', 2753, 2829, 224, 302), ground('last-bank', 3100, 3480, 389),
      // Scenery. The arcade stands behind the path, the column in front of the courier.
      block('arcade-1', 790, 826, 232, 409, 'back'), block('arcade-2', 930, 966, 232, 409, 'back'),
      block('arcade-3', 1070, 1106, 232, 409, 'back'), block('arcade-4', 1210, 1246, 232, 409, 'back'),
      block('arcade-beam', 790, 1246, 206, 232, 'back'),
      block('column', 1000, 1044, 150, 409, 'front'),
    ],
    shelves:[shelf('gate-shelf', 220, 380, 329), shelf('watch-gallery', 1620, 2420, 322), shelf('casting-step', 2650, 2726, 344)],
    entities:[
      // A guard behind the low block: the block is a wall for it, so it stays in its pocket of the court.
      {id:'guard-candle', type:'candle', x:1240, y:409, face:-1, min:1190, max:1280},
      {id:'yard-lantern', type:'lantern', x:840, y:409},
      // The ring is a target marker for the upward throw, which nothing reacts to yet. It hangs over the east end of the rise, where the gallery begins.
      {id:'yard-ring', type:'ring', x:1590, y:176},
      // The candle watch formation: two candles of one group, facing away from each other, on one stretch.
      {id:'candle-1', type:'candle', x:1990, y:409, face:-1, min:1900, max:2250, group:'candle-watch-1'},
      {id:'candle-2', type:'candle', x:2110, y:409, face:1, min:1900, max:2250, group:'candle-watch-1'},
      {id:'yard-badge', type:'badge', x:2791, y:224},
      {id:'yard-bell', type:'bell', x:3410, y:389},
    ],
  };
  globalThis.VesperLevels = deepFreeze({crossing, practiceYard});
})();
