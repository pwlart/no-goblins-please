class_name StormWeight
extends RefCounted
## How much of the storm is present at a camera pan: 0 in the monastery, 1 on the storm bridge, the music crossfade between.

static func at(pan_px: float, screen: String) -> float:
	return Music.mix_for(screen, pan_px).y

## Crossfade range [lo, hi] in layer pixels for a layer that moves with the given parallax (play layer = 1.0).
## At camera pan p the screen centre sits at layer pixel PX_W / 2 + p * parallax, so the ramp matches at(p, "both") there.
static func ramp_px(screen: String, parallax: float) -> Vector2:
	if screen == "both":
		var centre := LayerMath.PX_W * 0.5
		return Vector2(centre + (Music.SEAM_PX - Music.FADE_HALF_PX) * parallax, centre + (Music.SEAM_PX + Music.FADE_HALF_PX) * parallax)
	return Vector2(-2.0, -1.0) if screen == "storm" else Vector2(1.0e7, 1.0e7 + 1.0)

## Storm share at a layer pixel (the same equal-power curve as the music mix).
static func mask_at(px: float, ramp: Vector2) -> float:
	var k := clampf((px - ramp.x) / maxf(ramp.y - ramp.x, 0.0001), 0.0, 1.0)
	return sin(k * PI * 0.5)
