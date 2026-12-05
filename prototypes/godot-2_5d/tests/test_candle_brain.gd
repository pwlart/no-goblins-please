extends TestCase

const DT := 1.0 / 60.0

func _run(b: CandleBrain, seconds: float) -> void:
	for i in int(round(seconds / DT)):
		b.step(DT)

func test_starts_walking_inside_the_patrol():
	var b := CandleBrain.new()
	assert_eq(b.state, &"walk")
	assert_true(b.pos.x > CandleBrain.PATROL.x and b.pos.x < CandleBrain.PATROL.y, "starts inside the patrol range")
	assert_almost(b.pos.y, CandleBrain.FLOOR_Y, 0.01, "on the bridge")

func test_walks_at_speed():
	var b := CandleBrain.new()
	var x0 := b.pos.x
	_run(b, 1.0)
	assert_almost(absf(b.pos.x - x0), CandleBrain.SPEED, 0.5, "covers SPEED px in a second")

func test_turns_at_patrol_end():
	var b := CandleBrain.new()
	var seen_left := false
	var seen_right := false
	var turns := 0
	var was := b.facing
	# long enough for three full lengths of the patrol (the first turn comes early, the start is inside the range)
	var t_end := 3.0 * (CandleBrain.PATROL.y - CandleBrain.PATROL.x) / CandleBrain.SPEED + 2.0
	var t := 0.0
	while t < t_end:
		b.step(DT)
		t += DT
		assert_true(b.pos.x >= CandleBrain.PATROL.x and b.pos.x <= CandleBrain.PATROL.y, "stays in the patrol range, x=%s" % b.pos.x)
		seen_left = seen_left or b.facing == -1
		seen_right = seen_right or b.facing == 1
		if b.facing != was:
			turns += 1
			var at_end := absf(b.pos.x - CandleBrain.PATROL.x) < 2.0 or absf(b.pos.x - CandleBrain.PATROL.y) < 2.0
			assert_true(at_end, "turns only at an end, x=%s" % b.pos.x)
		was = b.facing
	assert_true(seen_left and seen_right, "faces both ways")
	assert_true(turns >= 3, "turned %d times" % turns)

func test_two_spear_hits_kill():
	var b := CandleBrain.new()
	b.take_hit(1, false)
	assert_eq(b.state, &"hurt", "one spear hit only hurts")
	assert_eq(b.hp, CandleBrain.MAX_HP - 1)
	b.take_hit(1, false)
	assert_eq(b.state, &"dead", "the second kills")

func test_hurt_returns_to_walk():
	var b := CandleBrain.new()
	b.take_hit(1, false)
	var x := b.pos.x
	_run(b, CandleBrain.HURT_S - 0.1)
	assert_eq(b.state, &"hurt", "still hurt")
	assert_almost(b.pos.x, x, 0.01, "stands still while hurt")
	_run(b, 0.2)
	assert_eq(b.state, &"walk", "walks on")

func test_torch_ignites_then_dies_after_burn():
	var b := CandleBrain.new()
	b.take_hit(2, true)
	assert_eq(b.state, &"burning")
	_run(b, CandleBrain.BURN_S - 0.1)
	assert_eq(b.state, &"burning", "still burning just before the end")
	_run(b, 0.2)
	assert_eq(b.state, &"dead", "dead after BURN_S")

func test_spear_does_not_ignite():
	var b := CandleBrain.new()
	b.take_hit(1, false)
	_run(b, CandleBrain.BURN_S + 1.0)
	assert_false(b.state == &"burning" or b.state == &"dead", "a spear hit never burns it, state %s" % b.state)

func test_spear_hit_while_burning_changes_nothing():
	var b := CandleBrain.new()
	b.take_hit(2, true)
	_run(b, 0.5)
	b.take_hit(1, false)
	assert_eq(b.state, &"burning")
	assert_almost(b.state_time, 0.5, 0.05, "burn clock not restarted")

func test_dead_is_gone_after_the_death_animation():
	var b := CandleBrain.new()
	b.take_hit(2, true)
	_run(b, CandleBrain.BURN_S + 0.1)
	assert_eq(b.state, &"dead")
	assert_false(b.gone, "not gone yet")
	_run(b, CandleBrain.DEAD_S)
	assert_true(b.gone, "gone after DEAD_S")

func test_reset_restores_walk():
	var b := CandleBrain.new()
	_run(b, 3.0)
	b.take_hit(2, true)
	_run(b, 0.3)
	b.reset()
	assert_eq(b.state, &"walk")
	assert_almost(b.pos.x, CandleBrain.START_X, 0.01, "back at the start")
	assert_eq(b.hp, CandleBrain.MAX_HP, "full hit points")
	b.take_hit(1, false)
	assert_eq(b.state, &"hurt", "one spear hit does not kill after a reset")

const HERO_Y := 644.0

func test_speed_value():
	assert_almost(CandleBrain.SPEED, 100.0, 0.01)

func test_chases_hero_on_the_right():
	var b := CandleBrain.new()
	var hero := Vector2(b.pos.x + CandleBrain.CHASE_RANGE - 50.0, HERO_Y)
	var x0 := b.pos.x
	b.step(DT, hero)
	assert_eq(b.facing, 1, "turns toward the hero")
	assert_true(b.pos.x > x0, "walks at him")
	assert_almost(b.pos.x - x0, CandleBrain.SPEED * DT, 0.01)

func test_chases_hero_on_the_left():
	var b := CandleBrain.new()
	b.facing = 1
	var x0 := b.pos.x
	b.step(DT, Vector2(x0 - 100.0, HERO_Y))
	assert_eq(b.facing, -1)
	assert_true(b.pos.x < x0)

func test_ignores_hero_beyond_range():
	var b := CandleBrain.new()
	var x0 := b.pos.x
	b.step(DT, Vector2(x0 + CandleBrain.CHASE_RANGE + 50.0, HERO_Y))
	assert_eq(b.facing, -1, "keeps patrolling left")
	assert_true(b.pos.x < x0)

func test_ignores_hero_on_another_floor():
	var b := CandleBrain.new()
	var x0 := b.pos.x
	b.step(DT, Vector2(x0 + 100.0, HERO_Y - CandleBrain.CHASE_BAND - 50.0))
	assert_eq(b.facing, -1, "hero on a higher floor is ignored")

func test_chase_stays_within_patrol():
	var b := CandleBrain.new()
	b.pos.x = CandleBrain.PATROL.y - 100.0
	for i in 600:
		b.step(DT, Vector2(CandleBrain.PATROL.y + 300.0, HERO_Y))   # hero beyond the right end, but within range of the end
		assert_true(b.pos.x >= CandleBrain.PATROL.x and b.pos.x <= CandleBrain.PATROL.y, "x=%s" % b.pos.x)
	assert_true(absf(b.pos.x - CandleBrain.PATROL.y) < 0.01, "stops at the right end, x=%s" % b.pos.x)

func test_chase_at_the_ends_keeps_facing_the_hero():
	var b := CandleBrain.new()
	b.pos.x = CandleBrain.PATROL.y
	for i in 5:
		b.step(DT, Vector2(CandleBrain.PATROL.y + 200.0, HERO_Y))
		assert_eq(b.facing, 1, "waits at the right end facing the hero")
	b.pos.x = CandleBrain.PATROL.x
	for i in 5:
		b.step(DT, Vector2(CandleBrain.PATROL.x - 200.0, HERO_Y))
		assert_eq(b.facing, -1, "waits at the left end facing the hero")
