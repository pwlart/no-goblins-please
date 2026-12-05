extends TestCase

const SPAN_S := 600.0

func test_gaps_within_range():
	var strikes := LightningPlan.new(7).strikes_until(SPAN_S)
	assert_true(strikes.size() > 40, "enough strikes to measure gaps")
	var last := 0.0
	for s in strikes:
		var gap: float = s["t"] - last
		assert_true(gap >= LightningPlan.GAP.x and gap <= LightningPlan.GAP.y, "gap %f" % gap)
		last = s["t"]

func test_thunder_after_flash():
	for s in LightningPlan.new(3).strikes_until(SPAN_S):
		var delay: float = s["thunder_t"] - s["t"]
		assert_true(delay >= LightningPlan.THUNDER_DELAY.x and delay <= LightningPlan.THUNDER_DELAY.y, "delay %f" % delay)

func test_strength_range():
	var strikes := LightningPlan.new(11).strikes_until(SPAN_S)
	assert_true(not strikes.is_empty())
	for s in strikes:
		assert_true(s["strength"] >= LightningPlan.STRENGTH.x and s["strength"] <= LightningPlan.STRENGTH.y, "strength %f" % s["strength"])

func test_same_seed_same_plan():
	assert_eq(LightningPlan.new(5).strikes_until(SPAN_S), LightningPlan.new(5).strikes_until(SPAN_S))
	assert_true(LightningPlan.new(5).strikes_until(SPAN_S) != LightningPlan.new(6).strikes_until(SPAN_S), "other seed differs")

func test_strikes_until_is_a_prefix():
	var plan := LightningPlan.new(9)
	var short := plan.strikes_until(100.0)
	var long := plan.strikes_until(SPAN_S)
	assert_true(short.size() > 0 and short.size() < long.size())
	for i in short.size():
		assert_eq(short[i], long[i])
	for s in short:
		assert_true(s["t"] <= 100.0)

func test_flash_zero_between():
	var plan := LightningPlan.new(5)
	var strikes := plan.strikes_until(SPAN_S)
	assert_almost(plan.flash_at(0.0), 0.0, 0.0001, "before the first strike")
	for i in strikes.size() - 1:
		var t0: float = strikes[i]["t"]
		assert_almost(plan.flash_at(t0 - 0.01), 0.0, 0.0001, "just before strike %d" % i)
		assert_almost(plan.flash_at(t0 + LightningPlan.FLASH_S + 0.01), 0.0, 0.0001, "just after flash %d" % i)
		assert_almost(plan.flash_at(t0 + LightningPlan.FLASH_S), 0.0, 0.0001, "at the end of flash %d" % i)

func test_flash_peaks_with_strength_and_is_double():
	var plan := LightningPlan.new(5)
	for s in plan.strikes_until(60.0):
		var peak := 0.0
		var peaks := 0
		var prev := 0.0
		var rising := false
		var steps := 350
		for k in range(steps + 1):
			var f := plan.flash_at(s["t"] + LightningPlan.FLASH_S * k / steps)
			assert_true(f >= 0.0 and f <= s["strength"] + 0.0001, "flash within strength")
			peak = maxf(peak, f)
			if f > prev + 0.0001:
				rising = true
			elif f < prev - 0.0001 and rising:
				peaks += 1
				rising = false
			prev = f
		assert_almost(peak, s["strength"], 0.03, "peak equals strength")
		assert_eq(peaks, 2, "double flash: two separate peaks")
