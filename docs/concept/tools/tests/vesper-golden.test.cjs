// Golden trace of the Vesper Crossing as it plays today. Scripted inputs drive the public API only
// (create, step, input objects, events, state fields), so the same trace must come out of any later
// restructuring of play.js. `RECORD=1 node --test <this file>` rewrites the fixture after the goals
// below have been checked; a normal run compares every sampled value and event exactly.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = path.resolve(__dirname, '../../demos/vesper-lines/play.js');
const fixturePath = path.resolve(__dirname, 'fixtures/vesper-golden.json');
const box = vm.createContext({});
const levelSource = path.resolve(__dirname, '../../demos/vesper-lines/level-data.js');
vm.runInContext(fs.readFileSync(levelSource, 'utf8'), box, { filename: levelSource });
const monstersSource = path.resolve(__dirname, '../../demos/vesper-lines/monsters.js');
vm.runInContext(fs.readFileSync(monstersSource, 'utf8'), box, { filename: monstersSource });
vm.runInContext(fs.readFileSync(source, 'utf8'), box, { filename: source });
const game = box.VesperPlay;

// Nothing in play.js is random. The simulation is a pure function of the input list.
const every = 10;
const columns = ['tick', 'x', 'y', 'grounded', 'crouched', 'candleX', 'candleAlert', 'candleHp',
  'toadPhase', 'toadX', 'toadY', 'checkpoint', 'bridgeTicks', 'finished', 'retries',
  // Extra columns beyond the required ones: projectiles in flight, embedded spears, senses and noise.
  'shots', 'shotX', 'shotY', 'stuck', 'candleAwareness', 'toadHp', 'noise'];
const keyNames = { l: 'left', r: 'right', u: 'up', d: 'down', j: 'jump', t: 'throw', s: 'sneak', w: 'swap', p: 'drop' };

// Each script lists the ticks at which the held buttons change: [steps already run, buttons].
// Buttons: l r u d = directions, j jump, t throw, s sneak, w swap weapon, p drop. A throw is a fresh
// press, so it shows up as a one-tick entry. The last entry holds until the scenario's final tick.
const scenarios = {
  // The Crypt walk, one scenario per monster of the third stage. Each starts at the lantern before its stretch (the courier is put
  // there with that checkpoint lit, as if he had walked to it) and ends a few ticks after the next lantern, or at the bell. They
  // come first so that the fixture could take them as additions; the older scenarios follow unchanged.
  // The guardian: six knives from a distance while it paces its beat, then past the wreck to the next lantern.
  'crypt-guardian':{ticks:267,script:[
    [0,'r'],[40,''],[50,'t'],[51,''],[64,'t'],[65,''],[78,'t'],[79,''],[92,'t'],[93,''],[106,'t'],[107,''],[120,'t'],[121,''],[134,'r'],
  ]},
  // The mimic: wake it from the edge of its reach, back off while it hops, turn and duck, three low knives while it rests on the ground.
  'crypt-mimic':{ticks:256,script:[
    [0,'r'],[62,'l'],[82,'r'],[83,'d'],[86,'dt'],[87,'d'],[96,'dt'],[97,'d'],[106,'dt'],[107,'d'],[126,'r'],
  ]},
  // The hollow: stand within reach of the grave and throw until the hollow that rises is laid down, then on past the grave.
  'crypt-hollow':{ticks:355,script:[
    [0,'r'],[18,''],[78,'t'],[79,''],[98,'t'],[99,''],[118,'t'],[119,''],[138,'t'],[139,''],[158,'t'],[159,''],[200,'r'],
  ]},
  // The thief: one knife on the tick it bolts, which hits it as it runs back from the stub that cornered it; take the badge it leaves
  // and jump over the stub.
  'crypt-thief':{ticks:183,script:[
    [0,'r'],[9,'rt'],[10,'r'],[90,'jr'],[104,'r'],
  ]},
  // The censer: stop at knife range, throw three knives as it opens, then back off before the first ember comes down and walk on.
  'crypt-censer':{ticks:349,script:[
    [0,'r'],[38,''],[140,'t'],[141,''],[150,'t'],[151,''],[160,'t'],[161,''],[163,'l'],[183,''],[203,'r'],
  ]},
  // The spire fiend: stay where it marks, step away as it winds up, turn back and throw five knives while it hangs dazed, then the bell.
  'crypt-fiend':{ticks:395,script:[
    [0,'r'],[16,''],[118,'l'],[128,'r'],[129,''],[166,'t'],[167,''],[176,'t'],[177,''],[186,'t'],[187,''],[196,'t'],[197,''],[206,'t'],[207,''],[220,'r'],
  ]},
  crossing:{ticks:1371,script:[
    [0,'r'],[34,'j'],[74,'d'],[90,'dj'],[91,''],[107,'r'],[131,'jr'],[159,'r'],[198,'w'],
    [199,'j'],[243,'t'],[244,'j'],[287,''],[288,'jr'],[306,'j'],[327,'w'],[328,'r'],[339,'jr'],
    [367,'r'],[401,'t'],[402,''],[411,'t'],[412,''],[421,'t'],[422,''],[466,'r'],[524,'jr'],
    [552,'r'],[570,''],[594,'r'],[612,''],[758,'r'],[937,'t'],[938,''],[996,'r'],[1097,'jr'],
    [1112,'j'],[1136,''],[1137,'jr'],[1171,'j'],[1177,''],[1178,'jr'],[1213,'j'],[1222,''],[1223,'r'],
    [1257,'jr'],[1287,'r'],
  ]},
  'crouch-throws':{ticks:176,script:[
    [0,'dr'],[40,'dt'],[41,'dr'],[81,'w'],[82,'rt'],[83,'r'],[113,'w'],[114,'rt'],[115,''],
    [135,'tu'],[136,''],
  ]},
  'grace-jump':{ticks:241,script:[
    [0,'r'],[79,'jr'],[80,'r'],[103,''],[108,'r'],[186,'jr'],[230,'r'],[231,''],
  ]},
  'watch-sneak':{ticks:163,script:[
    [0,'rs'],
  ]},
  'watch-run':{ticks:62,script:[
    [0,'r'],
  ]},
  'watch-chime':{ticks:132,script:[
    [0,'t'],[1,''],[66,'tu'],[67,''],
  ]},
  dive:{ticks:473,script:[
    [0,'r'],[5,''],[152,'r'],[157,''],[181,'r'],[199,''],[345,'r'],
  ]},
  belfry:{ticks:901,script:[
    [0,'r'],[59,'w'],[60,'t'],[61,''],[113,'t'],[114,''],[174,'r'],[275,'jr'],[290,'j'],
    [314,''],[315,'jr'],[349,'j'],[355,''],[356,'jr'],[391,'j'],[400,''],[401,'r'],[480,''],
    [510,'r'],[718,'jr'],[748,'r'],[788,'jr'],[818,'r'],
  ]},
  'fall-respawn':{ticks:392,script:[
    [0,'r'],[103,''],[143,'r'],[201,'jr'],[229,'r'],[264,''],[274,'r'],[352,''],
  ]},
  'candle-contact':{ticks:308,script:[
    [0,'r'],[58,'jr'],[86,'r'],[152,'jr'],[180,'r'],[268,''],
  ]},
  'gargoyle-hits':{ticks:381,script:[
    [0,'r'],[5,''],[121,'t'],[122,'r'],[159,''],[178,'j'],[187,'jt'],[188,'j'],[198,''],
    [221,'j'],[230,'jt'],[231,'j'],[241,''],
  ]},
  // The practice yard, from the start to the bell: up on the first shelf and down through it, a running jump over the
  // gap, the lantern, two low throws under the low block at the candle behind it, a crouch under that block, a held jump up
  // the rise, an upward throw at the ring, a slow walk along the gallery over the candle watch, a hop onto the casting step,
  // a spear thrown at the wall and climbed to the badge, the leap to the last bank and the bell.
  yard:{ticks:1040,script:[
    [0,'r'],[10,'jr'],[22,'r'],[40,'rd'],[41,'rdj'],[42,'r'],[78,'jr'],[125,'r'],
    [176,''],[178,'d'],[180,'dt'],[181,'d'],[192,'dt'],[193,'d'],[215,'dr'],[300,'r'],[315,'jr'],[345,'r'],
    [380,''],[384,'ut'],[385,'u'],[386,'r'],[400,'rs'],[765,'r'],
    [799,'jr'],[802,'r'],[817,''],[819,'w'],[820,''],[823,'t'],[824,''],[828,'j'],[834,''],
    [870,'jr'],[884,'j'],[888,''],[902,'r'],[947,'jr'],[957,'r'],
  ]},
  // The monster yard, from the start to the bell with god mode off: crouched at the lintel while the bellbat passes at the low point
  // of its swing and a throw straight up from the crouch, a wait before the thurible until its cloud has fallen and gone and then a
  // walk under it while it is closed, knives at the moth, the bat ceiling met crouched with four throws straight up, a volley at
  // the moth trio and the walk to the bell.
  'monster-yard':{ticks:1700,script:[
    [0,'r'],[100,'d'],[200,'dut'],[201,'d'],[215,'r'],[382,''],[520,'r'],[710,''],
    [722,'t'],[723,''],[734,'t'],[735,''],[746,'t'],[747,''],[760,'r'],
    [970,'d'],[1066,'dut'],[1067,'d'],[1080,'dut'],[1081,'d'],[1094,'dut'],[1095,'d'],[1108,'dut'],[1109,'d'],
    [1122,'dut'],[1123,'d'],[1136,'dut'],[1137,'d'],[1175,'r'],[1357,''],
    [1360,'t'],[1361,''],[1370,'t'],[1371,''],[1380,'t'],[1381,''],[1390,'t'],[1391,''],[1400,'t'],[1401,''],
    [1410,'t'],[1411,''],[1420,'t'],[1421,''],[1430,'t'],[1431,''],[1440,'t'],[1441,''],[1450,'t'],[1451,''],
    [1460,'t'],[1461,''],[1470,'t'],[1471,''],[1480,'t'],[1481,''],[1490,'t'],[1491,''],[1505,'r'],
  ]},
  // The Bell tower, from the start to the last lantern with god mode off: a wait of eleven ticks and then under the thurible while it is closed, the three stages of ledges, shelves and a block up to the
  // gallery, crouched under the Bat ceiling with six throws straight up, the ceiling top and a ledge to the terrace where the gargoyle wakes, marks the spot where he
  // stood and dives once while he is already on the block above, then the last steps and the walk along the loft to the sixth lantern, where he stops: the Bell Warden
  // (wake range 620 px from x 2360) is still asleep and the bell is not rung. Found by a search over run-up and jump lengths on the real simulation, one hop at a
  // time; it holds no tuning of its own. The fight is the scenario "bell-tower-warden" at the end.
  'bell-tower':{ticks:1500,script:[
    [0,''],[11,'r'],[107,'jr'],[119,'r'],[134,''],[154,'r'],[163,'jr'],[175,'r'],[189,''],[209,'l'],[219,'jl'],[231,'l'],
    [245,''],[265,'l'],[267,'jl'],[279,'l'],[293,''],[313,'r'],[324,'jr'],[384,''],[404,'r'],[416,'d'],[512,'dut'],[513,'d'],
    [526,'dut'],[527,'d'],[540,'dut'],[541,'d'],[554,'dut'],[555,'d'],[568,'dut'],[569,'d'],[582,'dut'],[583,'d'],[596,''],
    [597,'r'],[702,'jr'],[714,'r'],[728,''],[748,'l'],[758,'jl'],[770,'l'],[775,''],[804,'l'],[813,'jl'],[853,'j'],[873,''],
    [893,'l'],[923,'jl'],[935,'l'],[949,''],[969,'r'],[979,'jr'],[1039,''],[1059,'r'],[1111,'jr'],[1127,'r'],[1142,''],
    [1162,'jl'],[1178,'l'],[1191,''],[1213,'jl'],[1225,'l'],[1239,''],[1259,'l'],[1269,'jl'],[1281,'l'],[1292,''],[1315,'l'],
    [1320,'jl'],[1332,'l'],[1346,''],[1366,'r'],[1378,'jr'],[1438,''],[1458,'r'],[1468,''],
  ]},
  // Beetle road, one scenario per lantern, appended after the older ones. Each starts at its lantern (see `startsAt`) and was found by driving the real
  // simulation with a small bot, so it holds no tuning of its own.
  // The lone scarab: walk until it rolls, jump on that tick holding the jump (it passes under), turn round and throw twice at it on its back.
  'beetle-scarab':{ticks:205,script:[
    [0,'r'],[60,'jr'],[105,'r'],[109,''],[119,'l'],[175,'lt'],[176,'l'],[189,'lt'],[190,''],
  ]},
  // The small scarab: over the west wall, stand while it curls, jump as it rolls under him into the wall it faces, one throw on its back, over the east wall.
  'beetle-small':{ticks:270,script:[
    [0,'r'],[15,'jr'],[70,'r'],[76,''],[89,'j'],[134,'l'],[136,'lt'],[137,''],[138,'r'],[215,'jr'],[265,''],
  ]},
  // The scarab at the gap: stop at the edge when it curls, wait while it rolls across its bank and ends on its back at the edge, then jump the gap over it.
  'beetle-gap':{ticks:255,script:[
    [0,'r'],[57,''],[95,'r'],[113,'jr'],[158,'r'],[248,''],
  ]},
  // The escort: jump the scarab's roll standing, break it on its back with two knives, wait for the moth and shoot it, walk up to the small scarab, jump its
  // roll, one knife, then walk to the bell.
  'beetle-escort':{ticks:430,script:[
    [0,'r'],[35,''],[53,'j'],[98,''],[112,'lt'],[113,'l'],[126,'lt'],[127,'l'],[132,'r'],[163,''],[237,'rt'],[238,''],[257,'rt'],[258,''],[261,'r'],[275,''],[299,'j'],[344,''],[347,'lt'],[348,''],[353,'r'],[420,''],
  ]},
  // The Bell Warden, from the sixth lantern with god mode off: the key presses of the test bot of vesper-bell-tower.test.cjs written out (a policy that
  // reads the state: walk in to about 250 px, jump and throw on the rise and the fall, hold a jump over a wave, stand in a gap between shards, crouch for the
  // low bat), recorded once. Twenty counted hits, never caught, then the walk to the bell once it has fallen. The Bat ceiling lies asleep behind him.
  'bell-tower-warden':{ticks:1850,script:[
    [0,'jr'],[1,'j'],[2,'jr'],[3,'j'],[4,'jr'],[5,'j'],[6,'jr'],[7,'j'],[8,'jr'],[9,'j'],[10,'jrt'],[11,'j'],[12,'jrt'],[13,'j'],[14,'jrt'],[15,'j'],
    [16,'jrt'],[17,'j'],[18,'jr'],[19,'j'],[20,'jr'],[21,'j'],[22,'jr'],[23,'j'],[24,'jr'],[25,'j'],[26,'jr'],[27,'j'],[28,'jr'],[29,'j'],[30,'jr'],
    [31,'j'],[32,'jrt'],[33,'j'],[34,'jrt'],[35,'j'],[36,'jrt'],[37,'j'],[38,'jrt'],[39,'j'],[40,'jr'],[41,'j'],[42,'jr'],[43,'j'],[44,'jr'],[45,'j'],
    [46,'jr'],[47,'j'],[48,'r'],[49,'j'],[50,'jr'],[51,'j'],[52,'jr'],[53,'j'],[54,'jr'],[55,'j'],[56,'jr'],[57,'j'],[58,'jrt'],[59,'j'],[60,'jrt'],
    [61,'j'],[62,'jrt'],[63,'j'],[64,'jrt'],[65,'j'],[66,'jr'],[67,'j'],[68,'jr'],[69,'j'],[70,'jr'],[71,'j'],[72,'jr'],[73,'j'],[74,'jr'],[75,'j'],
    [76,'jr'],[77,'j'],[78,'jr'],[79,'j'],[80,'jrt'],[81,'j'],[82,'jrt'],[83,'j'],[84,'jrt'],[85,'j'],[86,'jrt'],[87,'j'],[88,'jr'],[89,'j'],
    [90,'jr'],[91,'j'],[92,'jr'],[93,'j'],[94,'jr'],[95,'j'],[96,'jr'],[97,''],[98,'jr'],[99,'j'],[100,'jr'],[101,'j'],[102,'jr'],[103,'j'],
    [104,'jr'],[105,'j'],[108,'jrt'],[109,'j'],[110,'jrt'],[111,'j'],[112,'jrt'],[113,'j'],[114,'jrt'],[115,'j'],[130,'jrt'],[131,'j'],[132,'jrt'],
    [133,'j'],[134,'jrt'],[135,'j'],[136,'jrt'],[137,'j'],[140,'jl'],[141,'j'],[144,'jl'],[145,'j'],[146,''],[147,'j'],[148,'jl'],[149,'j'],
    [156,'jrt'],[157,'j'],[158,'jrt'],[159,'j'],[160,'jrt'],[161,'j'],[162,'jrt'],[163,'j'],[164,'jl'],[165,'j'],[168,'jl'],[169,'j'],[172,'jl'],
    [173,'j'],[176,'jl'],[177,'j'],[178,'jrt'],[179,'j'],[180,'jrt'],[181,'j'],[182,'jrt'],[183,'j'],[184,'jrt'],[185,'j'],[186,'jl'],[187,'j'],
    [188,'jl'],[189,'j'],[192,'jl'],[193,'j'],[195,''],[196,'jl'],[197,'j'],[200,'jl'],[201,'j'],[204,'jl'],[205,'j'],[206,'jrt'],[207,'j'],
    [208,'jrt'],[209,'j'],[210,'jrt'],[211,'j'],[212,'jrt'],[213,'j'],[214,'jl'],[215,'j'],[216,'jl'],[217,'j'],[218,'jl'],[219,'j'],[220,'jl'],
    [221,'j'],[222,'jl'],[223,'j'],[224,'jl'],[225,'j'],[226,'jl'],[227,'j'],[228,'jrt'],[229,'j'],[230,'jrt'],[231,'j'],[232,'jrt'],[233,'j'],
    [234,'jrt'],[235,'j'],[236,'jl'],[237,'j'],[238,'jl'],[239,'j'],[240,'jl'],[241,'j'],[242,'jl'],[243,'j'],[244,'l'],[245,'j'],[248,'jl'],
    [249,'j'],[252,'jl'],[253,'j'],[254,'jrt'],[255,'j'],[256,'jrt'],[257,'j'],[258,'jrt'],[259,'j'],[260,'jrt'],[261,'j'],[262,'jl'],[263,'j'],
    [264,'jl'],[265,'j'],[266,'jl'],[267,'j'],[268,'jl'],[269,'j'],[270,'jl'],[271,'j'],[272,'jl'],[273,'j'],[274,'jl'],[275,'j'],[276,'jrt'],
    [277,'j'],[278,'jrt'],[279,'j'],[280,'jrt'],[281,'j'],[282,'jrt'],[283,'j'],[284,'jl'],[285,'j'],[286,'jl'],[287,'j'],[288,'jl'],[289,'j'],
    [290,'jl'],[291,'j'],[292,'jr'],[293,''],[364,'l'],[365,''],[368,'l'],[369,''],[370,'jl'],[371,'j'],[372,'jl'],[373,'j'],[374,'jl'],[375,'j'],
    [376,'jl'],[377,'j'],[378,'jl'],[379,'j'],[380,'jrt'],[381,'j'],[382,'jrt'],[383,'j'],[384,'jrt'],[385,'j'],[386,'jrt'],[387,'j'],[388,'jl'],
    [389,'j'],[390,'jl'],[391,'j'],[392,'jl'],[393,'j'],[394,'jl'],[395,'j'],[396,'jl'],[397,'j'],[398,'jl'],[399,'j'],[400,'jl'],[401,'j'],
    [402,'jrt'],[403,'j'],[404,'jrt'],[405,'j'],[406,'jrt'],[407,'j'],[408,'jrt'],[409,'j'],[410,'jl'],[411,'j'],[412,'jl'],[413,'j'],[414,'jl'],
    [415,'j'],[416,'jl'],[417,'j'],[418,'l'],[419,'j'],[420,'jl'],[421,'j'],[422,'jl'],[423,'j'],[424,'jl'],[425,'j'],[426,'jl'],[427,'j'],
    [428,'jrt'],[429,'j'],[430,'jrt'],[431,'j'],[432,'jrt'],[433,'j'],[434,'jrt'],[435,'j'],[436,'jl'],[437,'j'],[438,'jl'],[439,'j'],[440,'jl'],
    [441,'j'],[442,'jl'],[443,'j'],[444,'jl'],[445,'j'],[446,'jl'],[447,'j'],[448,'jl'],[449,'j'],[450,'jrt'],[451,'j'],[452,'jrt'],[453,'j'],
    [454,'jrt'],[455,'j'],[456,'jrt'],[457,'j'],[458,'jl'],[459,'j'],[460,'jl'],[461,'j'],[462,'jl'],[463,'j'],[464,'jl'],[465,'j'],[466,'jl'],
    [467,''],[468,'l'],[469,''],[470,'l'],[471,''],[472,'l'],[473,''],[476,'r'],[477,''],[492,'l'],[493,''],[496,'l'],[497,''],[500,'l'],[501,''],
    [504,'l'],[505,''],[508,'l'],[509,''],[512,'l'],[513,''],[516,'l'],[517,''],[520,'d'],[553,''],[554,'l'],[555,''],[556,'l'],[557,''],[558,'l'],
    [559,''],[560,'l'],[561,''],[562,'l'],[563,''],[564,'l'],[565,''],[566,'l'],[567,''],[568,'l'],[569,''],[572,'l'],[573,''],[576,'l'],[577,''],
    [580,'l'],[581,''],[584,'l'],[585,''],[588,'l'],[589,''],[592,'l'],[593,''],[596,'l'],[597,''],[600,'l'],[601,''],[604,'l'],[605,''],[644,'l'],
    [645,''],[688,'j'],[698,'jrt'],[699,'j'],[700,'jrt'],[701,'j'],[702,'jrt'],[703,'j'],[704,'jrt'],[705,'j'],[708,'jl'],[709,'j'],[712,'jl'],
    [713,'j'],[716,'jl'],[717,'j'],[720,'jrt'],[721,'j'],[722,'jrt'],[723,'j'],[724,'jrt'],[725,'j'],[726,'jrt'],[727,'j'],[728,'jl'],[729,'j'],
    [732,'jl'],[733,'j'],[736,'l'],[737,''],[740,'l'],[741,''],[744,'l'],[745,''],[760,'r'],[761,''],[762,'r'],[763,''],[764,'r'],[765,''],[766,'r'],
    [767,''],[768,'r'],[769,''],[772,'r'],[773,''],[776,'r'],[777,''],[780,'r'],[781,''],[784,'r'],[785,''],[824,'d'],[857,''],[964,'l'],[965,''],
    [966,'l'],[967,''],[968,'l'],[969,''],[970,'l'],[971,''],[972,'l'],[973,''],[976,'l'],[977,''],[980,'l'],[981,''],[984,'l'],[985,''],[988,'l'],
    [989,''],[995,'j'],[1004,'jrt'],[1005,'j'],[1006,'jrt'],[1007,'j'],[1008,'jrt'],[1009,'j'],[1010,'jrt'],[1011,'j'],[1012,'jl'],[1013,'j'],
    [1016,'jl'],[1017,'j'],[1020,'jl'],[1021,'j'],[1024,'jl'],[1025,'j'],[1026,'jrt'],[1027,'j'],[1028,'jrt'],[1029,'j'],[1030,'jrt'],[1031,'j'],
    [1032,'jrt'],[1033,'j'],[1036,'jl'],[1037,'j'],[1040,'jl'],[1041,'j'],[1043,''],[1044,'l'],[1045,''],[1048,'l'],[1049,''],[1074,'r'],[1075,''],
    [1076,'r'],[1077,''],[1078,'r'],[1079,''],[1080,'r'],[1081,''],[1082,'r'],[1083,''],[1084,'r'],[1085,''],[1088,'r'],[1089,''],[1092,'r'],
    [1093,''],[1096,'r'],[1097,''],[1139,'d'],[1172,''],[1280,'l'],[1281,''],[1282,'l'],[1283,''],[1284,'l'],[1285,''],[1286,'l'],[1287,''],
    [1288,'l'],[1289,''],[1292,'l'],[1293,''],[1296,'l'],[1297,''],[1300,'l'],[1301,''],[1304,'l'],[1305,''],[1310,'j'],[1320,'jrt'],[1321,'j'],
    [1322,'jrt'],[1323,'j'],[1324,'jrt'],[1325,'j'],[1326,'jrt'],[1327,'j'],[1328,'jl'],[1329,'j'],[1332,'jl'],[1333,'j'],[1336,'jl'],[1337,'j'],
    [1340,'jl'],[1341,'j'],[1342,'jrt'],[1343,'j'],[1344,'jrt'],[1345,'j'],[1346,'jrt'],[1347,'j'],[1348,'jrt'],[1349,'j'],[1352,'jl'],[1353,'j'],
    [1356,'jl'],[1357,'j'],[1358,''],[1360,'l'],[1361,''],[1364,'l'],[1365,''],[1382,'r'],[1383,''],[1384,'r'],[1385,''],[1386,'r'],[1387,''],
    [1388,'r'],[1389,''],[1390,'r'],[1391,''],[1392,'r'],[1393,''],[1396,'r'],[1397,''],[1400,'r'],[1401,''],[1404,'r'],[1405,''],[1446,'d'],
    [1479,''],[1586,'l'],[1587,''],[1588,'l'],[1589,''],[1590,'l'],[1591,''],[1592,'l'],[1593,''],[1594,'l'],[1595,''],[1596,'l'],[1597,''],
    [1600,'l'],[1601,''],[1604,'l'],[1605,''],[1608,'l'],[1609,''],[1617,'j'],[1626,'jrt'],[1627,'j'],[1628,'jrt'],[1629,'j'],[1630,'jrt'],[1631,'j'],
    [1632,'jrt'],[1633,'j'],[1636,'jl'],[1637,'j'],[1640,'jl'],[1641,'j'],[1644,'jl'],[1645,'j'],[1648,'jrt'],[1649,'j'],[1650,'jrt'],[1651,'j'],
    [1652,'jrt'],[1653,'j'],[1654,'jrt'],[1655,'j'],[1656,'r'],[1814,''],[1836,'r'],
  ]},
};

function inputAt(script, tick) {
  let keys = '';
  for (const [from, held] of script) if (from <= tick) keys = held;
  return Object.fromEntries([...keys].map(k => [keyNames[k], true]));
}
const flag = v => (v ? 1 : 0);
// A level without a candle has none of the candle columns: they are null.
const noCandle = { x: null, alert: null, hp: null, awareness: null };
function sample(s) {
  const p = s.player, c = s.candle ?? noCandle, b = s.toad;
  return [s.ticks, p.x, p.y, flag(p.grounded), flag(p.crouched), c.x, c.alert, c.hp,
    b.phase, b.x, b.y, s.checkpoint, s.bridgeTicks, flag(s.finished), s.retries,
    s.shots.length, s.shots.length ? s.shots[0].x : null, s.shots.length ? s.shots[0].y : null, s.stuck.length,
    c.awareness, b.hp, p.noise];
}

const options = {
  crossing: {}, 'grace-jump': {}, 'crouch-throws': { practiceWatch: true }, 'fall-respawn': {}, 'watch-sneak': { practiceWatch: true }, 'watch-run': { practiceWatch: true },
  'watch-chime': { practiceWatch: true }, dive: { practiceToad: true }, belfry: { practiceBelfry: true },
  'candle-contact': {}, 'gargoyle-hits': { practiceToad: true }, yard: { level: box.VesperLevels.practiceYard }, 'monster-yard': { level: box.VesperLevels.monsterYard }, 'bell-tower': { level: box.VesperLevels.bellTower },
  ...Object.fromEntries(['guardian', 'mimic', 'hollow', 'thief', 'censer', 'fiend'].map(k => ['crypt-' + k, { level: box.VesperLevels.cryptWalk }])),
  ...Object.fromEntries(['scarab', 'small', 'gap', 'escort'].map(k => ['beetle-' + k, { level: box.VesperLevels.beetleRoad }])),
  'bell-tower-warden': { level: box.VesperLevels.bellTower },
};
// The Crypt walk and Beetle road scenarios start at the lantern before their stretch.
const startsAt = { 'crypt-guardian': 1, 'crypt-mimic': 2, 'crypt-hollow': 3, 'crypt-thief': 4, 'crypt-censer': 5, 'crypt-fiend': 6,
  'beetle-scarab': 1, 'beetle-small': 2, 'beetle-gap': 3, 'beetle-escort': 4, 'bell-tower-warden': 6 };

// Play a scenario and keep what a later goal check needs next to the trace.
function play(name) {
  const { ticks, script } = scenarios[name];
  const s = game.create(options[name]);
  if (startsAt[name]) {
    const lantern = s.compiled.lanterns[startsAt[name] - 1];
    Object.assign(s.player, { x: lantern.x, y: lantern.y });
    s.checkpoint = startsAt[name];
  }
  const rows = [], events = [], seen = {
    alerts: new Set(), crouched: false, phases: new Set(), groundedY: new Set(), respawns: [], droppedFromFirstShelf: false,
    respawnCues: [], toadHits: [], alertsOf: {}, lowThrows: 0, upThrows: [], underBlock: false,
    // The monster yard: the tick each monster was put out, and what the thurible and the bellbats were doing around the courier.
    killedAt: {}, ducked: false, cloudSeen: false, underCensers: [],
    // The Bell tower: the phases the placed gargoyle went through.
    gargoylePhases: new Set(),
    // The Bell tower: the phases the Warden went through, and its hit points when it first fell below each fifth.
    wardenPhases: new Set(),
    // Beetle road: the phases each monster went through and the furthest it got to either side.
    phasesOf: {}, minXOf: {}, maxXOf: {}, bodyYOf: {},
  };
  const level = s.level, shelf = level.shelves[0] ?? null;
  let retries = 0, onShelf = false, toadHp = s.toad.hp;
  for (let i = 0; i < ticks; ++i) {
    game.step(s, inputAt(script, i));
    for (const e of s.events) events.push([s.ticks, e.id]);
    if (s.ticks % every === 0 || i === ticks - 1) rows.push(sample(s));
    const p = s.player;
    if (s.candle) seen.alerts.add(s.candle.alert);
    for (const m of s.monsters) (seen.alertsOf[m.id] ??= new Set()).add(m.alert);
    for (const m of s.monsters) {
      (seen.phasesOf[m.id] ??= new Set()).add(m.phase ?? m.state);
      seen.minXOf[m.id] = Math.min(seen.minXOf[m.id] ?? Infinity, m.x); seen.maxXOf[m.id] = Math.max(seen.maxXOf[m.id] ?? -Infinity, m.x);
      (seen.bodyYOf[m.id] ??= new Set()).add(m.y);
    }
    for (const m of s.monsters) {
      if (m.card === 'gargoyle') seen.gargoylePhases.add(m.phase);
      if (m.card === 'warden') seen.wardenPhases.add(m.phase);
      if (m.hp <= 0 && seen.killedAt[m.id] === undefined) seen.killedAt[m.id] = s.ticks;
      // Ducking: crouched with a bat on him at a height that a standing courier's head would meet.
      if (m.card === 'bellbat' && m.hp > 0 && p.crouched && Math.abs(m.x - p.x) < 25 && m.y > p.y - level.bodyHeight) seen.ducked = true;
      if (m.card === 'thurible' && m.hp > 0) {
        if (m.cloud && m.cloud.fadeTicks === 0) seen.cloudSeen = true;
        // The courier within reach of the body or the smoke: the thurible must be closed and carry no cloud.
        if (Math.abs(p.x - m.x) < 44) seen.underCensers.push({ open: m.open, cloud: !!m.cloud });
      }
    }
    if (p.crouched) seen.crouched = true;
    if (p.throwTicks === 12 && p.throwAim === 'low') seen.lowThrows++;
    for (const shot of s.shots) if (shot.up) seen.upThrows.push([shot.x, shot.y]);
    // Crouched beneath a block that a standing courier would hit with his head.
    if (p.crouched && p.grounded && s.compiled.solids.some(f => p.x + level.bodyHalfWidth > f.x1 && p.x - level.bodyHalfWidth < f.x2 &&
      f.y < p.y && f.bottom > p.y - level.bodyHeight && f.bottom <= p.y - level.crouchHeight)) seen.underBlock = true;
    seen.phases.add(s.toad.phase);
    if (p.grounded) seen.groundedY.add(p.y);
    if (shelf && p.grounded && p.y === shelf.y && p.x >= shelf.x1 && p.x <= shelf.x2) onShelf = true;
    if (shelf && onShelf && !p.grounded && p.y > shelf.y && p.x >= shelf.x1 && p.x <= shelf.x2) seen.droppedFromFirstShelf = true;
    if (s.retries > retries) {
      retries = s.retries;
      seen.respawns.push({ x: p.x, y: p.y });
      seen.respawnCues.push(s.events.map(e => e.id)); // a contact kill sounds 'hit-censer', a fall is silent
    }
    if (s.toad.hp < toadHp) {
      // Record the phase it switched to, and whether the courier's body overlapped it on that very tick.
      const b = s.toad, touching = Math.abs(p.x - b.x) < game.level.bodyHalfWidth + 20 &&
        p.y > b.y - 15 && p.y - p.bodyHeight < b.y + 15;
      seen.toadHits.push({ hp: b.hp, phase: b.phase, touching, retries: s.retries });
      toadHp = b.hp;
    }
  }
  const final = {
    ticks: s.ticks, x: s.player.x, y: s.player.y, retries: s.retries, checkpoint: s.checkpoint,
    finished: s.finished, weapon: s.weapon, nicheFound: s.nicheFound, tokenFound: s.tokenFound,
    bridgeTicks: s.bridgeTicks, candleHp: s.candle ? s.candle.hp : null, toadPhase: s.toad.phase,
    watchSpotted: s.watchSpotted,
  };
  return { rows, events, final, seen, state: s };
}

const count = (run, id) => run.events.filter(e => e[1] === id).length;
const has = (run, id) => count(run, id) > 0;

// These make sure each trace follows the route it is named for, not a courier stuck near the start.
const goals = {
  crossing(run) {
    const { final, seen } = run, b = game.level.belfry;
    assert.ok(seen.droppedFromFirstShelf, 'landed on the first shelf and dropped through it');
    assert.equal(final.checkpoint, 2);
    assert.ok(final.nicheFound && has(run, 'throw-spear'), 'spear niche reached with a planted spear');
    assert.equal(final.candleHp, 0);
    assert.ok(has(run, 'break-scarab'), 'the candle shell broke under the knives');
    assert.ok(seen.phases.has('dive') && final.toadPhase === 'spent' && count(run, 'toad-windup') === 1,
      'the gargoyle woke, dived once and was sidestepped');
    assert.equal(final.bridgeTicks, b.openTicks, 'the chime opened the bridge');
    assert.ok(final.tokenFound, 'the upper gallery token was taken');
    assert.ok(final.finished && final.x >= game.level.finish.x && has(run, 'bell-greeting'));
    assert.equal(final.retries, 0);
  },
  'watch-sneak'(run) {
    const { final, seen } = run;
    assert.ok(final.finished && final.x >= game.level.watch.exit.x);
    assert.equal(final.watchSpotted, false);
    assert.deepEqual([...seen.alerts], ['unaware']);
    assert.ok(!has(run, 'enemy-wake'));
    assert.equal(final.retries, 0);
    assert.equal(final.candleHp, 2);
  },
  'watch-run'(run) {
    const { final, seen } = run;
    assert.ok(final.finished && final.x >= game.level.watch.exit.x);
    assert.equal(final.watchSpotted, true);
    assert.ok(seen.alerts.has('suspicious') && seen.alerts.has('alert'), 'a warning and then the alarm');
    assert.equal(count(run, 'enemy-wake'), 1);
    assert.equal(final.retries, 0);
  },
  'watch-chime'(run) {
    const { final, seen } = run;
    assert.ok(has(run, 'throw-knife') && has(run, 'bell-greeting'), 'the bell above the loft was rung');
    assert.ok(Number.isInteger(run.state.watchChimeTick));
    assert.ok(seen.alerts.has('alert') && final.watchSpotted, 'the candle heard the chime');
    assert.equal(final.finished, false);
  },
  dive(run) {
    const { final, seen } = run;
    assert.equal(final.retries, 1, 'the first dive hit and sent the courier back');
    assert.deepEqual(seen.respawns, [{ x: game.level.toad.practiceX, y: game.level.toadSpan.y }]);
    assert.equal(count(run, 'toad-windup'), 2);
    assert.ok(seen.phases.has('dive') && final.toadPhase === 'spent');
    assert.ok(final.finished && has(run, 'lantern-lift') && has(run, 'bell-greeting'));
  },
  belfry(run) {
    const { final } = run, b = game.level.belfry;
    assert.equal(final.bridgeTicks, b.openTicks);
    assert.ok(final.tokenFound);
    assert.equal(final.retries, 1, 'one fall from the lower route back to the bell');
    assert.equal(final.checkpoint, 2);
    assert.ok(final.finished && final.x >= game.level.finish.x && has(run, 'throw-spear'));
  },
  'grace-jump'(run) {
    const { final, seen } = run;
    assert.equal(final.retries, 1, 'a jump one tick after the grace window ran out fell into the gap');
    assert.deepEqual(seen.respawns, [{ x: game.level.start.x, y: game.level.start.y }]);
    assert.equal(count(run, 'lantern-lift'), 2, 'respawn lantern, then the checkpoint lantern');
    assert.equal(final.checkpoint, 1, 'the last-tick jump cleared the gap and reached the checkpoint');
  },
  'crouch-throws'(run) {
    const { final, seen } = run;
    assert.ok(seen.crouched && count(run, 'throw-knife') === 3 && count(run, 'throw-spear') === 1,
      'crouched walking and throwing with both weapons, one of them upward');
    assert.equal(final.retries, 0);
    assert.equal(final.finished, false);
  },
  'candle-contact'(run) {
    const { final, seen } = run;
    assert.equal(final.retries, 1);
    assert.equal(final.candleHp, 2, 'the candle was never struck');
    assert.deepEqual(seen.respawns, [{ x: game.level.checkpoint.x, y: game.level.checkpoint.y }],
      'sent back to the checkpoint, which the courier had already passed');
    assert.ok(seen.respawnCues[0].includes('hit-censer'), 'killed by touching the candle, not by falling');
  },
  'gargoyle-hits'(run) {
    const { final, seen } = run, hits = seen.toadHits;
    assert.equal(final.retries, 0);
    assert.deepEqual(hits.map(h => h.hp), [2, 1, 0], 'three hits take the three hit points');
    assert.equal(hits[0].phase, 'recover', 'a hit during the dive ends it');
    assert.ok(hits[0].touching && hits[0].retries === 0,
      'the courier overlapped the diving body on that tick and was spared by its hurt time');
    assert.equal(hits[1].phase, 'spent');
    assert.equal(hits[2].phase, 'dead');
    for (const phase of ['dive', 'recover', 'rise', 'spent', 'dead']) assert.ok(seen.phases.has(phase), phase);
    assert.equal(final.toadPhase, 'dead');
    assert.equal(run.state.toad.hp, 0);
    assert.equal(count(run, 'break-scarab'), 1, 'the last hit breaks the stone');
  },
  yard(run) {
    const { final, seen } = run, yard = box.VesperLevels.practiceYard;
    const ring = yard.entities.find(e => e.type === 'ring'), pair = yard.entities.filter(e => e.group === 'candle-watch-1');
    assert.ok(final.finished && final.x >= yard.entities.find(e => e.type === 'bell').x && has(run, 'bell-greeting'), 'rang the finish bell');
    assert.equal(final.retries, 0);
    assert.ok(seen.droppedFromFirstShelf, 'up on the first shelf and down through it');
    assert.ok(final.checkpoint === 1 && has(run, 'lantern-lift'), 'the lantern was lit');
    assert.ok(seen.groundedY.has(319), 'up the rise with a held jump');
    assert.ok(seen.lowThrows === 2 && final.candleHp === 0 && has(run, 'break-scarab'),
      'two low throws under the low block put out the guard behind it');
    assert.ok(seen.underBlock, 'crouched under the low block');
    assert.ok(seen.upThrows.some(([x, y]) => Math.abs(x - ring.x) <= 16 && Math.abs(y - ring.y) <= 16 + 11), 'an upward throw passed through the ring');
    assert.ok(final.weapon === 'spear' && has(run, 'throw-spear') && run.state.found.includes('yard-badge'), 'the badge was taken by a spear step');
    // The candle watch never noticed the courier on the gallery above it.
    assert.equal(pair.length, 2);
    for (const e of pair) assert.deepEqual([...seen.alertsOf[e.id]], ['unaware'], e.id + ' stayed unaware');
    assert.equal(run.state.monsters.filter(m => m.hp > 0).length, 2, 'only the guard behind the block was put out');
  },
  'monster-yard'(run) {
    const { final, seen } = run, yard = box.VesperLevels.monsterYard, bell = yard.entities.find(e => e.type === 'bell');
    const killed = prefix => Object.keys(seen.killedAt).filter(id => id.startsWith(prefix)), s = run.state;
    assert.ok(final.finished && final.x >= bell.x && has(run, 'bell-greeting'), 'rang the finish bell');
    assert.equal(final.retries, 0, 'never caught, never fell, god mode off');
    assert.ok(!s.god);
    assert.equal(final.checkpoint, yard.entities.filter(e => e.type === 'lantern').length, 'every lantern was lit');
    assert.ok(seen.ducked, 'crouched while the single bellbat passed at the height that a standing courier would meet');
    assert.deepEqual(killed('yard-bat'), ['yard-bat'], 'the single bellbat fell to a throw straight up from the crouch');
    assert.ok(seen.cloudSeen, 'the cloud of the thurible was watched falling before the walk');
    assert.ok(seen.underCensers.length > 0 && seen.underCensers.every(c => !c.open && !c.cloud), 'passed under the thurible while it was closed');
    assert.equal(s.monsters.find(m => m.id === 'yard-thurible').hp, 2, 'the thurible was passed, not broken');
    assert.deepEqual(killed('yard-moth'), ['yard-moth'], 'the single moth was put out');
    assert.equal(killed('bat-ceiling-bat').length, 4, 'all four bats of the ceiling were put out');
    assert.equal(killed('moth-trio-moth').length, 3, 'all three moths of the trio were put out');
    assert.ok(count(run, 'hit-moth') >= 1 + 1 + killed('bat-ceiling-bat').length + killed('moth-trio-moth').length, 'every kill sounded');
  },
  'bell-tower'(run) {
    const { final, seen } = run, tower = box.VesperLevels.bellTower, bell = tower.entities.find(e => e.type === 'bell');
    const killed = prefix => Object.keys(seen.killedAt).filter(id => id.startsWith(prefix)), s = run.state;
    const warden = tower.entities.find(e => e.type === 'warden'), last = tower.entities.filter(e => e.type === 'lantern').at(-1);
    assert.ok(!final.finished && !has(run, 'bell-greeting'), 'the bell is not rung: he stops on the loft');
    assert.ok(final.y === bell.y && final.x >= last.x && final.x < 2000, 'on the loft, at the last lantern, before x 2000: ' + final.x);
    assert.ok(warden.x - final.x > box.VesperMonsters.warden.tuning.wakeX, 'outside the wake range of the Bell Warden');
    assert.equal(s.monsters.find(m => m.card === 'warden').phase, 'sleep', 'the Warden is asleep');
    assert.deepEqual([...seen.wardenPhases], ['sleep']);
    assert.equal(final.retries, 0, 'never caught, never fell, god mode off');
    assert.ok(!s.god);
    assert.equal(final.checkpoint, tower.entities.filter(e => e.type === 'lantern').length, 'every lantern was lit, one at each stage');
    assert.ok(seen.cloudSeen || seen.underCensers.length > 0, 'went under the thurible');
    assert.ok(seen.underCensers.length > 0 && seen.underCensers.every(c => !c.open && !c.cloud), 'passed under the thurible while it was closed');
    assert.equal(s.monsters.find(m => m.id === 'tower-thurible').hp, 2, 'the thurible was passed, not broken');
    assert.ok(seen.ducked, 'crouched under the Bat ceiling');
    assert.equal(killed('bat-ceiling-bat').length, 4, 'all four bats of the ceiling were put out');
    const gargoyle = s.monsters.find(m => m.id === 'tower-gargoyle');
    for (const phase of ['statue', 'wake', 'windup', 'dive', 'recover', 'rise', 'spent']) assert.ok(phase === 'recover' || seen.gargoylePhases.has(phase), 'the gargoyle was a ' + phase);
    assert.equal(gargoyle.phase, 'spent', 'it woke, dived once and settled again, never touching the courier');
    assert.equal(gargoyle.hp, 3);
    assert.equal(count(run, 'toad-windup'), 1);
  },
  'bell-tower-warden'(run) {
    const { final, seen, state: s } = run, tower = box.VesperLevels.bellTower, bell = tower.entities.find(e => e.type === 'bell'), m = s.monsters.find(x => x.card === 'warden');
    assert.ok(!s.god);
    assert.equal(final.retries, 0, 'never caught, never fell, god mode off');
    for (const phase of ['intro', 'idle', 'slam', 'shards', 'stagger', 'dying', 'dead']) assert.ok(seen.wardenPhases.has(phase), 'the Warden went through ' + phase);
    assert.equal(m.phase, 'dead');
    assert.equal(count(run, 'break-scarab'), 1, 'it began to fall once');
    assert.equal(count(run, 'blast-grenade'), 1, 'and broke once');
    assert.ok(count(run, 'hit-censer') >= 19, 'twenty counted hits (the last one sounds as the fall)');
    assert.ok(final.finished && final.x >= bell.x && final.y === bell.y && has(run, 'bell-greeting'), 'rang the finish bell after the fall');
    assert.equal(final.checkpoint, 6);
  },
  'crypt-guardian'(run) {
    const { final, state: s } = run, crypt = box.VesperLevels.cryptWalk;
    assert.equal(final.retries, 0, 'never touched it');
    assert.equal(s.monsters.find(m => m.id === 'crypt-guardian').hp, 0, 'six knives put it out');
    assert.equal(count(run, 'hit-censer'), 5, 'five hits that it survived');
    assert.equal(count(run, 'break-scarab'), 1, 'and the one that broke it');
    assert.equal(final.checkpoint, 2, 'then on to the next lantern');
    assert.ok(final.x >= crypt.entities.find(e => e.id === 'crypt-lantern-2').x);
  },
  'crypt-mimic'(run) {
    const { final, state: s } = run;
    assert.equal(final.retries, 0, 'caught by none of its hops');
    const m = s.monsters.find(x => x.id === 'crypt-mimic');
    assert.equal(m.state, 'awake');
    assert.equal(m.hp, 0, 'three low knives put it out');
    assert.equal(count(run, 'enemy-wake'), 1, 'it woke once');
    assert.ok(has(run, 'step-stone'), 'it landed from its hop');
    assert.equal(count(run, 'hit-censer'), 2);
    assert.equal(count(run, 'break-scarab'), 1);
    assert.equal(final.checkpoint, 3);
  },
  'crypt-hollow'(run) {
    const { final } = run;
    assert.equal(final.retries, 0);
    assert.ok(has(run, 'enemy-wake'), 'the grave opened');
    assert.equal(count(run, 'break-scarab'), 1, 'the hollow that rose was laid down by one knife');
    assert.equal(final.checkpoint, 4);
  },
  'crypt-thief'(run) {
    const { final, state: s } = run, thief = s.monsters.find(m => m.id === 'crypt-thief'), stub = box.VesperLevels.cryptWalk.platforms.find(p => p.id === 'thief-stub');
    assert.equal(final.retries, 0);
    assert.ok(has(run, 'step-stone'), 'it bolted');
    assert.equal(thief.state, 'dead', 'one knife put it out');
    assert.ok(thief.x < stub.x1, 'it had turned at the stub and run back into the knife');
    assert.ok(has(run, 'lantern-lift') && s.found.includes('crypt-thief-badge'), 'its badge was left and taken');
    assert.ok(has(run, 'bell-greeting'), 'the pickup sounded');
    assert.equal(thief.drop, null);
    assert.ok(final.x > stub.x2 && final.checkpoint === 5, 'over the stub to the next lantern');
  },
  'crypt-censer'(run) {
    const { final, state: s } = run, m = s.monsters.find(x => x.id === 'crypt-censer');
    assert.equal(final.retries, 0, 'no ember touched the courier');
    assert.equal(m.hp, 0, 'three knives while it was open');
    assert.equal(count(run, 'throw-grenade'), 2, 'an ember at the start of the opening and one more');
    assert.equal(count(run, 'break-scarab'), 1);
    assert.ok(!has(run, 'debris-stone'), 'no knife was stopped by a shut lid');
    assert.equal(final.checkpoint, 6);
  },
  'crypt-fiend'(run) {
    const { final, state: s } = run, m = s.monsters.find(x => x.id === 'crypt-fiend'), bell = box.VesperLevels.cryptWalk.entities.find(e => e.type === 'bell');
    assert.equal(final.retries, 0, 'the dive found nobody where it was aimed');
    assert.equal(m.hp, 0, 'five knives while it hung dazed');
    assert.equal(count(run, 'toad-windup'), 1, 'one wind-up');
    assert.ok(count(run, 'enemy-wake') >= 2, 'its wake and its dive (the censer back at the lantern sounds one too)');
    assert.equal(count(run, 'debris-stone'), 1, 'it struck the mark and hung dazed');
    assert.equal(count(run, 'hit-censer'), 4);
    assert.equal(count(run, 'break-scarab'), 1);
    assert.ok(final.finished && final.x >= bell.x && has(run, 'bell-greeting'), 'rang the finish bell');
  },
  'beetle-scarab'(run) {
    const { final, seen, state: s } = run, road = box.VesperLevels.beetleRoad, home = road.entities.find(e => e.id === 'beetle-scarab'), m = s.monsters.find(x => x.id === home.id);
    assert.equal(final.retries, 0, 'it never caught him');
    for (const phase of ['walk', 'curl', 'roll', 'back']) assert.ok(seen.phasesOf[home.id].has(phase), 'it went through ' + phase);
    assert.ok(seen.minXOf[home.id] <= home.x - 400, 'it rolled the length of its roll, past the place he jumped from: ' + seen.minXOf[home.id]);
    assert.equal(m.hp, 0, 'two knives on its back broke it');
    assert.equal(count(run, 'hit-censer'), 1, 'one hit that it survived');
    assert.equal(count(run, 'break-scarab'), 1);
    assert.equal(count(run, 'enemy-wake'), 1, 'it woke once, at the tell');
    assert.equal(final.checkpoint, 1);
  },
  'beetle-small'(run) {
    const { final, seen, state: s } = run, road = box.VesperLevels.beetleRoad, home = road.entities.find(e => e.id === 'beetle-scarablet'), m = s.monsters.find(x => x.id === home.id);
    const wall = road.platforms.find(p => p.id === 'pocket-west');
    assert.equal(final.retries, 0, 'it never caught him');
    for (const phase of ['curl', 'roll', 'back']) assert.ok(seen.phasesOf[home.id].has(phase), 'it went through ' + phase);
    assert.ok(seen.minXOf[home.id] >= wall.x2 + 17 - 1e-6 && seen.minXOf[home.id] <= wall.x2 + 25, 'it rolled into the west wall and no further: ' + seen.minXOf[home.id]);
    assert.ok(has(run, 'debris-stone'), 'the bonk');
    assert.equal(m.hp, 0, 'one knife on its back broke it');
    assert.equal(count(run, 'break-scarab'), 1);
    assert.equal(count(run, 'hit-censer'), 0, 'and nothing else was hurt');
    assert.equal(final.checkpoint, 3, 'on over the east wall to the next lantern');
  },
  'beetle-gap'(run) {
    const { final, seen, state: s } = run, road = box.VesperLevels.beetleRoad, home = road.entities.find(e => e.id === 'beetle-gap-scarab'), m = s.monsters.find(x => x.id === home.id);
    const far = road.platforms.find(p => p.id === 'road-2');
    assert.equal(final.retries, 0, 'never caught, never fell');
    for (const phase of ['curl', 'roll', 'back']) assert.ok(seen.phasesOf[home.id].has(phase), 'it went through ' + phase);
    assert.deepEqual([...seen.bodyYOf[home.id]], [home.y], 'it stayed on its bank');
    assert.ok(Math.abs(seen.minXOf[home.id] - (far.x1 + 23)) < 1e-6, 'it rolled to the edge, and stopped there: ' + seen.minXOf[home.id]);
    assert.equal(m.hp, 2, 'untouched');
    assert.equal(final.checkpoint, 4, 'he is across and at the next lantern');
  },
  'beetle-escort'(run) {
    const { final, seen, state: s } = run, road = box.VesperLevels.beetleRoad, bell = road.entities.find(e => e.type === 'bell');
    const of = id => s.monsters.find(x => x.id === id);
    assert.equal(final.retries, 0, 'neither beetle and not the moth caught him');
    for (const id of ['escort-scarab-1', 'escort-scarablet-1']) for (const phase of ['curl', 'roll', 'back']) assert.ok(seen.phasesOf[id].has(phase), id + ' went through ' + phase);
    assert.ok(seen.phasesOf['escort-moth-1'].has('chase'), 'the moth woke and flew at him');
    assert.deepEqual(['escort-scarab-1', 'escort-moth-1', 'escort-scarablet-1'].map(id => of(id).hp), [0, 0, 0], 'all three were put out');
    assert.equal(count(run, 'hit-moth'), 1, 'the moth by one knife');
    assert.equal(count(run, 'hit-censer'), 1, 'the scarab survived its first hit');
    assert.equal(count(run, 'break-scarab'), 2, 'both beetles broke');
    assert.ok(final.finished && final.x >= bell.x && has(run, 'bell-greeting'), 'rang the finish bell');
  },
  'fall-respawn'(run) {
    const { final, seen } = run;
    assert.equal(final.retries, 2);
    assert.deepEqual(seen.respawns.map(r => r.x), [game.level.start.x, game.level.checkpoint.x],
      'first at the start, then at the checkpoint');
    assert.equal(final.checkpoint, 1);
    assert.equal(final.finished, false);
  },
};

function formatValue(value) { return typeof value === 'string' ? JSON.stringify(value) : String(value); }
function compare(name, actual, expected) {
  assert.equal(actual.rows.length, expected.rows.length, name + ': number of samples');
  actual.rows.forEach((row, n) => row.forEach((value, i) => {
    if (value !== expected.rows[n][i]) {
      assert.fail(name + ' tick ' + row[0] + ' ' + columns[i] + ': expected ' + formatValue(expected.rows[n][i]) +
        ', got ' + formatValue(value));
    }
  }));
  const shared = Math.min(actual.events.length, expected.events.length);
  for (let n = 0; n < shared; ++n) {
    const [tick, id] = actual.events[n], [wantTick, wantId] = expected.events[n];
    if (tick !== wantTick || id !== wantId) {
      assert.fail(name + ' event #' + n + ': expected ' + wantId + ' at tick ' + wantTick + ', got ' + id + ' at tick ' + tick);
    }
  }
  assert.equal(actual.events.length, expected.events.length, name + ': number of events');
  assert.deepEqual(actual.final, expected.final, name + ': final state');
}

// One row per line keeps the committed fixture diffable.
function format(recorded) {
  const entries = Object.entries(recorded).map(([name, r]) =>
    '  ' + JSON.stringify(name) + ': {\n    "final": ' + JSON.stringify(r.final) + ',\n    "events": ' +
    JSON.stringify(r.events) + ',\n    "rows": [\n' + r.rows.map(row => '      ' + JSON.stringify(row)).join(',\n') + '\n    ]\n  }');
  return '{\n  "columns": ' + JSON.stringify(columns) + ',\n  "every": ' + every + ',\n' + entries.join(',\n') + '\n}\n';
}

const runs = Object.fromEntries(Object.keys(scenarios).map(name => [name, play(name)]));
for (const name of Object.keys(scenarios)) {
  test(name + ' reaches its goal', () => goals[name](runs[name]));
}
if (process.env.RECORD) {
  test('record the golden fixture', () => {
    for (const name of Object.keys(scenarios)) goals[name](runs[name]);
    const recorded = Object.fromEntries(Object.entries(runs).map(([name, r]) => [name, { rows: r.rows, events: r.events, final: r.final }]));
    fs.mkdirSync(path.dirname(fixturePath), { recursive: true });
    fs.writeFileSync(fixturePath, format(recorded));
  });
} else {
  const golden = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
  test('the fixture describes the same scenarios and columns', () => {
    assert.deepEqual(golden.columns, columns);
    assert.equal(golden.every, every);
    assert.deepEqual(Object.keys(golden).filter(k => k !== 'columns' && k !== 'every'), Object.keys(scenarios));
  });
  for (const name of Object.keys(scenarios)) {
    test(name + ' matches the golden trace tick for tick', () => compare(name, runs[name], golden[name]));
  }
}
