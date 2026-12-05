extends TestCase
## Sfx: every sound has a loadable ogg, the distance gain, the voice nodes and the event cues.

func test_names_are_the_twenty_three_sounds():
	assert_eq(Sfx.NAMES.size(), 23, "count")
	var seen := {}
	for n in Sfx.NAMES:
		seen[n] = true
	assert_eq(seen.size(), 23, "unique")

func test_every_name_has_ogg():
	for n in Sfx.NAMES:
		assert_true(FileAccess.file_exists(Sfx.path(n)), "%s exists" % n)
		var s := load(Sfx.path(n)) as AudioStreamOggVorbis
		assert_true(s != null and s.get_length() > 0.05, "%s loads" % n)

func test_path_names_the_ogg():
	assert_eq(Sfx.path("step"), "res://audio/sfx/step.ogg")

func test_loops_loop_and_one_shots_do_not():
	for n in Sfx.NAMES:
		assert_eq(Sfx.stream(n).loop, n in Sfx.LOOPS, "%s loop flag" % n)

func test_gain_is_full_on_screen_and_fades_out_of_it():
	assert_almost(Sfx.gain_for(Vector2.INF), 1.0, 0.0001, "no position")
	assert_almost(Sfx.gain_for(Vector2(900, 0)), 1.0, 0.0001, "on screen")
	var mid := Sfx.gain_for(Vector2(1600, 0))
	assert_true(mid < 1.0 and mid > Sfx.gain_for(Vector2(2400, 0)), "falls with distance")
	assert_almost(Sfx.gain_for(Vector2(9000, 0)), Sfx.FAR_GAIN, 0.0001, "floor")
	assert_true(Sfx.gain_for(Vector2(-1600, 0)) == mid, "left and right alike")

func test_async_play_adds_a_voice_that_goes_away():
	Sfx.play(node, "step", Vector2.INF, 0.5)
	assert_eq(node.get_child_count(), 1, "one voice")
	var p := node.get_child(0) as AudioStreamPlayer
	assert_true(p != null and p.stream == Sfx.stream("step"), "plays the step stream")
	assert_almost(p.volume_linear, 0.5, 0.0001, "gain")
	p.finished.emit()
	await step_physics(2)
	assert_eq(node.get_child_count(), 0, "freed when finished")

func test_async_far_sounds_are_quieter():
	Sfx.play(node, "land", Vector2(2400, 0))
	assert_true((node.get_child(0) as AudioStreamPlayer).volume_linear < 0.5, "far")

func test_async_voices_are_capped():
	for i in Sfx.MAX_VOICES + 10:
		Sfx.play(node, "step")
	assert_eq(tree.get_nodes_in_group(&"sfx_voice").size(), Sfx.MAX_VOICES, "cap")
	for c in node.get_children():
		c.free()   # at once, so that the voices do not count against the next test

func test_async_loop_returns_a_playing_looping_player():
	var p := Sfx.loop(node, "torch_crackle", 0.3)
	assert_true(p.stream.loop, "loops")
	assert_almost(p.volume_linear, 0.3, 0.0001)
	assert_true(p.is_inside_tree(), "in the tree")

func test_thunder_picks_the_sound_by_strength_and_scales_by_weight():
	assert_eq(Sfx.thunder_name(0.6), "thunder_1", "weak is distant")
	assert_eq(Sfx.thunder_name(1.0), "thunder_2", "strong is close")
	Sfx.trace_on = true
	Sfx.trace.clear()
	Sfx.on_thunder(null, 1.0, 0.5)
	Sfx.trace_on = false
	assert_eq(Sfx.trace, ["thunder_2"] as Array[String], "traced")

func test_async_thunder_volume_follows_the_weight():
	Sfx.on_thunder(node, 0.7, 0.4)
	assert_almost((node.get_child(0) as AudioStreamPlayer).volume_linear, 0.4, 0.0001)

func test_rain_volume_follows_the_storm_weight():
	assert_eq(Sfx.rain_gain(0.0), 0.0, "dry in the monastery")
	assert_true(Sfx.rain_gain(1.0) > Sfx.rain_gain(0.5) and Sfx.rain_gain(0.5) > 0.0, "grows with the weight")

func test_toad_states_have_their_cues():
	assert_eq(Sfx.toad_cue(&"wake"), "toad_wake")
	assert_eq(Sfx.toad_cue(&"dive"), "toad_dive")
	assert_eq(Sfx.toad_cue(&"hurt"), "toad_hit")
	assert_eq(Sfx.toad_cue(&"dead"), "toad_die")
	assert_eq(Sfx.toad_cue(&"hover"), "", "hover is silent (the wing beat is its own cue)")

func test_candle_states_have_their_cues():
	assert_eq(Sfx.candle_cue(&"burning"), "candle_ignite")
	assert_eq(Sfx.candle_cue(&"dead"), "candle_die")
	assert_eq(Sfx.candle_cue(&"walk"), "")

func test_async_muted_sfx_makes_no_voice_and_no_sound_from_loops():
	var before := tree.get_nodes_in_group(&"sfx_voice").size()
	Sfx.muted = true
	Sfx.play(node, "step")
	var p := Sfx.loop(node, "torch_crackle", 0.3)
	Sfx.muted = false
	assert_eq(tree.get_nodes_in_group(&"sfx_voice").size(), before, "no voice while muted")
	assert_true(p != null and not p.playing, "the loop does not play while muted")
