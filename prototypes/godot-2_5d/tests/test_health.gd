extends TestCase

func test_hit_reduces():
	var h := Health.new(3, 0.0)
	assert_true(h.hit(1, 0.0), "hit lands")
	assert_eq(h.hp, 2, "hp after one hit")
	assert_false(h.dead(), "alive")
	h.hit(2, 0.0)
	assert_eq(h.hp, 0, "hp floor at zero")
	assert_true(h.dead(), "dead at zero")

func test_invulnerable_blocks():
	var h := Health.new(3, 0.5)
	assert_true(h.hit(1, 1.0), "first hit lands")
	assert_false(h.hit(1, 1.4), "second hit inside the window is blocked")
	assert_eq(h.hp, 2, "hp unchanged by the blocked hit")
	assert_true(h.hit(1, 1.5), "hit after the window lands")
	assert_eq(h.hp, 1, "hp after the second hit")

func test_reset():
	var h := Health.new(3, 0.5)
	h.hit(3, 1.0)
	assert_true(h.dead(), "dead")
	h.reset()
	assert_eq(h.hp, 3, "full hp")
	assert_false(h.dead(), "alive again")
	assert_true(h.hit(1, 0.0), "invulnerability cleared by reset")
