class_name DemoInput
extends RefCounted
## Scripted input of the demo run (data/demo.json): a time-ordered list of {t, action, pressed} that is fed to the
## input system tick by tick. The physics tick is fixed, so the same script always plays the same run.

const PATH := "res://data/demo.json"
const MAX_DURATION_S := 45.0

var _events: Array[Dictionary] = []
var _next := 0

func _init(script: Array[Dictionary]) -> void:
	_events = script.duplicate()
	# stable: events at the same time keep their order in the file
	var indexed: Array = []
	for i in _events.size():
		indexed.append([_events[i], i])
	indexed.sort_custom(func(a, b): return a[0]["t"] < b[0]["t"] or (a[0]["t"] == b[0]["t"] and a[1] < b[1]))
	_events.clear()
	for p in indexed:
		_events.append(p[0])

## The events due at time t (inclusive) that were not handed out before.
func events_until(t: float) -> Array[Dictionary]:
	var due: Array[Dictionary] = []
	while _next < _events.size() and _events[_next]["t"] <= t:
		due.append(_events[_next])
		_next += 1
	return due

## True once every event was handed out.
func finished() -> bool:
	return _next >= _events.size()

## Presses or releases the action of an event.
static func apply(event: Dictionary) -> void:
	if event["pressed"]:
		Input.action_press(event["action"])
	else:
		Input.action_release(event["action"])

## Releases every action the demo uses (end of the run, or a respawn of the run).
static func release_all() -> void:
	for a in ["move_left", "move_right", "jump", "throw_spear", "throw_torch"]:
		Input.action_release(a)

## Reads a JSON file with an array of {"t", "action", "pressed"}; null if it is missing or malformed.
static func load_file(path: String) -> DemoInput:
	var f := FileAccess.open(path, FileAccess.READ)
	if f == null:
		return null
	var data = JSON.parse_string(f.get_as_text())
	if not data is Array:
		return null
	var script: Array[Dictionary] = []
	for e in data:
		if not (e is Dictionary and e.has("t") and e.has("action") and e.has("pressed")):
			return null
		script.append({"t": float(e["t"]), "action": String(e["action"]), "pressed": bool(e["pressed"])})
	return DemoInput.new(script)
