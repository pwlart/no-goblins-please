extends TestCase

const P0 := Vector2(100, 500)

func _trace(v: Vector2, g: float, dt: float, steps: int) -> Array[Vector2]:
	var pts: Array[Vector2] = []
	for i in steps:
		pts.append(Throws.ballistic(P0, v, g, i * dt))
	return pts

func test_torch_apex_on_flat():
	var top := 0.0
	for p in _trace(Throws.torch_velocity(1), Throws.torch_gravity(), 0.005, 400):
		top = maxf(top, P0.y - p.y)
	assert_almost(top, 113.0, 5.0, "apex over the hand")

func test_torch_range_on_flat():
	var landed_x := -1.0
	var pts := _trace(Throws.torch_velocity(1), Throws.torch_gravity(), 0.005, 400)
	for i in range(10, pts.size()):
		if pts[i].y >= P0.y:
			landed_x = pts[i].x - P0.x
			break
	assert_almost(landed_x, 300.0, 15.0, "range")

func test_torch_mirrors():
	assert_almost(Throws.torch_velocity(-1).x, -Throws.torch_velocity(1).x, 0.001)
	assert_almost(Throws.torch_velocity(-1).y, Throws.torch_velocity(1).y, 0.001)

func test_spear_mostly_flat():
	var p := Throws.ballistic(P0, Throws.spear_velocity(1), Throws.SPEAR_GRAVITY, 0.3)
	assert_true(p.y - P0.y < 20.0, "drop after 0.3 s: %s" % (p.y - P0.y))
	assert_true(p.x - P0.x > 400.0, "carries far")

func test_spin_matches_the_accepted_flight():
	assert_almost(Throws.TORCH_SPIN_DEG_S * Throws.TORCH_FLIGHT_S, TorchPath.TURNS_DEG, 2.0, "turns over one flight")
