extends TestCase

func test_parallax_play_plane_is_one(): assert_eq(LayerMath.parallax(14.0), 1.0)
func test_parallax_sky(): assert_almost(LayerMath.parallax(250.0), 0.056, 0.001)
func test_world_height_at_14(): assert_almost(LayerMath.world_size(14.0).y, 2.0 * 14.0 * tan(deg_to_rad(10.0)), 1e-4)
func test_center_maps_to_axis(): assert_almost_v3(LayerMath.px_to_world(Vector2(960, 540), 31.0), Vector3(0, 0, -31), 1e-4)
func test_layer_width_two_screens(): assert_almost(LayerMath.layer_width_px(1920.0, 14.0), 3840.0, 0.01)
func test_layer_width_sky(): assert_almost(LayerMath.layer_width_px(1920.0, 250.0), 2027.52, 0.1)
