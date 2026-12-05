extends TestCase

func test_storm_weight_ends():
	assert_almost(StormWeight.at(0.0, "both"), 0.0, 0.001, "monastery end of the area")
	assert_almost(StormWeight.at(1920.0, "both"), 1.0, 0.001, "storm end of the area")

func test_single_screens():
	assert_almost(StormWeight.at(0.0, "storm"), 1.0, 0.001)
	assert_almost(StormWeight.at(1920.0, "monastery"), 0.0, 0.001)

func test_matches_music_mix_in_between():
	for px in [700.0, 960.0, 1200.0]:
		assert_almost(StormWeight.at(px, "both"), Music.mix(px).y, 0.0001)
	assert_true(StormWeight.at(960.0, "both") > 0.0 and StormWeight.at(960.0, "both") < 1.0)
