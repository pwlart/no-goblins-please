extends TestCase

const MAX_BELOW_TOP := 40.0   # the flame sits at most this far below the head top (on the wax)

func test_flame_anchor_follows_head_top_in_every_burn_frame():
	var d: Dictionary = CandleMonster.table()["burn"]
	for i in int(d["frames"]):
		var head_top := float(d["head"][i][1])
		var anchor_y := float(d["foot_y"]) - CandleMonster.flame_up("burn", i)
		assert_true(anchor_y >= head_top, "frame %d: flame at y %s above head top %s" % [i, anchor_y, head_top])
		assert_true(anchor_y - head_top <= MAX_BELOW_TOP, "frame %d: flame %s px below head top" % [i, anchor_y - head_top])

func test_flame_sinks_with_the_head():
	assert_true(CandleMonster.flame_up("burn", 3) < CandleMonster.flame_up("burn", 0), "lower in the last burn frame")

func test_flame_a_bit_lower_than_before():
	assert_true(CandleMonster.flame_up("burn", 0) < 150.0, "lower than the old fixed 150 px")
