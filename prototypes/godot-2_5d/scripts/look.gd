class_name Look
extends RefCounted
## The shared look: moonlit mood values (tuned in the spikes) and the environment/light builders.

const EXPOSURE := 0.75  # chosen in review: darker mood
const BACKGROUND := Color(0.02, 0.03, 0.06)
const AMBIENT := 1.0
const FOG_DENSITY := 0.003
const FOG_ALBEDO := Color(0.25, 0.3, 0.45)
const FOG_EMISSION := Color(0.015, 0.02, 0.04)
const FOG_EMISSION_ENERGY := 0.03
const FOG_ANISOTROPY := 0.7
const FOG_LENGTH := 170.0
const GROUND_FOG_DENSITY := 0.06
const GROUND_FOG_ALBEDO := Color(0.5, 0.65, 1.0)
const GROUND_FOG_EMISSION := Color(0.03, 0.06, 0.12)
const GLOW_INTENSITY := 0.5
const GLOW_THRESHOLD := 1.2
const MOON_COLOR := Color(0.55, 0.7, 1.0)
const MOON_ENERGY := 1.0
const MOON_FOG_ENERGY := 1.0
const MOON_CULL_MASK := 12
const MOON_POS := Vector3(40, 32, -60)
const MOON_TARGET := Vector3(-3, -4, -14)

static func make_environment(exposure: float) -> Environment:
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = BACKGROUND
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color.WHITE
	env.ambient_light_energy = AMBIENT
	env.tonemap_mode = Environment.TONE_MAPPER_LINEAR
	env.tonemap_exposure = exposure
	env.tonemap_white = 1.0
	env.glow_enabled = true
	env.glow_intensity = GLOW_INTENSITY
	env.glow_bloom = 0.0
	env.glow_hdr_threshold = GLOW_THRESHOLD
	env.glow_blend_mode = Environment.GLOW_BLEND_MODE_SCREEN
	env.set_glow_level(2, 1.0)
	env.set_glow_level(4, 1.0)
	env.set_glow_level(5, 0.8)
	env.volumetric_fog_enabled = true
	env.volumetric_fog_density = FOG_DENSITY
	env.volumetric_fog_albedo = FOG_ALBEDO
	env.volumetric_fog_emission = FOG_EMISSION
	env.volumetric_fog_emission_energy = FOG_EMISSION_ENERGY
	env.volumetric_fog_anisotropy = FOG_ANISOTROPY
	env.volumetric_fog_length = FOG_LENGTH
	env.volumetric_fog_detail_spread = 2.0
	env.volumetric_fog_gi_inject = 0.0
	env.volumetric_fog_temporal_reprojection_enabled = true
	env.volumetric_fog_ambient_inject = 0.5
	return env

## Moonlight: lights only the layers in MOON_CULL_MASK (the shadow casters) and shines through the fog.
static func add_lights(parent: Node3D) -> void:
	var sun := DirectionalLight3D.new()
	sun.light_color = MOON_COLOR
	sun.light_energy = MOON_ENERGY
	sun.light_volumetric_fog_energy = MOON_FOG_ENERGY
	sun.light_cull_mask = MOON_CULL_MASK
	sun.shadow_enabled = true
	sun.shadow_bias = 0.05
	sun.shadow_normal_bias = 0.5
	sun.directional_shadow_max_distance = 190.0
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
	parent.add_child(sun)
	sun.look_at_from_position(MOON_POS, MOON_TARGET, Vector3.UP)
