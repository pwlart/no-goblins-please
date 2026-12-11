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
// Typed features keep the unique set pieces of the crossing. They refer to parts by id.
//
// Entities are things that stand on the stone, each {id, type, x, y, ...props} with y at the feet:
//   candle   a monster card (see monsters.js); face, and min/max for its patrol (default: the stone it stands on)
//   lantern  a checkpoint. Reaching one makes it the respawn point; they count in order of x.
//            span (optional) is a part id: the courier must stand on that part. look 'bell' draws the tall bell frame.
//   badge    a keepsake the courier collects on foot at its y. look 'pilgrim' (default) or 'ringer'.
//   bell     the finish. The first one rung ends the run.
//   ring     reserved for the bronze target ring of the upward throw; nothing simulates it yet.
(() => {
  'use strict';
  const ground = (id, x1, x2, y) => ({id, kind:'ground', layer:'path', x1, x2, y});
  const shelf = (id, x1, x2, y) => ({id, kind:'shelf', layer:'path', x1, x2, y});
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
  globalThis.VesperLevels = deepFreeze({crossing, practiceYard:null});
})();
