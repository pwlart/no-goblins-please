extends TestCase

func _rep(v: float, n: int) -> PackedFloat32Array:
	var a := PackedFloat32Array()
	a.resize(n)
	a.fill(v)
	return a

func test_stats_constant():
	var s := Bench.stats(_rep(16.0, 60))
	assert_almost(s["avg_ms"], 16.0, 0.001)
	assert_almost(s["p95_ms"], 16.0, 0.001)
	assert_almost(s["fps_avg"], 62.5, 0.001)
	assert_eq(s["frames"], 60)

func test_p95_body():
	var a := _rep(10.0, 95)
	a.append_array(_rep(50.0, 5))
	assert_almost(Bench.stats(a)["p95_ms"], 10.0, 0.001)

func test_p95_tail():
	var a := _rep(10.0, 90)
	a.append_array(_rep(50.0, 10))
	assert_almost(Bench.stats(a)["p95_ms"], 50.0, 0.001)

func test_empty_returns_zero_frames():
	var s := Bench.stats(PackedFloat32Array())
	assert_eq(s["frames"], 0)
	assert_almost(s["fps_avg"], 0.0, 0.001)

func test_line_format():
	var s := {"avg_ms": 8.954, "p95_ms": 9.5, "fps_avg": 111.68, "frames": 2231}
	var line := Bench.line(Vector2i(2880, 1864), true, s, 2.0, "fullscreen", "Apple M4")
	assert_eq(line, "2880x1864 fog=on avg_ms=8.95 p95_ms=9.50 fps_avg=111.7 frames=2231 scale=2.00 mode=fullscreen run=pan gpu=Apple M4 valid=1")

func test_line_fog_off_and_windowed():
	var s := {"avg_ms": 3.73, "p95_ms": 4.0, "fps_avg": 268.1, "frames": 5000}
	var line := Bench.line(Vector2i(1920, 1080), false, s, 1.0, "windowed", "GPU X")
	assert_true(line.begins_with("1920x1080 fog=off "))
	assert_true(line.ends_with("scale=1.00 mode=windowed run=pan gpu=GPU X valid=1"))

func test_exported_passes():
	assert_eq(Bench.EXPORT_MODES, ["windowed", "fullscreen"])

func test_escape_quits():
	assert_true(Bench.is_quit_key(KEY_ESCAPE))
	assert_true(not Bench.is_quit_key(KEY_Q))

func test_finished_text_keeps_lines_and_adds_hint():
	var t := Bench.finished_text("a\nb")
	assert_true(t.begins_with("a\nb"))
	assert_true(t.ends_with("Press Esc to quit"))

func test_line_valid_field():
	var s := {"avg_ms": 3.73, "p95_ms": 4.0, "fps_avg": 268.1, "frames": 5000}
	assert_true(Bench.line(Vector2i(1920, 1080), false, s, 1.0, "windowed", "GPU X").ends_with("run=pan gpu=GPU X valid=1"))
	assert_true(Bench.line(Vector2i(1920, 1080), false, s, 1.0, "windowed", "GPU X", false).ends_with("run=pan gpu=GPU X valid=0"))
	assert_true(Bench.line(Vector2i(1920, 1080), false, s, 1.0, "windowed", "GPU X", true).contains(" mode=windowed run=pan gpu="))

func test_run_order_of_the_export_passes():
	var modes := Bench.EXPORT_MODES
	assert_eq(Bench.run_count(modes), 4)
	var seq := []
	for run in Bench.run_count(modes):
		seq.append("%s/%s" % [Bench.mode_for(run, modes), "on" if Bench.fog_for(run) else "off"])
	assert_eq(seq, ["windowed/on", "windowed/off", "fullscreen/on", "fullscreen/off"])

func test_run_order_of_the_command_line_pass():
	assert_eq(Bench.run_count(["windowed"]), 2)
	assert_true(Bench.fog_for(0))
	assert_true(not Bench.fog_for(1))
	assert_eq(Bench.mode_for(1, ["windowed"]), "windowed")

func test_frame_counts_only_when_drawn():
	assert_true(Bench.frame_drawn(11, 10))
	assert_true(not Bench.frame_drawn(10, 10))

func test_line_run_demo():
	var s := {"avg_ms": 8.0, "p95_ms": 9.0, "fps_avg": 125.0, "frames": 2000}
	var line := Bench.line(Vector2i(1920, 1080), true, s, 1.0, "windowed", "GPU X", true, "demo")
	assert_true(line.contains(" mode=windowed run=demo gpu=GPU X valid=1"), line)
	assert_true(line.begins_with("1920x1080 fog=on "))

func test_run_order_of_the_export_passes_ends_with_the_demo():
	var modes := Bench.EXPORT_MODES
	assert_eq(Bench.total_runs(modes), 5)
	assert_eq(Bench.kind_for(3, modes), "pan")
	assert_eq(Bench.kind_for(4, modes), "demo")
	assert_true(Bench.fog_for_run(4, modes), "the demo run has fog on")
	assert_eq(Bench.mode_for_run(4, modes), "windowed")
	assert_eq(Bench.total_runs(["windowed"]), 3)
	assert_eq(Bench.kind_for(2, ["windowed"]), "demo")
	assert_eq(Bench.kind_for(1, ["windowed"]), "pan")
