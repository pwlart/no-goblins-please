extends TestCase
## PlayWorld.reset(): thrown items are cleared, living enemies are back on their perch, defeated ones stay gone.

func _world() -> PlayWorld:
	var w := PlayWorld.new()
	node.add_child(w)
	return w

## Keeps the hero safe on floor 6 for n ticks (the test is about the reset, not about survival).
func _hold_hero(w: PlayWorld, n: int) -> void:
	for i in n:
		w.hero.invuln = 1.0
		w.hero.position = Vector2(3200, 600)
		w.hero.velocity = Vector2.ZERO
		await step_physics(1)

## The hero stands near the tower (floor 6): the toad wakes by itself.
func _wake_toad(w: PlayWorld) -> Toad:
	await step_physics(5)
	var toad := w.enemies[0] as Toad
	for i in 900:
		if toad.brain.state == &"dive":
			break
		await _hold_hero(w, 1)
	return toad

func test_async_world_has_a_toad_on_its_perch_and_a_candle_monster_on_the_bridge():
	var w := _world()
	await step_physics(5)
	assert_eq(w.enemies.size(), 2, "two enemies")
	assert_true(w.enemies[1] is CandleMonster, "the second is the candle monster")
	var toad := w.enemies[0] as Toad
	assert_true(toad.is_in_group(&"enemy"), "in group enemy")
	assert_eq(toad.brain.state, &"statue")
	assert_almost_v2(toad.brain.pos, ToadBrain.PERCH, 0.01, "on the perch")

func test_async_reset_clears_throws_and_restores_living_enemies():
	var w := _world()
	var toad := await _wake_toad(w)
	assert_eq(toad.brain.state, &"dive", "the toad dives at the hero")
	w.add_child(ThrownTorch.launch(Vector2(3100, 600), 1, w.hero))
	w.add_child(ThrownTorch.launch(Vector2(3100, 560), 1, w.hero))
	w.add_child(Spear.launch(Vector2(3000, 560), 1))
	await step_physics(2)
	w.reset()
	var left := 0
	for c in w.get_children():
		if c is Spear or c is ThrownTorch:
			left += 1
	assert_eq(left, 0, "no throws left")
	assert_eq(toad.brain.state, &"statue", "toad back to stone")
	assert_almost_v2(toad.brain.pos, ToadBrain.PERCH, 0.01, "back on the perch")
	assert_eq(w.enemies.size(), 2, "still listed")

func test_async_defeated_enemy_stays_gone_after_reset():
	var w := _world()
	var toad := await _wake_toad(w)
	toad.take_hit(3, false)
	assert_eq(toad.brain.state, &"dead", "dead")
	await _hold_hero(w, int((ToadBrain.DEAD_S + 1.0) * 60.0))
	assert_false(is_instance_valid(toad), "removed after the fall")
	w.reset()
	await step_physics(3)
	assert_eq(w.enemies.size(), 1, "defeated enemy not restored, only the candle monster is left")
	assert_eq(w.get_tree().get_nodes_in_group(&"enemy").size(), 1, "only the candle monster in the group")

func test_async_touching_the_awake_toad_costs_one_hit_point():
	var w := _world()
	var toad := await _wake_toad(w)
	w.hero.invuln = 0.0
	w.hero.position = toad.position + Toad.BODY_OFFSET
	await step_physics(1)
	assert_eq(w.hero.hp, HeroTuning.MAX_HP - 1, "one hit point lost")
	var statue := _world()
	await step_physics(2)
	var before := statue.hero.hp
	statue.hero.position = ToadBrain.PERCH + Toad.BODY_OFFSET
	await step_physics(1)
	assert_eq(statue.hero.hp, before, "the statue (and the waking toad) does not hurt")

func test_async_reset_during_the_death_fall_does_not_revive_the_toad():
	var w := _world()
	var toad := await _wake_toad(w)
	toad.take_hit(3, false)
	assert_eq(toad.brain.state, &"dead", "dead")
	assert_eq(w.enemies.size(), 1, "defeated at once, not only when it is gone")
	await _hold_hero(w, 30)   # half a second into the 2 s fall
	assert_false(toad.brain.gone, "still falling")
	w.reset()
	await _hold_hero(w, 5)
	assert_true(not is_instance_valid(toad) or toad.brain.state == &"dead", "not revived by the reset")
	assert_eq(w.get_tree().get_nodes_in_group(&"enemy").size(), 1, "only the candle monster in the group")
	await _hold_hero(w, int((ToadBrain.DEAD_S + 0.5) * 60.0))
	assert_false(is_instance_valid(toad), "removed after the fall")
	assert_eq(w.enemies.size(), 1, "stays gone")

func test_async_candle_monster_walks_burns_and_stays_gone_after_reset():
	var w := _world()
	await step_physics(3)
	var candle := w.enemies[1] as CandleMonster
	assert_true(candle.is_in_group(&"enemy") and candle.is_in_group(&"ignitable"), "in both groups")
	var x0 := candle.position.x
	await _hold_hero(w, 30)
	assert_true(absf(candle.position.x - x0) > 1.0, "walks")
	candle.take_hit(2, true)
	assert_eq(candle.brain.state, &"burning", "a torch hit ignites it")
	assert_false(w.enemies.has(candle), "doomed: leaves the list at once")
	assert_false(candle.is_in_group(&"enemy"), "no more hits")
	w.reset()
	await _hold_hero(w, 5)
	assert_eq(candle.brain.state, &"burning", "the reset does not revive it")
	await _hold_hero(w, int((CandleBrain.BURN_S + CandleBrain.DEAD_S + 0.5) * 60.0))
	assert_false(is_instance_valid(candle), "removed after the death animation")
	assert_eq(w.enemies.size(), 1, "only the toad is left")

func test_async_touching_the_candle_monster_costs_one_hit_point():
	var w := _world()
	await step_physics(3)
	var candle := w.enemies[1] as CandleMonster
	w.hero.invuln = 0.0
	w.hero.position = candle.position + CandleMonster.BODY_OFFSET
	await step_physics(1)
	assert_eq(w.hero.hp, HeroTuning.MAX_HP - 1, "one hit point lost")
