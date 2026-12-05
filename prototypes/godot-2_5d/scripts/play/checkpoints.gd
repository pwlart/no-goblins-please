class_name Checkpoints
extends RefCounted
## Respawn points as floor-surface positions in play-plane pixels. The second one becomes active on floor 6 and stays.

const POINTS := [Vector2(200, 810), Vector2(3150, 645)]

static func active_index(current: int, _hero_pos: Vector2, on_floor_id: String) -> int:
	if on_floor_id == "6":
		return maxi(current, 1)
	return current
