extends TestCase

func _has(action: String, cls: String, pred: Callable = func(_e): return true) -> bool:
	if not InputMap.has_action(action):
		return false
	for e in InputMap.action_get_events(action):
		if e.get_class() == cls and pred.call(e):
			return true
	return false

func test_input_map_has_keys_and_pad():
	for a in ["move_left", "move_right", "jump", "throw_spear", "throw_torch"]:
		assert_true(_has(a, "InputEventKey"), a + " key")
	assert_true(_has("jump", "InputEventJoypadButton", func(e): return e.button_index == JOY_BUTTON_A), "jump pad A")
	assert_true(_has("throw_spear", "InputEventJoypadButton", func(e): return e.button_index == JOY_BUTTON_X), "spear pad X")
	assert_true(_has("throw_torch", "InputEventJoypadButton", func(e): return e.button_index == JOY_BUTTON_B), "torch pad B")
	assert_true(_has("move_left", "InputEventJoypadButton", func(e): return e.button_index == JOY_BUTTON_DPAD_LEFT), "left dpad")
	assert_true(_has("move_right", "InputEventJoypadButton", func(e): return e.button_index == JOY_BUTTON_DPAD_RIGHT), "right dpad")
	assert_true(_has("move_left", "InputEventJoypadMotion", func(e): return e.axis == JOY_AXIS_LEFT_X and e.axis_value < 0.0), "left stick")
	assert_true(_has("move_right", "InputEventJoypadMotion", func(e): return e.axis == JOY_AXIS_LEFT_X and e.axis_value > 0.0), "right stick")

func test_colour_switch_is_f2_and_clashes_with_nothing():
	assert_true(_has("toggle_color", "InputEventKey", func(e): return e.physical_keycode == KEY_F2), "F2 toggles the colour")
	assert_false(Bench.is_quit_key(KEY_F2), "F2 is not the quit key")
	for a in ["move_left", "move_right", "jump", "throw_spear", "throw_torch"]:
		for e in InputMap.action_get_events(a):
			if e is InputEventKey:
				assert_true(e.physical_keycode != KEY_F2, a + " does not use F2")
