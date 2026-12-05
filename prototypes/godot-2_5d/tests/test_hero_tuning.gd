extends TestCase

func test_apex_reaches_upper_floors():
	assert_true(HeroTuning.apex_px(false) >= 190.0 and HeroTuning.apex_px(false) <= 230.0, "apex %s" % HeroTuning.apex_px(false))

func test_jump_cut_is_lower():
	assert_true(HeroTuning.apex_px(true) < 0.6 * HeroTuning.apex_px(false))

func test_gravity_and_velocity_match_height_and_time():
	assert_almost(HeroTuning.gravity(), 2.0 * HeroTuning.JUMP_HEIGHT / pow(HeroTuning.JUMP_TIME_TO_APEX, 2.0), 0.01)
	assert_almost(HeroTuning.jump_velocity(), -2.0 * HeroTuning.JUMP_HEIGHT / HeroTuning.JUMP_TIME_TO_APEX, 0.01)

func test_tower_jump_has_margin():
	var gap := _floor_y("6") - _floor_y("7")   # floor 6 to floor 7 (tower top)
	assert_true(HeroTuning.apex_px(false) - gap >= TOWER_MARGIN, "apex %s leaves %s px over the %s px step" % [HeroTuning.apex_px(false), HeroTuning.apex_px(false) - gap, gap])

const TOWER_MARGIN := 45.0

func _floor_y(id: String) -> float:
	for e in Floors.load_file("res://data/floors.json"):
		if e.id == id:
			return e.a.y
	failures.append("missing floor " + id)
	return 0.0
