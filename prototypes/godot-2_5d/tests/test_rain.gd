extends TestCase

func test_shader_does_not_read_engine_time():
	assert_false(Rain.SHADER_CODE.contains("TIME"), "rain must animate from the scene time, not engine TIME")
	assert_true(Rain.SHADER_CODE.contains("uniform float time"))

func test_async_same_scene_time_same_state():
	var rain := Rain.new()
	node.add_child(rain)
	rain.update(3.0, 1.0, 0.0, 5.0)
	var first := []
	for m in rain.materials:
		first.append([m.get_shader_parameter("time"), m.get_shader_parameter("scroll")])
	await step_physics(4)   # engine time moves on, scene time does not
	rain.update(3.0, 1.0, 0.0, 5.0)
	for i in rain.materials.size():
		assert_eq(rain.materials[i].get_shader_parameter("time"), first[i][0], "time uniform of layer %d" % i)
		assert_eq(rain.materials[i].get_shader_parameter("scroll"), first[i][1])
		assert_almost(rain.materials[i].get_shader_parameter("time"), 5.0, 0.0001)
	rain.update(3.0, 1.0, 0.0, 6.0)
	assert_almost(rain.materials[0].get_shader_parameter("time"), 6.0, 0.0001, "follows the scene time")

func test_streaks_fall_downward():
	# UV.y grows downward. The streak phase is y = fract(uv.y * rows - time * k): a point of constant phase has
	# uv.y = (y + time * k) / rows, so it moves to larger uv.y (falls) as time grows. Check the sign through the profile's
	# GDScript mirror and the shared shader line, not through whitespace-fragile text.
	assert_true(Rain.SHADER_CODE.contains(Rain.PHASE_GLSL), "shader uses the phase line")
	assert_true(Rain.PHASE_GLSL.contains("- time"), "time is subtracted")
	var rows := 5.0
	var k := 2.2 * rows
	var uv_at := func(phase: float, time: float) -> float: return (phase + time * k) / rows
	assert_true(uv_at.call(0.3, 1.0) > uv_at.call(0.3, 0.0), "a given point of the streak moves down the view")

func test_streak_head_leads_the_fall():
	# Along the streak y grows with the fall direction; the head is the end at larger y and must be the bright, hard one.
	var len := 0.55
	var tail := Rain.streak_profile(0.1 * len, len)
	var mid := Rain.streak_profile(0.6 * len, len)
	var head := Rain.streak_profile(len - 0.1, len)
	assert_true(tail < mid and mid <= head + 0.0001, "brightness grows towards the head: %s %s %s" % [tail, mid, head])
	assert_true(head > 0.6, "bright head")
	assert_almost(Rain.streak_profile(0.0, len), 0.0, 0.0001, "tail starts at zero")
	assert_almost(Rain.streak_profile(len, len), 0.0, 0.0001, "nothing beyond the head")
	assert_true(Rain.streak_profile(len - 0.005, len) < head, "hard cut just in front of the head")

func test_shader_uses_the_shared_streak_line():
	assert_true(Rain.SHADER_CODE.contains(Rain.BODY_GLSL), "the shader body is the formula mirrored by streak_profile")
