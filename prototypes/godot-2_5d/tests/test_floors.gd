extends TestCase

func _segs() -> Array[Dictionary]:
	return Floors.load_file("res://data/floors.json")

func _by_id(id: String) -> Dictionary:
	for e in _segs():
		if e.id == id:
			return e
	failures.append("missing segment " + id)
	return {"a": Vector2.ZERO, "b": Vector2.ZERO, "one_way": false}

func test_loads_all_ids():
	var s := _segs()
	for id in ["1", "3", "4", "5", "6", "7", "tower_wall", "left_edge", "right_edge"]:
		assert_true(s.any(func(e): return e.id == id), id)

func test_tower_top_is_solid():
	assert_false(_by_id("7").one_way)

func test_bridge_is_one_way():
	assert_true(_by_id("5").one_way)

func test_tower_wall_vertical_at_3270():
	var w := _by_id("tower_wall")
	assert_almost(w.a.x, 3270.0, 20.0)
	assert_almost(w.a.x, w.b.x, 0.01)

func test_async_build_makes_one_body_per_segment():
	var s := _segs()
	Floors.build(node, s)
	assert_eq(node.get_child_count(), s.size())
	await step_physics(1)

## The tower top is the painted walkway between the merlons (measured on art/area/L3.png at pan 1920: the parapet top at y 507),
## not the merlon tops (y 476). The wall ends where the floor starts.
func test_tower_top_is_the_painted_walkway():
	assert_almost(_by_id("7").a.y, 507.0, 3.0, "floor 7 y")
	assert_almost(_by_id("7").b.y, _by_id("7").a.y, 0.01, "floor 7 is flat")
	assert_almost(_by_id("tower_wall").a.y, _by_id("7").a.y, 0.01, "wall top meets the floor")
