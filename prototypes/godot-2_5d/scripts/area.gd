class_name Area
extends Node3D
## One screen of painted layers (quads at different distances) lit by moonlight and fog.
## Command line (after --): t=<s> freeze=0|1 pan=<px> pan1=<px> dur=<s> exp=<f> torch=0|1 screen=monastery|storm|both music=0|1 bench=1 play=0|1 debug=1 cp=0|1 clip=0|1|2|3|4|5|6|7|8 demo=0|1 throwview=0|1 weather=0|1 hero=0|1 pose=<state> pose_t=<s> farbe=a|b
## Without any argument the area is playable (play=1); bench=1 runs the benchmark instead (its last run plays the scripted demo).
## farbe=a starts with the old figure colours (sheet read as linear), b (default) reads the sheet as sRGB; F2 toggles while playing.
## demo=1 plays the scripted demo (data/demo.json) as input in the playable area.

const LAYER_COUNT := 5
const DISTANCES: Array[float] = [250.0, 70.0, 31.0, 14.0, 10.8]
const LIT_LAYER := 3
const PAN_RESERVE_PX := 200.0
const SHADOW_OFFSET := 0.12
const SCREEN_W_PX := 1920.0
const MASK_LIT := 2        # lit layer and torch light
const MASK_FAR := 4        # moon shadow casters behind the play plane
const MASK_NEAR := 8       # moon shadow casters at and in front of the play plane
const FIGURE_D := 13.8     # figures sit just in front of the lit layer (same plane as the torch)
const COLOR_LABEL_S := 1.5
const BENCH_WARMUP_S := 2.0
const BENCH_PAN_S := 20.0
const FOG_QUADS := [
	{"tex": "fog_band", "d": 24.0, "alpha": 0.3, "speed": 0.003},
	{"tex": "fog_bank", "d": 18.0, "alpha": 0.45, "speed": 0.002},
]

var t := 0.0
var freeze := false
var pan_from := 0.0
var pan_to := 0.0
var duration := 4.0
var pan_px := 0.0           # current camera pan in play-plane pixels (0 = left end of the area)
var exposure := Look.EXPOSURE
var torch_on := true
var screen_name := "monastery"
var torch: Torch
var cam: Camera3D
var fog_materials: Array = []  # [material, speed]
var environment: Environment
var bench := false
var play := false
var play_world: PlayWorld
var hero_view: HeroView
var throws_view: ThrowsView
var rain: Rain
var lightning: Lightning
var rain_loop: AudioStreamPlayer   # the rain sound, as loud as the storm weight at the camera
var flat_materials: Array = []   # [material, layer index] of the unshaded far layers the lightning brightens
var demo: DemoDriver       # feeds the scripted input (demo=1, or the demo run of the benchmark)
var bench_run := 0          # index into the pass x fog sequence
var bench_modes: Array = []  # pass modes: ["windowed"] from the command line, Bench.EXPORT_MODES when exported
var bench_elapsed := 0.0
var bench_last_us := 0
var bench_last_drawn := 0
var bench_valid := true     # false once the window lost focus, was minimized or could not draw
var bench_cli := false
var bench_had_focus := false   # a focus loss only counts after the window had focus
var bench_frame_ms := PackedFloat32Array()
var bench_lines: Array[String] = []
var bench_label: Label
var color_label: Label   # "Farbe A/B" after F2
var color_label_left := 0.0
var music_players: Array[AudioStreamPlayer] = []  # [Moon Temple, Storm Bridge]

## Screens to build for the screen argument: [{dir, offset_px}]; unknown names fall back to the monastery.
## "both" is one continuous area (monastery on the left, storm bridge on the right) painted as wide layers.
static func screens_for(name: String) -> Array:
	var monastery := {"dir": "res://art/monastery", "offset_px": 0.0}
	if name == "storm":
		return [{"dir": "res://art/storm", "offset_px": 0.0}]
	if name == "both":
		return [{"dir": "res://art/area", "offset_px": 0.0}]
	return [monastery]

## Camera pan in play-plane pixels at time t: smoothstep from pan_from to pan_to over duration.
static func pan_at(from_px: float, to_px: float, time: float, duration_s: float) -> float:
	var k := clampf(time / duration_s, 0.0, 1.0)
	return lerpf(from_px, to_px, k * k * (3.0 - 2.0 * k))

## Width in layer pixels of a fog quad at distance d so that it covers a pan of (play layer width - one screen).
static func fog_width_px(play_layer_width_px: float, d: float) -> float:
	return LayerMath.layer_width_px(play_layer_width_px - SCREEN_W_PX, d)

## The game arguments: those after -- or ++; without any, the plain key=value arguments (macOS `open app --args bench=1`
## hands them over without a separator). Dashed engine flags never count.
static func effective_args(user_args: Array, cmdline_args: Array) -> Array:
	if not user_args.is_empty():
		return user_args
	var out := []
	for a: String in cmdline_args:
		if not a.begins_with("-") and a.contains("="):
			out.append(a)
	return out

## Value of key k in the given argument lists, or d.
static func pick_arg(user_args: Array, cmdline_args: Array, k: String, d: String) -> String:
	for a: String in effective_args(user_args, cmdline_args):
		if a.begins_with(k + "="):
			return a.substr(k.length() + 1)
	return d

static func arg(k: String, d: String) -> String:
	return pick_arg(Array(OS.get_cmdline_user_args()), Array(OS.get_cmdline_args()), k, d)

func _ready() -> void:
	bench = arg("bench", "0") == "1"
	# playable by default (also exported, without arguments); with arguments only when play=1 is given
	play = not bench and arg("play", "1" if effective_args(Array(OS.get_cmdline_user_args()), Array(OS.get_cmdline_args())).is_empty() else "0") == "1"
	t = float(arg("t", "0"))
	freeze = arg("freeze", "0") == "1"
	pan_from = float(arg("pan", "0"))
	pan_to = float(arg("pan1", str(pan_from)))
	duration = float(arg("dur", "4.0"))
	exposure = float(arg("exp", str(Look.EXPOSURE)))
	screen_name = arg("screen", "monastery")
	Grade.srgb = Grade.mode_from_arg(arg("farbe", "b"))
	if bench:
		Sfx.muted = true   # the benchmark measures without sound (thunder and throws included)
		screen_name = "both"
		freeze = false
		pan_from = 0.0
		pan_to = 1920.0
		duration = BENCH_PAN_S
	if play:
		screen_name = "both"
	torch_on = arg("torch", "1") == "1" and screen_name != "storm" and not play
	var we := WorldEnvironment.new()
	environment = Look.make_environment(exposure)
	we.environment = environment
	add_child(we)
	cam = Camera3D.new()
	cam.fov = LayerMath.FOV
	cam.keep_aspect = Camera3D.KEEP_HEIGHT
	cam.near = 1.0
	cam.far = 300.0
	add_child(cam)
	cam.current = true
	for sc in screens_for(screen_name):
		build_screen(sc["dir"], sc["offset_px"], DISTANCES)
	add_ground_fog()
	Look.add_lights(self)
	if torch_on:
		torch = Torch.new()
		add_child(torch)
	if arg("weather", "1") == "1":
		add_weather()
	if play:
		start_play()
	if arg("music", "1") == "1" and not bench:   # the benchmark measures without music
		add_music()
	update_scene()
	if bench:
		start_bench()

## Builds the layer quads from <dir>/L0..L4.png; the screen starts offset_px (play-plane pixels) from the origin.
func build_screen(dir: String, offset_px: float, distances: Array[float]) -> void:
	var x0 := offset_px * LayerMath.px_unit(LayerMath.PLAY_D)
	for j in distances.size():
		var d := distances[j]
		var tex: Texture2D = load("%s/L%d.png" % [dir, j])
		var quad := _quad(tex.get_width(), d, x0)
		var mat: Material
		if j in Lightning.FLAT_LAYERS:
			var flat := Lightning.make_flat_material(tex, j, StormWeight.ramp_px(screen_name, LayerMath.parallax(d)))
			flat_materials.append([flat, j])
			mat = flat
		else:
			var std := StandardMaterial3D.new()
			std.albedo_texture = tex
			std.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
			std.cull_mode = BaseMaterial3D.CULL_DISABLED
			if j == LIT_LAYER:
				std.shading_mode = BaseMaterial3D.SHADING_MODE_PER_PIXEL
				std.normal_enabled = true
				std.normal_texture = load("%s/L%d_nrm.png" % [dir, j])
				std.roughness = 1.0
				std.metallic_specular = 0.0
			else:
				std.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
			mat = std
		quad.material_override = mat
		quad.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		quad.layers = MASK_LIT if j == LIT_LAYER else 1
		add_child(quad)
		if j >= 1:
			add_shadow_caster(tex, quad, MASK_NEAR if j >= LIT_LAYER else MASK_FAR)
	var play_w: float = (load("%s/L%d.png" % [dir, LIT_LAYER]) as Texture2D).get_width()
	add_fog_quads(x0, play_w)

func _quad(width_px: float, d: float, x0: float) -> MeshInstance3D:
	var u := LayerMath.px_unit(d)
	var mesh := QuadMesh.new()
	mesh.size = Vector2(width_px * u, LayerMath.PX_H * u)
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	mi.position = Vector3(x0 + (width_px * 0.5 - LayerMath.PX_W * 0.5) * u, 0, -d)
	return mi

## Invisible copy slightly behind a layer that only casts the moon shadow (alpha cut out).
func add_shadow_caster(tex: Texture2D, quad: MeshInstance3D, mask: int) -> void:
	var sm := MeshInstance3D.new()
	sm.mesh = quad.mesh
	sm.position = quad.position + Vector3(0, 0, -SHADOW_OFFSET)
	var mat := StandardMaterial3D.new()
	mat.albedo_texture = tex
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA_SCISSOR
	mat.alpha_scissor_threshold = 0.5
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	sm.material_override = mat
	sm.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_SHADOWS_ONLY
	sm.layers = mask
	add_child(sm)

func add_fog_quads(x0: float, play_w: float) -> void:
	for spec in FOG_QUADS:
		var tex: Texture2D = load("res://art/fog/%s.png" % spec["tex"])
		# single screens keep the stretched 2120 px quad; only the wide area tiles the texture over the pan
		var wide := play_w > SCREEN_W_PX + PAN_RESERVE_PX
		var w := fog_width_px(play_w, spec["d"]) if wide else SCREEN_W_PX + PAN_RESERVE_PX
		var quad := _quad(w, spec["d"], x0)
		var mat := StandardMaterial3D.new()
		mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		mat.albedo_texture = tex
		if wide:
			mat.uv1_scale = Vector3(w / SCREEN_W_PX, 1, 1)  # tile the 1920 px texture instead of stretching it
		mat.albedo_color = Color(1, 1, 1, spec["alpha"])
		mat.cull_mode = BaseMaterial3D.CULL_DISABLED
		quad.material_override = mat
		quad.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		quad.layers = 1
		add_child(quad)
		fog_materials.append([mat, spec["speed"]])

## Rain and lightning; both follow the storm weight, so the monastery side stays dry.
func add_weather() -> void:
	rain = Rain.new()
	add_child(rain)
	lightning = Lightning.new()
	lightning.flat_materials = flat_materials
	add_child(lightning)
	lightning.thunder.connect(func(strength: float, weight: float): Sfx.on_thunder(self, strength, weight))
	if not bench:   # the benchmark measures without sound
		rain_loop = Sfx.loop(self, "rain", 0.0)

## Both pieces loop from the start; update_scene sets their volumes from the pan.
func add_music() -> void:
	for file in ["moon-temple", "storm-bridge"]:
		var stream: AudioStreamOggVorbis = load("res://audio/music/%s.ogg" % file)
		stream.loop = true
		var player := AudioStreamPlayer.new()
		player.stream = stream
		add_child(player)
		player.play()
		music_players.append(player)

## Low fog volume at walkway height.
func add_ground_fog() -> void:
	var fv := FogVolume.new()
	fv.shape = RenderingServer.FOG_VOLUME_SHAPE_BOX
	var fm := FogMaterial.new()
	fm.density = Look.GROUND_FOG_DENSITY
	fm.albedo = Look.GROUND_FOG_ALBEDO
	fm.emission = Look.GROUND_FOG_EMISSION
	fm.height_falloff = 0.0
	fv.material = fm
	var c := LayerMath.px_to_world(Vector2(960, 930), 40.0)
	fv.position = Vector3(0, c.y, -30)
	fv.size = Vector3(90, 6, 70)
	add_child(fv)

func update_scene() -> void:
	for fm in fog_materials:
		fm[0].uv1_offset = Vector3(-t * fm[1], 0, 0)
	pan_px = play_world.pan_px if play_world else pan_at(pan_from, pan_to, t, duration)
	if not music_players.is_empty():
		var m := Music.mix_for(screen_name, pan_px)
		music_players[0].volume_linear = m.x
		music_players[1].volume_linear = m.y
	if torch:
		torch.set_time(t)
	if lightning:
		var weight := StormWeight.at(pan_px, screen_name)
		var flash := lightning.update(t, weight)
		rain.update(pan_px * LayerMath.px_unit(LayerMath.PLAY_D), weight, flash, t)
		if rain_loop:
			rain_loop.volume_linear = Sfx.rain_gain(weight)
	cam.position = Vector3(pan_px * LayerMath.px_unit(LayerMath.PLAY_D), 0, 0)
	if hero_view:
		hero_view.present(play_world.hero, pan_px, t)
	if throws_view:
		throws_view.present(play_world, pan_px, t)

## Invisible 2D play space plus the painted hero on the figure plane.
func start_play() -> void:
	play_world = PlayWorld.new()
	play_world.checkpoint = clampi(int(arg("cp", "0")), 0, Checkpoints.POINTS.size() - 1)   # cp=1 starts on the storm bridge
	play_world.pan_px = pan_from
	add_child(play_world)
	if arg("hero", "1") == "1":   # hero=0 leaves the hero out (comparison stills)
		hero_view = HeroView.new()
		hero_view.forced_state = StringName(arg("pose", ""))   # pose=<state> pose_t=<s> show one state for comparison stills
		hero_view.forced_time = float(arg("pose_t", "0"))
		add_child(hero_view)
	if arg("throwview", "1") == "1":   # throwview=0 leaves thrown spears and torches undrawn (twin stills)
		throws_view = ThrowsView.new()
		add_child(throws_view)
	if arg("clip", "0") != "0":
		var clip := ClipInput.new()
		clip.hero = play_world.hero
		clip.world = play_world
		clip.mode = int(arg("clip", "0"))
		add_child(clip)
	if arg("demo", "0") == "1":
		start_demo()
	if arg("debug", "0") == "1":
		add_child(DebugOverlay.new().setup(self))

## Adds the driver that feeds the scripted input tick by tick (before the play world, so the inputs are set before the hero runs).
func start_demo() -> void:
	if demo != null:
		return   # bench=1 starts the playable area (and so the demo) and then the demo run asks again
	demo = DemoDriver.load_default()
	if demo.demo == null:
		push_error("Cannot load " + DemoInput.PATH)
	add_child(demo)
	if play_world:
		move_child(demo, play_world.get_index())

## In the benchmark the demo starts after the warm-up.
func _physics_process(_delta: float) -> void:
	if demo:
		demo.active = not (bench and bench_elapsed < BENCH_WARMUP_S)

func _input(event: InputEvent) -> void:
	if event.is_action_pressed("toggle_color") and not event.is_echo():
		Grade.toggle()
		show_color_label()
	if event is InputEventKey and event.pressed and not event.echo and Bench.is_quit_key(event.keycode):
		get_tree().quit()

func _process(delta: float) -> void:
	tick_color_label(delta)
	if bench:
		bench_step(delta)
		return
	if not freeze:
		t += delta
	update_scene()

## Benchmark: window, no VSync, 20 s pan with the torch throw, once with and once without volumetric fog.
func start_bench() -> void:
	DisplayServer.window_set_vsync_mode(DisplayServer.VSYNC_DISABLED)
	var win := get_window()
	# the OS clamps a window that is as tall as the screen to the work area, so ask for the size again from code
	var res := arg("res", "").split("x")
	var from_cli := not OS.has_feature("template")   # an exported build runs the full pass list
	bench_cli = from_cli
	bench_modes = ["windowed"] if from_cli else Bench.EXPORT_MODES.duplicate()
	if res.size() == 2 and from_cli:
		win.borderless = true
		win.position = Vector2i.ZERO
		win.size = Vector2i(int(res[0]), int(res[1]))
	win.content_scale_mode = Window.CONTENT_SCALE_MODE_CANVAS_ITEMS
	win.content_scale_aspect = Window.CONTENT_SCALE_ASPECT_KEEP
	win.content_scale_size = Vector2i(1920, 1080)
	var layer := CanvasLayer.new()
	bench_label = Label.new()
	bench_label.add_theme_font_size_override("font_size", 28)
	bench_label.add_theme_color_override("font_outline_color", Color.BLACK)
	bench_label.add_theme_constant_override("outline_size", 8)
	bench_label.position = Vector2(24, 16)
	layer.add_child(bench_label)
	add_child(layer)
	begin_bench_run()

func bench_run_count() -> int:
	return Bench.total_runs(bench_modes)

func bench_mode() -> String:
	return Bench.mode_for_run(bench_run, bench_modes)

func bench_fog() -> bool:
	return Bench.fog_for_run(bench_run, bench_modes)

func bench_kind() -> String:
	return Bench.kind_for(bench_run, bench_modes)

## Puts the window into the pass mode when the first run of a pass starts.
func apply_bench_mode() -> void:
	if bench_run % Bench.FOG_RUNS.size() != 0 or bench_cli:
		return
	var win := get_window()
	match bench_mode():
		"windowed":
			win.mode = Window.MODE_WINDOWED
			win.borderless = true
			win.position = Vector2i.ZERO
			win.size = Vector2i(1920, 1080)
		"fullscreen":
			win.mode = Window.MODE_FULLSCREEN

func begin_bench_run() -> void:
	apply_bench_mode()
	environment.volumetric_fog_enabled = bench_fog()
	if bench_kind() == "demo":
		begin_demo_run()
	bench_elapsed = 0.0
	bench_last_us = 0
	bench_last_drawn = Engine.get_frames_drawn()
	bench_valid = true
	bench_frame_ms.clear()
	t = 0.0
	update_scene()

## The last run: the pan is replaced by the playable area with the scripted demo (no fixed torch lane, no sound).
func begin_demo_run() -> void:
	if torch:
		torch.queue_free()
		torch = null
	pan_from = 0.0
	start_play()
	start_demo()

## Losing focus or minimizing the window makes the run invalid (the OS may stop presenting frames).
func _notification(what: int) -> void:
	if not bench:
		return
	if what == NOTIFICATION_APPLICATION_FOCUS_IN or what == NOTIFICATION_WM_WINDOW_FOCUS_IN:
		bench_had_focus = true
	elif (what == NOTIFICATION_APPLICATION_FOCUS_OUT or what == NOTIFICATION_WM_WINDOW_FOCUS_OUT) and bench_had_focus:
		bench_valid = false
		print("bench: focus lost")

## Frame time is the wall-clock gap between two drawn frames (VSync off, so it includes the GPU wait).
## Ticks without a newly drawn frame are not counted.
func bench_step(delta: float) -> void:
	var now := Time.get_ticks_usec()
	var drawn := Engine.get_frames_drawn()
	if get_window().mode == Window.MODE_MINIMIZED or not DisplayServer.window_can_draw():
		bench_valid = false
		print("bench: not drawable or minimized")
	bench_elapsed += delta
	if bench_elapsed < BENCH_WARMUP_S:
		bench_label.text = "Benchmark %d/%d: warming up" % [bench_run + 1, bench_run_count()]
	else:
		t = bench_elapsed - BENCH_WARMUP_S
		if bench_last_us > 0 and Bench.frame_drawn(drawn, bench_last_drawn):
			bench_frame_ms.append((now - bench_last_us) / 1000.0)
		bench_label.text = "Benchmark %d/%d: %d s" % [bench_run + 1, bench_run_count(), int(t)]
	if Bench.frame_drawn(drawn, bench_last_drawn) or bench_last_us == 0:
		bench_last_us = now
	bench_last_drawn = drawn
	update_scene()
	if bench_run_done():
		finish_bench_run()

## A pan run ends after BENCH_PAN_S, the demo run after its script (with a cap, in case the script does not finish).
func bench_run_done() -> bool:
	if bench_kind() == "demo":
		return demo.ended or t >= DemoInput.MAX_DURATION_S + DemoDriver.TAIL_S + 5.0
	return t >= BENCH_PAN_S

func finish_bench_run() -> void:
	var s := Bench.stats(bench_frame_ms)
	var render_px := Vector2i(get_viewport().get_texture().get_size())
	bench_lines.append(Bench.line(render_px, bench_fog(), s, DisplayServer.screen_get_scale(),
		bench_mode(), RenderingServer.get_video_adapter_name(), bench_valid, bench_kind()))
	var text := "\n".join(bench_lines)
	write_bench_file(text)
	bench_run += 1
	if bench_run < bench_run_count():
		begin_bench_run()
		return
	set_process(false)
	bench_label.text = Bench.finished_text(text)
	print(text)
	if not OS.has_feature("template"):
		get_tree().quit()

## Overwrites bench.txt with all lines so far; reports a failure instead of crashing.
func write_bench_file(text: String) -> void:
	var f := FileAccess.open("user://bench.txt", FileAccess.WRITE)
	if f == null:
		var msg := "Cannot write bench.txt (error %d)" % FileAccess.get_open_error()
		push_error(msg)
		print(msg)
		bench_label.text = msg
		return
	f.store_string(text + "\n")
	f.close()

## Shows "Farbe A" / "Farbe B" for COLOR_LABEL_S seconds (a toggle of the figure colour space).
func show_color_label() -> void:
	if color_label == null:
		var layer := CanvasLayer.new()
		color_label = Label.new()
		color_label.add_theme_font_size_override("font_size", 36)
		color_label.add_theme_color_override("font_outline_color", Color.BLACK)
		color_label.add_theme_constant_override("outline_size", 10)
		color_label.position = Vector2(24, 16)
		layer.add_child(color_label)
		add_child(layer)
	color_label.text = Grade.label()
	color_label.visible = true
	color_label_left = COLOR_LABEL_S

## Hides the colour label when its time is up.
func tick_color_label(delta: float) -> void:
	if color_label != null and color_label.visible:
		color_label_left -= delta
		if color_label_left <= 0.0:
			color_label.visible = false
