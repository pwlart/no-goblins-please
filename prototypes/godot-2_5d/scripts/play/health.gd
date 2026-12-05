class_name Health
extends RefCounted
## Hit points with a short invulnerability window after each hit (pure logic, the caller supplies the clock).

var hp: int
var max_hp: int
var invuln_s: float
var _until := -INF   # clock value until which hits are blocked

func _init(max_points: int, invulnerable_s: float) -> void:
	max_hp = max_points
	invuln_s = invulnerable_s
	hp = max_points

## Applies dmg at clock time now; false (nothing happens) while invulnerable or already dead.
func hit(dmg: int, now: float) -> bool:
	if now < _until or hp <= 0:
		return false
	hp = maxi(0, hp - dmg)
	_until = now + invuln_s
	return true

func dead() -> bool:
	return hp <= 0

func reset() -> void:
	hp = max_hp
	_until = -INF
