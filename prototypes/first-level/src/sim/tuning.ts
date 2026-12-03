/**
 * Gameplay tuning. Later tuning changes only this file.
 * Speeds are in sub-units per tick, sizes in world pixels, durations in ticks.
 */

/** Walking speed: 1.25 px per tick. */
export const WALK = 320;
/** Added to `vy` every tick before the move. */
export const GRAVITY = 64;
/** Jump start speed. The hero rises for 18 ticks to 10224 sub-units (39.9 px), about 36 ticks of air time. */
export const JUMP_VY = -1176;
export const MAX_FALL = 1536;
export const CLIMB = 256;

export const HERO_W = 12;
export const HERO_H = 32;
export const HERO_CROUCH_H = 20;

export const START_LIVES = 3;
/** Ticks from a death to the respawn or the game over. */
export const DEATH_TICKS = 90;

/** Spear flight speed: 4 px per tick. */
export const SPEAR_SPEED = 1024;
export const SPEAR_W = 16;
export const SPEAR_H = 3;
/** Ticks a spear stays stuck in a wall before it disappears. */
export const SPEAR_STUCK_TICKS = 120;
/** The golden spear pierces this many enemies before it is spent, and stays stuck twice as long as the spear. */
export const GOLDEN_PIERCE = 3;
export const GOLDEN_STUCK_TICKS = 240;
/** Ticks between two throws. */
export const THROW_COOLDOWN = 12;
/** Knives: 10x3 px, flying straight at 6 px per tick. */
export const KNIFE_W = 10;
export const KNIFE_H = 3;
export const KNIFE_SPEED = 1536;
/** Ticks between two throws of knives. */
export const KNIFE_COOLDOWN = 8;
/** The outer knives of a fan fly 1 px per tick up or down. */
export const KNIFE_SPREAD_VY = 256;
/** Ticks a knife flies before it vanishes (about 84 px at 6 px per tick). */
export const KNIFE_LIFE = 14;
/** Fire flask: 6x6 px, thrown in an arc. It burns where it lands. */
export const FLASK_SIZE = 6;
export const FLASK_VX = 640;
export const FLASK_VY = -768;
/** The fire on the ground: 24x10 px for FLASK_BURN ticks, hitting every FLASK_BURN_INTERVAL ticks. */
export const FLASK_BURN_W = 24;
export const FLASK_BURN_H = 10;
export const FLASK_BURN = 60;
/** Thrown from a jump or fall the flask drops steeply: sideways speed and downward speed in sub-units per tick. */
export const FLASK_AIR_VX = 128;
export const FLASK_AIR_VY = 384;
/** Width in px the fire has spread to on its last tick (it starts at FLASK_BURN_W, centre fixed). */
export const FLASK_SPREAD_W = 48;
export const FLASK_BURN_INTERVAL = 15;
/** Sickle: 10x10 px, thrown diagonally up and forward like a boomerang. It pierces enemies and the hero catches it. */
export const SICKLE_SIZE = 10;
/** Sickle speed on each axis in sub-units per tick (3 px). */
export const SICKLE_SPEED = 768;
/** Ticks the sickle flies out before it turns and comes back along the same line. */
export const SICKLE_OUT = 30;
/** Ticks after which the sickle vanishes at the latest. */
export const SICKLE_LIFE = 90;
/**
 * Throws of the hero that may be in play at once (a knife fan counts once; burning fire and stuck spears not at
 * all, so a spear in a wall frees its slot while it still serves as a platform: with a 12-tick cooldown up to
 * 10 spears, 20 golden ones, can be stuck at once, which makes spear stairs easier to build).
 */
export const MAX_HERO_PROJECTILES = 2;
/** A flying throw of the hero is removed once its centre is farther than this many px from his centre (a little over half a screen). */
export const HERO_THROW_RANGE = 192;

/** Ticks after the throw before the hero can pick a resting lure up again (so he does not catch it at once). */
export const LURE_PICKUP_DELAY = 30;
/** Ticks after its first ground contact before the lure draws the eyes of enemies (used by the enemy effect). */
export const LURE_NOTICE = 20;
/** Ticks a Censer, a Bellbat or a Spire Fiend keeps facing the lure after it noticed it (only the facing, not the behaviour). */
export const LURE_LOOK = 45;
/** Ticks a Hollow keeps walking towards the lure (used by the enemy effect). */
export const LURE_HOLD = 180;
/** Ticks the Bell Warden stares at the lure, once per fight (used by the boss effect). */
export const LURE_STARE = 120;
/** Enemies whose centre is this many px away horizontally (or less) from the lure notice it. */
export const LURE_RANGE_X = 96;
/** Enemies whose centre is this many px away vertically (or less) from the lure notice it. */
export const LURE_RANGE_Y = 48;
/** Size of the thrown rubber chicken, a square in px. */
export const LURE_SIZE = 8;
/** Start speed of the lure toss: 2 px forward and 2.5 px up per tick (an underhand arc, lands 48 to 80 px ahead). */
export const LURE_VX = 512;
export const LURE_VY = 640;
/** Cooldown in ticks after a lure toss. */
export const LURE_COOLDOWN = 12;
/** Most ground bounces before the lure comes to rest. */
export const LURE_MAX_BOUNCES = 2;
/** A bounce keeps this share of the landing speed (numerator over 4 for the fall speed and 2 for the sideways speed). */
export const LURE_BOUNCE_KEEP = 2;
/** A landing slower than this (sub-units per tick) does not bounce: the lure rests. */
export const LURE_MIN_BOUNCE_VY = 256;

/** Knockback when the hero loses his armour: 1.5 px per tick away from the source, then a hop. */
export const KNOCKBACK_VX = 384;
export const KNOCKBACK_VY = -640;
/** Ticks without damage after losing the armour. */
export const INVULN_TICKS = 90;
/** Most armour layers the hero can wear. */
export const ARMOUR_MAX = 2;
/** Score for an armour pickup taken at full armour. */
export const ARMOUR_FULL_SCORE = 500;
/** Edge length of the square pickup boxes, in world pixels. */
export const PICKUP_SIZE = 12;
/** Score for the rubber chicken. */
export const CHICKEN_SCORE = 1;
/** Score for a relic, taken from the floor or out of a chest. */
export const RELIC_SCORE = 1000;
/** Score for a coin. */
export const COIN_SCORE = 50;

/** The Hollow: a spawner wakes when the hero is within this many world pixels horizontally. */
export const HOLLOW_RANGE = 160;
/** First spawn after entering the range: HOLLOW_FIRST_DELAY plus a random 0 to HOLLOW_FIRST_SPREAD - 1 ticks. */
export const HOLLOW_FIRST_DELAY = 30;
export const HOLLOW_FIRST_SPREAD = 60;
/** Ticks a Hollow takes to rise. It is harmless and unhittable for the first HOLLOW_HIDDEN ticks. */
export const HOLLOW_RISE = 40;
export const HOLLOW_HIDDEN = 20;
/** Walking speed: 0.5 px per tick. */
export const HOLLOW_SPEED = 128;
export const HOLLOW_W = 12;
export const HOLLOW_H = 28;
export const HOLLOW_HP = 1;
export const HOLLOW_SCORE = 100;
/** Ticks between the end of one Hollow and the next spawn of the same spawner. */
export const HOLLOW_COOLDOWN = 120;
/** Hollows alive at once, and spawned in total, per spawner. */
export const HOLLOW_MAX_ALIVE = 1;
export const HOLLOW_MAX_TOTAL = 3;
/** A Hollow further than this many world pixels (horizontally) from the hero is removed. */
export const HOLLOW_DESPAWN = 240;

/** The Bellbat: 12x10 px, hangs until the hero is within BELLBAT_TRIGGER px horizontally, then swoops. */
export const BELLBAT_W = 12;
export const BELLBAT_H = 10;
export const BELLBAT_HP = 1;
export const BELLBAT_SCORE = 100;
export const BELLBAT_TRIGGER = 128;
/** Horizontal swoop speed: 1.5 px per tick. */
export const BELLBAT_SPEED = 384;
/** Vertical swing around the centre of the wave (`originY`), in sub-units per unit of the sine table (24 px at +-256). */
export const BELLBAT_SWING = 24;
/** Ticks per step of the sine phase (64 steps, one dip through the throwing line per second). */
export const BELLBAT_PHASE_TICKS = 1;
/** Ticks per step of the sine phase for a summoned (`pass`) Bellbat, as before the drop was added. */
export const BELLBAT_PASS_PHASE_TICKS = 2;
/** Ticks a waking Bellbat takes to drop straight down from its perch to its wave's lowest point (the throwing line). */
export const BELLBAT_DROP = 20;
/** Sine phase a waking Bellbat's swoop starts at: 16 of 64, the lowest point (isin 256), where the drop ends. */
export const BELLBAT_SWOOP_PHASE = 16;
/** A Bellbat further than this many world pixels (horizontally) from the hero is removed. */
export const BELLBAT_DESPAWN = 320;

/** The Censer: 16x20 px. Its cycle only runs while the hero is within CENSER_RANGE px horizontally. */
export const CENSER_W = 16;
export const CENSER_H = 20;
export const CENSER_HP = 3;
export const CENSER_SCORE = 300;
export const CENSER_RANGE = 320;
/** Ticks in each phase of the cycle. Only `open` is vulnerable. */
export const CENSER_CLOSED = 120;
export const CENSER_OPENING = 20;
export const CENSER_OPEN = 60;
export const CENSER_CLOSING = 20;
/** While open it lobs an ember every CENSER_EMBER_INTERVAL ticks, the first one when it opens. */
export const CENSER_EMBER_INTERVAL = 30;
/** Ember: 6x6 px, start speed up, aimed to land at the hero's x after EMBER_FLIGHT ticks (clamped). */
export const EMBER_SIZE = 6;
export const EMBER_VY = -896;
export const EMBER_FLIGHT = 48;
export const EMBER_MAX_VX = 768;

/** The Spire Fiend: 16x18 px flier that ignores tiles. Speeds are sub-units per tick. */
export const FIEND_W = 16;
export const FIEND_H = 18;
export const FIEND_HP = 5;
export const FIEND_SCORE = 1000;
/** Perched until the hero is within this many world pixels horizontally. */
export const FIEND_PERCH_RANGE = 160;
/** Hover target: its centre this far above the hero's top and beside the hero's centre (world pixels). */
export const FIEND_HOVER_ABOVE = 56;
export const FIEND_HOVER_BESIDE = 64;
/** Hover speed cap on each axis. */
export const FIEND_HOVER_SPEED = 512;
/** Dodge: a hero projectile within FIEND_DODGE_RANGE px (Chebyshev, centre to centre) and approaching. */
export const FIEND_DODGE_RANGE = 56;
export const FIEND_DODGE_SPEED = 1024;
export const FIEND_DODGE_TICKS = 12;
/** Minimum ticks between the starts of two dodges. */
export const FIEND_DODGE_COOLDOWN = 40;
/** Dive every FIEND_DIVE_MIN + nextInt(FIEND_DIVE_SPREAD) ticks spent hovering. */
export const FIEND_DIVE_MIN = 100;
export const FIEND_DIVE_SPREAD = 60;
/** Ticks the Fiend holds still, eyes glowing, before a dive. */
export const FIEND_WINDUP = 36;
/** Ticks the Fiend is dazed (still, hittable, cannot dodge) at the end of a dive. */
export const FIEND_DAZED = 60;
/** Dive speed: the larger axis component of the velocity, Chebyshev-normalised. */
export const FIEND_DIVE_SPEED = 1280;
export const FIEND_DIVE_TICKS = 40;

/** Ticks an enemy flashes after taking a hit. */
export const HIT_FLASH_TICKS = 6;

/** The Bell Warden: 40x96 px, 20 hits, only through its weak spot. */
export const BOSS_HP = 20;
export const BOSS_W = 40;
export const BOSS_H = 96;
/** The weak spot: 16x16 px, centred horizontally, its centre BOSS_WEAK_Y px below the top of the body (the art's core). */
export const BOSS_WEAK_SIZE = 16;
export const BOSS_WEAK_Y = 42;
/** Intro ticks; `bossIntro` fires at tick 0 (lightning), BOSS_INTRO_TOLL (bell toll) and BOSS_INTRO_ROAR (roar). */
export const BOSS_INTRO = 150;
export const BOSS_INTRO_TOLL = 40;
export const BOSS_INTRO_ROAR = 120;
/** Phase 1 ticks: idle before each action, the slam's windup, the recovery after a slam or the shards. Phase 2 takes 3/4 of each. */
export const BOSS_IDLE = 50;
export const BOSS_SLAM_WINDUP = 40;
export const BOSS_RECOVER = 30;
/** While idle the boss walks towards the hero at 0.5 px per tick, keeping this many world pixels between them. */
export const BOSS_SPEED = 128;
export const BOSS_KEEP_AWAY = 48;
/** Slam shockwaves: 16x10 px on the floor, 3 px per tick. */
export const SHOCKWAVE_W = 16;
export const SHOCKWAVE_H = 10;
export const SHOCKWAVE_SPEED = 768;
/** Bell shards: 6x6 px, thrown up at SHARD_VY, one at each of these speeds towards the hero's side. */
export const SHARD_SIZE = 6;
export const SHARD_VY = -1024;
export const SHARD_VX = [384, 640, 896] as const;
/** Phase 2 (below half HP): every second cycle ends with a summon of two Bellbats, lasting BOSS_SUMMON ticks. */
export const BOSS_SUMMON = 30;
/** Every BOSS_STAGGER_HITS-th hit staggers the boss for BOSS_STAGGER ticks without attacks. */
export const BOSS_STAGGER_HITS = 5;
export const BOSS_STAGGER = 30;
/** Ticks from the last hit to the level end. */
export const BOSS_DYING = 180;

/** Hit stop: ticks the simulation freezes after an `enemyDie`, an `armourBreak` and every HIT_STOP_BOSS_EVERY-th `bossHit`. */
export const HIT_STOP_ENEMY_DIE = 3;
export const HIT_STOP_ARMOUR_BREAK = 5;
export const HIT_STOP_BOSS_HIT = 8;
export const HIT_STOP_BOSS_EVERY = 5;

/** Score for picking up the kind of weapon already in hand. */
export const WEAPON_REPEAT_SCORE = 100;

/** Continuous crouching ticks on a breaking floor before it gives way. */
export const BREAK_CROUCH_TICKS = 30;
/** Ticks from the first step on a crumbling ledge until it falls. */
export const CRUMBLE_TICKS = 30;

/** Hits of any weapon a cracked wall takes before it breaks. */
export const CRACKED_HP = 3;
/** Half the side of the square an explosion reaches around the barrel's centre, in px. */
export const BLAST_RADIUS = 32;
/** Hits of damage an enemy in the blast takes. */
export const BLAST_DAMAGE = 3;

/** Spikes: a period in ticks, and how many ticks at the end of each period they are out (phase from the world tick). */
export const SPIKES_PERIOD = 120;
export const SPIKES_OUT = 42;
/** Arrow of the arrow trap: 4 px per tick, 12x3 px, its bottom 22 px above the floor (a crouching hero, 20 px, ducks under it). */
export const ARROW_SPEED = 1024;
export const ARROW_W = 12;
export const ARROW_H = 3;
export const ARROW_ABOVE_FLOOR = 22;
/** Ticks until a stepped-on slab can fire again. */
export const ARROW_REARM = 120;
/** Ticks a falling rock wobbles before it drops, and its size in px. */
export const ROCK_WOBBLE = 20;
export const ROCK_SIZE = 12;
/** Hits of damage a falling chandelier does to each enemy it lands on. */
export const CHANDELIER_DAMAGE = 4;

/** The mimic: a 16x12 px chest that sleeps (harmless, cannot be hit) until the hero is within MIMIC_WAKE px, then hops at him. */
export const MIMIC_W = 16;
export const MIMIC_H = 12;
export const MIMIC_HP = 3;
/** Wake distance in px: horizontal, centre to centre, with the hero within MIMIC_WAKE_Y px vertically. */
export const MIMIC_WAKE = 48;
export const MIMIC_WAKE_Y = 32;
/** Ticks the mimic rests on the ground between two hops. */
export const MIMIC_HOP_TICKS = 40;
/** A hop's start speed up and sideways, in sub-units per tick. */
export const MIMIC_HOP_VY = 768;
export const MIMIC_HOP_VX = 256;
export const MIMIC_SCORE = 300;

/** The treasure guardian: a 14x28 px walker that turns at walls and edges and never leaves its room. */
export const GUARDIAN_W = 14;
export const GUARDIAN_H = 28;
export const GUARDIAN_HP = 6;
export const GUARDIAN_SPEED = 128;
/** How far (px) his centre may stray from where he was placed: he never walks out of the chapel's false wall. */
export const GUARDIAN_LEASH = 64;
export const GUARDIAN_SCORE = 1500;

/** The thief: a 12x24 px runner that flees once when the hero comes within THIEF_WAKE px, harmless, one hit. */
export const THIEF_W = 12;
export const THIEF_H = 24;
export const THIEF_WAKE = 160;
export const THIEF_SPEED = 512;
/** A fleeing thief further than this many px (horizontally) from the hero is off screen and gone for good. */
export const THIEF_GONE = 200;
export const THIEF_SCORE = 200;

/** The bell: the 13th toll (a hero projectile on it, or one new chain tile climbed upwards) releases its swarm. */
export const BELL_TOLLS = 13;
/** Bellbats in the swarm, spread this many px apart around the bell, each BELL_SWARM_PHASE ticks further along its wave. */
export const BELL_SWARM = 6;
export const BELL_SWARM_SPREAD = 8;
export const BELL_SWARM_PHASE = 10;
/** A swarm bat sinks from the bell towards its wave at most this many sub-units per tick. */
export const BELL_SWARM_DESCENT = 512;
/** A swarm bat turns round only this many px beyond the hero, so the swarm crosses his throwing line instead of piling on his head. */
export const BELL_SWARM_TURN = 32;
/** A hero farther than this many px (horizontally) from the bell is out of the swarm's reach: it is removed and the bell is back at 12 tolls. */
export const BELL_SWARM_LEASH = 320;
