class_name LayerMath
extends RefCounted
## Pixel/world math for painted layers placed as quads at distance d from the camera.
## One pixel of the 1920x1080 reference screen on the play plane (d = PLAY_D) is the unit.

const PX_W := 1920.0
const PX_H := 1080.0
const FOV := 20.0
const PLAY_D := 14.0

## World size of the visible plane at distance d.
static func world_size(d: float) -> Vector2:
	var h := 2.0 * d * tan(deg_to_rad(FOV * 0.5))
	return Vector2(h * PX_W / PX_H, h)

## World units per screen pixel at distance d.
static func px_unit(d: float) -> float:
	return world_size(d).x / PX_W

## Screen pixel (origin top left) to a world point on the plane at distance d.
static func px_to_world(p: Vector2, d: float) -> Vector3:
	var u := px_unit(d)
	return Vector3((p.x - PX_W * 0.5) * u, (PX_H * 0.5 - p.y) * u, -d)

## How far a layer at distance d moves relative to the play plane when the camera pans.
static func parallax(d: float) -> float:
	return PLAY_D / d

## Texture width a layer at distance d needs so a pan of pan_px (at the play plane) stays covered.
static func layer_width_px(pan_px: float, d: float) -> float:
	return PX_W + pan_px * parallax(d)
