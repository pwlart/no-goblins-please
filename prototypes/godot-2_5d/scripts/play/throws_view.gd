class_name ThrowsView
extends Node3D
## Draws what the hero threw: the painted spear sprite and, per torch, a TorchVisual (stem, painted flame, glow, light) with
## a few sparks while it burns. Pure view: it reads the Spear and ThrownTorch nodes in the PlayWorld and the camera pan.
## Only the newest torch casts a shadow (cost).

const SPARK_COUNT := 6
const SPARK_LIFE := 0.9
const SPARK_PX := 3.0
const SPARK_SPEED_PX := 55.0

var _spears := {}    # instance id -> Sprite3D
var _torches := {}   # instance id -> {"visual": TorchVisual, "sparks": CPUParticles3D}
var _spear_tex: Texture2D

static func spear_sprite(tex: Texture2D) -> Sprite3D:
	var s := Sprite3D.new()
	s.texture = tex
	s.pixel_size = LayerMath.px_unit(TorchVisual.PLANE_D)
	s.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR
	s.shaded = false
	s.transparent = true
	s.double_sided = true
	s.layers = 1
	s.render_priority = 1
	return s

static func place_spear(s: Sprite3D, px: Vector2, angle: float, pan_px: float, fade: float) -> void:
	s.position = TorchVisual.world_at(px, pan_px)
	s.rotation = Vector3(0, 0, -angle)
	var g := Grade.factor(pan_px)
	s.modulate = Color(g.r, g.g, g.b, fade)

func _ready() -> void:
	_spear_tex = load("res://art/fx/spear.png")

func present(world: PlayWorld, pan_px: float, time: float) -> void:
	var seen := {}
	var newest: ThrownTorch = null
	for c in world.get_children():
		if c is ThrownTorch and (not c.landed or c.burning):
			newest = c
	for c in world.get_children():
		if c is Spear:
			_present_spear(c, pan_px, seen)
		elif c is ThrownTorch:
			_present_torch(c, pan_px, time, c == newest, seen)
	for id in _spears.keys():
		if not seen.has(id):
			_spears[id].queue_free()
			_spears.erase(id)
	for id in _torches.keys():
		if not seen.has(id):
			_torches[id]["visual"].queue_free()
			_torches[id]["sparks"].queue_free()
			_torches.erase(id)

func _present_spear(sp: Spear, pan_px: float, seen: Dictionary) -> void:
	var id := sp.get_instance_id()
	seen[id] = true
	if not _spears.has(id):
		var s := spear_sprite(_spear_tex)
		add_child(s)
		_spears[id] = s
	place_spear(_spears[id], sp.position, sp.angle, pan_px, sp.fade)

func _present_torch(t: ThrownTorch, pan_px: float, time: float, is_newest: bool, seen: Dictionary) -> void:
	var id := t.get_instance_id()
	seen[id] = true
	if not _torches.has(id):
		var v := TorchVisual.new()
		v.shadows = is_newest
		add_child(v)
		var sparks := _make_sparks()
		add_child(sparks)
		_torches[id] = {"visual": v, "sparks": sparks}
	var bundle: Dictionary = _torches[id]
	var v: TorchVisual = bundle["visual"]
	v.fade = t.fade
	if v.light != null:
		v.light.shadow_enabled = is_newest
	v.place(t.draw_position(), t.angle, time + float(id % 7) * 0.13, pan_px)
	var sparks: CPUParticles3D = bundle["sparks"]
	sparks.position = TorchVisual.world_at(t.draw_position() + TorchVisual.FLAME_OFS.rotated(t.angle) + Vector2(0, -12), pan_px)
	sparks.emitting = t.burning

## A few small warm specks drifting up from the flame; ordinary alpha blending (no additive glare).
func _make_sparks() -> CPUParticles3D:
	var u := LayerMath.px_unit(TorchVisual.PLANE_D)
	var p := CPUParticles3D.new()
	p.amount = SPARK_COUNT
	p.lifetime = SPARK_LIFE
	p.local_coords = false
	p.direction = Vector3(0, 1, 0)
	p.spread = 35.0
	p.gravity = Vector3.ZERO
	p.initial_velocity_min = SPARK_SPEED_PX * 0.5 * u
	p.initial_velocity_max = SPARK_SPEED_PX * u
	var q := QuadMesh.new()
	q.size = Vector2(SPARK_PX, SPARK_PX) * u
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
	m.vertex_color_use_as_albedo = true
	q.material = m
	p.mesh = q
	var ramp := Gradient.new()
	ramp.set_color(0, Color(1.0, 0.8, 0.35, 0.9))
	ramp.set_color(1, Color(1.0, 0.4, 0.1, 0.0))
	p.color_ramp = ramp
	p.layers = 1
	p.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return p
