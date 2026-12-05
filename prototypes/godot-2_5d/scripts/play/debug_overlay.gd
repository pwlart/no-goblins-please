class_name DebugOverlay
extends CanvasLayer
## debug=1: draws floor segments (yellow one-way, red solid), the hero hit box (green), enemy hit boxes (orange) and respawn points over the picture.

class Canvas extends Node2D:
	var area: Area

	func _process(_delta: float) -> void:
		queue_redraw()

	func _draw() -> void:
		var world := area.play_world
		if world == null:
			return
		var off := Vector2(-area.pan_px, 0.0)
		for s in world.segments:
			var col := Color(1, 0.9, 0.1) if s["one_way"] else Color(1, 0.15, 0.15)
			draw_line(s["a"] + off, s["b"] + off, col, 3.0)
			draw_string(ThemeDB.fallback_font, s["a"] + off + Vector2(6, -8), s["id"], HORIZONTAL_ALIGNMENT_LEFT, -1, 24, col)
		for p in Checkpoints.POINTS:
			draw_circle(p + off, 10.0, Color(0.2, 0.9, 1.0))
		var h := world.hero
		draw_rect(Rect2(h.position + off - HeroTuning.HITBOX * 0.5, HeroTuning.HITBOX), Color(0.2, 1, 0.2), false, 2.0)
		for e in world.enemies:
			for c in e.get_children():
				if c is CollisionShape2D and c.shape is RectangleShape2D:
					var size: Vector2 = c.shape.size
					draw_rect(Rect2(e.position + c.position + off - size * 0.5, size), Color(1, 0.55, 0.1), false, 2.0)
		var info := "%s hp %d floor '%s' x %d pan %d" % [h.state, h.hp, h.floor_id, int(h.position.x), int(area.pan_px)]
		draw_string(ThemeDB.fallback_font, Vector2(24, 40), info, HORIZONTAL_ALIGNMENT_LEFT, -1, 28, Color.WHITE)

func setup(a: Area) -> DebugOverlay:
	layer = 10
	var c := Canvas.new()
	c.area = a
	add_child(c)
	return self
