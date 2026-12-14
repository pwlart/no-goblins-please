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
//   bellbat, thurible, moth, guardian, mimic, hollow, thief, censer, fiend, scarab, scarablet
//            monster cards too. A bellbat's y is the underside of the block or shelf it hangs from; a thurible's and a moth's are the
//            middle of the body, in the air. Members of a formation share a `group` and carry `triggerDx`, `triggerDy` (from the member to
//            the one spot that wakes them), `delay` and `delayRight` (ticks between that wake and their own).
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
  // The monster yard shows the three monsters of the second stage, one stretch each, on one long floor. A lantern comes before
  // every stretch, so a fall or a catch sends the courier back to the start of the stretch it is trying. From west to east:
  //   the lintel    a bellbat hangs under a block over the way. It drops when the courier comes near and swoops at him: duck
  //                 (hold Down) when it passes and throw straight up at it from the crouch, or stand and throw as it drops
  //   the censer    a thurible hovers over the flat floor on a fixed beat. Walk under it while it is closed; it opens, and a cloud
  //                 of smoke falls, once every 2.5 seconds. Throw up at it from below to break it
  //   the moth      a moth sits in the air over a long stretch. It is slower than the courier: back off while it flutters after
  //                 you and throw at it as it comes
  //   the ceiling   four bellbats in a row under one stretch of stone: the Bat ceiling formation, which wakes the nearest first
  //   the trio      three moths in a loose arc: the Moth trio formation, over a stretch with room to back off
  //   the bell      the finish bell
  // Level data only: plain parts and entities, none of the crossing's set pieces. The two formations are placed as the builder
  // places them, as entities that share a group; their `triggerDx` and `triggerDy` point at the one spot that wakes them.
  const monsterYard = {
    id:'monster-yard', width:5900, capDepth:26, bodyHeight:69, crouchHeight:39, bodyHalfWidth:10, rearFloorY:304,
    fallY:630,
    start:{x:132, y:409},
    platforms:[
      ground('yard-floor', 0, 5900, 409),
      block('bat-lintel', 800, 1100, 250, 276), block('bat-ceiling', 3930, 4270, 250, 276),
      // Scenery: arcades stand behind the path at the lintel and the ceiling, a column in front of the courier at the censer.
      block('lintel-post-1', 810, 840, 276, 409, 'back'), block('lintel-post-2', 1060, 1090, 276, 409, 'back'),
      block('ceiling-post-1', 3940, 3970, 276, 409, 'back'), block('ceiling-post-2', 4230, 4260, 276, 409, 'back'),
      block('censer-arch', 1560, 1840, 132, 156, 'back'), block('censer-column', 1620, 1650, 156, 409, 'back'),
      block('censer-column-2', 1750, 1780, 156, 409, 'back'),
      block('trio-column', 4980, 5030, 120, 409, 'front'),
    ],
    shelves:[],
    entities:[
      {id:'yard-lantern-1', type:'lantern', x:400, y:409},
      {id:'yard-bat', type:'bellbat', x:950, y:276, face:1},
      {id:'yard-lantern-2', type:'lantern', x:1300, y:409},
      {id:'yard-thurible', type:'thurible', x:1700, y:300, face:1},
      {id:'yard-lantern-3', type:'lantern', x:2150, y:409},
      {id:'yard-moth', type:'moth', x:2900, y:340, face:-1},
      {id:'yard-lantern-4', type:'lantern', x:3500, y:409},
      // Bat ceiling: four bats around the spot (4100, 330), as placeFormation writes them.
      {id:'bat-ceiling-bat-1', type:'bellbat', x:3995, y:276, face:1, delayRight:36, group:'bat-ceiling-1', triggerDx:105, triggerDy:54},
      {id:'bat-ceiling-bat-2', type:'bellbat', x:4065, y:276, face:1, delay:12, delayRight:24, group:'bat-ceiling-1', triggerDx:35, triggerDy:54},
      {id:'bat-ceiling-bat-3', type:'bellbat', x:4135, y:276, face:1, delay:24, delayRight:12, group:'bat-ceiling-1', triggerDx:-35, triggerDy:54},
      {id:'bat-ceiling-bat-4', type:'bellbat', x:4205, y:276, face:1, delay:36, delayRight:0, group:'bat-ceiling-1', triggerDx:-105, triggerDy:54},
      {id:'yard-lantern-5', type:'lantern', x:4500, y:409},
      // Moth trio: three moths around the spot (5050, 300).
      {id:'moth-trio-moth-1', type:'moth', x:4986, y:314, face:1, group:'moth-trio-1', triggerDx:64, triggerDy:-14},
      {id:'moth-trio-moth-2', type:'moth', x:5050, y:273, face:1, delay:27, group:'moth-trio-1', triggerDx:0, triggerDy:27},
      {id:'moth-trio-moth-3', type:'moth', x:5113, y:327, face:1, delay:45, group:'moth-trio-1', triggerDx:-63, triggerDy:-27},
      {id:'yard-bell', type:'bell', x:5700, y:409},
    ],
  };
  // The Crypt walk shows the six monsters of the third stage, one stretch each, on one long floor, in the order of their difficulty,
  // with a lantern before every stretch, so a fall or a catch sends the courier back to the start of the stretch it is trying.
  // From west to east:
  //   the guardian   a stone sentry paces a short beat in the way. It cannot be slipped past on the floor: six knives from a distance put it out
  //   the mimic      a chest on the floor wakes when he comes near and hops after him. Duck and throw: a standing throw flies over its lid
  //   the hollow     a grave rises into a shambling hollow when he comes near. One hit lays it down
  //   the thief      a harmless runner with a pilgrim's badge. It flees from him, so the stone stub behind it is what corners it
  //   the censer     an ember censer lobs two embers per opening at the place he stood. Keep walking, and hit it while it is open
  //   the fiend      a spire fiend perches in the air over the last stretch, hovers over his head and dives at his mark. Hit it while it is dazed
  //   the bell       the finish bell
  // Level data only: plain parts and entities, none of the crossing's set pieces.
  const cryptWalk = {
    id:'crypt-walk', width:6200, capDepth:26, bodyHeight:69, crouchHeight:39, bodyHalfWidth:10, rearFloorY:304,
    fallY:630,
    start:{x:132, y:409},
    platforms:[
      ground('crypt-floor', 0, 6200, 409),
      // The stub the thief is cornered against: a courier climbs it with a jump.
      block('thief-stub', 3660, 3780, 329, 409),
      // Scenery: arches behind the path at the guardian and the censer, a column in front of the courier at the grave. Back parts scroll
      // at 0.72 of the camera (which sits 380 px left of the courier), so the censer arch is placed west of the urn, at x 3290 to 3610,
      // to frame it as the courier walks up to it (the urn stands at 4550).
      block('guardian-arch', 640, 960, 190, 214, 'back'), block('guardian-post-1', 660, 690, 214, 409, 'back'), block('guardian-post-2', 910, 940, 214, 409, 'back'),
      block('censer-arch', 3290, 3610, 190, 214, 'back'), block('censer-post-1', 3310, 3340, 214, 409, 'back'), block('censer-post-2', 3560, 3590, 214, 409, 'back'),
      block('grave-column', 2760, 2800, 150, 409, 'front'),
    ],
    shelves:[],
    entities:[
      {id:'crypt-lantern-1', type:'lantern', x:300, y:409},
      {id:'crypt-guardian', type:'guardian', x:800, y:409, face:-1},
      {id:'crypt-lantern-2', type:'lantern', x:1250, y:409},
      {id:'crypt-mimic', type:'mimic', x:1700, y:409, face:-1},
      {id:'crypt-lantern-3', type:'lantern', x:2200, y:409},
      {id:'crypt-hollow', type:'hollow', x:2650, y:409, face:-1},
      {id:'crypt-lantern-4', type:'lantern', x:3150, y:409},
      {id:'crypt-thief', type:'thief', x:3600, y:409, face:1},
      {id:'crypt-lantern-5', type:'lantern', x:4100, y:409},
      {id:'crypt-censer', type:'censer', x:4550, y:409, face:-1},
      {id:'crypt-lantern-6', type:'lantern', x:5000, y:409},
      {id:'crypt-fiend', type:'fiend', x:5450, y:230, face:-1},
      {id:'crypt-bell', type:'bell', x:6000, y:409},
    ],
  };
  // Beetle road shows the two beetles of the film and their escort, one stretch each, on a flat road with a lantern before every stretch,
  // so a catch sends the courier back to the start of the stretch he is trying (a respawn rebuilds every monster at its place).
  // From west to east:
  //   the scarab     one scarab alone on a long flat stretch: it curls (the tell), then rolls. One full jump over it, and it ends on its back
  //   the scarablet  a small scarab in a pocket between two low walls: jump in, and let it roll under you into the wall it faces. One throw breaks it
  //   the gap        a gap of 100 px, and a scarab on the far bank that sees him across it: it rolls to the edge and stops there, on its back
  //   the escort     a scarab in front, a moth above and a small scarab behind, as placeFormation writes it for a click at (3880, 409)
  //   the bell       the finish bell
  // Every lantern stands out of the sight of the stretch before it. Level data only: plain parts and entities, none of the crossing's set pieces.
  const beetleRoad = {
    id:'beetle-road', width:4170, capDepth:26, bodyHeight:69, crouchHeight:39, bodyHalfWidth:10, rearFloorY:304,
    fallY:630,
    start:{x:132, y:409},
    platforms:[
      ground('road-1', 0, 2650, 409), ground('road-2', 2750, 4170, 409),
      // The two low walls of the pocket: a standing jump climbs them.
      block('pocket-west', 1500, 1540, 369, 409), block('pocket-east', 2040, 2080, 369, 409),
    ],
    shelves:[],
    entities:[
      {id:'beetle-lantern-1', type:'lantern', x:200, y:409},
      {id:'beetle-scarab', type:'scarab', x:700, y:409, face:-1},
      {id:'beetle-lantern-2', type:'lantern', x:1200, y:409},
      {id:'beetle-scarablet', type:'scarablet', x:1890, y:409, face:-1},
      {id:'beetle-lantern-3', type:'lantern', x:2220, y:409},
      {id:'beetle-gap-scarab', type:'scarab', x:2900, y:409, face:-1},
      {id:'beetle-lantern-4', type:'lantern', x:3370, y:409},
      // The escort: three members around the spot (3880, 409), as placeFormation writes them.
      {id:'escort-scarab-1', type:'scarab', x:3820, y:409, face:-1, group:'escort-1', triggerDx:60, triggerDy:0},
      {id:'escort-moth-1', type:'moth', x:3880, y:319, face:-1, group:'escort-1', triggerDx:0, triggerDy:90},
      {id:'escort-scarablet-1', type:'scarablet', x:3935, y:409, face:-1, group:'escort-1', triggerDx:-55, triggerDy:0},
      {id:'beetle-bell', type:'bell', x:4070, y:409},
    ],
  };
  // The Bell tower is a climb three stages high (`top` -1120), built from plain parts and entities like the yards. Ledges above the base
  // stage (y < 0) are drawn as ledges. Each hop is one jump: a rise of 70 to 75 px over a gap of 10 to 90 px. From bottom to top:
  //   the floor     a lantern, then a thurible that hovers over the flat floor on its beat: walk under it while it is closed
  //   stage one     a shelf, a ledge and a block step up and back; a second lantern on the ledge at its top
  //   stage two     a long gallery under a stone ceiling with the Bat ceiling (four bellbats) hanging from it: crouch and throw straight up;
  //                 then a ledge, a shelf and the top of the ceiling lead to a third lantern
  //   stage three   a terrace over which a gargoyle sleeps on the block above the next step: it wakes when the courier stands on the stone below,
  //                 marks his spot and dives once, so he goes on up; a fourth lantern, five more steps and the loft
  //   the arena     the loft is 1370 px long and runs to the east edge of the level, so there is no drop behind the bell: a sixth lantern at x 1735 (outside the Bat ceiling's
  //                 reach, 1730, and the Bell Warden's wake range), the Warden asleep at x 2410 (its west leash ends at 1960, east of the bats' reach) and the finish bell
  //                 behind it at x 2660; the bell does not count until the Warden has fallen
  const bellTower = {
    id:'bell-tower', width:2800, capDepth:26, bodyHeight:69, crouchHeight:39, bodyHalfWidth:10, rearFloorY:304,
    fallY:630, top:-1120,
    start:{x:132, y:409},
    platforms:[
      ground('tower-floor', 0, 700, 409),
      ground('stair-2', 930, 1070, 264), block('stair-3', 760, 850, 189, 215), ground('landing-1', 590, 710, 114),
      ground('gallery', 790, 1700, 39), block('ceiling', 1240, 1580, -120, -94),
      ground('stair-4', 1750, 1900, -36), ground('stair-6', 1020, 1180, -195),
      ground('terrace', 1220, 1820, -270), ground('stair-7', 1880, 2000, -345),
      block('stair-9', 1580, 1700, -495, -469), ground('stair-10', 1400, 1520, -570), ground('loft', 1430, 2800, -720),
      // Scenery: two tall walls behind the path.
      block('wall-west', 440, 480, -760, 409, 'back'), block('wall-east', 2760, 2800, -760, 409, 'back'),
    ],
    shelves:[shelf('stair-1', 740, 880, 339), shelf('stair-5', 1620, 1730, -111), shelf('stair-8', 1720, 1840, -420), shelf('stair-11', 1230, 1350, -645)],
    entities:[
      {id:'tower-lantern-1', type:'lantern', x:300, y:409},
      {id:'tower-thurible', type:'thurible', x:480, y:300, face:1},
      {id:'tower-lantern-2', type:'lantern', x:620, y:114, span:'landing-1'},
      // Bat ceiling: four bats around the spot (1410, -40), as placeFormation writes them.
      {id:'bat-ceiling-bat-1', type:'bellbat', x:1305, y:-94, face:1, delayRight:36, group:'bat-ceiling-1', triggerDx:105, triggerDy:54},
      {id:'bat-ceiling-bat-2', type:'bellbat', x:1375, y:-94, face:1, delay:12, delayRight:24, group:'bat-ceiling-1', triggerDx:35, triggerDy:54},
      {id:'bat-ceiling-bat-3', type:'bellbat', x:1445, y:-94, face:1, delay:24, delayRight:12, group:'bat-ceiling-1', triggerDx:-35, triggerDy:54},
      {id:'bat-ceiling-bat-4', type:'bellbat', x:1515, y:-94, face:1, delay:36, delayRight:0, group:'bat-ceiling-1', triggerDx:-105, triggerDy:54},
      {id:'tower-lantern-3', type:'lantern', x:1100, y:-195, span:'stair-6'},
      {id:'tower-lantern-4', type:'lantern', x:1240, y:-270, span:'terrace'},
      {id:'tower-gargoyle', type:'gargoyle', x:1640, y:-495},
      {id:'tower-lantern-5', type:'lantern', x:1440, y:-570, span:'stair-10'},
      {id:'tower-lantern-6', type:'lantern', x:1735, y:-720, span:'loft'},
      {id:'tower-warden', type:'warden', x:2410, y:-720, face:-1},
      {id:'tower-bell', type:'bell', x:2660, y:-720},
    ],
  };
  // Stamps: pieces of level the builder can place, as clips (see the builder's copyItems and pasteItems). Coordinates are from the
  // clip's top-left corner. `base` is the clip's base line: placing a stamp puts that line on the path surface under the pointer
  // (or at the pointer when there is none). Every step and shelf is one jump from the one before it, by the reach envelope
  // (the reach study): a running jump of 60 px up crosses 263 px, one of 70 px up 257 px, one of 80 px up 246 px, and a drop of 80 px down 345 px.
  const stampGround = (id, x1, x2, y) => ({id, kind:'ground', layer:'path', x1, x2, y});
  const stampShelf = (id, x1, x2, y) => ({id, kind:'shelf', layer:'path', x1, x2, y});
  const stamps = {
    stair: {
      id:'stair', label:'Stair', explain:'Three steps rising to the right, each 60 px above the one before: one jump each.',
      width:240, height:180, base:180,
      parts:[stampGround('step-1', 0, 80, 120), stampGround('step-2', 80, 160, 60), stampGround('step-3', 160, 240, 0)],
      entities:[],
    },
    'shelf-ladder': {
      id:'shelf-ladder', label:'Shelf ladder', explain:'Three shelves, each 70 px above the one below and reached by a jump through it.',
      width:260, height:210, base:210,
      parts:[stampShelf('shelf-1', 0, 100, 140), stampShelf('shelf-2', 80, 180, 70), stampShelf('shelf-3', 160, 260, 0)],
      entities:[],
    },
    'drop-gap': {
      id:'drop-gap', label:'Drop gap', explain:'Two banks with a gap too wide to jump, and a shelf across it to walk over. Under the shelf a ledge catches a drop through it (Down and Jump); a jump from the ledge gets back up to a bank.',
      width:540, height:80, base:0,
      parts:[stampGround('bank-west', 0, 100, 0), stampShelf('crossing-shelf', 100, 440, 0), stampGround('bank-east', 440, 540, 0), stampGround('ledge', 190, 350, 80)],
      entities:[],
    },
  };
  globalThis.VesperLevels = deepFreeze({crossing, practiceYard, monsterYard, cryptWalk, beetleRoad, bellTower, stamps});
})();
