extends TestCase
## The game events reach Sfx.play in a real PlayWorld (Sfx.trace records the names).

func _world() -> PlayWorld:
	Sfx.trace.clear()
	Sfx.trace_on = true
	var w := PlayWorld.new()
	node.add_child(w)
	return w

func _done() -> void:
	Sfx.trace_on = false
	for a in ["move_left", "move_right", "jump", "throw_spear", "throw_torch"]:
		Input.action_release(a)

func _count(name: String) -> int:
	return Sfx.trace.count(name)

func test_async_hero_events_play_their_sounds():
	var w := _world()
	await step_physics(30)
	Sfx.trace.clear()   # the hero's first landing at the start
	w.hero.stepped.emit()
	w.hero.jumped.emit()
	w.hero.landed.emit()
	w.hero.got_hurt.emit()
	w.hero.died.emit()
	_done()
	for n in ["step", "jump", "land", "hero_hurt", "hero_die"]:
		assert_eq(_count(n), 1, n)

func test_async_running_plants_feet_in_step_with_the_frames():
	var w := _world()
	await step_physics(30)
	Sfx.trace.clear()
	Input.action_press("move_right")
	await step_physics(60)   # one second: 14.3 frames of the 8 frame cycle = two foot plants per cycle
	_done()
	var n := _count("step")
	assert_true(n >= 3 and n <= 4, "about 3.6 foot plants in a second, got %d" % n)

func test_async_standing_is_silent():
	var w := _world()
	await step_physics(30)
	Sfx.trace.clear()
	await step_physics(60)
	_done()
	assert_eq(_count("step"), 0, "no steps")
	assert_eq(_count("land"), 0, "no landing")

func test_async_a_real_jump_and_landing():
	var w := _world()
	await step_physics(30)
	Sfx.trace.clear()
	Input.action_press("jump")
	await step_physics(90)
	_done()
	assert_eq(_count("jump"), 1, "one jump")
	assert_eq(_count("land"), 1, "one landing")

func test_async_spear_throw_and_stick():
	var w := _world()
	w.checkpoint = 1   # on the storm bridge in front of the tower wall
	w.reset()
	await step_physics(30)
	Sfx.trace.clear()
	Input.action_press("throw_spear")
	await step_physics(3)
	Input.action_release("throw_spear")
	await step_physics(60)
	_done()
	assert_eq(_count("spear_throw"), 1, "throw")
	assert_eq(_count("spear_stick"), 1, "stick")
	assert_eq(_count("spear_hit"), 0, "nothing was hit")

func test_async_torch_throw_land_and_crackle():
	var w := _world()
	await step_physics(30)
	Input.action_press("throw_torch")
	await step_physics(3)
	Input.action_release("throw_torch")
	await step_physics(150)
	_done()
	assert_eq(_count("torch_throw"), 1, "throw")
	assert_eq(_count("torch_land"), 1, "land")
	var t: ThrownTorch
	for c in w.get_children():
		if c is ThrownTorch:
			t = c
	assert_true(t != null and t.burning, "burning")
	assert_true(t._crackle != null and t._crackle.playing and t._crackle.volume_linear > 0.05, "crackles while it burns")

func test_async_crackle_stops_when_the_torch_is_out():
	var w := _world()
	await step_physics(30)
	Input.action_press("throw_torch")
	await step_physics(3)
	Input.action_release("throw_torch")
	await step_physics(150)
	var t: ThrownTorch
	for c in w.get_children():
		if c is ThrownTorch:
			t = c
	t.extinguish()
	t.burn_left = 0.1
	await step_physics(6)
	_done()
	assert_true(t._crackle.volume_linear < 0.05, "quiet once it is out")

func test_async_spears_hit_and_kill_the_candle_monster():
	var w := _world()
	await step_physics(5)
	var candle: CandleMonster
	for c in w.get_children():
		if c is CandleMonster:
			candle = c
	candle.brain.pos = Vector2(1900, CandleBrain.FLOOR_Y)
	w.hero.position = Vector2(1600, 569)
	w.hero.invuln = 99.0
	Sfx.trace.clear()
	for i in 2:
		w.hero.facing = 1
		w.hero.spear_cd = 0.0
		w._on_threw(&"spear", w.hero.position)
		await step_physics(45)
	_done()
	assert_eq(_count("spear_hit"), 2, "two spears hit")
	assert_eq(_count("candle_die"), 1, "the second kills it")

func test_async_a_torch_sets_the_candle_monster_alight():
	var w := _world()
	await step_physics(5)
	var candle: CandleMonster
	for c in w.get_children():
		if c is CandleMonster:
			candle = c
	candle.brain.pos = Vector2(1950, CandleBrain.FLOOR_Y)   # the torch comes down at about x = 1870 after a second
	w.hero.position = Vector2(1560, 569)
	w.hero.invuln = 99.0
	Sfx.trace.clear()
	w.hero.facing = 1
	w._on_threw(&"torch", w.hero.position)
	await step_physics(150)
	assert_eq(_count("candle_ignite"), 1, "ignites")
	await step_physics(120)
	_done()
	assert_eq(_count("candle_die"), 1, "burns down")

func test_async_candle_walks_with_steps():
	var w := _world()
	await step_physics(5)
	w.hero.position = Vector2(300, 400)
	Sfx.trace.clear()
	await step_physics(90)   # 1.5 s at 8 fps: 12 frames of a 6 frame loop = 4 foot plants
	_done()
	var n := _count("candle_step")
	assert_true(n >= 3 and n <= 5, "about 4 steps, got %d" % n)

func test_async_the_toad_wakes_dives_and_beats_its_wings():
	var w := _world()
	await step_physics(5)
	var toad := w.enemies[0] as Toad
	for i in 1200:
		if toad.brain.state == &"dive":
			break
		w.hero.invuln = 99.0
		w.hero.position = Vector2(3200, 600)
		w.hero.velocity = Vector2.ZERO
		await step_physics(1)
	_done()
	assert_eq(toad.brain.state, &"dive", "reached the dive")
	assert_eq(_count("toad_wake"), 1, "woke once")
	assert_true(_count("toad_dive") >= 1, "dives")
	assert_true(_count("wing") >= 2, "wing beats while it hovers")

func test_async_the_toad_hit_and_die():
	var w := _world()
	await step_physics(5)
	var toad := w.enemies[0] as Toad
	toad.take_hit(1, false)   # wakes it
	for i in 120:
		await step_physics(1)
	toad.take_hit(1, false)
	await step_physics(2)
	assert_eq(_count("toad_hit"), 1, "hurt")
	toad.brain.state_time = 10.0
	toad.take_hit(5, true)
	await step_physics(2)
	_done()
	assert_eq(_count("toad_die"), 1, "dies")
