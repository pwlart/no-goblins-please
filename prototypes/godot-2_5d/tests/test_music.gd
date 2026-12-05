extends TestCase

func test_monastery_only_at_left_end():
	assert_almost_v2(Music.mix(0.0), Vector2(1, 0), 0.001)
	assert_almost_v2(Music.mix(480.0), Vector2(1, 0), 0.001)

func test_storm_only_at_right_end():
	assert_almost_v2(Music.mix(1920.0), Vector2(0, 1), 0.001)
	assert_almost_v2(Music.mix(1440.0), Vector2(0, 1), 0.001)

func test_equal_at_the_seam():
	var m := Music.mix(Music.SEAM_PX)
	assert_almost(m.x, m.y, 0.001)
	assert_true(m.x > 0.1 and m.x < 0.95)

func test_no_gap_across_the_fade():
	for px in range(480, 1441, 40):
		var m := Music.mix(float(px))
		assert_almost(m.x * m.x + m.y * m.y, 1.0, 0.001, "power at %d" % px)

func test_fade_is_monotonic():
	var last := Music.mix(480.0)
	for px in range(520, 1441, 40):
		var m := Music.mix(float(px))
		assert_true(m.x <= last.x and m.y >= last.y, "monotonic at %d" % px)
		last = m

func test_single_screens_pick_one_piece():
	assert_almost_v2(Music.mix_for("monastery", 1920.0), Vector2(1, 0), 0.001)
	assert_almost_v2(Music.mix_for("storm", 0.0), Vector2(0, 1), 0.001)
	assert_almost_v2(Music.mix_for("both", 0.0), Vector2(1, 0), 0.001)
