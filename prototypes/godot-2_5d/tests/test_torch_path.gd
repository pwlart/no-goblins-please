extends TestCase

func test_before_throw_in_hand():
	var p := TorchPath.pose(0.3)
	assert_eq(p.pos, TorchPath.REL)
	assert_eq(p.angle, 0.0)
	assert_false(p.landed)

func test_apex_mid_flight():
	var p := TorchPath.pose(0.6 + 0.6)
	assert_almost(p.pos.y, lerpf(723.0, 802.0, 0.5) - 113.0, 0.01)

func test_lands():
	var p := TorchPath.pose(0.6 + 1.2 + 0.3)
	assert_true(p.landed)
	assert_almost_v2(p.pos, TorchPath.LAND, 0.01)

func test_turns_at_landing():
	assert_almost(TorchPath.pose(1.8).angle, deg_to_rad(790.0), 1e-3)

func test_flame_follows_the_turning_stem():
	var p := TorchPath.pose(0.3)
	assert_almost_v2(p.flame, TorchPath.REL + TorchPath.FLAME_OFS, 1e-4)

func test_pose_is_time_based():
	var t30 := 0.0
	for i in 45: t30 += 1.0 / 30.0
	var t60 := 0.0
	for i in 90: t60 += 1.0 / 60.0
	assert_almost_v2(TorchPath.pose(t30).pos, TorchPath.pose(t60).pos, 0.5)
