class_name DemoDriver
extends Node
## Feeds the scripted demo input into the input system, one physics tick at a time. The game (Area) and the demo test use this
## same node with the same clock (time += delta, then the due events), so a test run is the run the game plays.
## Add it before the PlayWorld, so that the inputs of a tick are set before the hero runs.

const TAIL_S := 1.5   # s the run goes on after the last scripted input

var demo: DemoInput
var time := 0.0
var active := true     # false pauses the clock (the benchmark warm-up)
var ended := false     # the script and its tail are over; every action is released
var _tail := TAIL_S

static func load_default() -> DemoDriver:
	var d := DemoDriver.new()
	d.demo = DemoInput.load_file(DemoInput.PATH)
	return d

func _physics_process(delta: float) -> void:
	if demo == null or ended or not active:
		return
	time += delta
	for e in demo.events_until(time):
		DemoInput.apply(e)
	if demo.finished():
		_tail -= delta
		if _tail <= 0.0:
			ended = true
			DemoInput.release_all()
