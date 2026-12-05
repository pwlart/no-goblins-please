class_name Music
extends RefCounted
## Volume shares of the two music pieces: "Moon Temple" (monastery) and "Storm Bridge".

const SEAM_PX := 960.0   # pan at which the monastery view hands over to the storm bridge view
const FADE_HALF_PX := 480.0

## Equal-power share (monastery, storm) for a camera pan; x^2 + y^2 = 1 everywhere.
static func mix(pan_px: float) -> Vector2:
	var k := clampf((pan_px - SEAM_PX) / (2.0 * FADE_HALF_PX) + 0.5, 0.0, 1.0)
	return Vector2(cos(k * PI * 0.5), sin(k * PI * 0.5))

## Share for a screen argument: single screens play only their own piece.
static func mix_for(screen: String, pan_px: float) -> Vector2:
	if screen == "both":
		return mix(pan_px)
	return Vector2(0, 1) if screen == "storm" else Vector2(1, 0)
