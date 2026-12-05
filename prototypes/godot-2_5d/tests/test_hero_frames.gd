extends TestCase

const STATES: Array[StringName] = [&"stand", &"run", &"jump", &"fall", &"hurt", &"dead", &"throw_spear", &"throw_torch"]

func test_all_states_have_frames():
	var table := HeroFrames.table()
	for s in STATES:
		var anim := HeroFrames.anim_for(s)
		assert_true(table.has(anim), "animation %s for state %s" % [anim, s])
		assert_true(int(table[anim]["frames"]) >= 1, "frames of %s" % anim)
	assert_true(table.has(HeroFrames.anim_for(&"land")), "land maps to an animation as well")

func test_hand_points_inside_frame():
	var table := HeroFrames.table()
	for anim in table:
		var d: Dictionary = table[anim]
		assert_eq(d["hand"].size(), int(d["frames"]), anim + " hand count")
		for h in d["hand"]:
			assert_true(h[0] >= 0 and h[0] < d["size"][0] and h[1] >= 0 and h[1] < d["size"][1], "%s hand %s" % [anim, str(h)])

func test_frame_index_loops_and_clamps():
	assert_eq(HeroFrames.frame_index(&"run", &"run", 0.0, 0.0), 0)
	var n := int(HeroFrames.table()["run"]["frames"])
	var fps := float(HeroFrames.table()["run"]["fps"])
	assert_eq(HeroFrames.frame_index(&"run", &"run", (n + 1.5) / fps, 0.0), 1)
	var dn := int(HeroFrames.table()["dead"]["frames"])
	assert_eq(HeroFrames.frame_index(&"dead", &"dead", 100.0, 0.0), dn - 1)

func test_jump_frames_follow_the_flight():
	assert_eq(HeroFrames.frame_index(&"jump", &"jump", 0.1, -400.0), 0)
	assert_eq(HeroFrames.frame_index(&"jump", &"jump", 0.4, 0.0), 1)
	assert_eq(HeroFrames.frame_index(&"jump", &"fall", 0.1, 400.0), 2)
	assert_eq(HeroFrames.frame_index(&"jump", &"land", 0.0, 0.0), 3)

func test_hand_point_follows_frame_and_facing():
	var b := HeroBody.new()
	b.position = Vector2(500, 300)
	b.state = &"stand"
	b.facing = 1
	var r := b.hand_point()
	b.facing = -1
	var l := b.hand_point()
	assert_almost(r.x - 500.0, 500.0 - l.x, 0.001)
	assert_almost(r.y, l.y, 0.001)
	assert_true(r.y > 300.0 - HeroTuning.HITBOX.y and r.y < 300.0 + HeroTuning.HITBOX.y * 0.5, "hand height within the figure")
	b.free()

## The hand torch must not hide the head: its flame box stays out of the head box (top 22 % of the figure) in every frame.
func test_hand_torch_clears_head():   # the hand points are the measured fists; the torch tilts, the hand does not move
	var table := HeroFrames.table()
	var img := Image.load_from_file(ProjectSettings.globalize_path(HeroFrames.SHEET_PATH))
	for anim in HeroView.TORCH_ANIMS:
		var d: Dictionary = table[anim]
		var w: int = d["size"][0]
		var h: int = d["size"][1]
		for i in int(d["frames"]):
			var head := HeroFrames.head_box(img, d, i)
			var hand := Vector2(d["hand"][i][0], d["hand"][i][1])
			var angle := HeroView.torch_angle(anim, i)
			var flame := TorchVisual.flame_box(HeroView.torch_px(hand, angle), angle)
			assert_false(flame.intersects(head), "%s frame %d: flame %s vs head %s" % [anim, i, str(flame), str(head)])
			assert_true(angle < HeroView.TORCH_ANGLE_MAX, "%s frame %d: no tilt clears the head" % [anim, i])

## The head box in the JSON matches the one measured from the sheet image.
func test_head_boxes_match_the_image():
	var table := HeroFrames.table()
	var img := Image.load_from_file(ProjectSettings.globalize_path(HeroFrames.SHEET_PATH))
	for anim in table:
		var d: Dictionary = table[anim]
		for i in int(d["frames"]):
			var m := HeroFrames.head_box(img, d, i)
			var j: Array = d["head"][i]
			assert_almost(m.position.x, j[0], 2.0, "%s %d head x" % [anim, i])
			assert_almost(m.position.y, j[1], 1.0, "%s %d head y" % [anim, i])
			assert_almost(m.size.x, j[2], 3.0, "%s %d head w" % [anim, i])

## Run speed and the animation agree: the planted foot travels RUN_SPEED / fps px per frame (+-10 %).
func test_run_fps_matches_run_speed():
	var d: Dictionary = HeroFrames.table()["run"]
	var step := HeroFrames.stance_step(d["foot_x"])
	assert_almost(float(d["fps"]) * step, HeroTuning.RUN_SPEED, HeroTuning.RUN_SPEED * 0.1, "fps x stance px per frame")

func test_hand_torch_visibility_around_a_throw():
	for anim in [&"throw_torch", &"throw_spear"]:
		assert_false(HeroView.torch_in_hand(anim, HeroBody.RELEASE_FRAME), "nothing in the open hand at release")
		assert_true(HeroView.torch_in_hand(anim, HeroBody.RELEASE_FRAME + 1), "new torch one frame (0.1 s) after release")
	assert_true(HeroView.torch_in_hand(&"throw_torch", 0), "the torch to throw is in the hand")
	assert_false(HeroView.torch_in_hand(&"throw_spear", 0), "the spear is held, not the torch")
	assert_true(HeroView.torch_in_hand(&"run", 3), "carried while running")
	assert_false(HeroView.torch_in_hand(&"dead", 0), "not when dead")
	assert_eq(float(HeroFrames.table()[&"throw_torch"]["fps"]), 10.0, "one frame is 0.1 s")
