class_name TorchVisual
extends Node3D
## Everything that draws a torch: a stem (turns with the angle), an upright painted flame, a soft glow and a warm light on the
## play layers. The thrown Torch and the hand torch of the hero share it. place() sets the whole look from one pose and the time.

const PLANE_D := 13.8             # just in front of the lit layer
const LIGHT_Z := 0.9              # the light hangs this far in front of the torch plane
const FLAME_FPS := 12.0
const FLAME_FRAMES := 8
const FLAME_HEIGHT_PX := 110.0     # height of one flame cell in reference pixels
const FLAME_BASE_ROW := 0.85      # where prep_flame.py puts the flame base inside a cell
const FLAME_BRIGHT := 1.0         # keeps the hottest pixel under Look.GLOW_THRESHOLD
const STEM_LIFT_PX := 5.0
const GLOW_NEAR := {"size": 44.0, "color": Color(1.0, 0.5, 0.12, 0.35), "bright": 0.25, "lift": -8.0, "scale": Vector2(0.7, 1.15)}
const GLOW_CORE := {"size": 16.0, "color": Color(1.0, 0.85, 0.5, 0.6), "bright": 0.3, "lift": -3.0, "scale": Vector2(0.6, 1.0)}
const LIGHT_MASK := 2 | 8         # the lit layer and the near shadow casters (play plane only)
const LIGHT_FOG := 0.2
const FLAME_HALF_W_PX := 32.0     # visible flame width / 2 (measured on flame_sheet.png, all frames)
const FLAME_TOP_PX := 86.0        # visible flame height above its base
const FLAME_OFS := Vector2(2.5, -42)   # flame base relative to the stem centre (same as TorchPath.FLAME_OFS)

@export var light_energy := 10.0
@export var light_range := 9.0
@export var shadows := true
@export var light_color := Color(1.0, 0.7, 0.32)
@export var light_attenuation := 1.2

var pivot: Node3D
var stem: Sprite3D
var fade := 1.0   # 1 = full, 0 = gone: scales the light and glow and fades stem and flame
var flame: Sprite3D
var glows: Array[MeshInstance3D] = []
var light: OmniLight3D
var t := 0.0
var _placed := false
var _px := Vector2.ZERO
var _angle := 0.0
var _pan := 0.0

func _ready() -> void:
	var u := LayerMath.px_unit(PLANE_D)
	pivot = Node3D.new()
	add_child(pivot)
	stem = Sprite3D.new()
	stem.texture = load("res://art/fx/torch.png")
	stem.pixel_size = u
	stem.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR
	stem.position = Vector3(0, STEM_LIFT_PX * u, 0)
	stem.modulate = Color(0.9, 0.85, 0.85)
	stem.layers = 1
	pivot.add_child(stem)
	glows = [_glow(GLOW_NEAR, u), _glow(GLOW_CORE, u)]
	flame = _flame(u)
	add_child(flame)
	light = OmniLight3D.new()
	light.shadow_enabled = shadows
	light.shadow_bias = 0.02
	light.light_specular = 0.0
	light.light_volumetric_fog_energy = LIGHT_FOG
	light.light_cull_mask = LIGHT_MASK
	add_child(light)
	if _placed:
		place(_px, _angle, t, _pan)

func _flame(u: float) -> Sprite3D:
	var s := Sprite3D.new()
	var tex: Texture2D = load("res://art/fx/flame_sheet.png")
	s.texture = tex
	s.hframes = FLAME_FRAMES
	s.pixel_size = FLAME_HEIGHT_PX * u / tex.get_height()
	s.offset = Vector2(0, (FLAME_BASE_ROW - 0.5) * tex.get_height())
	s.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	s.shaded = false
	s.transparent = true
	s.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR
	s.modulate = Color(FLAME_BRIGHT, FLAME_BRIGHT, FLAME_BRIGHT)
	s.render_priority = 1
	s.double_sided = true
	s.layers = 1
	return s

## Soft additive halo quad, small and dim: it only warms the flame edge.
func _glow(spec: Dictionary, u: float) -> MeshInstance3D:
	var q := QuadMesh.new()
	q.size = Vector2(spec["size"], spec["size"]) * u
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
	m.albedo_texture = _soft_texture()
	var c: Color = spec["color"]
	var b: float = spec["bright"]
	m.albedo_color = Color(c.r * b, c.g * b, c.b * b, c.a)
	m.disable_receive_shadows = true
	var mi := MeshInstance3D.new()
	mi.mesh = q
	mi.material_override = m
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.layers = 1
	mi.set_meta("spec", spec)
	add_child(mi)
	return mi

static func _soft_texture() -> GradientTexture2D:
	var g := Gradient.new()
	g.set_color(0, Color.WHITE)
	g.set_color(1, Color(1, 1, 1, 0))
	var gt := GradientTexture2D.new()
	gt.gradient = g
	gt.fill = GradientTexture2D.FILL_RADIAL
	gt.fill_from = Vector2(0.5, 0.5)
	gt.fill_to = Vector2(1, 0.5)
	gt.width = 128
	gt.height = 128
	return gt

static func flicker(time: float) -> float:
	return 1.0 + 0.10 * sin(time * 23.0 * 1.7) + 0.07 * sin(time * 37.0 * 1.7 + 1.3) + 0.05 * sin(time * 61.0 + 1.7)

## World position of a screen-relative pixel on the torch plane; pan_px is the camera pan the pixel is relative to.
static func world_at(px: Vector2, pan_px: float) -> Vector3:
	var p := LayerMath.px_to_world(px - Vector2(pan_px, 0.0), PLANE_D)
	p.x += pan_px * LayerMath.px_unit(LayerMath.PLAY_D)
	return p

## Visible flame box (pixels) of a torch whose stem centre is px and whose stem is turned by angle (the flame stays upright).
static func flame_box(px: Vector2, angle: float) -> Rect2:
	var base := px + FLAME_OFS.rotated(angle)
	return Rect2(base.x - FLAME_HALF_W_PX, base.y - FLAME_TOP_PX, FLAME_HALF_W_PX * 2.0, FLAME_TOP_PX)

## px: stem centre in pixels (relative to the camera when pan_px != 0), angle: stem rotation (radians, clockwise on screen).
func place(px: Vector2, angle: float, time: float, pan_px: float) -> void:
	_placed = true
	_px = px
	_angle = angle
	_pan = pan_px
	t = time
	if pivot == null:
		return
	pivot.position = world_at(px, pan_px)
	pivot.rotation = Vector3(0, 0, -angle)
	var base := px + FLAME_OFS.rotated(angle)
	var f := flicker(t)
	flame.position = world_at(base, pan_px)
	flame.frame = int(t * FLAME_FPS) % FLAME_FRAMES
	for g in glows:
		var spec: Dictionary = g.get_meta("spec")
		g.position = world_at(base + Vector2(0, spec["lift"]), pan_px)
		g.scale = Vector3(spec["scale"].x, spec["scale"].y, 1.0) * (0.9 + 0.2 * f) * fade
	light.position = world_at(base, pan_px) + Vector3(0, 0, LIGHT_Z)
	light.light_color = light_color
	light.light_energy = light_energy * f * fade
	stem.modulate.a = fade
	flame.modulate.a = fade
	light.omni_range = light_range
	light.omni_attenuation = light_attenuation
