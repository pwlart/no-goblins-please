extends TestCase

func test_inside_deadzone_no_move():
	assert_almost(CameraFollow.next_pan(500.0, 1500.0, 1.0 / 60.0), 500.0, 0.001)

func test_camera_clamps():
	assert_almost(CameraFollow.next_pan(1900.0, 3840.0, 1.0), 1920.0, 0.001)
	assert_almost(CameraFollow.next_pan(10.0, 0.0, 1.0), 0.0, 0.001)

func test_follows_hero_leaving_deadzone():
	var p := CameraFollow.next_pan(500.0, 1800.0, 1.0 / 60.0)
	assert_true(p > 500.0 and p < 1800.0 - 960.0 + 120.0)
