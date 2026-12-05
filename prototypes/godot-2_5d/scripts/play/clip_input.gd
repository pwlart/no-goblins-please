class_name ClipInput
extends Node
## Temporary scripted input for clips (clip=N): 1 runs right and jumps at fixed x positions, 2 throws a spear and four torches
## from floor 1, 3 throws a spear and a torch at the tower wall (use cp=1), 4 throws one torch from the start (twin stills).
## 6 hunts the candle monster with spears (two hits kill it), 7 with a torch (sets it alight), 8 runs right without jumping
## (the hero falls into the first gap and dies).
## Kept next to the demo input (clip=5 also uses its hp cheat).

const JUMP_X: Array[float] = [1195.0, 1445.0, 3150.0]   # 3 -> 4, 4 -> 5, 6 -> 7 (5 -> 6 is a 35 px gap the hero walks over)
const JUMP_HOLD_S := 0.5
## Timed actions for the throw clips: [start s, end s, action]
const THROW_CLIPS := {
	2: [[0.6, 0.7, "throw_spear"], [1.6, 1.7, "throw_torch"], [2.0, 2.5, "move_right"], [3.0, 3.1, "throw_torch"],
		[3.4, 3.9, "move_right"], [4.4, 4.5, "throw_torch"], [4.8, 5.3, "move_right"], [5.8, 5.9, "throw_torch"]],
	3: [[0.1, 0.3, "move_right"], [0.8, 0.9, "throw_spear"], [1.6, 1.7, "throw_torch"]],
	4: [[0.2, 0.3, "throw_torch"]],
}

var hero: HeroBody
var world: PlayWorld   # clip 5 only
var mode := 1
var _next := 0
var _hold := 0.0
var _time := 0.0

const TOAD_START := Vector2(2700.0, 540.0)   # clip 5: on floor 5, 860 px from the perch
const TOAD_STOP_X := 3010.0

## Clip 5: the hero walks to TOAD_STOP_X, then faces the toad and throws whatever has a chance to hit it. The hero is kept
## alive so that the clip shows the whole fight (the toad still knocks him around).
func _toad_clip() -> void:
	if _time < 0.05:
		hero.position = TOAD_START
	hero.hp = HeroTuning.MAX_HP
	for a in ["move_left", "move_right", "throw_spear", "throw_torch"]:
		Input.action_release(a)
	if world == null or world.enemies.is_empty():
		return
	var toad := world.enemies[0] as Toad
	var b := toad.brain
	var d := b.pos + Toad.BODY_OFFSET - hero.position
	if hero.position.x < TOAD_STOP_X and b.state == &"statue":
		Input.action_press("move_right")
		return
	if b.state == &"statue" or b.state == &"wake" or b.state == &"dead":
		return
	var toward := 1 if d.x > 0.0 else -1
	if hero.facing != toward and absf(d.x) > 40.0:
		Input.action_press("move_right" if toward > 0 else "move_left")
		return
	if hero.spear_cd <= 0.0 and absf(d.y) < 60.0 and absf(d.x) > 60.0 and absf(d.x) < 700.0 and b.state in [&"dive", &"rise"]:
		Input.action_press("throw_spear")
	elif hero.torch_cd <= 0.0 and b.state == &"dive" and d.y < -80.0 and d.y > -260.0 and absf(d.x) < 300.0:
		Input.action_press("throw_torch")

const CANDLE_START := Vector2(2300.0, 569.0)   # clips 6 and 7: on floor 5, right of the monster's patrol
const CANDLE_THROW_AFTER_S := 1.5             # the monster is seen walking first
const BACK_OFF_D := 70.0                      # the monster chases the hero now: stand and throw; back off only when it is on top of the hero

## Clips 6 and 7: the hero follows the candle monster at a distance, faces it and throws a spear (clip 6) or a torch (clip 7);
## it backs off when the monster comes close. The hero is kept alive so that the clip shows the whole fight.
func _candle_clip(torch: bool) -> void:
	if _time < 0.05:
		hero.position = CANDLE_START
	hero.hp = HeroTuning.MAX_HP
	for a in ["move_left", "move_right", "throw_spear", "throw_torch"]:
		Input.action_release(a)
	if world == null or world.get_children().filter(func(c): return c is CandleMonster).is_empty():
		return
	var candle := world.get_children().filter(func(c): return c is CandleMonster)[0] as CandleMonster
	var d := candle.position.x - hero.position.x
	var toward := 1 if d > 0.0 else -1
	var reach := 260.0 if torch else 520.0
	if hero.facing != toward:
		Input.action_press("move_right" if toward > 0 else "move_left")   # turn to it
	elif absf(d) < BACK_OFF_D:
		Input.action_press("move_left" if toward > 0 else "move_right")   # back off
	elif absf(d) > reach:
		Input.action_press("move_right" if toward > 0 else "move_left")   # close in
	elif candle.brain.state == &"walk" and _time >= CANDLE_THROW_AFTER_S:
		if torch and hero.torch_cd <= 0.0:
			Input.action_press("throw_torch")
		elif not torch and hero.spear_cd <= 0.0:
			Input.action_press("throw_spear")

func _physics_process(delta: float) -> void:
	_time += delta
	if mode == 6 or mode == 7:
		_candle_clip(mode == 7)
		return
	if mode == 5:
		_toad_clip()
		return
	if THROW_CLIPS.has(mode):
		var active := {}
		for e in THROW_CLIPS[mode]:
			active[e[2]] = active.get(e[2], false) or (_time >= e[0] and _time < e[1])
		for a in active:
			if active[a]:
				Input.action_press(a)
			else:
				Input.action_release(a)
		return
	Input.action_press("move_right")
	if _hold > 0.0:
		_hold -= delta
		if _hold <= 0.0:
			Input.action_release("jump")
	elif mode != 8 and _next < JUMP_X.size() and hero.position.x >= JUMP_X[_next]:
		_next += 1
		_hold = JUMP_HOLD_S
		Input.action_press("jump")
