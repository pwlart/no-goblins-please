class_name HeroBody
extends CharacterBody2D
## Placeholder hero physics in play-plane pixels: run, coyote jump, jump buffer, variable jump height, knockback, death.
## position is the centre of the hit box.

signal died
## A throw leaves the hand: kind is &"spear" or &"torch", hand the fist of the release frame (play-plane pixels).
signal threw(kind: StringName, hand: Vector2)
## Sound events: a foot plants (frames 0 and 4 of the run cycle), the jump leaves the ground, the hero lands, a hit lands on him.
signal stepped
signal jumped
signal landed
signal got_hurt

const LAND_TIME := 0.08
const HURT_TIME := 0.25
const THROW_TIME := 0.4     # the four throw frames at 10 fps
const RELEASE_FRAME := 2    # the throw leaves the hand in the third frame
const STEP_FRAMES := [0, 4]  # run frames in which a foot plants (the planted foot jumps forward there in HeroFrames.stance_step)

var facing := 1
var hp := HeroTuning.MAX_HP
var state: StringName = &"stand"
var floor_id := ""          # id of the floor segment under the hero ("" in the air)
var invuln := 0.0           # s of invulnerability left
var _coyote := 0.0
var _buffer := 0.0
var _jump_was_down := false
var _state_time := 0.0
var spear_cd := 0.0         # s until the next spear may be thrown
var torch_cd := 0.0
var _throw_pending := false
var _spear_was_down := false
var _torch_was_down := false
var _run_frame := -1

func _ready() -> void:
	var cs := CollisionShape2D.new()
	var rect := RectangleShape2D.new()
	rect.size = HeroTuning.HITBOX
	cs.shape = rect
	add_child(cs)
	floor_snap_length = 6.0

func _physics_process(delta: float) -> void:
	_state_time += delta
	if state == &"dead":
		return
	invuln = maxf(0.0, invuln - delta)
	spear_cd = maxf(0.0, spear_cd - delta)
	torch_cd = maxf(0.0, torch_cd - delta)
	var hurt_locked := state == &"hurt" and _state_time < HURT_TIME
	var dir := 0.0 if hurt_locked else Input.get_axis("move_left", "move_right")
	var jump_down := Input.is_action_pressed("jump") and not hurt_locked
	var was_on_floor := is_on_floor()

	# gravity, with a short hang near the apex while the key is held
	var g := HeroTuning.gravity()
	if jump_down and absf(velocity.y) < g * HeroTuning.APEX_HANG * 0.5:
		g *= 0.5
	velocity.y = minf(velocity.y + g * delta, HeroTuning.MAX_FALL)

	_coyote = HeroTuning.COYOTE if was_on_floor else maxf(0.0, _coyote - delta)
	if jump_down and not _jump_was_down:
		_buffer = HeroTuning.JUMP_BUFFER
	else:
		_buffer = maxf(0.0, _buffer - delta)
	if _buffer > 0.0 and _coyote > 0.0:
		velocity.y = HeroTuning.jump_velocity()
		_buffer = 0.0
		_coyote = 0.0
		jumped.emit()
	if _jump_was_down and not jump_down and velocity.y < 0.0:
		velocity.y *= HeroTuning.JUMP_CUT
	_jump_was_down = jump_down

	if not hurt_locked:
		velocity.x = dir * HeroTuning.RUN_SPEED
		if dir != 0.0 and not _is_throw(state):
			facing = 1 if dir > 0.0 else -1
	_start_throws(hurt_locked)
	move_and_slide()
	_update_floor_id()
	_update_state(was_on_floor, dir)
	_emit_step()
	_release_throw()
	if hp <= 0 or position.y > Floors.DEATH_Y:
		_die()

func _update_floor_id() -> void:
	floor_id = ""
	if not is_on_floor():
		return
	for i in get_slide_collision_count():
		var c := get_slide_collision(i)
		if c.get_normal().y < -0.7 and c.get_collider().has_meta("floor_id"):
			floor_id = c.get_collider().get_meta("floor_id")
			return

func _set_state(s: StringName) -> void:
	if s != state:
		state = s
		_state_time = 0.0
		if s == &"land":
			landed.emit()

## Emits stepped when the run cycle enters a foot-plant frame.
func _emit_step() -> void:
	if state != &"run" or not is_on_floor():
		_run_frame = -1
		return
	var f := HeroFrames.frame_index(&"run", state, _state_time, velocity.y)
	if f != _run_frame and f in STEP_FRAMES:
		stepped.emit()
	_run_frame = f

func _update_state(was_on_floor: bool, dir: float) -> void:
	if state == &"hurt" and _state_time < HURT_TIME:
		return
	if _is_throw(state) and _state_time < THROW_TIME:
		return
	if not is_on_floor():
		_set_state(&"jump" if velocity.y < 0.0 else &"fall")
	elif not was_on_floor and state == &"fall":
		_set_state(&"land")
	elif state == &"land" and _state_time < LAND_TIME and dir == 0.0:
		pass
	else:
		_set_state(&"run" if absf(velocity.x) > 1.0 else &"stand")

func _is_throw(s: StringName) -> bool:
	return s == &"throw_spear" or s == &"throw_torch"

## Starts a throw on a fresh key press when its cooldown is over (a throw in progress is only interrupted after its release).
func _start_throws(hurt_locked: bool) -> void:
	var spear_down := Input.is_action_pressed("throw_spear")
	var torch_down := Input.is_action_pressed("throw_torch")
	var spear_pressed := spear_down and not _spear_was_down
	var torch_pressed := torch_down and not _torch_was_down
	_spear_was_down = spear_down
	_torch_was_down = torch_down
	if hurt_locked or state == &"dead" or _throw_pending:
		return
	if spear_pressed and spear_cd <= 0.0 and get_tree().get_nodes_in_group(&"spear_flying").size() < Throws.SPEAR_MAX:
		spear_cd = Throws.SPEAR_COOLDOWN
		_begin_throw(&"throw_spear")
	elif torch_pressed and torch_cd <= 0.0:
		torch_cd = Throws.TORCH_COOLDOWN
		_begin_throw(&"throw_torch")

func _begin_throw(s: StringName) -> void:
	state = s
	_state_time = 0.0
	_throw_pending = true

## Lets the throw leave the hand when the release frame shows; a hit or death before that cancels it.
func _release_throw() -> void:
	if not _throw_pending:
		return
	if not _is_throw(state):
		_throw_pending = false
		return
	var anim := HeroFrames.anim_for(state)
	if HeroFrames.frame_index(anim, state, _state_time, velocity.y) >= RELEASE_FRAME:
		_throw_pending = false
		threw.emit(&"spear" if state == &"throw_spear" else &"torch", hand_point())

func hurt(dmg: int, from_x: float) -> void:
	if state == &"dead" or invuln > 0.0:
		return
	hp = maxi(0, hp - dmg)
	invuln = HeroTuning.HURT_INVULN
	var side := 1.0 if position.x >= from_x else -1.0
	velocity = Vector2(HeroTuning.KNOCKBACK.x * side, HeroTuning.KNOCKBACK.y)
	_set_state(&"hurt")
	if hp > 0:
		got_hurt.emit()   # a killing blow is the death sound only
	if hp <= 0:
		_die()

func _die() -> void:
	if state == &"dead":
		return
	state = &"dead"
	_state_time = 0.0
	velocity = Vector2.ZERO
	died.emit()

func respawn(at: Vector2) -> void:
	position = at
	velocity = Vector2.ZERO
	hp = HeroTuning.MAX_HP
	invuln = 0.0
	floor_id = ""
	_coyote = 0.0
	_buffer = 0.0
	spear_cd = 0.0
	torch_cd = 0.0
	_throw_pending = false
	_run_frame = -1
	state = &"fall"
	_state_time = 0.0

## Seconds the body has been in its current state.
func state_time() -> float:
	return _state_time

## Hand of the current sprite frame in play-plane pixels.
func hand_point() -> Vector2:
	return HeroFrames.hand_world(position, facing, state, _state_time, velocity.y)
