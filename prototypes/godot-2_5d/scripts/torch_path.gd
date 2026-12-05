class_name TorchPath
extends RefCounted
## The thrown torch's path as a pure function of time (play-plane pixels), so it never depends on the frame rate.

const THROW_T := 0.6
const FLIGHT := 1.2
const SETTLE := 0.3
const TURNS_DEG := 790.0
const ARC := 113.0
const BOUNCE := 9.0
const WOBBLE_DEG := 4.0
const REL := Vector2(707, 723)
const LAND := Vector2(1010, 802)
const FLAME_OFS := Vector2(2.5, -42)

## pos: stem position, angle: stem rotation (radians, clockwise on screen), flame: flame base (pixels).
static func pose(t: float) -> Dictionary:
	var pos := REL
	var angle := 0.0
	var landed := t >= THROW_T + FLIGHT
	if landed:
		var u := clampf((t - THROW_T - FLIGHT) / SETTLE, 0.0, 1.0)
		pos = LAND - Vector2(0, BOUNCE * 4.0 * u * (1.0 - u))
		angle = deg_to_rad(TURNS_DEG + WOBBLE_DEG * sin(u * PI))
	elif t >= THROW_T:
		var k := (t - THROW_T) / FLIGHT
		pos = REL.lerp(LAND, k) - Vector2(0, ARC * 4.0 * k * (1.0 - k))
		angle = deg_to_rad(TURNS_DEG * k)
	return {"pos": pos, "angle": angle, "landed": landed, "flame": pos + FLAME_OFS.rotated(angle)}
