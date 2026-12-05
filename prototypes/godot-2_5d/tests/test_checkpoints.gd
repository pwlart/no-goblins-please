extends TestCase

func test_second_after_floor_6():
	assert_eq(Checkpoints.active_index(0, Vector2(3150, 645), "6"), 1)

func test_never_back():
	assert_eq(Checkpoints.active_index(1, Vector2(200, 810), "1"), 1)

func test_stays_first_elsewhere():
	assert_eq(Checkpoints.active_index(0, Vector2(1500, 639), "5"), 0)

func test_points_lie_on_their_floors():
	var ys := {}
	for e in Floors.load_file("res://data/floors.json"):
		ys[e.id] = e.a.y
	assert_almost(Checkpoints.POINTS[0].y, ys["1"], 0.01)
	assert_almost(Checkpoints.POINTS[1].y, ys["6"], 0.01)
