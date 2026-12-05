extends TestCase
## Spears and torches in a real PlayWorld, thrown by the hero with simulated actions.

func _world() -> PlayWorld:
	var w := PlayWorld.new()
	node.add_child(w)
	return w

func _release() -> void:
	for a in ["move_left", "move_right", "jump", "throw_spear", "throw_torch"]:
		Input.action_release(a)

## Presses an action for 3 ticks.
func _tap(action: String) -> void:
	Input.action_press(action)
	await step_physics(3)
	Input.action_release(action)

func _torches(w: PlayWorld) -> Array[ThrownTorch]:
	var out: Array[ThrownTorch] = []
	for c in w.get_children():
		if c is ThrownTorch:
			out.append(c)
	return out

func _spears(w: PlayWorld) -> Array[Spear]:
	var out: Array[Spear] = []
	for c in w.get_children():
		if c is Spear:
			out.append(c)
	return out

func test_async_torch_lands_and_burns():
	var w := _world()
	await step_physics(30)
	var h := w.hero
	var x0 := h.position.x
	await _tap("throw_torch")
	await step_physics(40)
	var ts := _torches(w)
	assert_eq(ts.size(), 1, "one torch")
	if ts.is_empty():
		return
	await step_physics(130)
	var t := ts[0]
	assert_true(t.landed, "landed")
	assert_true(t.burning, "burning")
	# the flat-ground range is 300 px; the fist is above the floor, so the torch flies on until it reaches the floor
	var v := Throws.torch_velocity(1)
	var g := Throws.torch_gravity()
	var drop := (810.0 - ThrownTorch.RADIUS) - t.origin.y
	var flight := (-v.y + sqrt(v.y * v.y + 2.0 * g * drop)) / g
	assert_almost(t.position.x - t.origin.x, v.x * flight, 12.0, "lands where the ballistic path says")
	assert_true(t.position.x - x0 > Throws.TORCH_RANGE_PX, "at least the flat range")
	assert_almost(t.position.y, 810.0 - ThrownTorch.RADIUS, 2.0, "rests on floor 1")
	_release()

func test_async_fourth_torch_puts_out_oldest():
	var w := _world()
	await step_physics(30)
	var first: ThrownTorch = null
	var first_landed_tick := -1
	var tick := 0
	var landed_all := false
	var throws := 0
	var next_throw := 0
	while not landed_all and tick < 1200:
		if throws < 4 and tick >= next_throw:
			Input.action_press("move_right")
			await step_physics(12)
			Input.action_release("move_right")
			await _tap("throw_torch")
			tick += 15
			throws += 1
			next_throw = tick + 45
			continue
		await step_physics(1)
		tick += 1
		var ts := _torches(w)
		if first == null and not ts.is_empty():
			first = ts[0]
		if first != null and first.landed and first_landed_tick < 0:
			first_landed_tick = tick
		landed_all = throws == 4 and ts.size() == 4 and ts[3].landed
	assert_true(landed_all, "all four landed")
	if not landed_all:
		return
	await step_physics(2)
	# time-independent: the first torch still has most of its burn time left, so only the cap can have put it out
	var elapsed := float(tick - first_landed_tick) / 60.0
	assert_true(elapsed < Throws.TORCH_BURN_S - 2.0 * Throws.FADE_S, "the burn timer is far from over: %s s" % elapsed)
	var ts := _torches(w)
	assert_false(ts[0].burning, "the oldest was put out")
	assert_true(ts[0].burn_left <= Throws.FADE_S, "it is fading")
	for i in range(1, 4):
		assert_true(ts[i].burning, "torch %d still burns" % i)
	_release()

func test_async_torch_thrown_into_wall_drops_in_front():
	var w := _world()
	w.checkpoint = 1
	w.reset()
	await step_physics(30)
	w.hero.position.x = 3240.0
	await step_physics(4)
	assert_eq(w.hero.floor_id, "6", "on floor 6")
	await _tap("throw_torch")
	var worst := 0.0
	for i in 200:
		await step_physics(1)
		for t in _torches(w):
			if t.position.y > 474.0:
				worst = maxf(worst, t.position.x)
	assert_true(worst < 3270.0, "never inside the tower wall below its top: x=%s" % worst)
	var ts := _torches(w)
	assert_eq(ts.size(), 1, "the torch lies on floor 6 (floor 6 ends at the wall, so it cannot fall)")
	if ts.size() == 1:
		assert_true(ts[0].landed, "landed")
		assert_true(ts[0].position.x < 3270.0, "in front of the wall: %s" % ts[0].position.x)
		assert_almost(ts[0].position.y, 645.0 - ThrownTorch.RADIUS, 2.0, "on floor 6")
	_release()

func test_async_spear_sticks_then_fades():
	var w := _world()
	w.checkpoint = 1
	w.reset()
	await step_physics(30)
	await _tap("throw_spear")
	await step_physics(30)
	var ss := _spears(w)
	assert_eq(ss.size(), 1, "one spear")
	if ss.is_empty():
		return
	var s := ss[0]
	await step_physics(10)
	assert_true(s.stuck, "stuck in the tower wall")
	await step_physics(135)
	assert_true(not is_instance_valid(s) or s.is_queued_for_deletion(), "gone after 2 s")
	_release()

func test_async_cooldowns():
	var w := _world()
	await step_physics(30)
	await _tap("throw_torch")
	await step_physics(15)
	await _tap("throw_torch")
	await step_physics(40)
	assert_eq(_torches(w).size(), 1, "second throw inside 1 s is ignored")
	await step_physics(60)
	await _tap("throw_torch")
	await step_physics(25)
	assert_eq(_torches(w).size(), 2, "after the cooldown it works")
	_release()

func test_async_spear_limit_in_flight():
	var w := _world()
	w.checkpoint = 0
	await step_physics(30)
	for i in 3:
		await _tap("throw_spear")
		await step_physics(22)
	var flying := 0
	for s in _spears(w):
		if not s.stuck:
			flying += 1
	assert_true(flying <= Throws.SPEAR_MAX, "at most two in flight: %d" % flying)
	_release()

func test_async_reset_removes_throws():
	var w := _world()
	await step_physics(30)
	await _tap("throw_torch")
	await step_physics(20)
	await _tap("throw_spear")
	await step_physics(15)
	assert_true(_torches(w).size() + _spears(w).size() > 0, "something is thrown")
	w.reset()
	await step_physics(2)
	assert_eq(_torches(w).size() + _spears(w).size(), 0, "reset removes all throws")
	_release()

class Dummy extends Area2D:
	var hits: Array = []
	func take_hit(dmg: int, ign: bool) -> void:
		hits.append([dmg, ign])

func _dummy(w: PlayWorld, at: Vector2) -> Dummy:
	var d := Dummy.new()
	d.add_to_group(&"enemy")
	d.collision_layer = Throws.ENEMY_LAYER
	d.collision_mask = 0
	var cs := CollisionShape2D.new()
	var r := RectangleShape2D.new()
	r.size = Vector2(60, 140)
	cs.shape = r
	d.add_child(cs)
	d.position = at
	w.add_child(d)
	return d

func test_async_spear_hits_enemy_once():
	var w := _world()
	await step_physics(30)
	var d := _dummy(w, Vector2(w.hero.position.x + 500.0, w.hero.hand_point().y))
	await _tap("throw_spear")
	await step_physics(40)
	assert_eq(d.hits.size(), 1, "one hit")
	if d.hits.size() == 1:
		assert_eq(d.hits[0], [1, false], "1 damage, no fire")
	assert_eq(_spears(w).size(), 0, "the spear is used up")
	_release()

func test_async_torch_hits_enemy_in_the_air():
	var w := _world()
	await step_physics(30)
	var d := _dummy(w, Vector2(w.hero.position.x + 170.0, w.hero.position.y - 150.0))
	await _tap("throw_torch")
	await step_physics(80)
	assert_eq(d.hits.size(), 1, "hit once in flight")
	if d.hits.size() == 1:
		assert_eq(d.hits[0], [2, true], "2 damage, ignites")
	_release()

## Hero at hero_x on floor 6 throws a spear at the tower wall: the tip must never get past x = 3270.
func _spear_at_wall(hero_x: float) -> void:
	var w := _world()
	w.checkpoint = 1
	w.reset()
	await step_physics(30)
	w.hero.position.x = hero_x
	await step_physics(4)
	await _tap("throw_spear")
	var worst_tip := 0.0
	for i in 40:
		await step_physics(1)
		for s in _spears(w):
			worst_tip = maxf(worst_tip, s.position.x + cos(s.angle) * Spear.LENGTH * 0.5)
	assert_true(worst_tip > 0.0, "a spear flew at hero x %s" % hero_x)
	assert_true(worst_tip <= 3271.0, "hero x %s: tip stays in front of the wall, got %s" % [hero_x, worst_tip])
	var ss := _spears(w)
	assert_true(ss.is_empty() or ss[0].stuck, "stuck in the wall")
	_release()

func test_async_spear_stops_at_wall_from_3160():
	await _spear_at_wall(3160.0)

func test_async_spear_stops_at_wall_from_3200():
	await _spear_at_wall(3200.0)

func test_async_spear_stops_at_wall_from_3240():
	await _spear_at_wall(3240.0)
