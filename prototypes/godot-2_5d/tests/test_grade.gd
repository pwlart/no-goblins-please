extends TestCase

func test_monastery_at_0():
	var c := Grade.factor(0.0)
	assert_almost(c.r, Grade.MONASTERY.r, 0.001)
	assert_almost(c.g, Grade.MONASTERY.g, 0.001)
	assert_almost(c.b, Grade.MONASTERY.b, 0.001)

func test_storm_at_1920():
	var c := Grade.factor(1920.0)
	assert_almost(c.r, Grade.STORM.r, 0.001)
	assert_almost(c.g, Grade.STORM.g, 0.001)
	assert_almost(c.b, Grade.STORM.b, 0.001)

func test_mid_is_between():
	var c := Grade.factor(Music.SEAM_PX)
	for ch in 3:
		var lo := minf(Grade.MONASTERY[ch], Grade.STORM[ch])
		var hi := maxf(Grade.MONASTERY[ch], Grade.STORM[ch])
		assert_true(c[ch] >= lo - 0.001 and c[ch] <= hi + 0.001, "channel %d between" % ch)

func test_storm_is_darker_than_monastery():
	assert_true(Grade.STORM.get_luminance() < Grade.MONASTERY.get_luminance())

const CAPE := Color(0.72, 0.12, 0.14)

func _hue_gap(a: Color, b: Color) -> float:
	var d := absf(a.h - b.h) * 360.0
	return minf(d, 360.0 - d)

func test_saturated_red_stays_red():
	for pan in [0.0, 1920.0]:
		var out := Grade.apply(CAPE, pan)
		assert_true(_hue_gap(out, CAPE) <= 15.0, "cape hue at pan %s: %s vs %s" % [pan, out.h * 360.0, CAPE.h * 360.0])
		assert_true(out.s > 0.6, "cape stays saturated at pan %s" % pan)

func test_neutral_grey_is_tinted_like_the_factor():
	for pan in [0.0, 1920.0]:
		var g := Color(0.6, 0.6, 0.6)
		var out := Grade.apply(g, pan)
		var f := Grade.factor(pan)
		assert_almost(out.r, g.r * f.r, 0.01, "r")
		assert_almost(out.g, g.g * f.g, 0.01, "g")
		assert_almost(out.b, g.b * f.b, 0.01, "b")

func test_output_never_brighter():
	for pan in [0.0, 1920.0]:
		for c in [CAPE, Color(0.9, 0.9, 0.9), Color(0.8, 0.6, 0.4), Color(0.1, 0.2, 0.9), Color(1, 1, 1)]:
			assert_true(Grade.apply(c, pan).get_luminance() <= c.get_luminance() + 0.0001, "darker %s at %s" % [c, pan])

# --- colour space switch (A: sheet read as linear, the old look; B: sheet read as sRGB, correct) ---

func test_a_keeps_the_old_values_exactly():
	assert_eq(Grade.MONASTERY, Color(0.62, 0.68, 0.92), "A monastery")
	assert_eq(Grade.STORM, Color(0.54, 0.61, 0.90), "A storm")
	assert_eq(Grade.factor_for(0.0, false), Color(0.62, 0.68, 0.92), "A factor at 0")
	assert_eq(Grade.factor_for(1920.0, false), Color(0.54, 0.61, 0.90), "A factor at 1920")
	assert_eq(Grade.factor(0.0), Grade.factor_for(0.0, false), "factor() stays A (spear modulate)")

func test_b_has_its_own_values():
	var c0 := Grade.factor_for(0.0, true)
	var c1 := Grade.factor_for(1920.0, true)
	assert_almost(c0.r, Grade.MONASTERY_B.r, 0.001)
	assert_almost(c0.b, Grade.MONASTERY_B.b, 0.001)
	assert_almost(c1.g, Grade.STORM_B.g, 0.001)
	assert_true(Grade.MONASTERY_B != Grade.MONASTERY, "B differs from A")
	assert_true(Grade.STORM_B.get_luminance() < Grade.MONASTERY_B.get_luminance(), "storm still darker in B")

func test_b_is_never_darker_than_a_and_never_a_boost():
	# B reads darker pixels (sRGB decoded), so its factor lifts A's, but stays a grade (<= 1.5 per channel)
	for pair in [[Grade.MONASTERY, Grade.MONASTERY_B], [Grade.STORM, Grade.STORM_B]]:
		for ch in 3:
			assert_true(pair[1][ch] >= pair[0][ch], "B factor channel %d at least A" % ch)
			assert_true(pair[1][ch] <= 1.5, "B factor channel %d is a grade" % ch)

func test_figure_factor_follows_the_switch():
	Grade.srgb = false
	assert_eq(Grade.figure_factor(0.0), Grade.factor_for(0.0, false), "A")
	Grade.srgb = true
	assert_eq(Grade.figure_factor(0.0), Grade.factor_for(0.0, true), "B")

func test_b_red_cape_keeps_its_hue():
	for pan in [0.0, 1920.0]:
		var out := Grade.apply(CAPE, pan, true)
		assert_true(_hue_gap(out, CAPE) <= 15.0, "B cape hue at pan %s" % pan)

func test_apply_default_is_a():
	assert_eq(Grade.apply(CAPE, 0.0), Grade.apply(CAPE, 0.0, false))

func test_arg_parsing_of_farbe():
	assert_true(Grade.mode_from_arg("b"), "farbe=b")
	assert_true(Grade.mode_from_arg(""), "default is B")
	assert_true(Grade.mode_from_arg("x"), "unknown stays B")
	assert_false(Grade.mode_from_arg("a"), "farbe=a")
	assert_false(Grade.mode_from_arg("A"), "farbe=A")

func test_toggle_and_label():
	Grade.srgb = true
	assert_eq(Grade.label(), "Farbe B")
	Grade.toggle()
	assert_false(Grade.srgb)
	assert_eq(Grade.label(), "Farbe A")
	Grade.toggle()
	assert_true(Grade.srgb)
	assert_eq(Grade.label(), "Farbe B")

func test_default_is_b():
	assert_true(Grade.srgb, "static default is B")

func test_shader_switches_at_runtime():
	var code := HeroView.SHADER
	assert_true(code.contains("uniform bool srgb"), "a bool uniform does the switch")
	assert_false(code.contains("sheet : source_color") or code.contains("sampler2D sheet : source_color"), "no sampler hint (a hint cannot toggle)")
	assert_true(code.contains("pow(") or code.contains("0.04045"), "sRGB to linear in the shader")

func test_grade_comment_names_the_colour_space():
	var src := FileAccess.get_file_as_string("res://scripts/play/grade.gd")
	assert_false(src.contains("Mirrored by SHADER_FUNC"), "the vague comment is gone")
	assert_true(src.contains("linear"), "comment says which colour space")
