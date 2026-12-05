extends TestCase

func _first() -> Dictionary:
	return LightningPlan.new(Lightning.SEED).strikes_until(10.0)[0]   # strike 8.6 s, thunder 9.7 s

func _make() -> Array:
	var l := Lightning.new()
	node.add_child(l)
	var got := []
	l.thunder.connect(func(strength: float, weight: float): got.append([strength, weight]))
	return [l, got]

func test_async_no_catch_up_when_starting_late():
	var made := _make()
	made[0].update(8.0, 1.0)
	assert_eq(made[1].size(), 0, "nothing fires for strikes before the first time seen")
	made[0].update(10.0, 1.0)
	assert_eq(made[1].size(), 1, "only the thunder between the two times")
	assert_almost(made[1][0][0], _first()["strength"], 0.0001)
	assert_almost(made[1][0][1], 1.0, 0.0001, "carries the weight")

func test_async_no_thunder_in_the_monastery():
	var made := _make()
	made[0].update(8.0, 0.0)
	made[0].update(10.0, 0.0)
	assert_eq(made[1].size(), 0, "weight 0 stays silent")

func test_async_rewind_replays():
	var made := _make()
	made[0].update(20.0, 0.5)
	made[0].update(5.0, 0.5)
	assert_eq(made[1].size(), 0, "a rewind fires nothing")
	made[0].update(10.0, 0.5)
	assert_eq(made[1].size(), 1)
	assert_almost(made[1][0][1], 0.5, 0.0001)

func test_async_each_thunder_once():
	var made := _make()
	made[0].update(8.0, 1.0)
	made[0].update(10.0, 1.0)
	made[0].update(10.0, 1.0)
	made[0].update(11.0, 1.0)
	assert_eq(made[1].size(), 1)

func test_flat_layers_follow_the_world_mask():
	# the lift on layer pixels follows the same crossfade as StormWeight at the screen centre
	for d in Area.DISTANCES.slice(0, 3):
		var par := LayerMath.parallax(d)
		var ramp := StormWeight.ramp_px("both", par)
		for pan in [0.0, 480.0, 700.0, 960.0, 1200.0, 1440.0, 1920.0]:
			var centre_px: float = LayerMath.PX_W * 0.5 + pan * par
			assert_almost(StormWeight.mask_at(centre_px, ramp), StormWeight.at(pan, "both"), 0.0001, "d=%s pan=%s" % [d, pan])
	assert_almost(StormWeight.mask_at(0.0, StormWeight.ramp_px("both", 1.0)), 0.0, 0.0001, "left end dry")
	assert_almost(StormWeight.mask_at(99999.0, StormWeight.ramp_px("both", 1.0)), 1.0, 0.0001, "right end stormy")
	assert_almost(StormWeight.mask_at(5.0, StormWeight.ramp_px("storm", 1.0)), 1.0, 0.0001)
	assert_almost(StormWeight.mask_at(5.0, StormWeight.ramp_px("monastery", 1.0)), 0.0, 0.0001)
