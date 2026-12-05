class_name Toad
extends Area2D
## The winged toad: a ToadBrain moves it, a painted frame of art/enemies/toad_sheet.png shows it (graded like the hero).
## In group "enemy" (take_hit(damage, ignites)); touching the hero costs him one hit point.

signal defeated   # when the last hit lands (the node keeps falling for DEAD_S, then frees itself)
signal cue(sound: String)   # a sound for the world to play at the toad (Sfx name): state starts and wing beats

const SHEET_PATH := "res://art/enemies/toad_sheet.png"
const TABLE_PATH := "res://art/enemies/toad_frames.json"
const BODY_SIZE := Vector2(130.0, 100.0)    # hit box of the body
const BODY_OFFSET := Vector2(0.0, -25.0)    # its centre relative to the brain position
const FOOT_BELOW := 46.0    # the cell's foot line is drawn this far below the brain position (statue stands on the tower)
const DIVE_FLAP_S := 0.35   # s into a dive until the second dive frame
const RNG_SEED := 7
const STATE_ANIM := {
	&"statue": &"statue", &"wake": &"wake", &"hover": &"fly", &"rise": &"fly", &"dive": &"dive",
	&"hurt": &"hurt", &"dead": &"dead",
}

static var _table: Dictionary = {}

var brain := ToadBrain.new(RNG_SEED)
var hero: HeroBody
var quad: MeshInstance3D
var view_mat: ShaderMaterial
var _dead_handled := false
var _last_state: StringName = &"statue"
var _wing := -1   # index of the wing beat last heard in the current flying state

static func table() -> Dictionary:
	if _table.is_empty():
		var f := FileAccess.open(TABLE_PATH, FileAccess.READ)
		if f != null:
			_table = JSON.parse_string(f.get_as_text())
	return _table

static func anim_for(state: StringName) -> StringName:
	return STATE_ANIM.get(state, &"statue")

## Frame of an animation for a brain state: fly loops, wake and dead play once and hold, dive switches after DIVE_FLAP_S.
static func frame_index(anim: StringName, state_time: float) -> int:
	var d: Dictionary = table()[anim]
	var n := int(d["frames"])
	if anim == &"dive":
		return 0 if state_time < DIVE_FLAP_S else mini(1, n - 1)
	var i := int(maxf(state_time, 0.0) * float(d["fps"]))
	if anim == &"fly":
		return i % n
	return mini(i, n - 1)

func _ready() -> void:
	collision_layer = Throws.ENEMY_LAYER
	collision_mask = 0
	monitoring = false
	add_to_group(&"enemy")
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
	var size := Vector2(table()["statue"]["size"][0], table()["statue"]["size"][1])
	var mesh := QuadMesh.new()
	mesh.size = size * LayerMath.px_unit(TorchVisual.PLANE_D)
	quad = MeshInstance3D.new()
	quad.mesh = mesh
	quad.material_override = view_mat
	quad.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	quad.layers = 1
	add_child(quad)

func take_hit(damage: int, _ignites: bool) -> void:
	brain.take_hit(damage)
	_after_brain()

func reset() -> void:
	brain.reset()
	_last_state = &"statue"
	_wing = -1
	_dead_handled = false
	collision_layer = Throws.ENEMY_LAYER
	if not is_in_group(&"enemy"):
		add_to_group(&"enemy")
	position = brain.pos

func _physics_process(delta: float) -> void:
	if hero == null:
		return
	position = brain.step(delta, hero.position)
	_after_brain()
	if brain.state in [&"hover", &"dive", &"rise", &"hurt"] and touches(hero):
		hero.hurt(1, global_position.x)

## Whether the toad's body overlaps the hero's hit box.
func touches(body: HeroBody) -> bool:
	var mine := Rect2(position + BODY_OFFSET - BODY_SIZE * 0.5, BODY_SIZE)
	var theirs := Rect2(body.position - HeroTuning.HITBOX * 0.5, HeroTuning.HITBOX)
	return mine.intersects(theirs)

func _after_brain() -> void:
	_emit_cues()
	if brain.state == &"dead" and not _dead_handled:
		_dead_handled = true
		collision_layer = 0   # no more hits, no more contact damage
		remove_from_group(&"enemy")
		defeated.emit()   # defeated at once: the world drops it, so a reset during the death fall cannot revive it
	if brain.gone:
		queue_free()

## Emits cue for a new state and for each wing beat (frame 0 of the fly loop) while it hovers or rises.
func _emit_cues() -> void:
	if brain.state != _last_state:
		_last_state = brain.state
		_wing = -1
		var c := Sfx.toad_cue(brain.state)
		if c != "":
			cue.emit(c)
	if brain.state == &"hover" or brain.state == &"rise":
		var d: Dictionary = table()[&"fly"]
		var i := int(brain.state_time * float(d["fps"]))
		if i != _wing and i % int(d["frames"]) == 0:
			cue.emit("wing")
		_wing = i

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
	var toward := hero.position.x if hero != null else position.x - 1.0
	if brain.state == &"dive":
		toward = brain.dive_to.x
	if absf(toward - position.x) > 8.0:   # the sheet faces left: mirror when the target is to the right
		view_mat.set_shader_parameter("flip", 1.0 if toward > position.x else 0.0)
	HeroView.set_grade(view_mat, pan)
	var centre := position + Vector2(0.0, FOOT_BELOW - (float(d["foot_y"]) - size.y * 0.5))
	quad.position = TorchVisual.world_at(centre, pan)
