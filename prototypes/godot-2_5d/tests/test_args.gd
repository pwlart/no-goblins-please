extends TestCase
## Command-line parsing of Area: user args (after -- or ++) win; without any, plain key=value engine args count (macOS `open --args`).

func test_user_args_are_used():
	assert_eq(Area.pick_arg(["bench=1"], ["x", "bench=0"], "bench", "0"), "1")

func test_falls_back_to_plain_cmdline_args():
	assert_eq(Area.pick_arg([], ["game", "bench=1"], "bench", "0"), "1", "open --args bench=1 puts it in the plain args")

func test_default_when_missing():
	assert_eq(Area.pick_arg([], ["--path", "x"], "bench", "0"), "0")
	assert_eq(Area.pick_arg(["t=3"], [], "bench", "0"), "0")

func test_engine_flags_are_not_game_args():
	assert_eq(Area.pick_arg([], ["--resolution=1x1"], "resolution", "d"), "d", "dashed engine flags are ignored")
	assert_true(Area.effective_args([], ["--path", "x", "--rendering-driver=d3d12"]).is_empty())

func test_effective_args_prefer_user_args():
	assert_eq(Area.effective_args(["a=1"], ["b=2"]), ["a=1"])
	assert_eq(Area.effective_args([], ["b=2", "--q", "c"]), ["b=2"])

func test_farbe_arg_reaches_the_grade_mode():
	assert_false(Grade.mode_from_arg(Area.pick_arg(["farbe=a"], [], "farbe", "b")), "farbe=a is A")
	assert_true(Grade.mode_from_arg(Area.pick_arg(["farbe=b"], [], "farbe", "b")), "farbe=b is B")
	assert_true(Grade.mode_from_arg(Area.pick_arg(["bench=1"], [], "farbe", "b")), "default is B")
	assert_false(Grade.mode_from_arg(Area.pick_arg([], ["game", "farbe=a"], "farbe", "b")), "plain macOS arg")
