class_name HeroView
extends Node3D
## Draws the hero: the painted frame of the current state, mirrored by facing, graded to the scene, with a cold rim light
## from the moon side, and the torch in the hand. Pure view: everything comes from the HeroBody and the camera pan.

const SHADER := """
shader_type spatial;
render_mode unshaded, cull_disabled, blend_mix, depth_draw_never;
uniform sampler2D sheet : filter_linear, repeat_disable;
uniform vec4 rect;            // frame in uv of the sheet (x, y, w, h)
uniform float flip;           // 1.0 mirrors the frame
uniform vec3 grade : source_color = vec3(1.0);
uniform bool srgb = true;     // mode B: the sheet is sRGB and decoded to linear here; mode A reads it raw (old look)
uniform vec3 rim_color : source_color = vec3(0.6, 0.75, 1.0);
uniform float rim_strength = 0.8;
uniform float rim_px = 2.0;
uniform float alpha_mul = 1.0;
%s
vec3 srgb_to_linear(vec3 c) {
	return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c));
}
vec4 sheet_at(vec2 uv) {
	vec4 c = texture(sheet, uv);
	if (srgb) c.rgb = srgb_to_linear(c.rgb);
	return c;
}
void fragment() {
	vec2 u = UV;
	if (flip > 0.5) u.x = 1.0 - u.x;
	vec2 uv = rect.xy + u * rect.zw;
	vec4 c = sheet_at(uv);
	// moon behind to the upper right: a pixel is rim where the neighbour towards the moon is empty
	vec2 px = 1.0 / vec2(textureSize(sheet, 0));
	vec2 d = vec2(flip > 0.5 ? -1.0 : 1.0, -1.0) * px * rim_px;
	vec2 nuv = clamp(uv + d, rect.xy, rect.xy + rect.zw);
	float edge = clamp(c.a - texture(sheet, nuv).a, 0.0, 1.0);
	ALBEDO = apply_grade(c.rgb, grade) + rim_color * rim_strength * edge;
	ALPHA = c.a * alpha_mul;
}
""" % Grade.SHADER_FUNC
const TORCH_ANIMS: Array[StringName] = [&"stand", &"run", &"jump", &"hurt"]   # the torch is in the hand while these play
const TORCH_ANGLE := 0.35     # the torch leans at least this far forward (radians)
const TORCH_ANGLE_MAX := 1.2  # ... and more where the flame would otherwise cover the head
const HEAD_MARGIN := 2.0      # px between flame box and head box
const GRIP_LIFT := 22.0       # the fist holds the stem this far below its centre
const TORCH_LIGHT_FACTOR := 0.6   # of the thrown torch's light energy
const SPEAR_GRIP_AHEAD := 34.0    # px the held spear's centre sits ahead of the fist
const SPEAR_LEAN: Array[float] = [-0.5, -0.2, 0.0, 0.0]   # held spear's tilt per throw frame (radians, up is negative)

var quad: MeshInstance3D
var material: ShaderMaterial
var torch: TorchVisual
var spear: Sprite3D
var forced_state: StringName = &""   # comparison stills: show this state at forced_time instead of the body's
var forced_time := 0.0

## Whether the hand torch is drawn in frame i of anim: while carried, before a throw leaves the hand, and as the new torch
## one frame after the release (0.1 s, Variant A). Frame 2 (open hand, release) shows nothing.
static func torch_in_hand(anim: StringName, i: int) -> bool:
	if anim in TORCH_ANIMS:
		return true
	if anim == &"throw_torch" or anim == &"throw_spear":
		return i >= HeroBody.RELEASE_FRAME + 1 or (anim == &"throw_torch" and i < HeroBody.RELEASE_FRAME)
	return false

## Stem centre of the hand torch for a fist at hand (cell pixels, facing right) when the stem leans by angle.
static func torch_px(hand: Vector2, angle: float) -> Vector2:
	return hand + Vector2(0.0, -GRIP_LIFT).rotated(angle)

## Lean of the hand torch in frame i of anim: TORCH_ANGLE, or the smallest larger angle whose flame box clears the head box.
## The torch tilts away from the head; the hand stays on the measured fist.
static func torch_angle(anim: StringName, i: int) -> float:
	var d: Dictionary = HeroFrames.table()[anim]
	var hb: Array = d["head"][i]
	var head := Rect2(hb[0], hb[1], hb[2], hb[3]).grow(HEAD_MARGIN)
	var hand := HeroFrames.hand(anim, i)
	var a := TORCH_ANGLE
	while a < TORCH_ANGLE_MAX and TorchVisual.flame_box(torch_px(hand, a), a).intersects(head):
		a += 0.05
	return a

## Sets the per-frame colour parameters of a figure material: the grade factor and the colour-space mode.
static func set_grade(mat: ShaderMaterial, pan_px: float) -> void:
	mat.set_shader_parameter("grade", Grade.figure_factor(pan_px))
	mat.set_shader_parameter("srgb", Grade.srgb)

func _ready() -> void:
	var sheet: Texture2D = load(HeroFrames.SHEET_PATH)
	material = ShaderMaterial.new()
	material.shader = Shader.new()
	material.shader.code = SHADER
	material.set_shader_parameter("sheet", sheet)
	var size := Vector2(HeroFrames.table()["stand"]["size"][0], HeroFrames.table()["stand"]["size"][1])
	var u := LayerMath.px_unit(TorchVisual.PLANE_D)
	var mesh := QuadMesh.new()
	mesh.size = size * u
	quad = MeshInstance3D.new()
	quad.mesh = mesh
	quad.material_override = material
	quad.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	quad.layers = 1
	add_child(quad)
	torch = TorchVisual.new()
	torch.light_energy *= TORCH_LIGHT_FACTOR
	torch.shadows = true
	add_child(torch)
	spear = ThrowsView.spear_sprite(load("res://art/fx/spear.png"))
	add_child(spear)
	for c in torch.pivot.get_children():   # the stem draws over the fist (the flame already has priority 1)
		(c as Sprite3D).render_priority = 1

## Shows the body's current frame; pan_px is the camera pan, time drives the torch flicker.
func present(body: HeroBody, pan_px: float, time: float) -> void:
	var state := body.state if forced_state == &"" else forced_state
	var state_time := body.state_time() if forced_state == &"" else forced_time
	var vy := body.velocity.y if forced_state == &"" else 0.0
	var anim := HeroFrames.anim_for(state)
	var d: Dictionary = HeroFrames.table()[anim]
	var i := HeroFrames.frame_index(anim, state, state_time, vy)
	var size := Vector2(d["size"][0], d["size"][1])
	var sheet_size: Vector2 = (material.get_shader_parameter("sheet") as Texture2D).get_size()
	material.set_shader_parameter("rect", Vector4(i * size.x / sheet_size.x, int(d["row"]) * size.y / sheet_size.y, size.x / sheet_size.x, size.y / sheet_size.y))
	material.set_shader_parameter("flip", 1.0 if body.facing < 0 else 0.0)
	set_grade(material, pan_px)
	# the cell centre: head on the hit box centre, foot line on its bottom
	var centre := body.position + Vector2(0.0, HeroTuning.HITBOX.y * 0.5 - (float(d["foot_y"]) - size.y * 0.5))
	quad.position = TorchVisual.world_at(centre, pan_px)
	visible = body.invuln <= 0.0 or int(body.invuln * 10.0) % 2 == 0   # blink while invulnerable
	var before_release := i < HeroBody.RELEASE_FRAME   # the thrown item is still in the hand
	var held := torch_in_hand(anim, i) and state != &"dead"
	torch.visible = held
	spear.visible = anim == &"throw_spear" and before_release
	if spear.visible:
		var hand := HeroFrames.hand_world(body.position, body.facing, state, state_time, vy)
		var a := Vector2(body.facing * cos(SPEAR_LEAN[i]), sin(SPEAR_LEAN[i]))
		ThrowsView.place_spear(spear, hand + a * SPEAR_GRIP_AHEAD, a.angle(), pan_px, 1.0)
	if held:
		var angle := torch_angle(anim, i)
		var off := torch_px(Vector2.ZERO, angle)
		torch.place(HeroFrames.hand_world(body.position, body.facing, state, state_time, vy) + Vector2(off.x * body.facing, off.y), angle * body.facing, time, pan_px)
