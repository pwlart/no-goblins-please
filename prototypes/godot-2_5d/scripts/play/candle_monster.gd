class_name CandleMonster
extends Area2D
## The candle monster: a CandleBrain moves it along the middle bridge, a painted frame of art/enemies/candle_sheet.png shows it
## (graded like the hero). In groups "enemy" and "ignitable" (take_hit(damage, ignites)); touching the hero costs him one hit
## point. A torch sets its wax alight: a painted flame and a warm light sit on the candle while it burns.

signal defeated   # at the last spear hit, or the moment a torch sets it alight (it is doomed then)
signal cue(sound: String)   # a sound for the world to play at the monster (Sfx name): footsteps, catching fire, dying

const SHEET_PATH := "res://art/enemies/candle_sheet.png"
const TABLE_PATH := "res://art/enemies/candle_frames.json"
const BODY_SIZE := Vector2(130.0, 120.0)   # hit box of the body
const BODY_OFFSET := Vector2(0.0, -70.0)   # its centre relative to the brain position (the feet)
const FLAME_INTO_HEAD := 25.0              # the flame base sits this far below the top of the head (on the wax)
const STATE_ANIM := {&"walk": &"walk", &"hurt": &"hurt", &"burning": &"burn", &"dead": &"dead"}

static var _table: Dictionary = {}

var brain := CandleBrain.new()
var hero: HeroBody
var quad: MeshInstance3D
var view_mat: ShaderMaterial
var fire: TorchVisual
var _doomed_handled := false
var _last_state: StringName = &"walk"
var _step_frame := -1

static func table() -> Dictionary:
	if _table.is_empty():
		var f := FileAccess.open(TABLE_PATH, FileAccess.READ)
		if f != null:
			_table = JSON.parse_string(f.get_as_text())
	return _table

## Height of the flame base above the feet for a frame: the head top of that frame (it sinks while burning) plus FLAME_INTO_HEAD.
static func flame_up(anim: StringName, i: int) -> float:
	var d: Dictionary = table()[anim]
	return float(d["foot_y"]) - float(d["head"][i][1]) - FLAME_INTO_HEAD

static func anim_for(state: StringName) -> StringName:
	return STATE_ANIM.get(state, &"walk")

## Frame of an animation for a state time: walk and burn loop, hurt holds, dead plays once and holds its last frame.
static func frame_index(anim: StringName, state_time: float) -> int:
	var d: Dictionary = table()[anim]
	var n := int(d["frames"])
	var i := int(maxf(state_time, 0.0) * float(d["fps"]))
	if anim == &"walk" or anim == &"burn":
		return i % n
	return mini(i, n - 1)

func _ready() -> void:
	collision_layer = Throws.ENEMY_LAYER
	collision_mask = 0
	monitoring = false
	add_to_group(&"enemy")
	add_to_group(&"ignitable")
	var cs := CollisionShape2D.new()
	var rect := RectangleShape2D.new()
	rect.size = BODY_SIZE
	cs.shape = rect
	cs.position = BODY_OFFSET
	add_child(cs)
	position = brain.pos
	_build_view()

func _build_view() -> void:
	var sheet: Texture2D = load(SHEET_PATH)
	view_mat = ShaderMaterial.new()
	view_mat.shader = Shader.new()
	view_mat.shader.code = HeroView.SHADER
	view_mat.set_shader_parameter("sheet", sheet)
	var size := Vector2(table()["walk"]["size"][0], table()["walk"]["size"][1])
	var mesh := QuadMesh.new()
	mesh.size = size * LayerMath.px_unit(TorchVisual.PLANE_D)
	quad = MeshInstance3D.new()
	quad.mesh = mesh
	quad.material_override = view_mat
	quad.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	quad.layers = 1
	add_child(quad)

func take_hit(damage: int, ignites: bool) -> void:
	brain.take_hit(damage, ignites)
	_after_brain()

func reset() -> void:
	brain.reset()
	_last_state = &"walk"
	_step_frame = -1
	_doomed_handled = false
	collision_layer = Throws.ENEMY_LAYER
	for g in [&"enemy", &"ignitable"]:
		if not is_in_group(g):
			add_to_group(g)
	_put_out()
	position = brain.pos

func _physics_process(delta: float) -> void:
	position = brain.step(delta, hero.position + Vector2(0.0, HeroTuning.HITBOX.y * 0.5) if hero != null else Vector2.INF)   # the hero's feet
	_after_brain()
	if hero != null and brain.state != &"dead" and touches(hero):
		hero.hurt(1, global_position.x)

## Whether the monster's body overlaps the hero's hit box.
func touches(body: HeroBody) -> bool:
	var mine := Rect2(position + BODY_OFFSET - BODY_SIZE * 0.5, BODY_SIZE)
	var theirs := Rect2(body.position - HeroTuning.HITBOX * 0.5, HeroTuning.HITBOX)
	return mine.intersects(theirs)

func _after_brain() -> void:
	_emit_cues()
	if (brain.state == &"burning" or brain.state == &"dead") and not _doomed_handled:
		_doomed_handled = true
		collision_layer = 0   # no more hits
		remove_from_group(&"enemy")
		remove_from_group(&"ignitable")
		defeated.emit()   # the world drops it at once, so a reset during the burn or the death cannot revive it
	if brain.state == &"dead":
		_put_out()
	if brain.gone:
		queue_free()

## Emits cue for a new state and for each foot plant (frames 0 and half way of the walk loop) while it walks or scrambles.
func _emit_cues() -> void:
	if brain.state != _last_state:
		_last_state = brain.state
		_step_frame = -1
		var c := Sfx.candle_cue(brain.state)
		if c != "":
			cue.emit(c)
	if brain.state == &"walk" or brain.state == &"burning":
		var anim := anim_for(brain.state)
		var n := int(table()[anim]["frames"])
		var f := frame_index(anim, brain.state_time)
		if f != _step_frame and f % maxi(1, n / 2) == 0:
			cue.emit("candle_step")
		_step_frame = f

func _put_out() -> void:
	if fire != null:
		fire.queue_free()
		fire = null

func _process(_delta: float) -> void:
	if quad == null:
		return
	var world := get_parent() as PlayWorld
	var pan := world.pan_px if world != null else 0.0
	var anim := anim_for(brain.state)
	var d: Dictionary = table()[anim]
	var i := frame_index(anim, brain.state_time)
	var size := Vector2(d["size"][0], d["size"][1])
	var sheet_size: Vector2 = (view_mat.get_shader_parameter("sheet") as Texture2D).get_size()
	view_mat.set_shader_parameter("rect", Vector4(i * size.x / sheet_size.x, int(d["row"]) * size.y / sheet_size.y, size.x / sheet_size.x, size.y / sheet_size.y))
	view_mat.set_shader_parameter("flip", 1.0 if brain.facing > 0 else 0.0)   # the sheet faces left
	HeroView.set_grade(view_mat, pan)
	var centre := position + Vector2(0.0, -(float(d["foot_y"]) - size.y * 0.5))
	quad.position = TorchVisual.world_at(centre, pan)
	if brain.state == &"burning":
		if fire == null:
			fire = TorchVisual.new()
			fire.shadows = false
			add_child(fire)
			fire.stem.visible = false
		var flame_base := position + Vector2(0.0, -flame_up(anim, i))
		var fade := clampf(brain.state_time / 0.25, 0.0, 1.0)
		fire.fade = fade
		fire.place(flame_base - TorchVisual.FLAME_OFS, 0.0, brain.state_time, pan)
