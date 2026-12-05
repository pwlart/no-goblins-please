extends TestCase

func test_default_is_monastery_only():
	var s := Area.screens_for("monastery")
	assert_eq(s.size(), 1)
	assert_eq(s[0]["dir"], "res://art/monastery")
	assert_eq(Area.screens_for("nonsense")[0]["dir"], "res://art/monastery")

func test_storm_is_alone_at_origin():
	var s := Area.screens_for("storm")
	assert_eq(s.size(), 1)
	assert_eq(s[0]["dir"], "res://art/storm")
	assert_eq(s[0]["offset_px"], 0.0)

func test_both_is_one_wide_area_at_origin():
	var s := Area.screens_for("both")
	assert_eq(s.size(), 1)
	assert_eq(s[0]["dir"], "res://art/area")
	assert_eq(s[0]["offset_px"], 0.0)

func test_area_layers_cover_the_pan():
	for j in Area.DISTANCES.size():
		var tex: Texture2D = load("res://art/area/L%d.png" % j)
		var need := ceili(LayerMath.layer_width_px(Area.SCREEN_W_PX, Area.DISTANCES[j]) + Area.PAN_RESERVE_PX)
		assert_eq(tex.get_width(), need, "layer %d width" % j)
		assert_eq(tex.get_height(), 1080, "layer %d height" % j)

func test_pan_px_follows_the_camera_path():
	assert_almost(Area.pan_at(0.0, 1920.0, 0.0, 8.0), 0.0, 0.001)
	assert_almost(Area.pan_at(0.0, 1920.0, 4.0, 8.0), 960.0, 0.001)
	assert_almost(Area.pan_at(0.0, 1920.0, 99.0, 8.0), 1920.0, 0.001)

func test_fog_width_covers_the_pan():
	assert_almost(Area.fog_width_px(4040.0, 24.0), 1920.0 + 2120.0 * 14.0 / 24.0, 0.01)
