class_name LightningPlan
extends RefCounted
## When the storm flashes: a seeded list of strikes and the brightness curve of one flash.
## Strike times, thunder times and strengths depend only on the seed, so tests and clips are reproducible.

const GAP := Vector2(6.0, 12.0)            # seconds between two strikes
const THUNDER_DELAY := Vector2(0.3, 1.5)   # seconds from flash to thunder
const STRENGTH := Vector2(0.6, 1.0)
const FLASH_S := 0.35                      # length of one double flash
const FIRST_PEAK := {"at": 0.15, "half_width": 0.12, "height": 1.0}    # positions as a share of FLASH_S
const SECOND_PEAK := {"at": 0.6, "half_width": 0.2, "height": 0.7}

var _rng := RandomNumberGenerator.new()
var _strikes: Array[Dictionary] = []
var _next_t := 0.0

func _init(seed: int) -> void:
	_rng.seed = seed

## All strikes with t <= t_end, oldest first: {t, thunder_t, strength}. The list only ever grows, so a shorter query is a prefix.
func strikes_until(t_end: float) -> Array[Dictionary]:
	_extend_to(t_end)
	var out: Array[Dictionary] = []
	for s in _strikes:
		if s["t"] > t_end:
			break
		out.append(s)
	return out

## Brightness 0..1 of the flash at time t (a double flash scaled by the strike strength); 0 outside the flash.
func flash_at(t: float) -> float:
	var s := _strike_at_or_before(t)
	if s.is_empty():
		return 0.0
	var u: float = (t - s["t"]) / FLASH_S
	if u < 0.0 or u >= 1.0:
		return 0.0
	return curve(u) * s["strength"]

## Shape of one flash for u in 0..1 (two peaks with a dip between); 0 at both ends.
static func curve(u: float) -> float:
	return maxf(_bump(u, FIRST_PEAK), _bump(u, SECOND_PEAK))

static func _bump(u: float, p: Dictionary) -> float:
	return p["height"] * maxf(0.0, 1.0 - absf(u - p["at"]) / p["half_width"])

func _extend_to(t_end: float) -> void:
	while _next_t <= t_end:
		_append(_next_t + _rng.randf_range(GAP.x, GAP.y))

func _append(t: float) -> void:
	_strikes.append({
		"t": t,
		"thunder_t": t + _rng.randf_range(THUNDER_DELAY.x, THUNDER_DELAY.y),
		"strength": _rng.randf_range(STRENGTH.x, STRENGTH.y),
	})
	_next_t = t

func _strike_at_or_before(t: float) -> Dictionary:
	_extend_to(t)
	var found := {}
	for s in _strikes:
		if s["t"] > t:
			break
		found = s
	return found
