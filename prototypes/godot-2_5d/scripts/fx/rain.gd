class_name Rain
extends Node3D
## Rain from code: three full-view quads (near, mid, far) that draw slanted streaks with a shader. The streak field is fixed in
## the world, so the layers slide past with real parallax when the camera pans. The amount follows the storm weight.

## The streak phase and body lines, shared with the tests. y grows with uv.y, i.e. downward, so the streak falls towards larger y:
## the bright, hard-edged head is the end at larger y (it leads the fall), the soft tail trails behind at smaller y.
const PHASE_GLSL := "float y = fract(uv.y * rows - time * speed * rows * (0.75 + 0.5 * r) + r * 13.0);"
const BODY_GLSL := "float body = smoothstep(0.0, streak_len, y) * (1.0 - smoothstep(streak_len - 0.08, streak_len, y));"

## GDScript mirror of BODY_GLSL for a given position y along the cell: 0 at the tail, rising to the head, cut off at streak_len.
static func streak_profile(y: float, length: float) -> float:
	return smoothstep(0.0, length, y) * (1.0 - smoothstep(length - 0.08, length, y))

const SHADER_CODE := """
shader_type spatial;
render_mode unshaded, blend_mix, depth_draw_never, cull_disabled, fog_disabled;

uniform float columns = 200.0;     // streak columns across the view
uniform float rows = 5.0;          // streak cells down the view
uniform float slant = 0.22;        // sideways shift per view height
uniform float speed = 2.2;         // view heights per second
uniform float streak_len = 0.55;   // share of a cell
uniform float streak_w = 0.22;     // share of a column
uniform float density = 0.2;       // share of columns that rain
uniform float amount = 1.0;        // storm weight 0..1
uniform float time = 0.0;          // scene time in seconds, so freeze= and t= are reproducible
uniform float scroll = 0.0;        // world shift of the field in view widths
uniform float brightness = 1.0;
uniform vec4 tint : source_color = vec4(0.62, 0.74, 0.95, 1.0);
uniform float opacity = 0.5;

float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }

void fragment() {
	vec2 uv = UV;
	uv.x += scroll + uv.y * slant;
	float c = floor(uv.x * columns);
	float fx = fract(uv.x * columns);
	float r = hash(c);
	float on = step(hash(c + 91.7), density * amount);
	""" + PHASE_GLSL + """
	""" + BODY_GLSL + """
	float side = 1.0 - smoothstep(streak_w * 0.5, streak_w, abs(fx - 0.5));
	float a = on * body * side * opacity * (0.6 + 0.4 * r);
	ALBEDO = tint.rgb * brightness;
	ALPHA = a;
}
"""

## Per layer: distance, streak columns, rows, slant, speed, density, opacity. Near streaks are long, sparse and fast.
const LAYERS := [
	{"d": 8.0, "columns": 90.0, "rows": 3.0, "slant": 0.22, "speed": 1.1, "density": 0.16, "opacity": 0.45},
	{"d": 20.0, "columns": 160.0, "rows": 4.0, "slant": 0.22, "speed": 0.9, "density": 0.25, "opacity": 0.4},
	{"d": 60.0, "columns": 280.0, "rows": 5.0, "slant": 0.22, "speed": 0.7, "density": 0.32, "opacity": 0.3},
]
const FLASH_BRIGHTEN := 1.5   # streaks catch the lightning

var quads: Array[MeshInstance3D] = []
var materials: Array[ShaderMaterial] = []
var _shader: Shader

func _ready() -> void:
	_shader = Shader.new()
	_shader.code = SHADER_CODE
	for spec in LAYERS:
		var size := LayerMath.world_size(spec["d"])
		var mesh := QuadMesh.new()
		mesh.size = size * 1.02
		var mi := MeshInstance3D.new()
		mi.mesh = mesh
		mi.position = Vector3(0, 0, -spec["d"])
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		mi.layers = 1
		var mat := ShaderMaterial.new()
		mat.shader = _shader
		for k in ["columns", "rows", "slant", "speed", "density", "opacity"]:
			mat.set_shader_parameter(k, spec[k])
		mi.material_override = mat
		add_child(mi)
		quads.append(mi)
		materials.append(mat)

## Follows the camera; weight scales the density, flash (0..1) brightens the streaks, t is the scene time.
func update(cam_x: float, weight: float, flash: float, t: float) -> void:
	visible = weight > 0.001
	position.x = cam_x
	for i in LAYERS.size():
		var width := LayerMath.world_size(LAYERS[i]["d"]).x
		materials[i].set_shader_parameter("scroll", cam_x / width)
		materials[i].set_shader_parameter("time", t)
		materials[i].set_shader_parameter("amount", weight)
		materials[i].set_shader_parameter("brightness", 1.0 + FLASH_BRIGHTEN * flash)
