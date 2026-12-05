extends SceneTree
## Runs every res://tests/test_*.gd: each method test_* is one test.
## Usage: godot --headless --path <project> -s res://tests/run_tests.gd

## Counts engine errors (runtime script errors, failed loads) raised while a test runs.
class ErrorCounter extends Logger:
	var count := 0
	func _log_error(_function: String, _file: String, _line: int, _code: String, _rationale: String, _editor_notify: bool, _error_type: int, _script_backtraces: Array[ScriptBacktrace]) -> void:
		count += 1

func _init() -> void:
	var errors := ErrorCounter.new()
	OS.add_logger(errors)
	var total := 0
	var failed := 0
	var dir := DirAccess.open("res://tests")
	var files: Array[String] = []
	for f in dir.get_files():
		if f.begins_with("test_") and f.ends_with(".gd") and f != "test_case.gd":
			files.append(f)
	files.sort()
	for f in files:
		var script: GDScript = load("res://tests/" + f)
		if script == null:
			total += 1
			failed += 1
			print("FAIL ", f, ": script does not load")
			continue
		var before := total
		for m in script.get_script_method_list():
			var name: String = m["name"]
			if not name.begins_with("test_"):
				continue
			var t = script.new()
			t.tree = self
			var errors_before := errors.count
			if name.begins_with("test_async_"):
				t.node = Node2D.new()
				root.add_child(t.node)
			await t.call(name)   # a coroutine test is awaited, a plain one returns at once
			if t.node:
				t.node.queue_free()
			total += 1
			if errors.count > errors_before:
				t.failures.append("engine error while running (see log above)")
			if t.assertions == 0:
				t.failures.append("no assertions ran")
			if t.failures.is_empty():
				print("PASS ", f, " ", name)
			else:
				failed += 1
				print("FAIL ", f, " ", name, ": ", "; ".join(t.failures))
		if total == before:
			total += 1
			failed += 1
			print("FAIL ", f, ": no tests found (parse error?)")
	if failed == 0 and total > 0:
		print("ALL PASS (%d)" % total)
	else:
		print("FAILED %d/%d" % [failed, total])
	quit(0 if failed == 0 else 1)
