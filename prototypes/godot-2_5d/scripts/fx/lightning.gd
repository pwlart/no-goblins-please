class_name Lightning
extends Node3D
## Lightning on the storm bridge. The flat far layers (sky, distant castle) brighten as a whole; the play layer is lit by a short
## directional light, so its normal map gives the masonry relief. Everything is scaled by the storm weight at the camera.

signal thunder(strength: float, weight: float)   ## fires at the planned thunder time while the storm is present; weight 0..1 scales the sound (Task 7)

const SEED := 7
const FLAT_LAYERS := [0, 1, 2]
const FLAT_LIFT := {0: 1.2, 1: 2.6, 2: 1.9}     # brightness added to a flat layer at flash 1
const FLAT_TINT := Color(0.8, 0.9, 1.0)
## Far layers keep their own look and add the flash; the storm share comes from a ramp over the layer pixels, so only the storm
## side of a wide layer lifts. The sky layer is opaque, the others are alpha blended.
const FLAT_SHADER := """
shader_type spatial;
render_mode unshaded, cull_disabled%s;

uniform sampler2D tex : source_color, filter_linear_mipmap, repeat_disable;
uniform float layer_w = 1920.0;
uniform vec2 ramp = vec2(-2.0, -1.0);
uniform float flash = 0.0;
uniform float lift = 1.0;
uniform vec3 tint = vec3(0.8, 0.9, 1.0);

void fragment() {
	vec4 c = texture(tex, UV);
	float k = clamp((UV.x * layer_w - ramp.x) / max(ramp.y - ramp.x, 0.0001), 0.0, 1.0);
	float f = clamp(flash * sin(k * 1.5707963), 0.0, 1.0);
	ALBEDO = c.rgb * mix(vec3(1.0), tint, f) * (1.0 + lift * f);
%s}
"""
const LIGHT_ENERGY := 3.0
const LIGHT_COLOR := Color(0.72, 0.82, 1.0)
const LIGHT_FROM := Vector3(-22, 26, 30)         # upper left, in front of the plane: the light runs towards -z for relief

var plan := LightningPlan.new(SEED)
var flat_materials: Array = []    # [ShaderMaterial from make_flat_material, layer index], filled by Area
var light: DirectionalLight3D
var _prev_t := -1.0
var _started := false

func _ready() -> void:
	# always visible with energy 0: toggling a light would make the renderer rebuild shaders in the middle of a flash
	light = DirectionalLight3D.new()
	light.light_color = LIGHT_COLOR
	light.light_energy = 0.0
	light.light_specular = 0.0
	light.light_volumetric_fog_energy = 0.0
	light.shadow_enabled = false
	light.light_cull_mask = Area.MASK_LIT
	add_child(light)
	light.look_at_from_position(LIGHT_FROM, Vector3(0, 0, -Area.DISTANCES[Area.LIT_LAYER]), Vector3.UP)

## Material of a flat far layer: ramp is StormWeight.ramp_px for the layer, layer_w its width in pixels.
static func make_flat_material(tex: Texture2D, layer: int, ramp: Vector2) -> ShaderMaterial:
	var opaque := layer == 0
	var shader := Shader.new()
	shader.code = FLAT_SHADER % ["" if opaque else ", blend_mix", "" if opaque else "	ALPHA = c.a;
"]
	var mat := ShaderMaterial.new()
	mat.shader = shader
	mat.set_shader_parameter("tex", tex)
	mat.set_shader_parameter("layer_w", float(tex.get_width()))
	mat.set_shader_parameter("ramp", ramp)
	mat.set_shader_parameter("lift", FLAT_LIFT[layer])
	mat.set_shader_parameter("tint", Vector3(FLAT_TINT.r, FLAT_TINT.g, FLAT_TINT.b))
	return mat

## Applies the flash at time t (flat layers by their own world mask, play-layer light and the return value by weight) and emits
## thunder for strikes whose thunder time passed since the last call. The first call only sets the starting time; a rewind
## replays from the earlier time. Returns the effective flash (0..1) so other effects can follow.
func update(t: float, weight: float) -> float:
	var raw := plan.flash_at(t)
	for e in flat_materials:
		e[0].set_shader_parameter("flash", raw)
	var f := raw * weight
	light.light_energy = LIGHT_ENERGY * f
	if not _started or t < _prev_t:
		_prev_t = t
		_started = true
	for s in plan.strikes_until(t):
		if s["thunder_t"] > _prev_t and s["thunder_t"] <= t and weight > 0.0:
			thunder.emit(s["strength"], weight)
	_prev_t = t
	return f
