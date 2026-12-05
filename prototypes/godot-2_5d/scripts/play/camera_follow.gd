class_name CameraFollow
extends RefCounted
## Horizontal camera: the hero may move inside a dead zone around the screen centre, then the pan follows smoothly.

const DEADZONE_PX := 120.0
const SMOOTH := 6.0           # 1/s, exponential catch-up rate
const SCREEN_HALF_PX := 960.0
const PAN_MAX := 1920.0

static func next_pan(pan: float, hero_x: float, dt: float) -> float:
	var centre := pan + SCREEN_HALF_PX
	var target := pan
	if hero_x > centre + DEADZONE_PX:
		target = hero_x - SCREEN_HALF_PX - DEADZONE_PX
	elif hero_x < centre - DEADZONE_PX:
		target = hero_x - SCREEN_HALF_PX + DEADZONE_PX
	var k := 1.0 - exp(-SMOOTH * dt)
	return clampf(pan + (target - pan) * k, 0.0, PAN_MAX)
