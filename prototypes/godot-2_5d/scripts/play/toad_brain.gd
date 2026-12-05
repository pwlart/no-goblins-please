class_name ToadBrain
extends RefCounted
## Behaviour of the winged toad as a pure state machine (no node): stone on its perch until the hero comes near, wakes,
## hovers over the hero, dives in an arc at the hero's position every 2 to 3 s, rises again. Three hit points.
## States: statue, wake, hover, dive, rise, hurt, dead. step() returns the new position (play-plane px, y down).

const WAKE_DIST := 700.0
const WAKE_S := 0.8
const HOVER_Y := Vector2(250, 400)      # height over the hero, min and max
const DIVE_EVERY := Vector2(2.0, 3.0)   # s from one dive start to the next
const MAX_HP := 3
const PERCH := Vector2(3560, 430)
const DIVE_S := 0.9           # duration of one dive
const HURT_S := 0.35
const DEAD_S := 2.0           # s of falling, then the toad is gone
const FOLLOW_RATE := 2.2      # 1/s: how quickly the hover point is approached
const MAX_SPEED := 380.0      # px/s while hovering
const RISE_SPEED := 470.0     # px/s after a dive or a hit
const RISE_DONE_PX := 24.0    # distance to the hover point at which the rise ends
const SWOOP_S := 0.4          # s the toad glides on at hero height after a dive before it climbs (a window for a spear)
const SWOOP_DECAY := 3.0      # 1/s: how quickly that glide slows down
const SWOOP_LIFT := 90.0      # px/s upwards during the glide
const BOB_PX := 10.0
const BOB_HZ := 0.9
const SWAY_PX := 90.0         # slow sideways drift around the point above the hero
const GRAVITY := 1700.0
const DEAD_POP := -160.0      # px/s upwards when the last hit lands

var state: StringName = &"statue"
var pos := PERCH
var state_time := 0.0         # s since the state began
var gone := false             # fell out of the world: remove the node
var hp: int:
	get:
		return _health.hp
var dive_from := Vector2.ZERO
var dive_to := Vector2.ZERO

var _health := Health.new(MAX_HP, 0.0)
var _rng := RandomNumberGenerator.new()
var _seed: int
var _clock := 0.0
var _dive_in := 0.0
var _hover_h := 300.0
var _vy := 0.0
var _swoop := Vector2.ZERO

func _init(rng_seed: int) -> void:
	_seed = rng_seed
	reset()

func reset() -> void:
	_rng.seed = _seed
	_health.reset()
	state = &"statue"
	pos = PERCH
	state_time = 0.0
	gone = false
	_clock = 0.0
	_vy = 0.0
	_swoop = Vector2.ZERO
	_dive_in = 0.0

func _enter(s: StringName) -> void:
	state = s
	state_time = 0.0

## Advances by dt seconds; hero_pos is the hero's centre. Returns the new position.
func step(dt: float, hero_pos: Vector2) -> Vector2:
	_clock += dt
	state_time += dt
	if state != &"statue" and state != &"wake" and state != &"dead":
		_dive_in -= dt
	match state:
		&"statue":
			if pos.distance_to(hero_pos) < WAKE_DIST:
				_enter(&"wake")
		&"wake":
			if state_time >= WAKE_S:
				_pick_hover()
				_dive_in = _rng.randf_range(DIVE_EVERY.x, DIVE_EVERY.y)
				_swoop = Vector2.ZERO
				_enter(&"rise")   # climbs from the perch to the hover point; hover starts once it is there
		&"hover":
			_follow(dt, hero_pos, MAX_SPEED)
			if _dive_in <= 0.0:
				_start_dive(hero_pos)
		&"dive":
			var s := clampf(state_time / DIVE_S, 0.0, 1.0)
			pos = _dive_point(s)
			if state_time >= DIVE_S:
				_pick_hover()
				_swoop = 2.0 * (dive_to - _dive_control()) / DIVE_S   # the arc's end tangent
				_enter(&"rise")
		&"rise":
			var target := _hover_point(hero_pos)
			if state_time < SWOOP_S:
				_swoop *= exp(-SWOOP_DECAY * dt)
				pos += (_swoop + Vector2(0.0, -SWOOP_LIFT)) * dt
			else:
				pos = pos.move_toward(target, RISE_SPEED * dt)
			if pos.distance_to(target) <= RISE_DONE_PX:
				_enter(&"hover")
		&"hurt":
			pos.y -= 40.0 * dt   # a small jolt upwards
			if state_time >= HURT_S:
				_enter(&"rise")
		&"dead":
			_vy += GRAVITY * dt
			pos.y += _vy * dt
			if state_time >= DEAD_S:
				gone = true
	return pos

## Applies dmg (1 for a spear, 2 for a torch). Three hit points; a hit wakes the statue.
func take_hit(dmg: int) -> void:
	if state == &"dead" or gone:
		return
	_health.hit(dmg, _clock)
	if _health.dead():
		_vy = DEAD_POP
		_enter(&"dead")
	elif state == &"statue":
		_enter(&"wake")
	elif state != &"wake":
		_enter(&"hurt")

func _pick_hover() -> void:
	_hover_h = _rng.randf_range(HOVER_Y.x, HOVER_Y.y)

func _hover_point(hero_pos: Vector2) -> Vector2:
	var sway := sin(_clock * 0.7) * SWAY_PX
	var bob := sin(_clock * TAU * BOB_HZ) * BOB_PX
	return Vector2(hero_pos.x + sway, hero_pos.y - _hover_h + bob)

func _follow(dt: float, hero_pos: Vector2, max_speed: float) -> void:
	var d := _hover_point(hero_pos) - pos
	var move := d * (1.0 - exp(-FOLLOW_RATE * dt))
	if move.length() > max_speed * dt:
		move = move.normalized() * max_speed * dt
	pos += move

func _start_dive(hero_pos: Vector2) -> void:
	dive_from = pos
	dive_to = hero_pos
	_dive_in = _rng.randf_range(DIVE_EVERY.x, DIVE_EVERY.y)
	_enter(&"dive")

func _dive_control() -> Vector2:
	return Vector2(lerpf(dive_from.x, dive_to.x, 0.25), lerpf(dive_from.y, dive_to.y, 0.8))

## Quadratic arc from dive_from to dive_to: plunges steeply first, flattens out through the target.
func _dive_point(s: float) -> Vector2:
	var c := _dive_control()
	var a := dive_from.lerp(c, s)
	var b := c.lerp(dive_to, s)
	return a.lerp(b, s)
