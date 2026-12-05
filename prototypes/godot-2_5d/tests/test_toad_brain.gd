extends TestCase

const HERO_NEAR := Vector2(3000, 600)

func _awake(b: ToadBrain) -> void:
	b.step(0.1, HERO_NEAR)
	b.step(ToadBrain.WAKE_S, HERO_NEAR)
	assert_true(_until(b, &"hover", HERO_NEAR), "reaches the hover point")

## Steps until the state is `want` (at most `max_s` seconds); returns whether it got there.
func _until(b: ToadBrain, want: StringName, hero: Vector2, max_s := 6.0) -> bool:
	var t := 0.0
	while t < max_s:
		if b.state == want:
			return true
		b.step(1.0 / 60.0, hero)
		t += 1.0 / 60.0
	return b.state == want

func test_stays_statue_when_far():
	var b := ToadBrain.new(1)
	b.step(1.0, Vector2(2500, 600))
	assert_eq(b.state, &"statue")
	assert_almost_v2(b.pos, ToadBrain.PERCH, 0.01, "stays on the perch")

func test_wakes_when_near():
	var b := ToadBrain.new(1)
	b.step(0.1, HERO_NEAR)
	assert_eq(b.state, &"wake")

func test_wake_takes_wake_time_then_climbs_and_hovers():
	var b := ToadBrain.new(1)
	b.step(0.1, HERO_NEAR)
	b.step(ToadBrain.WAKE_S - 0.2, HERO_NEAR)
	assert_eq(b.state, &"wake", "still waking")
	b.step(0.3, HERO_NEAR)
	assert_eq(b.state, &"rise", "climbs off the perch after waking")
	assert_true(_until(b, &"hover", HERO_NEAR), "then hovers")

func test_hover_height_over_hero():
	var b := ToadBrain.new(3)
	_awake(b)
	var hover_ticks := 0
	for i in 900:
		b.step(1.0 / 60.0, HERO_NEAR)
		if b.state == &"hover":
			hover_ticks += 1
			var above := HERO_NEAR.y - b.pos.y
			var slack := ToadBrain.BOB_PX + 1.0   # the bob and the follow lag around the picked height
			assert_true(above >= ToadBrain.HOVER_Y.x - slack - 20.0 and above <= ToadBrain.HOVER_Y.y + slack + 20.0, "hover height %s at tick %d" % [above, i])
	assert_true(hover_ticks > 200, "spent time hovering (%d ticks)" % hover_ticks)

func test_dives_toward_last_hero_pos():
	var b := ToadBrain.new(1)
	_awake(b)
	assert_true(_until(b, &"dive", HERO_NEAR), "dives within a few seconds")
	var target := HERO_NEAR
	var away := Vector2(2000, 100)   # the hero runs off once the dive has started
	var start := b.pos
	assert_almost_v2(b.dive_to, target, 0.01, "dive aims at the hero position at its start")
	var last := start.distance_to(target)
	var low_y := start.y
	var ticks := int(ToadBrain.DIVE_S * 60.0 * 0.5)
	for i in ticks:
		b.step(1.0 / 60.0, away)
		assert_eq(b.state, &"dive", "still diving")
		var d := b.pos.distance_to(target)
		assert_true(d < last, "closer to the hero position every tick of the first half (%s >= %s)" % [d, last])
		last = d
		low_y = maxf(low_y, b.pos.y)
	while b.state == &"dive":
		b.step(1.0 / 60.0, away)
		low_y = maxf(low_y, b.pos.y)
	assert_eq(b.state, &"rise")
	assert_true(b.pos.distance_to(target) < 10.0, "the dive ends on the old hero position, not on the new one (%s)" % b.pos.distance_to(target))
	assert_true(absf(low_y - target.y) < 10.0, "lowest point of the dive is the target height")

func test_dive_interval():
	var b := ToadBrain.new(5)
	_awake(b)
	var dt := 1.0 / 60.0
	var starts: Array[float] = []
	var t := 0.0
	var was := b.state
	while t < 30.0:
		b.step(dt, HERO_NEAR)
		t += dt
		if b.state == &"dive" and was != &"dive":
			starts.append(t)
		was = b.state
	assert_true(starts.size() >= 8, "many dives in 30 s, got %d" % starts.size())
	# gap = the picked interval, unless the dive, the glide and the climb back to the hover point take longer
	var recover := ToadBrain.DIVE_S + ToadBrain.SWOOP_S + (ToadBrain.HOVER_Y.y + ToadBrain.BOB_PX + 150.0) / ToadBrain.RISE_SPEED
	var longest := maxf(ToadBrain.DIVE_EVERY.y, recover)
	for i in range(1, starts.size()):
		var gap := starts[i] - starts[i - 1]
		assert_true(gap >= ToadBrain.DIVE_EVERY.x - dt and gap <= longest + dt, "dive gap %s outside [%s, %s]" % [gap, ToadBrain.DIVE_EVERY.x, longest])

func test_three_hits_kill():
	var b := ToadBrain.new(1)
	_awake(b)
	b.take_hit(1)
	assert_eq(b.state, &"hurt")
	b.take_hit(1)
	b.take_hit(1)
	assert_eq(b.state, &"dead")

func test_torch_hit_counts_two():
	var b := ToadBrain.new(1)
	_awake(b)
	b.take_hit(2)
	b.take_hit(1)
	assert_eq(b.state, &"dead")

func test_hurt_returns_to_flight():
	var b := ToadBrain.new(1)
	_awake(b)
	b.take_hit(1)
	for i in 60:
		b.step(1.0 / 60.0, HERO_NEAR)
	assert_true(b.state in [&"rise", &"hover", &"dive"], "flies on after a hit, state %s" % b.state)

func test_reset_back_to_statue():
	var b := ToadBrain.new(1)
	_awake(b)
	b.step(1.0, HERO_NEAR)
	b.take_hit(1)
	b.reset()
	assert_eq(b.state, &"statue")
	assert_almost_v2(b.pos, ToadBrain.PERCH, 0.01, "back on the perch")
	b.take_hit(1)
	b.take_hit(1)
	assert_false(b.state == &"dead", "full hit points again after reset")

func test_dead_falls_and_is_gone():
	var b := ToadBrain.new(1)
	_awake(b)
	b.take_hit(3)
	var y0 := b.pos.y
	b.step(0.5, HERO_NEAR)
	assert_true(b.pos.y > y0, "falls")
	assert_false(b.gone, "not gone yet")
	b.step(ToadBrain.DEAD_S, HERO_NEAR)
	assert_true(b.gone, "gone after the fall")
