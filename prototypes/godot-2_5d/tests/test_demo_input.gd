extends TestCase

func _script() -> Array[Dictionary]:
	return [
		{"t": 0.5, "action": "jump", "pressed": true},
		{"t": 0.2, "action": "move_right", "pressed": true},
		{"t": 0.9, "action": "jump", "pressed": false},
	]

func test_events_in_order():
	var d := DemoInput.new(_script())
	var evs := d.events_until(1.0)
	var names: Array = evs.map(func(e): return "%s:%s" % [e["action"], e["pressed"]])
	assert_eq(names, ["move_right:true", "jump:true", "jump:false"])

func test_events_until_returns_only_due_events():
	var d := DemoInput.new(_script())
	assert_eq(d.events_until(0.1).size(), 0)
	assert_eq(d.events_until(0.5).size(), 2, "events at exactly t are due")
	assert_eq(d.events_until(0.6).size(), 0)
	assert_eq(d.events_until(0.9).size(), 1)

func test_no_event_twice():
	var d := DemoInput.new(_script())
	var first := d.events_until(0.6)
	var second := d.events_until(0.6)
	var third := d.events_until(5.0)
	assert_eq(first.size(), 2)
	assert_eq(second.size(), 0)
	assert_eq(third.size(), 1)
	assert_eq(d.events_until(99.0).size(), 0)

func test_finished_after_last_event():
	var d := DemoInput.new(_script())
	assert_false(d.finished())
	d.events_until(0.9)
	assert_true(d.finished())

func test_demo_file_loads():
	var d := DemoInput.load_file("res://data/demo.json")
	assert_true(d != null, "file loads")
	var evs := d.events_until(1000.0)
	assert_true(evs.size() > 20, "has a real script, got %d" % evs.size())
	var last_t := -1.0
	var actions := {}
	for e in evs:
		assert_true(e["t"] >= last_t, "sorted by time")
		last_t = e["t"]
		actions[e["action"]] = true
		assert_true(InputMap.has_action(e["action"]), "known action %s" % e["action"])
	assert_true(last_t <= DemoInput.MAX_DURATION_S, "script ends within %s s, ends at %s" % [DemoInput.MAX_DURATION_S, last_t])
	for a in ["move_right", "jump", "throw_spear", "throw_torch"]:
		assert_true(actions.has(a), "uses " + a)

func test_missing_file_gives_null():
	assert_true(DemoInput.load_file("res://data/does_not_exist.json") == null)

func test_every_press_is_released():
	var d := DemoInput.load_file("res://data/demo.json")
	var down := {}
	for e in d.events_until(1000.0):
		down[e["action"]] = e["pressed"]
	for a in down:
		assert_false(down[a], "%s is released at the end" % a)
