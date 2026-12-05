extends TestCase
## Hero on the real floor data, driven by simulated actions.

func _setup(pos: Vector2, vel := Vector2.ZERO) -> HeroBody:
	Floors.build(node, Floors.load_file("res://data/floors.json"))
	var h := HeroBody.new()
	h.position = pos
	h.velocity = vel
	node.add_child(h)
	return h

## Surface y of a floor segment from the data file.
func _y(id: String) -> float:
	for e in Floors.load_file("res://data/floors.json"):
		if e.id == id:
			return e.a.y
	return 0.0

func _stand_y(id: String) -> float:
	return _y(id) - HeroTuning.HITBOX.y * 0.5

func _release() -> void:
	for a in ["move_left", "move_right", "jump"]:
		Input.action_release(a)

func _feet(h: HeroBody) -> float:
	return h.position.y + HeroTuning.HITBOX.y * 0.5

func test_async_hero_lands_on_floor_1():
	var h := _setup(Vector2(200, 700))
	await step_physics(60)
	assert_true(h.is_on_floor(), "on floor")
	assert_almost(h.position.y, _stand_y("1"), 2.0)
	assert_eq(h.floor_id, "1")

func test_async_jump_from_4_reaches_5():
	var h := _setup(Vector2(1440, _stand_y("4") - 1.0))
	await step_physics(10)
	Input.action_press("move_right")
	Input.action_press("jump")
	var ok := false
	for i in 90:
		await step_physics(1)
		if h.is_on_floor() and h.floor_id == "5":
			ok = true
			break
	_release()
	assert_true(ok, "reached 5, floor %s at %s" % [h.floor_id, h.position])

## Runs right + jump from x on floor 6 and returns true if the hero stands on 7 within 90 ticks.
func _jump_6_to_7(x: float) -> bool:
	var h := _setup(Vector2(x, _stand_y("6") - 1.0))
	await step_physics(10)
	Input.action_press("move_right")
	Input.action_press("jump")
	var ok := false
	for i in 90:
		await step_physics(1)
		if h.is_on_floor() and h.floor_id == "7":
			ok = true
			break
	_release()
	return ok

func test_async_jump_from_6_reaches_7():
	assert_true(await _jump_6_to_7(3200.0), "reached 7 from x 3200")

func test_async_jump_from_6_reaches_7_across_the_window():
	assert_true(await _jump_6_to_7(3120.0), "reached 7 from x 3120")

func test_async_fall_lands_on_one_way():
	var h := _setup(Vector2(2000, 300), Vector2(0, HeroTuning.MAX_FALL))
	await step_physics(60)
	assert_true(h.is_on_floor(), "on floor")
	assert_eq(h.floor_id, "5")
	assert_almost(h.position.y, _stand_y("5"), 3.0)

func test_async_jump_through_one_way_from_below():
	var h := _setup(Vector2(2000, 739), Vector2(0, -1100))   # below bridge 5, fast enough to clear it
	await step_physics(90)
	assert_true(h.is_on_floor() and h.floor_id == "5", "stands on top of 5, floor '%s'" % h.floor_id)
	assert_almost(h.position.y, _stand_y("5"), 3.0)

func test_async_edges_hold_hero():
	var h := _setup(Vector2(100, _stand_y("1") - 1.0))
	Input.action_press("move_left")
	await step_physics(180)
	_release()
	assert_true(h.position.x >= 0.0, "left x %s" % h.position.x)
	h.queue_free()
	var h2 := HeroBody.new()
	h2.position = Vector2(3700, _stand_y("7") - 1.0)
	node.add_child(h2)
	Input.action_press("move_right")
	await step_physics(180)
	_release()
	assert_true(h2.position.x <= 3840.0, "right x %s" % h2.position.x)

func test_async_fall_into_gap_dies():
	var h := _setup(Vector2(1040, 900))
	var died := [false]
	h.died.connect(func(): died[0] = true)
	await step_physics(120)
	assert_true(died[0], "died signal")

## The scripted demo (data/demo.json) on the real floors and enemies: it must reach the tower top, defeat the candle monster and
## the toad, and keep the hero alive (about 27 s of physics ticks, so this test is slow).
func test_async_demo_beats_both_enemies():
	var driver := DemoDriver.load_default()   # the node the game uses, added before the world as in Area
	assert_true(driver.demo != null, "demo loads")
	if driver.demo == null:
		return
	node.add_child(driver)
	var world := PlayWorld.new()
	node.add_child(world)
	var deaths := [0]
	world.hero.died.connect(func(): deaths[0] += 1)
	assert_eq(world.enemies.size(), 2, "candle monster and toad at the start")
	var ticks := 0
	while not driver.ended and ticks < int((DemoInput.MAX_DURATION_S + DemoDriver.TAIL_S) * Engine.physics_ticks_per_second):
		await step_physics(1)
		ticks += 1
	DemoInput.release_all()
	assert_true(driver.ended, "the whole script and its tail ran")
	assert_true(driver.demo.finished(), "every event was fed")
	assert_eq(world.enemies.size(), 0, "both enemies are defeated")
	assert_eq(deaths[0], 0, "the hero never died")
	assert_true(world.hero.hp > 0, "the hero is alive")
	assert_eq(world.hero.floor_id, "7", "the hero ends on the tower top")
	assert_true(world.hero.position.x > 3300.0, "the hero is beyond the tower wall, x=%s" % world.hero.position.x)

## End to end: reach floor 6 (the second respawn point becomes active), die in a gap, wait for the respawn.
func test_async_respawn_after_falling_puts_everything_back():
	var world := PlayWorld.new()
	node.add_child(world)
	await step_physics(2)
	var candle: CandleMonster
	for e in world.enemies:
		if e is CandleMonster:
			candle = e
	assert_true(candle != null, "candle monster present")
	var at_reset := []   # the candle monster's brain position the moment the world resets (it patrols on afterwards)
	world.reset_requested.connect(func(): at_reset.append(candle.brain.pos))
	world.hero.respawn(Vector2(3200.0, _stand_y("6")))
	await step_physics(10)
	assert_eq(world.hero.floor_id, "6", "hero stands on floor 6")
	assert_eq(world.checkpoint, 1, "floor 6 activates the second respawn point")
	world.add_child(Spear.launch(Vector2(3000, 500), 1))
	world.hero.hp = 1
	candle.position.x += 60.0
	# fall into the gap before floor 4 (as in test_async_fall_into_gap_dies)
	world.hero.position = Vector2(1040, 900)
	var ticks := int((PlayWorld.RESPAWN_DELAY + 0.5) * Engine.physics_ticks_per_second) + 120
	await step_physics(ticks)
	assert_almost(world.hero.position.x, Checkpoints.POINTS[1].x, 2.0, "back on the active respawn point")
	assert_almost(world.hero.position.y, Checkpoints.POINTS[1].y - HeroTuning.HITBOX.y * 0.5, 6.0, "standing on it")
	assert_eq(world.hero.hp, HeroTuning.MAX_HP, "full hp")
	var throws := 0
	for c in world.get_children():
		if c is Spear or c is ThrownTorch:
			throws += 1
	assert_eq(throws, 0, "throws cleared")
	assert_eq(world.enemies.size(), 2, "living enemies are still there")
	assert_eq(at_reset.size(), 1, "one reset happened")
	if at_reset.size() == 1:
		assert_almost_v2(at_reset[0], Vector2(CandleBrain.START_X, CandleBrain.FLOOR_Y), 0.01, "candle monster put back on its start")
