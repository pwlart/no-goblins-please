class_name HeroFrames
extends RefCounted
## The hero sprite sheet: one row per animation (art/hero/hero_frames.json), and which frame a body state shows.

const SHEET_PATH := "res://art/hero/hero_sheet.png"
const TABLE_PATH := "res://art/hero/hero_frames.json"
const AIR_SPEED := 200.0     # px/s: above this vertical speed the jump shows rising or falling, below it the apex
const STATE_ANIM := {
	&"stand": &"stand", &"run": &"run", &"jump": &"jump", &"fall": &"jump", &"land": &"jump",
	&"hurt": &"hurt", &"dead": &"dead", &"throw_spear": &"throw_spear", &"throw_torch": &"throw_torch",
}

static var _table: Dictionary = {}

static func table() -> Dictionary:
	if _table.is_empty():
		var f := FileAccess.open(TABLE_PATH, FileAccess.READ)
		if f != null:
			_table = JSON.parse_string(f.get_as_text())
	return _table

static func anim_for(state: StringName) -> StringName:
	return STATE_ANIM.get(state, &"stand")

## Frame of animation anim for a body state: stand and run loop, jump follows the flight, the rest play once and hold.
static func frame_index(anim: StringName, state: StringName, state_time: float, vy: float) -> int:
	var d: Dictionary = table()[anim]
	var n := int(d["frames"])
	if anim == &"jump":
		if state == &"land":
			return mini(3, n - 1)
		if vy < -AIR_SPEED:
			return 0
		return 2 if vy > AIR_SPEED else mini(1, n - 1)
	var i := int(maxf(state_time, 0.0) * float(d["fps"]))
	if anim == &"stand" or anim == &"run":
		return i % n
	return mini(i, n - 1)

## Pixels per frame the planted foot moves backwards, from the lowest-foot x of each frame of a cycle (feet switch where x jumps
## forward and are skipped; same rule as tools/prep_sheet.py stance_step).
static func stance_step(foot_x: Array) -> float:
	var n := foot_x.size()
	var sum := 0.0
	var count := 0
	for i in n:
		var back: float = foot_x[i] - foot_x[(i + 1) % n]
		if back > 0.0:
			sum += back
			count += 1
	return sum / maxf(count, 1)

## Hand of a frame in cell pixels (facing right; x relative to the cell, y down).
static func hand(anim: StringName, i: int) -> Vector2:
	var h: Array = table()[anim]["hand"][i]
	return Vector2(h[0], h[1])

## Hand of the frame a body in this state shows, in play-plane pixels. pos is the hit box centre: the cell sits with its
## foot line on the bottom of the hit box and its head centred on it.
static func hand_world(pos: Vector2, facing: int, state: StringName, state_time: float, vy: float) -> Vector2:
	var anim := anim_for(state)
	var d: Dictionary = table()[anim]
	var h := hand(anim, frame_index(anim, state, state_time, vy))
	var rel := Vector2(h.x - d["size"][0] * 0.5, h.y - float(d["foot_y"]))
	return pos + Vector2(facing * rel.x, HeroTuning.HITBOX.y * 0.5 + rel.y)

## Silhouette box (cell pixels) of the head, the top 22 % of the figure, in frame i.
static func head_box(sheet: Image, d: Dictionary, i: int) -> Rect2:
	var w: int = d["size"][0]
	var h: int = d["size"][1]
	var x0 := i * w
	var y0 := int(d["row"]) * h
	var top := -1
	var bottom := -1
	for y in h:
		for x in w:
			if sheet.get_pixel(x0 + x, y0 + y).a > 0.5:
				if top < 0:
					top = y
				bottom = y
				break
	var rows := int(ceil((bottom - top + 1) * 0.22))
	var lo := w
	var hi := -1
	for y in range(top, top + rows):
		for x in w:
			if sheet.get_pixel(x0 + x, y0 + y).a > 0.5:
				lo = mini(lo, x)
				hi = maxi(hi, x)
	return Rect2(lo, top, hi - lo + 1, rows)
