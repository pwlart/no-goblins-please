class_name Throws
extends RefCounted
## Every number that shapes the thrown spear and torch, plus their pure maths. Change values only here.

const SPEAR_SPEED := 1400.0       # px/s
const SPEAR_GRAVITY := 300.0      # px/s^2 (almost flat)
const SPEAR_COOLDOWN := 0.35      # s between two spear throws
const SPEAR_MAX := 2              # spears in flight at once
const SPEAR_STUCK_S := 2.0        # s a spear stays in floor or wall (the last FADE_S of it fade out)
const TORCH_COOLDOWN := 1.0       # s between two torch throws
const TORCH_MAX_BURNING := 3      # landed torches burning at once (the oldest goes out)
const TORCH_BURN_S := 6.0         # s a landed torch burns, then it fades out
const TORCH_SPIN_DEG_S := 658.0   # stem turns this fast in flight (the flame stays upright)
const TORCH_APEX_PX := 113.0      # height of the arc over the hand on flat ground
const TORCH_RANGE_PX := 300.0     # distance flown on flat ground
const TORCH_FLIGHT_S := 1.2       # time from hand to flat ground at the same height (sets the gravity)
const FADE_S := 0.5               # s a spear or torch fades out

# collision layers: terrain is the floor bodies, enemies and ignitables sit on their own layers
const TERRAIN_LAYER := 1
const ENEMY_LAYER := 2
const IGNITABLE_LAYER := 4

static func torch_velocity(facing: int) -> Vector2:
	return Vector2(facing * TORCH_RANGE_PX / TORCH_FLIGHT_S, -4.0 * TORCH_APEX_PX / TORCH_FLIGHT_S)

## Gravity that gives TORCH_APEX_PX and TORCH_RANGE_PX in TORCH_FLIGHT_S on flat ground.
static func torch_gravity() -> float:
	return 8.0 * TORCH_APEX_PX / (TORCH_FLIGHT_S * TORCH_FLIGHT_S)

static func spear_velocity(facing: int) -> Vector2:
	return Vector2(facing * SPEAR_SPEED, 0.0)

static func ballistic(p0: Vector2, v0: Vector2, g: float, t: float) -> Vector2:
	return p0 + v0 * t + Vector2(0.0, 0.5 * g * t * t)

## The node (n or one of its parents, at most 3 levels) that is in group, or null.
static func resolve(n: Node, group: StringName) -> Node:
	var cur := n
	for i in 3:
		if cur == null:
			return null
		if cur.is_in_group(group):
			return cur
		cur = cur.get_parent()
	return null

## Closest terrain hit on the segment from..to: {position, normal} or {}. Ignores everything that is not a floor body
## (the hero) and one-way floors that the segment starts below.
static func terrain_hit(space: PhysicsDirectSpaceState2D, from: Vector2, to: Vector2) -> Dictionary:
	var exclude: Array[RID] = []
	for i in 6:
		var q := PhysicsRayQueryParameters2D.create(from, to, TERRAIN_LAYER)
		q.exclude = exclude
		var hit := space.intersect_ray(q)
		if hit.is_empty():
			return {}
		var body: Object = hit["collider"]
		var ok: bool = body is Node and (body as Node).has_meta("floor_id")
		if ok and (body as Node).get_meta("one_way", false) and from.y > hit["position"].y + 0.5:
			ok = false
		if ok:
			return {"position": hit["position"], "normal": hit["normal"]}
		exclude.append(hit["rid"])
	return {}
