class_name PlayWorld
extends Node2D
## The invisible 2D play space: floors, hero, camera pan, respawn. Draws nothing itself.

signal reset_requested

const FLOORS_PATH := "res://data/floors.json"
const RESPAWN_DELAY := 0.8

var hero: HeroBody
var pan_px := 0.0
var enemies: Array[Area2D] = []   # living enemies; a defeated one leaves the list and stays gone
var segments: Array[Dictionary] = []
var checkpoint := 0
var _respawn_timer := -1.0

func _ready() -> void:
	segments = Floors.load_file(FLOORS_PATH)
	Floors.build(self, segments)
	hero = HeroBody.new()
	add_child(hero)
	hero.died.connect(func(): _respawn_timer = RESPAWN_DELAY)
	hero.threw.connect(_on_threw)
	_connect_hero_sounds()
	var toad := Toad.new()
	toad.hero = hero
	toad.defeated.connect(func(): enemies.erase(toad))
	toad.cue.connect(func(sound: String): _sound(sound, toad.position))
	add_child(toad)
	enemies.append(toad)
	var candle := CandleMonster.new()
	candle.hero = hero
	candle.defeated.connect(func(): enemies.erase(candle))
	candle.cue.connect(func(sound: String): _sound(sound, candle.position))
	add_child(candle)
	enemies.append(candle)
	reset()

## Puts the hero on the active respawn point, clears the throws and puts living enemies back on their perch.
func reset() -> void:
	for c in get_children():
		if c is Spear or c is ThrownTorch:
			remove_child(c)
			c.queue_free()
	for e in enemies:
		e.reset()
	var p: Vector2 = Checkpoints.POINTS[checkpoint]
	hero.respawn(p + Vector2(0, -HeroTuning.HITBOX.y * 0.5 - 1.0))
	_respawn_timer = -1.0
	reset_requested.emit()

func _physics_process(delta: float) -> void:
	checkpoint = Checkpoints.active_index(checkpoint, hero.position, hero.floor_id)
	pan_px = CameraFollow.next_pan(pan_px, hero.position.x, delta)
	if _respawn_timer >= 0.0:
		_respawn_timer -= delta
		if _respawn_timer < 0.0:
			reset()

## Spawns what the hero throws. A throw that would start inside a wall (hand behind it) starts in front of it.
func _on_threw(kind: StringName, hand: Vector2) -> void:
	# the spear leaves ahead of the fist (the held spear is drawn there), the torch at its stem centre above the fist
	var from := hand + Vector2(hero.facing * HeroView.SPEAR_GRIP_AHEAD, 0.0) if kind == &"spear" else hand + Vector2(0.0, -HeroView.GRIP_LIFT)
	var space := get_world_2d().direct_space_state
	if kind == &"spear":
		# sweep hero -> spear tip: a wall in between puts the whole spear in front of it, tip at the wall
		var half := Vector2(hero.facing * Spear.LENGTH * 0.5, 0.0)
		var hit := Throws.terrain_hit(space, hero.position, from + half)
		if not hit.is_empty():
			from = hit["position"] - half - Vector2(hero.facing, 0.0)
	else:
		var hit := Throws.terrain_hit(space, hero.position, from)
		if not hit.is_empty():
			from = hit["position"] + hit["normal"] * (ThrownTorch.RADIUS + 1.0)
	if kind == &"spear":
		var spear := Spear.launch(from, hero.facing)
		spear.hit_enemy.connect(func(_e: Node, _d: int, _i: bool): _sound("spear_hit", spear.position))
		spear.struck.connect(func(): _sound("spear_stick", spear.position))
		add_child(spear)
		_sound("spear_throw", hand)
	else:
		var torch := ThrownTorch.launch(from, hero.facing, hero)
		torch.touched_down.connect(func(): _sound("torch_land", torch.position))
		add_child(torch)
		_sound("torch_throw", hand)

## Offset of a play-plane point from the screen centre (what Sfx.gain_for takes).
func screen_offset(p: Vector2) -> Vector2:
	return Vector2(p.x - (pan_px + CameraFollow.SCREEN_HALF_PX), p.y - LayerMath.PX_H * 0.5)

## Plays a sound at a play-plane point.
func _sound(name: String, at: Vector2) -> void:
	Sfx.play(self, name, screen_offset(at))

func _connect_hero_sounds() -> void:
	hero.stepped.connect(func(): _sound("step", hero.position))
	hero.jumped.connect(func(): _sound("jump", hero.position))
	hero.landed.connect(func(): _sound("land", hero.position))
	hero.got_hurt.connect(func(): _sound("hero_hurt", hero.position))
	hero.died.connect(func(): _sound("hero_die", hero.position))
