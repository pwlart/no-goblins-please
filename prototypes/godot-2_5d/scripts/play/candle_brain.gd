class_name CandleBrain
extends RefCounted
## Behaviour of the candle monster as a pure state machine (no node): it walks back and forth on the middle bridge and turns
## at the ends of its patrol. Two hit points against spears; a torch hit sets its wax alight, it burns for BURN_S and dies.
## States: walk, hurt, burning, dead. step() returns the new position (play-plane px, y down).

const SPEED := 100.0
const MAX_HP := 2
const BURN_S := 1.5
const PATROL := Vector2(1480, 2200)   # x range on floor 5 (monastery part)
const FLOOR_Y := 644.0                # floor 5: the monster's feet are on this line
const CHASE_RANGE := 450.0              # px: closer than this (horizontally) it walks at the hero
const CHASE_BAND := 60.0                # px: the hero's y must be this close to the monster's floor
const START_X := 1840.0
const HURT_S := 0.3
const DEAD_S := 1.2                   # s of the death animation, then the node is gone
const BURN_SPEED_FACTOR := 1.6        # it scrambles faster while burning

var state: StringName = &"walk"
var pos := Vector2(START_X, FLOOR_Y)
var facing := -1                      # -1 = left (the sheet faces left), 1 = right
var state_time := 0.0                 # s since the state began
var gone := false                     # death animation over: remove the node
var hp: int:
	get:
		return _health.hp

var _health := Health.new(MAX_HP, 0.0)
var _clock := 0.0

func _init() -> void:
	reset()

func reset() -> void:
	_health.reset()
	state = &"walk"
	pos = Vector2(START_X, FLOOR_Y)
	facing = -1
	state_time = 0.0
	gone = false
	_clock = 0.0

func _enter(s: StringName) -> void:
	state = s
	state_time = 0.0

## Advances by dt seconds. Returns the new position. hero_pos (play-plane px, Vector2.INF = unknown) makes a walking
## monster turn toward a hero on its floor within CHASE_RANGE.
func step(dt: float, hero_pos := Vector2.INF) -> Vector2:
	_clock += dt
	state_time += dt
	match state:
		&"walk":
			_walk(SPEED * dt, _face_hero(hero_pos))
		&"burning":
			_walk(SPEED * BURN_SPEED_FACTOR * dt)
			if state_time >= BURN_S:
				_enter(&"dead")
		&"hurt":
			if state_time >= HURT_S:
				_enter(&"walk")
		&"dead":
			if state_time >= DEAD_S:
				gone = true
	return pos

## Turns toward a hero in range; returns whether it is chasing him.
func _face_hero(hero_pos: Vector2) -> bool:
	if hero_pos.is_finite() and absf(hero_pos.y - pos.y) <= CHASE_BAND and absf(hero_pos.x - pos.x) <= CHASE_RANGE:
		if absf(hero_pos.x - pos.x) > 1.0:
			facing = 1 if hero_pos.x > pos.x else -1
		return true
	return false

## chasing: at a patrol end it waits there facing the hero instead of turning away.
func _walk(dx: float, chasing := false) -> void:
	pos.x += float(facing) * dx
	if pos.x <= PATROL.x:
		pos.x = PATROL.x
		if not chasing:
			facing = 1
	elif pos.x >= PATROL.y:
		pos.x = PATROL.y
		if not chasing:
			facing = -1

## Applies dmg (1 for a spear, 2 for a torch); ignites is true for a torch. A spear leaves it hurt, the last spear hit
## kills it at once, a torch sets it alight (burning, then dead after BURN_S).
func take_hit(dmg: int, ignites: bool) -> void:
	if state == &"dead" or state == &"burning" or gone:
		return
	if ignites:
		_health.hit(_health.hp, _clock)   # doomed: no more hit points, the flames do the rest
		_enter(&"burning")
		return
	_health.hit(dmg, _clock)
	_enter(&"dead" if _health.dead() else &"hurt")
