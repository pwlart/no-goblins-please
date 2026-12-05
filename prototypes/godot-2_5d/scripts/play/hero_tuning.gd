class_name HeroTuning
extends RefCounted
## Every number that shapes how the hero feels. Change values only here.

const RUN_SPEED := 330.0          # px/s
const JUMP_HEIGHT := 225.0        # px, full jump (hold)
const JUMP_TIME_TO_APEX := 0.38   # s
const APEX_HANG := 0.06           # s of reduced gravity around the apex
const COYOTE := 0.1               # s a jump is still allowed after leaving a floor
const JUMP_BUFFER := 0.1          # s a jump press is remembered before landing
const JUMP_CUT := 0.45            # upward speed factor when the jump key is released early
const MAX_FALL := 1400.0          # px/s
const MAX_HP := 3
const HURT_INVULN := 1.0          # s
const KNOCKBACK := Vector2(260, -220)
const HITBOX := Vector2(56, 150)  # px

static func gravity() -> float:
	return 2.0 * JUMP_HEIGHT / (JUMP_TIME_TO_APEX * JUMP_TIME_TO_APEX)

static func jump_velocity() -> float:
	return -2.0 * JUMP_HEIGHT / JUMP_TIME_TO_APEX

## Apex height of a jump (ignores the short hang). cut = key released right after take-off.
static func apex_px(cut: bool) -> float:
	var v := jump_velocity() * (JUMP_CUT if cut else 1.0)
	return v * v / (2.0 * gravity())
