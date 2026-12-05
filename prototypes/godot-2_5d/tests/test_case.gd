class_name TestCase
extends RefCounted
## Shared base of all test scripts: assert helpers that record failures for the runner.

var failures: Array[String] = []
var assertions := 0
var tree: SceneTree   # set by the runner
var node: Node2D   # fresh scene node of a test_async_* test (freed by the runner)

## Waits n physics ticks (async tests only).
func step_physics(n: int) -> void:
	for i in n:
		await tree.physics_frame

func assert_true(cond: bool, msg := "expected true") -> void:
	assertions += 1
	if not cond:
		failures.append(msg)

func assert_eq(actual, expected, msg := "") -> void:
	assertions += 1
	if actual != expected:
		failures.append("%s expected %s, got %s" % [msg, str(expected), str(actual)])

func assert_almost(actual: float, expected: float, eps: float, msg := "") -> void:
	assertions += 1
	if absf(actual - expected) > eps:
		failures.append("%s expected %s +/- %s, got %s" % [msg, str(expected), str(eps), str(actual)])

func assert_almost_v3(actual: Vector3, expected: Vector3, eps: float, msg := "") -> void:
	assertions += 1
	if (actual - expected).length() > eps:
		failures.append("%s expected %s +/- %s, got %s" % [msg, str(expected), str(eps), str(actual)])

func assert_false(cond: bool, msg := "expected false") -> void:
	assert_true(not cond, msg)

func assert_almost_v2(actual: Vector2, expected: Vector2, eps: float, msg := "") -> void:
	assertions += 1
	if (actual - expected).length() > eps:
		failures.append("%s expected %s +/- %s, got %s" % [msg, str(expected), str(eps), str(actual)])
